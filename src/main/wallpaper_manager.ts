/**
 * For managing the changing backgrounds.
 */

// eslint-disable-next-line max-classes-per-file
import { Display, screen } from 'electron'
import { ipcMain as ipc } from 'electron-better-ipc'
import electronLog from 'electron-log'
import fse from 'fs-extra'
import { maxBy } from 'lodash'
import moment from 'moment'

import { ImageSource, SatelliteView, ScalingOption } from '../shared/config_types'
import { CustomView, getLargestImageSource, isCustomViewId } from '../shared/custom_views'
import { VIEW_DOWNLOAD_PROGRESS } from '../shared/IpcDefinitions'
import { AppConfigStore } from './app_config_store'
import { cropImageToCustomView, getCroppedImage } from './custom_view'
import { DownloadedImage } from './downloaded_image'
import {
    LockInvalidatedError,
    MonitorConfigChangedError,
    RequestCancelledError,
    RequestError,
    ViewConfigAccessError,
    ViewNotSetError
} from './errors'
import { downloadImage } from './image_downloader'
import { OSWallpaperInterface } from './os_wallpaper_interface'
import { MacOSWallpaperInterface } from './os_wallpaper_interface/macos'
import { WindowsWallpaperInterface } from './os_wallpaper_interface/windows'
import { SatelliteConfigStore } from './satellite_config_store'
import { Initiator, UpdateLock } from './update_lock'

const log = electronLog.scope('wallpaper-manager')

let wallpaperInterface: OSWallpaperInterface
if (process.platform === 'darwin') {
    wallpaperInterface = new MacOSWallpaperInterface()
} else {
    wallpaperInterface = new WindowsWallpaperInterface()
}

export const latestViewDownloadTimes: { [key: number]: number | undefined } = {}

export class WallpaperManager {
    private static instance?: WallpaperManager

    /**
     * Path to the current wallpaper image
     */
    imagePath?: string

    public static get Instance(): WallpaperManager {
        if (this.instance === undefined) {
            this.instance = new this()
        }
        return this.instance
    }

    /**
     * Get all monitors.
     *
     * Built-in displays must be included. Older Electron versions never reported a display as
     * `internal` on Windows, but current ones do for laptop panels.
     *
     * @returns All monitors
     */
    private static getMonitors(): Display[] {
        const allMonitors = screen.getAllDisplays()
        log.debug(
            'All monitors:',
            allMonitors.map(monitor => monitor.id)
        )
        return allMonitors
    }

    /**
     * Select the image source that best matches the monitor.
     *
     * @param monitor - Monitor in question
     * @param sources - Possible image sources
     * @returns Selected image
     */
    private static selectImageSourceForMonitor(
        monitor: Display,
        sources: ImageSource[]
    ): ImageSource {
        for (const source of sources) {
            if (
                source.dimensions[0] > monitor.scaleFactor * monitor.size.width &&
                source.dimensions[1] > monitor.scaleFactor * monitor.size.height
            ) {
                return source
            }
        }
        return sources[sources.length - 1]
    }

    /**
     * Given a view, determine the optimal image needed.
     *
     * Image is selected based on the resolution of available screens.
     *
     * @param view - Satellite view
     * @param monitors - Computer monitors currently available
     * @returns Selected image
     */
    private static getOptimalImageFromView(view: SatelliteView, monitors: Display[]): ImageSource {
        // Get the best image size for each monitor
        const possibleImages = monitors.map(monitor =>
            WallpaperManager.selectImageSourceForMonitor(monitor, view.imageSources)
        )
        // Pick the biggest one
        const bestImage = maxBy(possibleImages, image => image.dimensions[0] * image.dimensions[1])!
        log.debug(`Optimal image for view "${view.id}": ${bestImage.id}`)
        return bestImage
    }

    /**
     * Check if the monitor configuration has changed.
     *
     * @param oldMonitors - Old configuration of monitors
     * @param newMonitors - New configuration of monitors
     * @returns Whether the config has changed
     */
    private static haveMonitorsChanged(oldMonitors: Display[], newMonitors: Display[]): boolean {
        // TODO: Check monitor sizes too
        return oldMonitors.length !== newMonitors.length
    }

    /**
     * Non-error catching pipeline to update the wallpaper.
     *
     * @param lock - Acquired update pipeline lock
     * @param force - Whether to force re-download the image
     * @throws {ViewNotSetError} if view not set in config when running
     * @throws {ViewConfigAccessError} if there's an issue while obtaining the
     * current view config
     * @throws {LockInvalidatedError} if lock is invalidated while updating
     * @throws {RequestCancelledError} if download request was cancelled
     * @throws {FileDoesNotExistError} if image not downloaded properly
     * @throws {MonitorConfigChangedError} if the monitor config changed while
     * running update tasks
     * @throws {Error} Unknown errors
     */
    public static async updatePipeline(lock: UpdateLock, force: boolean): Promise<void> {
        log.debug('Entering update pipeline')
        const viewId = AppConfigStore.currentViewId
        // If no view ID set, nothing to update
        if (viewId === undefined) {
            log.debug('No view set to update')
            throw new ViewNotSetError()
        }
        // If a custom view is set, the view to download is the one it's cropped from
        let customView: CustomView | undefined
        if (isCustomViewId(viewId)) {
            customView = AppConfigStore.getCustomViewById(viewId)
            if (customView === undefined) {
                log.debug('No custom view for ID:', viewId)
                throw new ViewConfigAccessError(`No custom view matching ID "${viewId}"`)
            }
        }
        const configViewId = customView?.sourceViewId ?? viewId
        // Fetch the view config
        let viewConfig: SatelliteView | undefined
        try {
            viewConfig = await SatelliteConfigStore.Instance.getViewById(configViewId)
        } catch (error) {
            log.debug('Error while fetching view config for update pipeline')
            if (error instanceof RequestError) {
                throw new ViewConfigAccessError(
                    `Error while downloading view config for ID "${configViewId}"`
                )
            }
            throw error
        }
        // Make sure we still have the lock
        if (!lock.isStillHeld()) {
            log.debug('Lost update lock after getting view config')
            throw new LockInvalidatedError()
        }
        // If no config for ID, we can't proceed
        if (viewConfig === undefined) {
            log.debug('No view config for ID:', configViewId)
            throw new ViewConfigAccessError(`No view config matching ID "${configViewId}"`)
        }
        // Determine which image we need
        log.debug('Determining which image is needed to update')
        const monitors = WallpaperManager.getMonitors()
        // Custom views always use the highest resolution image, since only part of it is shown
        const imageConfig =
            customView !== undefined
                ? getLargestImageSource(viewConfig)
                : WallpaperManager.getOptimalImageFromView(viewConfig, monitors)
        // Get the newest downloaded image for the config
        let imageToSet = await DownloadedImage.getNewestDownloadedImage(imageConfig.id)
        // Make sure we still have the lock
        if (!lock.isStillHeld()) {
            log.debug('Lost update lock after checking for newest downloaded image')
            throw new LockInvalidatedError()
        }
        const oldImageToSet = imageToSet
        // If there isn't a downloaded image, it's too old, or we are forced, download a new one
        if (
            imageToSet === undefined ||
            moment.utc().diff(imageToSet.timestamp, 'seconds') > imageConfig.updateInterval ||
            force === true
        ) {
            log.info('New image must be downloaded')
            imageToSet = await downloadImage(
                imageConfig,
                lock.generateCancelToken(),
                lock,
                percentage => {
                    if (mb.window !== undefined) {
                        // Skip if percentage is a number not divisible by 5
                        // This prevents IPC from being overwhelmed
                        if (percentage !== undefined && percentage !== -1 && percentage % 5 !== 0) {
                            return
                        }
                        ipc.callRenderer<number | undefined>(
                            mb.window,
                            `${VIEW_DOWNLOAD_PROGRESS}_${viewId}`,
                            percentage
                        )
                    }
                }
            )
            // Make sure we still have the lock
            if (!lock.isStillHeld()) {
                log.debug('Lost update lock while downloading image')
                throw new LockInvalidatedError()
            }
        }
        latestViewDownloadTimes[viewId] = imageToSet.timestamp.valueOf()
        // If a custom view is set, the wallpaper is a crop of the downloaded image
        let wallpaperPath = imageToSet.getPath()
        if (customView !== undefined) {
            wallpaperPath = (await cropImageToCustomView(imageToSet, customView)).getPath()
            // Make sure we still have the lock
            if (!lock.isStillHeld()) {
                log.debug('Lost update lock while cropping image')
                throw new LockInvalidatedError()
            }
        }
        // Cropped images always fill the screen, like the other non-full disk views
        const scaling = customView !== undefined ? ScalingOption.fill : imageConfig.defaultScaling
        // Make sure the monitor config hasn't changed
        const newMonitors = WallpaperManager.getMonitors()
        if (WallpaperManager.haveMonitorsChanged(monitors, newMonitors)) {
            log.debug('Monitors changed during update process')
            throw new MonitorConfigChangedError()
        }
        // Set the wallpaper on monitors that don't have it set yet. The index must be the
        // monitor's position among all monitors, since that is how Windows identifies it.
        monitors.forEach((monitor, i) => {
            if (wallpaperInterface.getWallpaper(monitor, i) !== wallpaperPath) {
                wallpaperInterface.setWallpaper(monitor, i, wallpaperPath, scaling)
            }
        })
        // If there was an old image and we were forced to update, delete it
        // Prevents images from piling up when many force updates are called
        if (force === true && oldImageToSet !== undefined) {
            log.debug(
                'Deleting image superseded by forced update:',
                oldImageToSet.getDownloadPath()
            )
            await oldImageToSet.delete()
            // Same goes for the image cropped from it
            if (customView !== undefined) {
                await fse.remove(getCroppedImage(oldImageToSet, customView).getPath())
            }
        }
    }

    /**
     * Update the wallpaper according to the config.
     *
     * @param initiator - Who is initiating the update
     * @param force - Whether to force a re-download of the image
     * @returns Whether the update completed successfully
     */
    public static async update(initiator: Initiator, force = false): Promise<boolean> {
        const lock = UpdateLock.acquire(initiator)
        // If we couldn't get the lock, we can't proceed
        if (lock === undefined) {
            log.info(`Update triggered by ${initiator}, lock acquisition failed`)
            return false
        }
        log.info(`Update triggered by ${initiator}, lock acquisition succeeded`)
        try {
            // Try to run the pipeline and release the lock when done
            await WallpaperManager.updatePipeline(lock, force)
            lock.release()
            // Delete old images
            await DownloadedImage.cleanupOldImages()
            return true
        } catch (error) {
            if (error instanceof RequestCancelledError) {
                log.info('Image download request cancelled')
                return false
            }
            log.error('Error while updating. Invalidating lock.', error)
            lock.invalidate()
            // If there was an error, we couldn't complete successfully
            // TODO: Log the error and let the user know if it is worth
            //  knowing
            return false
        }
    }
}
