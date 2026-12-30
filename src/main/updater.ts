/**
 * Keeping the app up to date, in builds that are not from an app store.
 *
 * What happens to an update depends on whether the user has automatic updates
 * turned on:
 *
 * - If they do, it is downloaded as soon as it is found, and installed out of
 *   sight once the window is closed, or when the user quits the app.
 * - If they don't, it is only offered to them, in the settings. It is
 *   downloaded and installed when they ask for it, and not before.
 *
 * On macOS, it is the system that installs an update. The app hands it over
 * once it is downloaded, which takes the system some seconds to check and
 * unpack. From then on, the system installs it as soon as the app quits, for
 * whatever reason, and that can't be taken back. All that can be done is to
 * hand over another update, which takes the place of the one before.
 */
import { autoUpdater as systemUpdater } from 'electron'
import electronLog from 'electron-log'
import { autoUpdater } from 'electron-updater'
import { once } from 'events'
import { isEqual } from 'lodash'
import { setInterval } from 'timers'

import { UpdateOffer } from '../shared/updates'
import { AppConfigStore } from './app_config_store'

const log = electronLog.scope('auto-updater')

// What macOS says when the user closes its prompt for an administrator's password, or gets the
// password wrong (errAuthorizationCanceled and errAuthorizationDenied)
const NO_PASSWORD_ERRORS = [-60006, -60005]

/**
 * A newer version of the app than this one.
 */
interface Update {
    version: string
    /**
     * How far along it is. `preparing` is only for macOS: the update is
     * downloaded, and the system is being handed it.
     */
    stage: 'available' | 'downloading' | 'preparing' | 'ready' | 'installing'
    /**
     * Progress of the download, from 0 to 100
     */
    percentage?: number
}

// The newest version there is, if it is newer than this one
let update: Update | undefined

// Whether the user has asked for the update to be installed
let isRequested = false

// Whether the update could not be installed the last time the user asked for it
let hasFailed = false

// Version that macOS asked for a password to install, and didn't get it. It asks for one if the
// user's account can't change the app, as when someone else has installed it.
let refusedVersion: string | undefined

let isWindowVisible = false

// Called when what is offered to the user changes, with what was last offered to them
let offerListener: ((offer: UpdateOffer | undefined) => void) | undefined
let lastOffer: UpdateOffer | undefined

autoUpdater.logger = log

// Downloading is started here instead, for users who want it
autoUpdater.autoDownload = false

// Install an update that is waiting for the window to be closed if the app is quit before that.
// See `applyAutoUpdateSetting` for when the setting changes.
autoUpdater.autoInstallOnAppQuit = AppConfigStore.autoUpdate

/**
 * Get the update to offer to the user in the settings.
 *
 * @returns Update, if there is one and it isn't installed automatically
 */
export function getUpdateOffer(): UpdateOffer | undefined {
    if (update === undefined || AppConfigStore.autoUpdate) {
        return undefined
    }
    const { version, stage, percentage } = update
    if (!isRequested) {
        return { version, state: hasFailed ? 'failed' : 'available' }
    }
    return stage === 'downloading'
        ? { version, state: 'downloading', percentage }
        : { version, state: 'installing' }
}

/**
 * Set what to do when the update to offer to the user changes.
 *
 * @param listener - Called with the update to offer, if there still is one
 */
export function onUpdateOfferChange(listener: (offer: UpdateOffer | undefined) => void): void {
    offerListener = listener
}

/**
 * Let it be known if the update to offer to the user has changed.
 */
function alertOfferChange(): void {
    const offer = getUpdateOffer()
    if (isEqual(offer, lastOffer)) {
        return
    }
    lastOffer = offer
    if (offerListener !== undefined) {
        offerListener(offer)
    }
}

/**
 * Change what is known about the update.
 *
 * @param newUpdate - The update, if there is one
 */
function setUpdate(newUpdate: Update | undefined): void {
    update = newUpdate
    alertOfferChange()
}

/**
 * Check whether an update is to be installed, now or later.
 *
 * @returns Whether the user has asked for it, or has automatic updates turned on
 */
function isUpdateWanted(): boolean {
    return isRequested || AppConfigStore.autoUpdate
}

/**
 * Take note of the update not having worked out, if the user is waiting for it.
 */
function giveUpOnRequest(): void {
    hasFailed = isRequested
    isRequested = false
}

/**
 * Install the update if it is downloaded, and this is the time for it: right
 * away if the user has asked for it, and otherwise once the window is closed,
 * if the user has automatic updates turned on. This restarts the app.
 */
function tryInstalling(): void {
    if (update === undefined || update.stage !== 'ready') {
        return
    }
    if (!isRequested && (isWindowVisible || !AppConfigStore.autoUpdate)) {
        log.info(
            'Not installing the update now. Is window visible:',
            isWindowVisible,
            'Is auto update enabled:',
            AppConfigStore.autoUpdate
        )
        return
    }
    // The installer for Windows shows its progress unless it is told not to. That is only of use
    // to a user who is looking at the window, which goes away. macOS shows nothing either way.
    const isSilent = !isWindowVisible
    log.info('Installing update:', update.version, 'Is silent:', isSilent)
    setUpdate({ ...update, stage: 'installing' })
    // Not right away: this can be called while the menubar is in the middle of hiding the window,
    // or while the window waits for an answer. On macOS, installing closes the window before it
    // returns, which would leave the menubar hiding a window that is gone, and the user with an
    // error message.
    //
    // A silent installer only starts the app again if told to, which is what the last value does.
    setImmediate(() => autoUpdater.quitAndInstall(isSilent, true))
}

/**
 * Download the update, unless that was done before, and get it to where it only
 * has to be installed. On macOS, that is when the system has it.
 *
 * @returns Whether it got there. On macOS, the system isn't handed an update
 * that the user no longer wants by the time it is downloaded.
 */
async function fetchUpdate(): Promise<boolean> {
    if (process.platform !== 'darwin') {
        await autoUpdater.downloadUpdate()
        return true
    }
    // The updater is done once it has passed the update on, which is before the system is done with
    // it. Installing it then would install the update that the system had before, if any.
    const listening = new AbortController()
    const handover = once(systemUpdater, 'update-downloaded', { signal: listening.signal })
    // Ends in an error if it is no longer waited for, which is of no interest
    handover.catch(() => undefined)
    try {
        await autoUpdater.downloadUpdate()
        if (update === undefined || update.stage !== 'preparing') {
            return false
        }
        await handover
        return true
    } finally {
        listening.abort()
    }
}

/**
 * Download the update, then install it if this is the time for it.
 *
 * @param version - Version of the update
 */
async function download(version: string): Promise<void> {
    setUpdate({ version, stage: 'downloading' })
    let isReady
    try {
        isReady = await fetchUpdate()
    } catch (error) {
        log.warn('Failed to download update, or to hand it to the system:', version)
        if (NO_PASSWORD_ERRORS.includes((error as { code?: number }).code ?? 0)) {
            refusedVersion = version
        }
        giveUpOnRequest()
        // Tried again when the user asks for it, or at the next check for updates
        setUpdate({ version, stage: 'available' })
        return
    }
    if (isReady) {
        setUpdate({ version, stage: 'ready' })
        tryInstalling()
        return
    }
    // The file is kept, and not downloaded again
    setUpdate({ version, stage: 'available' })
    if (isUpdateWanted()) {
        // The user has come back on it at the very last moment
        await download(version)
    }
}

/**
 * Download and install the update that was offered to the user, now that they
 * have asked for it.
 */
export async function installUpdate(): Promise<void> {
    if (update === undefined || isRequested) {
        log.warn('Unable to install an update; there is none, or it was already asked for')
        return
    }
    log.info('User asked for update:', update.version)
    isRequested = true
    hasFailed = false
    if (update.stage === 'available') {
        await download(update.version)
        return
    }
    // It is being downloaded, or was already, from before automatic updates were turned off
    alertOfferChange()
    tryInstalling()
}

/**
 * Go by the setting for automatic updates, after it was changed.
 *
 * On macOS, an update that the system was handed before the setting was turned
 * off is still installed when the app quits.
 */
export async function applyAutoUpdateSetting(): Promise<void> {
    autoUpdater.autoInstallOnAppQuit = AppConfigStore.autoUpdate
    alertOfferChange()
    if (AppConfigStore.autoUpdate && update !== undefined && update.stage === 'available') {
        await download(update.version)
    }
}

/**
 * Set whether the app window is visible, installing an update that was waiting
 * for it to be closed.
 *
 * @param visible - Whether the window is visible or not
 */
export function setWindowVisibility(visible: boolean): void {
    isWindowVisible = visible
    if (!visible) {
        tryInstalling()
    }
}

// Every check for updates ends up here for as long as the update isn't installed
autoUpdater.on('update-available', ({ version }) => {
    if (update !== undefined) {
        // A version that is newer still is left for the next check
        if (['downloading', 'preparing', 'installing'].includes(update.stage)) {
            return
        }
        if (update.version === version && update.stage === 'ready') {
            tryInstalling()
            return
        }
        if (update.version !== version) {
            hasFailed = false
        }
    }
    // Once is enough to be asked for a password out of nowhere. It is asked for again when the app
    // is next started, or if the user does something about the update.
    if (AppConfigStore.autoUpdate && version !== refusedVersion) {
        download(version)
    } else {
        setUpdate({ version, stage: 'available' })
    }
})

// The release was taken back before the user asked for it
autoUpdater.on('update-not-available', () => {
    if (update !== undefined && update.stage === 'available') {
        hasFailed = false
        setUpdate(undefined)
    }
})

if (process.platform === 'darwin') {
    autoUpdater.on('update-downloaded', () => {
        // The updater goes by this right after this event, to either hand the update to the system
        // or leave it at having downloaded it
        autoUpdater.autoInstallOnAppQuit = isUpdateWanted()
        if (update !== undefined && autoUpdater.autoInstallOnAppQuit) {
            setUpdate({ version: update.version, stage: 'preparing' })
        }
    })
}

autoUpdater.on('download-progress', ({ percent }) => {
    if (update !== undefined && update.stage === 'downloading') {
        setUpdate({ ...update, percentage: Math.floor(percent) })
    }
})

// Failed checks and downloads end up here as well, which are not of interest
autoUpdater.on('error', () => {
    if (update !== undefined && update.stage === 'installing') {
        giveUpOnRequest()
        setUpdate({ ...update, stage: 'ready' })
    }
})

/**
 * Start an interval timer to check for updates every 10 minutes.
 */
export function startUpdateChecking(): void {
    // No auto-updating when running in dev mode
    if (process.env.NODE_ENV !== 'production') {
        return
    }
    // No auto-updating when running in MAS or Windows Store builds
    if (process.mas === true || process.windowsStore === true) {
        return
    }
    autoUpdater.checkForUpdates()

    log.info('Starting update checker interval')
    setInterval(() => {
        autoUpdater.checkForUpdates()
    }, 600000)
}
