/**
 * Starting the app when the user logs in.
 *
 * Windows tells the user about every app that is set to start on login, in the
 * corner of the screen that SpaceEye's window is in. To a new user, that covered
 * the window just as they got to see the views. So on Windows, what they choose
 * in the onboarding is saved right away, but only passed on to the system later:
 * once the window is closed and the notice that the app is still running is gone,
 * or when the app or Windows is about to stop, if that is sooner.
 */
import { app, Event } from 'electron'
import electronLog from 'electron-log'
// Only used for its types; the module itself is loaded at runtime in `configureStartOnLogin`
import * as WindowsNodeApi from 'space-eye-windows-node-api'

import { AppConfigStore } from './app_config_store'
import { isLoginItem, setLoginItem } from './windows_identity'

const log = electronLog.scope('start-on-login')

/**
 * How long quitting may be put off while Windows is told, in milliseconds.
 */
const QUIT_DELAY_LIMIT = 2000

// Whether the system is yet to be told that the user wants the app to start on login
let isHeldBack = false

/**
 * Configure whether the app should start on login.
 *
 * Except in builds from the Microsoft Store, this is done by the time the
 * function returns.
 *
 * @param shouldStart - Whether the app should start on login
 */
export async function configureStartOnLogin(shouldStart: boolean): Promise<void> {
    // Handle differently if windows store build
    if (process.windowsStore === true) {
        const taskId = 'SpaceEyeStartup'
        let StartupTask: typeof WindowsNodeApi.StartupTask
        let state
        try {
            // Loaded here rather than bundled by webpack because it is a native addon
            StartupTask = (__non_webpack_require__(
                'space-eye-windows-node-api'
            ) as typeof WindowsNodeApi).StartupTask
            state = await StartupTask.GetState(taskId)
        } catch (error) {
            log.error('Failed to get start on login MS task:', error)
            return
        }
        const { StartupTaskState } = StartupTask
        if (state !== StartupTaskState.disabledByUser) {
            if (state === StartupTaskState.disabled && shouldStart) {
                try {
                    await StartupTask.RequestEnable(taskId)
                } catch (error) {
                    log.error('Failed to enable start on login for MS build:', error)
                }
            } else if (state === StartupTaskState.enabled && !shouldStart) {
                try {
                    await StartupTask.Disable(taskId)
                } catch (error) {
                    log.error('Failed to disable start on login for MS build:', error)
                }
            }
        } else {
            log.warn('User has disabled start on login from task manager; unable to change')
        }
        return
    }
    // If not set to what it should be, update it
    if (isLoginItem() !== shouldStart) {
        setLoginItem(shouldStart)
    }
}

/**
 * Save whether the user wants the app to start on login, and tell the system,
 * now or later.
 *
 * @param shouldStart - Whether the app should start on login
 */
export function setStartOnLogin(shouldStart: boolean): void {
    AppConfigStore.startOnLogin = shouldStart
    isHeldBack = shouldStart && process.platform === 'win32' && AppConfigStore.firstRun
    if (isHeldBack) {
        log.info('Starting on login once the window has been closed')
        return
    }
    configureStartOnLogin(shouldStart)
}

/**
 * Tell the system that the user wants the app to start on login, if that was
 * held back.
 */
export async function releaseStartOnLogin(): Promise<void> {
    if (!isHeldBack) {
        return
    }
    isHeldBack = false
    log.info('Setting the app to start on login now')
    await configureStartOnLogin(true)
}

/**
 * Do the same when the app is about to quit, which must not leave it undone.
 *
 * @param event - The `before-quit` event
 */
export function releaseStartOnLoginBeforeQuit(event: Event): void {
    if (!isHeldBack) {
        return
    }
    const release = releaseStartOnLogin()
    if (process.windowsStore !== true) {
        return
    }
    // Takes a moment, so quit again after it
    event.preventDefault()
    const limit = new Promise(resolve => setTimeout(resolve, QUIT_DELAY_LIMIT))
    Promise.race([release, limit]).then(() => app.quit())
}
