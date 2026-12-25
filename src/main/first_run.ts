/**
 * Everything that is special about the first time SpaceEye is run.
 *
 * SpaceEye normally lives in the menu bar/notification area: it has no Dock
 * icon, and its window is a small popup that goes away as soon as anything else
 * is clicked. To someone who has only just installed it, that can look as if
 * nothing happened at all. So until the user has gone through the onboarding:
 *
 * - A view is chosen for them, so their desktop changes right away.
 * - The window acts like a normal one. It opens in the middle of the screen,
 *   stays open when something else is clicked, and (on macOS) has a Dock icon.
 */
import { app, screen } from 'electron'
import electronLog from 'electron-log'

import { chooseDefaultView, getStandardUtcOffsetMinutes } from '../shared/default_view'
import { AppConfigStore } from './app_config_store'
import { SatelliteConfigStore } from './satellite_config_store'

const log = electronLog.scope('first-run')

/**
 * Whether this is the first time the app has been run (or the onboarding was
 * never finished), as of when the app started.
 */
export const IS_FIRST_RUN = AppConfigStore.firstRun

// Whether the window is being kept open, rather than hidden when it loses focus
let isWindowKeptOpen = false

// A default view being chosen, if one is at the moment
let defaultViewRequest: Promise<void> | undefined

/**
 * Choose a view for the user based on their time zone and save it as the
 * current view.
 */
async function chooseAndSaveDefaultView(): Promise<void> {
    let config
    try {
        config = await SatelliteConfigStore.Instance.getConfig()
    } catch (error) {
        log.info('Unable to choose a default view; satellite config not available')
        return
    }
    // The user may have picked a view themselves in the meantime
    if (AppConfigStore.currentViewId !== undefined) {
        return
    }
    const view = chooseDefaultView(config, getStandardUtcOffsetMinutes())
    if (view === undefined) {
        log.info('No suitable default view in the satellite config')
        return
    }
    log.info('Setting default view:', view.id)
    AppConfigStore.currentViewId = view.id
}

/**
 * Make sure a new user has a view set, choosing one for them if they haven't
 * picked one yet.
 *
 * Does nothing once the onboarding is finished, or if the satellite config
 * can't be downloaded (in which case it can simply be called again later).
 */
export async function ensureDefaultView(): Promise<void> {
    if (!AppConfigStore.firstRun || AppConfigStore.currentViewId !== undefined) {
        return
    }
    if (defaultViewRequest === undefined) {
        defaultViewRequest = chooseAndSaveDefaultView().finally(() => {
            defaultViewRequest = undefined
        })
    }
    await defaultViewRequest
}

/**
 * Keep the window open until the onboarding is finished, if this is the first
 * run.
 *
 * Must be called once, right after the menubar is created.
 */
export function keepWindowOpenDuringFirstRun(): void {
    if (!IS_FIRST_RUN) {
        return
    }
    isWindowKeptOpen = true
    // The menubar hides the window whenever it loses focus or the tray icon is clicked
    const hideWindow = mb.hideWindow.bind(mb)
    mb.hideWindow = () => {
        if (!isWindowKeptOpen) {
            hideWindow()
        }
    }
}

/**
 * Bring the window to the front.
 */
function focusWindow(): void {
    if (mb.window === undefined) {
        return
    }
    mb.window.show()
    mb.window.focus()
    if (process.platform === 'darwin') {
        app.focus({ steal: true })
    }
}

/**
 * Show the window as a normal app window, for the first run.
 *
 * Must be called once the menubar is ready.
 */
export async function showFirstRunWindow(): Promise<void> {
    // Open in the middle of the main display, instead of next to the tray icon
    const windowOptions = mb.getOption('browserWindow')
    const { workArea } = screen.getPrimaryDisplay()
    windowOptions.x = Math.round(workArea.x + (workArea.width - (windowOptions.width ?? 0)) / 2)
    windowOptions.y = Math.round(workArea.y + (workArea.height - (windowOptions.height ?? 0)) / 2)
    // With the window kept open, clicking the tray icon should bring it to the front
    mb.tray.on('click', () => {
        if (isWindowKeptOpen) {
            focusWindow()
        }
    })
    if (app.dock !== undefined) {
        await app.dock.show()
    }
    await mb.showWindow()
    focusWindow()
}

/**
 * Go back to living in the menu bar/notification area, now the onboarding is
 * finished.
 */
export function finishFirstRun(): void {
    if (!isWindowKeptOpen) {
        return
    }
    log.info('Onboarding finished')
    isWindowKeptOpen = false
    // From now on, the window opens next to the tray icon
    const windowOptions = mb.getOption('browserWindow')
    delete windowOptions.x
    delete windowOptions.y
    // The window stays where it is until the user clicks away from it. Removing the Dock icon
    // any earlier would take the focus away from the window, hiding it.
    mb.once('after-hide', () => {
        if (app.dock !== undefined) {
            app.dock.hide()
        }
    })
}
