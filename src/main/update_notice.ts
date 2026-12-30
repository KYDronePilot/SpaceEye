/**
 * Telling the user that SpaceEye has been updated.
 *
 * Updates that install themselves do so without the user seeing any of it. So
 * the first time the user opens the window of a new version, a notice in the
 * window says that they have it. It is there until the user closes the notice
 * or the window, and is not shown again.
 *
 * Builds from an app store have no notice: the store does the updating, and
 * has its own ways of telling the user about it.
 */
import electronLog from 'electron-log'

import { AppConfigStore } from './app_config_store'

const log = electronLog.scope('update-notice')

// Whether the notice is in the window now. It has been seen by then, which is saved right away.
let isShowing = false

/**
 * Take note of the version that a new user starts out with, which is not an
 * update to them.
 *
 * Must be called when the app starts.
 */
export function recordFirstVersion(): void {
    if (AppConfigStore.firstRun) {
        AppConfigStore.lastSeenVersion = APP_VERSION
    }
}

/**
 * Check whether the user is yet to be told about the version they have, or is
 * being told now.
 *
 * @returns Whether the notice belongs in the window
 */
export function isUpdateNoticeDue(): boolean {
    if (process.mas === true || process.windowsStore === true || AppConfigStore.firstRun) {
        return false
    }
    return isShowing || AppConfigStore.lastSeenVersion !== APP_VERSION
}

/**
 * Get the version that the notice in the window should be about. The user
 * counts as having been told about it from then on.
 *
 * @returns Version the app has been updated to, if the notice should be shown
 */
export function getUpdateNotice(): string | undefined {
    // The page is loaded before the window is first opened, when nobody can see the notice yet
    if (mb.window?.isVisible() !== true || !isUpdateNoticeDue()) {
        return undefined
    }
    if (!isShowing) {
        log.info('Telling the user about the update to version:', APP_VERSION)
        isShowing = true
        AppConfigStore.lastSeenVersion = APP_VERSION
    }
    return APP_VERSION
}

/**
 * Stop showing the notice, as the user has closed it or the window.
 */
export function dismissUpdateNotice(): void {
    isShowing = false
}
