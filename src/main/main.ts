import Axios, { AxiosError } from 'axios'
import { spawn } from 'child_process'
import { app, powerMonitor, Rectangle, screen, systemPreferences } from 'electron'
import { ipcMain as ipc } from 'electron-better-ipc'
import electronLog from 'electron-log'
import { menubar } from 'menubar'
import moment from 'moment'
import * as path from 'path'
// Only used for its types; the module itself is loaded at runtime in `configureStartOnLogin`
import * as WindowsNodeApi from 'space-eye-windows-node-api'
import * as url from 'url'

import { DownloadedThumbnailIpc, DownloadThumbnailIpcRequest, toBoolean } from '../shared'
import { RootSatelliteConfig } from '../shared/config_types'
import {
    CreateCustomViewIpcRequest,
    CustomView,
    isFullDiskView,
    sanitizeCropRegion,
    UpdateCustomViewIpcRequest
} from '../shared/custom_views'
import {
    DisplayTargetSettings,
    sanitizeTargetMode,
    SetDisplayEnabledIpcRequest,
    WallpaperTargetMode
} from '../shared/display_targets'
import { FeedbackPrompt } from '../shared/feedback'
import {
    CREATE_CUSTOM_VIEW_CHANNEL,
    DELETE_CUSTOM_VIEW_CHANNEL,
    DISMISS_REVIEW_PROMPT,
    DISMISS_STAR_PROMPT,
    DISMISS_UPDATE_NOTICE,
    DOWNLOAD_THUMBNAIL_CHANNEL,
    GET_AUTO_UPDATE,
    GET_CURRENT_VIEW_CHANNEL,
    GET_CUSTOM_VIEWS_CHANNEL,
    GET_DISPLAY_TARGETS,
    GET_FEEDBACK_PROMPT,
    GET_FIRST_RUN,
    GET_FULL_DISK_SCALE,
    GET_SATELLITE_CONFIG_CHANNEL,
    GET_START_ON_LOGIN,
    GET_THEME,
    GET_UPDATE_NOTICE,
    GET_UPDATE_OFFER,
    GET_VIEW_DOWNLOAD_TIME,
    INSTALL_UPDATE,
    OPEN_WINDOWS_ICON_SETTINGS,
    QUIT_APPLICATION_CHANNEL,
    RATE_IN_STORE,
    RELOAD_VIEW,
    SET_AUTO_UPDATE,
    SET_DISPLAY_ENABLED,
    SET_FIRST_RUN,
    SET_FULL_DISK_SCALE,
    SET_START_ON_LOGIN,
    SET_THEME,
    SET_WALLPAPER_CHANNEL,
    SET_WALLPAPER_TARGET_MODE,
    SHOW_ON_CURRENT_DESKTOPS,
    STAR_ON_GITHUB,
    UPDATE_CUSTOM_VIEW_CHANNEL,
    UPDATE_OFFER_ALERT_CHANNEL,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../shared/IpcDefinitions'
import { toLanguageArgument } from '../shared/localization'
import { ThemeChoice } from '../shared/theme'
import { UpdateOffer } from '../shared/updates'
import { isInTaskbar } from '../shared/window_shell'
import { AppConfigStore } from './app_config_store'
import { BUILD_TYPE } from './consts'
import { cropThumbnail } from './custom_view'
import {
    getDisplayTargetSettings,
    setDisplayEnabled,
    setWallpaperTargetMode
} from './display_targets'
import { resolveDnsBeforeRequests } from './dns_handler'
import {
    dismissReviewPrompt,
    dismissStarPrompt,
    getFeedbackPrompt,
    handleWindowShown,
    rateInStore,
    starOnGitHub
} from './feedback'
import {
    ensureDefaultView,
    finishFirstRun,
    IS_FIRST_RUN,
    keepWindowOpenDuringFirstRun,
    showFirstRunWindow
} from './first_run'
import { LANGUAGE } from './language'
import { SatelliteConfigStore } from './satellite_config_store'
import { showStillRunningNotice } from './still_running_notice'
import { Initiator } from './update_lock'
import {
    dismissUpdateNotice,
    getUpdateNotice,
    isUpdateNoticeDue,
    recordFirstVersion
} from './update_notice'
import {
    applyAutoUpdateSetting,
    getUpdateOffer,
    installUpdate,
    onUpdateOfferChange,
    setWindowVisibility,
    startUpdateChecking
} from './updater'
import { formatAxiosError } from './utils'
import { latestViewDownloadTimes, WallpaperManager } from './wallpaper_manager'
import {
    applyTheme,
    fitWindowToScreen,
    followSystemBackground,
    getWindowPositionByTaskbar,
    getWindowShellOptions
} from './window_shell'
import { isLoginItem, setAppId, setLoginItem } from './windows_identity'

const HEARTBEAT_INTERVAL = 60000

// How long to wait after the full disk size setting changes before redrawing the wallpaper
const FULL_DISK_SCALE_UPDATE_DELAY = 300
let heartbeatHandle: NodeJS.Timeout

// let win: BrowserWindow | null

const log = electronLog.scope('main')

// Notifications are from the app by its name
setAppId()

// Lets renderer processes send their logs to the main process
electronLog.initialize()

// The main process runs in Node.js, so requests go through its HTTP stack
Axios.defaults.adapter = 'http'

Axios.defaults.headers['User-Agent'] = `SpaceEye/${APP_VERSION} (${BUILD_TYPE})`

// The app is light or dark as the system is, unless the user chose one of the two
applyTheme(AppConfigStore.theme)

// Send HEAD requests to each DNS IP, using the IP first to respond
resolveDnsBeforeRequests()

startUpdateChecking()

recordFirstVersion()

/**
 * Heartbeat function which runs every `HEARTBEAT_INTERVAL` seconds to perform
 * any necessary tasks.
 */
async function heartbeat() {
    log.debug('Heartbeat triggered')
    if (powerMonitor.getSystemIdleState(100) === 'locked') {
        log.debug('Not updating from heartbeat because screen locked')
        return
    }
    // A new user may not have a view yet, if one couldn't be chosen for them at startup
    await ensureDefaultView()
    await WallpaperManager.update(Initiator.heartbeatFunction)
}

const index = url.format({
    pathname: path.join(__dirname, 'index.html'),
    protocol: 'file:',
    slashes: true
})

// Where the menubar puts the window. On Windows, the window is given a place of its own each
// time it is shown, which depends on where the taskbar is.
const windowPosition = process.platform === 'darwin' ? 'trayRight' : 'trayBottomRight'

const ICONS_DIR = path.join(__dirname, 'icons')
const MAC_TOOLBAR_ICON_PATH = path.join(ICONS_DIR, 'MacToolbarTemplate.png')
const WINDOWS_TOOLBAR_ICON_PATH = path.join(ICONS_DIR, 'windows_toolbar.ico')
const WINDOWS_TOOLBAR_LIGHT_ICON_PATH = path.join(ICONS_DIR, 'windows_toolbar_light.ico')

// Use ICO file for Windows
let toolbarIconPath =
    process.platform === 'win32' ? WINDOWS_TOOLBAR_ICON_PATH : MAC_TOOLBAR_ICON_PATH

/**
 * Set the toolbar icon to the path if not already set.
 *
 * @param newIconPath - Path to the new icon
 */
function setToolbarIcon(newIconPath: string) {
    if (toolbarIconPath !== newIconPath) {
        log.info('Updating toolbar icon path to:', newIconPath)
        toolbarIconPath = newIconPath
        mb.tray.setImage(toolbarIconPath)
    }
}

/**
 * If on Window, check the taskbar theme and update the taskbar icon accordingly.
 */
function updateToolbarIcon() {
    if (process.platform !== 'win32') {
        return
    }
    // Get the registry value for whether the taskbar is set to light theme
    const command = spawn('reg.exe', [
        'query',
        'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize',
        '/v',
        'SystemUsesLightTheme'
    ])
    let stdout = ''
    command.stdout.setEncoding('utf8')
    command.stderr.setEncoding('utf8')

    // Some debugging
    command.stderr.on('data', data => {
        log.warn('Windows taskbar update stderr:', data)
    })
    command.on('exit', code => {
        log.debug('Windows taskbar update cmd exited with:', code)
    })
    // Accumulate stdout text
    command.stdout.on('data', data => {
        stdout += data
    })
    command.stdout.on('close', () => {
        // Regex the key's value
        const res = stdout.match(new RegExp('SystemUsesLightTheme\\s+REG_DWORD\\s+([^\\s]+)'))
        // Determine the icon path that should be used
        let newPath = WINDOWS_TOOLBAR_ICON_PATH
        if (res && res.length >= 2 && res[1] === '0x1') {
            newPath = WINDOWS_TOOLBAR_LIGHT_ICON_PATH
        }
        setToolbarIcon(newPath)
    })
}

global.mb = menubar({
    index,
    icon: toolbarIconPath,
    browserWindow: {
        // Size of the window, and the material the system draws behind it
        ...getWindowShellOptions(),
        darkTheme: true,
        frame: false,
        webPreferences: {
            nodeIntegration: true,
            // The renderer uses Node and Electron APIs directly
            contextIsolation: false,
            // The window is in the language of the app from the moment it is drawn
            additionalArguments: [toLanguageArgument(LANGUAGE)]
        },
        resizable: false,
        movable: false
    },
    windowPosition,
    preloadWindow: true,
    // The app only has a Dock icon until a new user has gone through the onboarding
    showDockIcon: IS_FIRST_RUN
})

keepWindowOpenDuringFirstRun()

// Where in the taskbar the tray icon was last seen on Windows, or the arrow it is tucked behind
let taskbarIconBounds: Rectangle | undefined

/**
 * Get the place in the menu bar/taskbar that the window opens by: the one the
 * tray icon has there.
 *
 * On Windows, the icon is not always in the taskbar. One that is tucked away
 * behind the ^ arrow is in the list that opens from the arrow for as long as
 * that list is open, and the list closes as the window opens. Going by that
 * place would leave the window next to nothing at all, and not where it opens
 * at any other time, when Windows gives the place of the arrow for such an
 * icon. So the place the icon last had in the taskbar is used then.
 *
 * @returns Bounds of the tray icon, or of what stands in for it in the taskbar
 */
function getTrayAnchor(): Rectangle {
    const bounds = mb.tray.getBounds()
    if (process.platform !== 'win32') {
        return bounds
    }
    const isInTaskbarNow = (iconBounds: Rectangle) => {
        const display = screen.getDisplayMatching(iconBounds)
        return isInTaskbar(iconBounds, display.bounds, display.workArea)
    }
    if (isInTaskbarNow(bounds)) {
        taskbarIconBounds = bounds
        return bounds
    }
    // The place it last had there is no good if the screens have changed since
    if (taskbarIconBounds !== undefined && isInTaskbarNow(taskbarIconBounds)) {
        return taskbarIconBounds
    }
    return bounds
}

// No multi-instance checking on MAS builds (causes app to close immediately)
if (!process.mas) {
    // Only let one instance be opened
    if (!app.requestSingleInstanceLock()) {
        app.quit()
    } else {
        // If another instance is opened (and then closed), focus on this one
        app.on('second-instance', () => {
            mb.showWindow()
            if (mb.window) {
                mb.window.focus()
            }
        })
    }
}

/**
 * Alert the renderer that the window visibility has changed.
 *
 * @param visible Whether the window became visible or not visible
 */
function visibilityChangeAlert(visible: boolean) {
    ipc.callRenderer<boolean>(mb.window!, VISIBILITY_CHANGE_ALERT_CHANNEL, visible)
}

mb.on('after-create-window', () => {
    followSystemBackground(mb.window!)
    log.info('App window created')
    log.info('Production mode:', process.env.NODE_ENV === 'production')

    if (process.platform === 'darwin') {
        mb.window!.setWindowButtonVisibility(false)
    }

    if (process.env.NODE_ENV !== 'production') {
        process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = '1' // eslint-disable-line require-atomic-updates
        mb.window!.loadURL(`http://localhost:2003`)
    }

    if (process.env.NODE_ENV !== 'production') {
        // Open DevTools, see https://github.com/electron/electron/issues/12438 for why we wait for dom-ready
        mb.window!.webContents.once('dom-ready', () => {
            mb.window!.webContents.openDevTools({ mode: 'detach' })
        })
    }

    mb.on('hide', () => {
        visibilityChangeAlert(false)
        dismissUpdateNotice()
        setWindowVisibility(false)
        updateToolbarIcon()
        // Other icons come and go, so take note of where the icon is in the taskbar now
        getTrayAnchor()
    })

    mb.on('after-hide', () => showStillRunningNotice(toolbarIconPath))

    mb.on('show', () => {
        const trayBounds = getTrayAnchor()
        // Done before the window is positioned, which depends on its size
        fitWindowToScreen(mb.window!, trayBounds)
        // Counted before the renderer is told, so that it finds out about a prompt that is now due
        handleWindowShown()
        visibilityChangeAlert(true)
        setWindowVisibility(true)
        updateToolbarIcon()

        // On Windows, the window goes against the taskbar, whichever side of the screen that is
        // along. The menubar puts the window where its options say, if they do.
        if (process.platform === 'win32') {
            mb.setOption('browserWindow', {
                ...mb.getOption('browserWindow'),
                ...getWindowPositionByTaskbar(mb.window!, trayBounds)
            })
        }
    })

    mb.on('after-show', () => {
        // Being moved to its place has made the window a little larger than the size its place
        // was worked out for, which would leave it sticking out over the taskbar
        if (process.platform === 'win32') {
            fitWindowToScreen(mb.window!, getTrayAnchor())
        }
    })
})

// mb.on('ready', () => {})

mb.on('ready', () => {
    log.info('Menubar ready')
    // createWindow()
    heartbeatHandle = setInterval(heartbeat, HEARTBEAT_INTERVAL)

    // Check if toolbar icon should be updated (Windows only)
    updateToolbarIcon()

    // Take note of where the icon is in the taskbar, in case it is first clicked somewhere else,
    // and again when the taskbar may have been moved
    getTrayAnchor()
    screen.on('display-metrics-changed', getTrayAnchor)

    // Display config change triggers update
    screen.on('display-added', async () => {
        log.debug('Display added')
        await WallpaperManager.update(Initiator.displayChangeWatcher)
    })

    screen.on('display-removed', async () => {
        log.debug('Display removed')
        await WallpaperManager.update(Initiator.displayChangeWatcher)
    })

    screen.on('display-metrics-changed', async () => {
        log.debug('Display metrics changed')
        await WallpaperManager.update(Initiator.displayChangeWatcher)
    })

    // Update when machine is unlocked/resumed
    // TODO: Need a new initiator
    if (process.platform === 'darwin' || process.platform === 'win32') {
        powerMonitor.on('unlock-screen', async () => {
            log.debug('Screen unlocked')
            await WallpaperManager.update(Initiator.displayChangeWatcher)
        })
    }

    if (process.platform === 'linux' || process.platform === 'win32') {
        powerMonitor.on('resume', async () => {
            log.debug('System resumed')
            await WallpaperManager.update(Initiator.displayChangeWatcher)
        })
    }

    // If first run, show user the window. It stays a first run until they finish the onboarding.
    if (IS_FIRST_RUN) {
        showFirstRunWindow().catch(error => log.error('Failed to show first run window:', error))
    }

    // Run an update on start, first choosing a view for a new user so their desktop changes
    // right away
    ensureDefaultView().then(() => WallpaperManager.update(Initiator.user))
})

/**
 * Configure whether the app should start on login.
 *
 * @param shouldStart - Whether the app should start on login
 */
async function configureStartOnLogin(shouldStart: boolean) {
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

// Default to not start on login
if (AppConfigStore.startOnLogin === undefined) {
    AppConfigStore.startOnLogin = false
}

// Ensure configured on startup
configureStartOnLogin(AppConfigStore.startOnLogin)

app.on('will-quit', () => {
    log.info('Application will quit')
    clearInterval(heartbeatHandle)
})

app.on('window-all-closed', () => {
    log.info('All windows have been closed')
    if (process.platform !== 'darwin') {
        app.quit()
    }
})

ipc.answerRenderer(QUIT_APPLICATION_CHANNEL, () => {
    log.info('Quit request received')
    app.quit()
})

ipc.answerRenderer<void, RootSatelliteConfig | undefined>(
    GET_SATELLITE_CONFIG_CHANNEL,
    async () => {
        log.info('Get satellite config request received')
        const configStore = SatelliteConfigStore.Instance
        try {
            return await configStore.getConfig()
        } catch (error) {
            log.error('Failed to get new satellite config:', error)
            return undefined
        }
    }
)

ipc.answerRenderer<number, void>(SET_WALLPAPER_CHANNEL, async viewId => {
    log.info('Wallpaper set request received for view:', viewId)
    AppConfigStore.currentViewId = viewId
    // The view is shown on the desktop the user picked it from, even one SpaceEye wasn't on
    WallpaperManager.showOnCurrentDesktops()
    await WallpaperManager.update(Initiator.user)
})

ipc.answerRenderer<number, void>(RELOAD_VIEW, async viewId => {
    log.info('Reload request received for view:', viewId)
    await WallpaperManager.update(Initiator.user, true)
})

ipc.answerRenderer<void, number | undefined>(GET_CURRENT_VIEW_CHANNEL, async () => {
    log.info('Current view request received')
    // For a new user, this is the view chosen for them
    await ensureDefaultView()
    return AppConfigStore.currentViewId
})

ipc.answerRenderer<void, CustomView[]>(GET_CUSTOM_VIEWS_CHANNEL, () => {
    log.info('Custom views request received')
    return AppConfigStore.customViews
})

/**
 * Check whether a custom view can be cropped from a view. Only full disk views
 * can be cropped.
 *
 * @param sourceViewId - ID of the view to crop
 * @returns Whether the view is a full disk view in the satellite config
 */
async function isCustomViewSource(sourceViewId: number): Promise<boolean> {
    try {
        const sourceView = await SatelliteConfigStore.Instance.getViewById(sourceViewId)
        return sourceView !== undefined && isFullDiskView(sourceView)
    } catch (error) {
        log.error('Failed to get satellite config to check the source of a custom view:', error)
        return false
    }
}

ipc.answerRenderer<CreateCustomViewIpcRequest, CustomView | undefined>(
    CREATE_CUSTOM_VIEW_CHANNEL,
    async request => {
        log.info('Create custom view request received for view:', request.sourceViewId)
        if (!(await isCustomViewSource(request.sourceViewId))) {
            log.error('Unable to create custom view; not a full disk view:', request.sourceViewId)
            return undefined
        }
        const customView = AppConfigStore.addCustomView(
            request.sourceViewId,
            sanitizeCropRegion(request.crop)
        )
        // Select the new view and start updating the wallpaper to it (without waiting for it to
        // finish, so the new view can be shown right away)
        AppConfigStore.currentViewId = customView.id
        WallpaperManager.showOnCurrentDesktops()
        WallpaperManager.update(Initiator.user)
        return customView
    }
)

ipc.answerRenderer<UpdateCustomViewIpcRequest, CustomView | undefined>(
    UPDATE_CUSTOM_VIEW_CHANNEL,
    async request => {
        log.info('Update custom view request received for view:', request.viewId)
        if (!(await isCustomViewSource(request.sourceViewId))) {
            log.error('Unable to change custom view; not a full disk view:', request.sourceViewId)
            return undefined
        }
        const isCurrentView = AppConfigStore.currentViewId === request.viewId
        const customView = AppConfigStore.updateCustomView(
            request.viewId,
            request.sourceViewId,
            sanitizeCropRegion(request.crop)
        )
        if (customView === undefined) {
            log.error('Unable to change custom view; no such view:', request.viewId)
            return undefined
        }
        // If the view is the one being shown, show what it has become. A view that isn't being
        // shown is changed without touching the wallpaper.
        if (isCurrentView) {
            AppConfigStore.currentViewId = customView.id
            WallpaperManager.update(Initiator.user)
        }
        return customView
    }
)

ipc.answerRenderer<number, boolean>(DELETE_CUSTOM_VIEW_CHANNEL, viewId => {
    log.info('Delete custom view request received for view:', viewId)
    const isCurrentView = AppConfigStore.currentViewId === viewId
    const customView = AppConfigStore.removeCustomView(viewId)
    if (customView === undefined) {
        log.error('Unable to delete custom view; no such view:', viewId)
        return false
    }
    // If the view was the one being shown, go back to the full disk view it was cropped from
    if (isCurrentView) {
        AppConfigStore.currentViewId = customView.sourceViewId
        WallpaperManager.update(Initiator.user)
    }
    return true
})

ipc.answerRenderer<DownloadThumbnailIpcRequest, DownloadedThumbnailIpc>(
    DOWNLOAD_THUMBNAIL_CHANNEL,
    async request => {
        log.info('Download thumbnail request received')
        let webResponse
        try {
            webResponse = await Axios.get(request.url, {
                responseType: 'arraybuffer',
                headers: { 'If-None-Match': request.etag ?? '' },
                validateStatus: status => (status >= 200 && status < 300) || status === 304
            })
        } catch (error) {
            log.error('Error while downloading thumbnail:', formatAxiosError(error as AxiosError))
            return {}
        }
        if (webResponse.status === 304) {
            return { isModified: false }
        }
        const imageData = Buffer.from(webResponse.data, 'binary')
        const contentType = webResponse.headers['content-type'] ?? 'image/jpeg'
        // Custom view thumbnails are cropped from the downloaded image
        const dataUrl =
            request.crop !== undefined
                ? cropThumbnail(imageData, sanitizeCropRegion(request.crop))
                : `data:${contentType};base64,${imageData.toString('base64')}`
        if (dataUrl === undefined) {
            log.error('Unable to crop thumbnail:', request.url)
            return {}
        }
        let timeTaken: number | undefined
        if (webResponse.headers['x-amz-meta-time-image-taken'] !== undefined) {
            timeTaken = moment.utc(webResponse.headers['x-amz-meta-time-image-taken']).valueOf()
        }
        return {
            isModified: true,
            dataUrl,
            isBackup: toBoolean(webResponse.headers['x-amz-meta-is-backup'] ?? ''),
            timeTaken,
            etag: webResponse.headers.etag ?? undefined
        }
    }
)

ipc.answerRenderer<void, boolean | undefined>(GET_START_ON_LOGIN, () => {
    return AppConfigStore.startOnLogin
})

ipc.answerRenderer<boolean>(SET_START_ON_LOGIN, startOnLogin => {
    AppConfigStore.startOnLogin = startOnLogin
    configureStartOnLogin(startOnLogin)
})

ipc.answerRenderer<void, boolean>(GET_FIRST_RUN, () => {
    return AppConfigStore.firstRun
})

ipc.answerRenderer<boolean>(SET_FIRST_RUN, firstRun => {
    AppConfigStore.firstRun = firstRun
    if (!firstRun) {
        finishFirstRun()
    }
})

ipc.answerRenderer<void, boolean>(GET_AUTO_UPDATE, () => {
    return AppConfigStore.autoUpdate
})

ipc.answerRenderer<boolean>(SET_AUTO_UPDATE, autoUpdate => {
    AppConfigStore.autoUpdate = autoUpdate
    // Not waited for: it can start a download
    applyAutoUpdateSetting()
})

// Keeps the window up to date on an update that is offered in it
onUpdateOfferChange(offer => {
    if (mb.window !== undefined) {
        ipc.callRenderer<UpdateOffer | undefined>(mb.window, UPDATE_OFFER_ALERT_CHANNEL, offer)
    }
})

ipc.answerRenderer<void, UpdateOffer | undefined>(GET_UPDATE_OFFER, () => {
    return getUpdateOffer()
})

ipc.answerRenderer(INSTALL_UPDATE, () => {
    // Not waited for: it lasts until the update is downloaded
    installUpdate()
})

ipc.answerRenderer<void, string | undefined>(GET_UPDATE_NOTICE, () => {
    return getUpdateNotice()
})

ipc.answerRenderer(DISMISS_UPDATE_NOTICE, () => {
    dismissUpdateNotice()
})

ipc.answerRenderer<void, ThemeChoice>(GET_THEME, () => {
    return AppConfigStore.theme
})

ipc.answerRenderer<ThemeChoice>(SET_THEME, theme => {
    AppConfigStore.theme = theme
    // Read back, so that anything that is not a theme leaves the app following the system
    applyTheme(AppConfigStore.theme)
})

ipc.answerRenderer<void, number>(GET_FULL_DISK_SCALE, () => {
    return AppConfigStore.fullDiskScale
})

let fullDiskScaleUpdateTimeout: NodeJS.Timeout | undefined

ipc.answerRenderer<number>(SET_FULL_DISK_SCALE, fullDiskScale => {
    log.info('Full disk scale set request received:', fullDiskScale)
    AppConfigStore.fullDiskScale = fullDiskScale
    // Redraw the wallpaper at the new size once the setting stops changing (adjusting it with
    // the keyboard sends a request for every step)
    if (fullDiskScaleUpdateTimeout !== undefined) {
        clearTimeout(fullDiskScaleUpdateTimeout)
    }
    fullDiskScaleUpdateTimeout = setTimeout(() => {
        fullDiskScaleUpdateTimeout = undefined
        WallpaperManager.update(Initiator.user)
    }, FULL_DISK_SCALE_UPDATE_DELAY)
})

ipc.answerRenderer<void, DisplayTargetSettings>(GET_DISPLAY_TARGETS, () => {
    return getDisplayTargetSettings()
})

ipc.answerRenderer<WallpaperTargetMode, DisplayTargetSettings>(SET_WALLPAPER_TARGET_MODE, mode => {
    setWallpaperTargetMode(sanitizeTargetMode(mode))
    // Going back to every display and desktop puts the wallpaper on the ones that were left out
    WallpaperManager.update(Initiator.user)
    return getDisplayTargetSettings()
})

ipc.answerRenderer<SetDisplayEnabledIpcRequest, DisplayTargetSettings>(
    SET_DISPLAY_ENABLED,
    request => {
        setDisplayEnabled(request.displayId, request.isEnabled)
        if (request.isEnabled) {
            // Show the wallpaper on the display right away, whatever is on it now
            WallpaperManager.showOnCurrentDesktops(request.displayId)
            WallpaperManager.update(Initiator.user)
        }
        return getDisplayTargetSettings()
    }
)

ipc.answerRenderer(SHOW_ON_CURRENT_DESKTOPS, async () => {
    log.info('Request received to show the wallpaper on the current desktops')
    WallpaperManager.showOnCurrentDesktops()
    await WallpaperManager.update(Initiator.user)
})

ipc.answerRenderer(OPEN_WINDOWS_ICON_SETTINGS, () => {
    if (process.platform !== 'win32') {
        return
    }
    log.info('Opening Windows icon settings')
    // Special command that opens Windows notification area icon settings
    const command = spawn('cmd.exe', ['/c', 'start ms-settings:taskbar'])

    command.stdout.on('data', data => {
        log.debug('Windows icon settings stdout:', data)
    })
    command.stderr.on('data', data => {
        log.error('Windows icon settings stderr:', data)
    })
    command.on('exit', code => {
        log.info('Windows icon settings cmd exited with:', code)
    })
})

ipc.answerRenderer<number, number | undefined>(GET_VIEW_DOWNLOAD_TIME, viewId => {
    log.info('Getting latest download time for view', viewId)
    return latestViewDownloadTimes[viewId]
})

ipc.answerRenderer<void, FeedbackPrompt | undefined>(GET_FEEDBACK_PROMPT, () => {
    // Both go in the same place in the window. The prompt can wait until the window is next opened.
    return isUpdateNoticeDue() ? undefined : getFeedbackPrompt()
})

ipc.answerRenderer(DISMISS_STAR_PROMPT, () => {
    dismissStarPrompt()
})

ipc.answerRenderer<void, boolean>(STAR_ON_GITHUB, () => {
    return starOnGitHub()
})

ipc.answerRenderer(DISMISS_REVIEW_PROMPT, () => {
    dismissReviewPrompt()
})

ipc.answerRenderer(RATE_IN_STORE, () => {
    // Not waited for: it lasts until the user has closed the store's dialog
    rateInStore().catch(error => log.error('Failed to ask for a store review:', error))
})

if (process.platform === 'darwin') {
    systemPreferences.subscribeWorkspaceNotification(
        'NSWorkspaceActiveSpaceDidChangeNotification',
        async () => {
            log.debug('macOS active space changed')
            // A request to show SpaceEye on the desktop the user was on isn't meant for this one
            WallpaperManager.cancelDesktopRequests()
            await WallpaperManager.update(Initiator.displayChangeWatcher)
        }
    )
}
