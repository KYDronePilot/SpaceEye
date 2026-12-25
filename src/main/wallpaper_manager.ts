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
import Path from 'path'

import { ImageSource, SatelliteView, ScalingOption } from '../shared/config_types'
import { CustomView, getLargestImageSource, isCustomViewId } from '../shared/custom_views'
import { shouldSetWallpaper, WallpaperTargetMode } from '../shared/display_targets'
import { VIEW_DOWNLOAD_PROGRESS } from '../shared/IpcDefinitions'
import { AppConfigStore } from './app_config_store'
import { cropImageToCustomView, getCroppedImage } from './custom_view'
import { getEnabledStates, HAS_DESKTOPS } from './display_targets'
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
import { IMAGES_DIR } from './paths'
import { SatelliteConfigStore } from './satellite_config_store'
import { Initiator, UpdateLock } from './update_lock'
import { cleanUpComposedWallpapers, composeWallpaper } from './wallpaper_composer'

const log = electronLog.scope('wallpaper-manager')

let wallpaperInterface: OSWallpaperInterface
if (process.platform === 'darwin') {
    wallpaperInterface = new MacOSWallpaperInterface()
} else {
    wallpaperInterface = new WindowsWallpaperInterface()
}

export const latestViewDownloadTimes: { [key: number]: number | undefined } = {}

/**
 * An image to set as the wallpaper of a monitor.
 */
interface MonitorWallpaper {
    /**
     * Path to the image
     */
    path: string

    /**
     * How the operating system should scale the image
     */
    scaling: ScalingOption
}

/**
 * Check whether a wallpaper is one that SpaceEye set.
 *
 * Goes by where the image is, not whether it still exists: the system goes on reporting the
 * path of a wallpaper after its image has been deleted.
 *
 * @param wallpaperPath - Path to the wallpaper image
 * @returns Whether the wallpaper is one of SpaceEye's images
 */
function isOurWallpaper(wallpaperPath: string): boolean {
    return wallpaperPath !== '' && Path.resolve(Path.dirname(wallpaperPath)) === IMAGES_DIR
}

export class WallpaperManager {
    private static instance?: WallpaperManager

    /**
     * IDs of the monitors whose current desktop the user has asked for SpaceEye to be shown
     * on, which hasn't been done yet
     */
    private static requestedMonitors = new Set<number>()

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
     * Get the image to set as the wallpaper of a monitor.
     *
     * The image is composed for the monitor, so it can be set exactly as it is. If that fails,
     * the image itself is used, leaving the operating system to scale it.
     *
     * @param imagePath - Path to the image to show on the monitor
     * @param monitor - Monitor the wallpaper is for
     * @param scaling - Whether the image should fill the monitor or fit within it
     * @param fitScale - Size of an image that fits within the monitor, as a fraction of the
     * space available to it
     * @returns Image to set and how the operating system should scale it
     */
    private static async getWallpaperForMonitor(
        imagePath: string,
        monitor: Display,
        scaling: ScalingOption,
        fitScale: number
    ): Promise<MonitorWallpaper> {
        try {
            return {
                path: await composeWallpaper(imagePath, monitor, scaling, fitScale),
                // Composed wallpapers are the shape of the monitor, so filling it shows all of
                // them, and can never leave a gap for the system's fill color to show through
                scaling: ScalingOption.fill
            }
        } catch (error) {
            log.error(`Failed to compose wallpaper for monitor ${monitor.id}:`, error)
            return { path: imagePath, scaling }
        }
    }

    /**
     * Have SpaceEye shown on the desktops currently on the user's monitors, whatever wallpaper
     * they have now, the next time the wallpaper is updated.
     *
     * Only makes a difference when the user is choosing where SpaceEye is shown, and only for
     * monitors that are turned on.
     *
     * @param monitorId - ID of the only monitor to do this for, if not all of them
     */
    public static showOnCurrentDesktops(monitorId?: number): void {
        const monitorIds =
            monitorId !== undefined
                ? [monitorId]
                : screen.getAllDisplays().map(monitor => monitor.id)
        monitorIds.forEach(id => WallpaperManager.requestedMonitors.add(id))
    }

    /**
     * Forget any request for SpaceEye to be shown on the current desktops that hasn't been
     * carried out yet.
     *
     * Must be called when the user moves to another desktop, which the request wasn't for.
     */
    public static cancelDesktopRequests(): void {
        WallpaperManager.requestedMonitors.clear()
    }

    /**
     * Decide whether the wallpaper of a monitor should be set.
     *
     * @param monitor - Monitor in question
     * @param monitorIndex - Position of the monitor among all monitors
     * @param isEnabled - Whether SpaceEye is turned on for the monitor
     * @returns Whether to set the wallpaper of the monitor
     */
    private static isWallpaperTarget(
        monitor: Display,
        monitorIndex: number,
        isEnabled: boolean
    ): boolean {
        const mode = AppConfigStore.wallpaperTargetMode
        // The wallpaper on the monitor only matters if the user is choosing desktops
        const isShowingOurWallpaper =
            mode === WallpaperTargetMode.selected &&
            HAS_DESKTOPS &&
            isEnabled &&
            isOurWallpaper(wallpaperInterface.getWallpaper(monitor, monitorIndex))
        return shouldSetWallpaper({
            mode,
            isEnabled,
            hasDesktops: HAS_DESKTOPS,
            isShowingOurWallpaper,
            isRequested: WallpaperManager.requestedMonitors.has(monitor.id)
        })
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
        // Only the monitors SpaceEye is turned on for matter
        const isEnabled = getEnabledStates(monitors)
        const enabledMonitors = monitors.filter((_, i) => isEnabled[i])
        if (enabledMonitors.length === 0) {
            log.debug('Nothing to update; SpaceEye is not turned on for any monitor')
            return
        }
        // Custom views always use the highest resolution image, since only part of it is shown
        const imageConfig =
            customView !== undefined
                ? getLargestImageSource(viewConfig)
                : WallpaperManager.getOptimalImageFromView(viewConfig, enabledMonitors)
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
        // Work out which monitors to set the wallpaper on. The rest are left alone: monitors
        // that are turned off, and ones on a desktop showing a wallpaper the user chose.
        const isTarget = monitors.map((monitor, i) =>
            WallpaperManager.isWallpaperTarget(monitor, i, isEnabled[i])
        )
        log.debug('Monitors to set the wallpaper on:', isTarget)
        // Compose the wallpaper of each of those monitors. Done one at a time, since monitors
        // that match share a wallpaper.
        const fitScale = AppConfigStore.fullDiskScale
        const wallpapers: (MonitorWallpaper | undefined)[] = []
        for (let i = 0; i < monitors.length; i += 1) {
            wallpapers.push(
                isTarget[i]
                    ? // eslint-disable-next-line no-await-in-loop
                      await WallpaperManager.getWallpaperForMonitor(
                          wallpaperPath,
                          monitors[i],
                          scaling,
                          fitScale
                      )
                    : undefined
            )
        }
        // Make sure we still have the lock
        if (!lock.isStillHeld()) {
            log.debug('Lost update lock while composing wallpapers')
            throw new LockInvalidatedError()
        }
        // Set the wallpaper on monitors that don't have it set yet. The index must be the
        // monitor's position among all monitors, since that is how Windows identifies it.
        monitors.forEach((monitor, i) => {
            const wallpaper = wallpapers[i]
            if (wallpaper === undefined) {
                return
            }
            if (wallpaperInterface.getWallpaper(monitor, i) !== wallpaper.path) {
                wallpaperInterface.setWallpaper(monitor, i, wallpaper.path, wallpaper.scaling)
            }
            // The desktop on the monitor shows SpaceEye now, so no request is needed to keep
            // it up to date from here on
            WallpaperManager.requestedMonitors.delete(monitor.id)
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
            // Delete old images, then the wallpapers composed from them
            await DownloadedImage.cleanupOldImages()
            await cleanUpComposedWallpapers()
            return true
        } catch (error) {
            if (error instanceof RequestCancelledError) {
                log.info('Image download request cancelled')
                return false
            }
            // Another update took over, or this one took too long
            if (error instanceof LockInvalidatedError) {
                log.info('Update abandoned; lock no longer held')
                return false
            }
            // Nothing is wrong: on a first launch, the display can change before the default
            // view has been chosen
            if (error instanceof ViewNotSetError) {
                log.info('Not updating; no view has been chosen yet')
                lock.invalidate()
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
