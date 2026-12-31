/**
 * Telling a new user where SpaceEye has gone, the first time its window closes
 * after the onboarding.
 *
 * The window goes away as soon as anything else is clicked, and nothing about
 * that says that the app is still there or how to get back to it. On Windows
 * it is hard to find out, as a new icon is not in the taskbar but tucked away
 * behind the ^ arrow, and only the user can move it out of there. So a
 * notification says where the icon is, once. Clicking it opens the window.
 *
 * On macOS, the icon is always in the menu bar, and the onboarding points at
 * it.
 */
import electronLog from 'electron-log'

import { t } from '../shared/localization'
import { AppConfigStore } from './app_config_store'

const log = electronLog.scope('still-running-notice')

/**
 * How long to wait for the notice to go away, in milliseconds. It takes about
 * six seconds, but Windows may not show it at all, as in "Do not disturb".
 */
const NOTICE_TIME_LIMIT = 30000

// Settled once the notice is gone, or if there is none
let notice: Promise<void> = Promise.resolve()

/**
 * Have the notice shown the next time the window closes.
 *
 * To be called when a new user finishes the onboarding. It is saved, as the
 * user may quit the app without having closed the window.
 */
export function requestStillRunningNotice(): void {
    if (process.platform === 'win32') {
        AppConfigStore.isStillRunningNoticeDue = true
    }
}

/**
 * Show the notice, if the user is yet to see it.
 *
 * Must be called when the window has closed.
 *
 * @param iconPath - Path to the icon that is in the taskbar, which the notice shows a picture of
 * @returns Promise for when no notice is on the screen
 */
export function showStillRunningNotice(iconPath: string): Promise<void> {
    if (process.platform !== 'win32' || !AppConfigStore.isStillRunningNoticeDue) {
        return notice
    }
    log.info('Telling the user where to find the app')
    AppConfigStore.isStillRunningNoticeDue = false
    notice = new Promise(resolve => {
        mb.tray.once('balloon-click', () => {
            log.info('Opening the window from the notice')
            mb.showWindow()
                .catch(error => log.error('Failed to open the window:', error))
                .then(resolve)
        })
        mb.tray.once('balloon-closed', () => resolve())
        setTimeout(resolve, NOTICE_TIME_LIMIT)
    })
    mb.tray.displayBalloon({
        title: t('SpaceEye is still running'),
        content: t('To open it, click its icon in the taskbar. It may be behind the ^ arrow.'),
        // Not the app's own icon, which looks different
        icon: iconPath,
        noSound: true
    })
    return notice
}
