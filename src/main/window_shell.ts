/**
 * Sets up what the app window is made of: the material behind its contents,
 * and its size.
 */
import {
    BrowserWindow,
    BrowserWindowConstructorOptions,
    nativeTheme,
    Rectangle,
    screen
} from 'electron'
import electronLog from 'electron-log'
import os from 'os'

import { ThemeChoice } from '../shared/theme'
import {
    getWindowHeight,
    getWindowMaterial,
    getWindowPlacement,
    WINDOW_HEIGHT,
    WINDOW_WIDTH
} from '../shared/window_shell'

const log = electronLog.scope('window-shell')

/**
 * Material the window is drawn on, on this system.
 */
export const WINDOW_MATERIAL = getWindowMaterial(process.platform, os.release())

/**
 * Background of the window where the system draws a material behind it. The
 * window must be clear for the material to show.
 */
const CLEAR_BACKGROUND_COLOR = '#00000000'

/**
 * Background of the window where there is no material, while the system has
 * its dark appearance and while it has its light one.
 */
const SOLID_BACKGROUND_COLORS = { dark: '#202020', light: '#f3f3f3' }

/**
 * Get the background of the window where there is no material.
 *
 * @returns Color for the appearance the system has now
 */
function getSolidBackgroundColor(): string {
    return nativeTheme.shouldUseDarkColors
        ? SOLID_BACKGROUND_COLORS.dark
        : SOLID_BACKGROUND_COLORS.light
}

/**
 * Give the app the theme the user chose: light, dark, or whichever the system
 * has. It applies to the material behind the window and to the page drawn on
 * it, which follows the window.
 *
 * Set `SPACE_EYE_SCHEME` to `light` or `dark` to try out one of the two,
 * whatever was chosen.
 *
 * @param theme - Theme the user chose
 */
export function applyTheme(theme: ThemeChoice): void {
    const scheme = process.env.SPACE_EYE_SCHEME
    if (scheme === 'light' || scheme === 'dark') {
        log.info('Theme set by SPACE_EYE_SCHEME:', scheme)
        nativeTheme.themeSource = scheme
        return
    }
    log.info('Theme:', theme)
    nativeTheme.themeSource = theme
}

/**
 * Keep the background of the window in step with the appearance of the
 * system, where the window has a color of its own rather than a material.
 *
 * @param window - App window
 */
export function followSystemBackground(window: BrowserWindow): void {
    if (WINDOW_MATERIAL !== 'solid') {
        return
    }
    const update = () => {
        if (!window.isDestroyed()) {
            window.setBackgroundColor(getSolidBackgroundColor())
        }
    }
    nativeTheme.on('updated', update)
    window.once('closed', () => nativeTheme.removeListener('updated', update))
}

/**
 * Get the options that give the window its size and its material.
 *
 * @returns Options to create the window with
 */
export function getWindowShellOptions(): BrowserWindowConstructorOptions {
    const size = { width: WINDOW_WIDTH, height: WINDOW_HEIGHT }
    log.info('Window material:', WINDOW_MATERIAL)
    switch (WINDOW_MATERIAL) {
        case 'vibrancy':
            return {
                ...size,
                vibrancy: 'popover',
                // The window is a panel, which should look the same whether or not it has focus
                visualEffectState: 'active',
                backgroundColor: CLEAR_BACKGROUND_COLOR
            }
        case 'acrylic':
            return {
                ...size,
                backgroundMaterial: 'acrylic',
                backgroundColor: CLEAR_BACKGROUND_COLOR
            }
        default:
            return { ...size, backgroundColor: getSolidBackgroundColor() }
    }
}

/**
 * Make the window as tall as it should be on the screen it is about to open
 * on: its full height, or less on a screen that is too short for that.
 *
 * On Windows, the size the window reports is never quite the one it was given,
 * and moving the window (which is done every time it opens) makes it a pixel
 * or two larger where the display is scaled by a fraction. Setting its size
 * here, each time it opens, keeps that from adding up.
 *
 * @param window - App window
 * @param trayBounds - Where the menu bar/notification area icon is
 */
export function fitWindowToScreen(window: BrowserWindow, trayBounds: Rectangle): void {
    const display = screen.getDisplayMatching(trayBounds)
    const height = getWindowHeight(display.workAreaSize.height)
    const [currentWidth, currentHeight] = window.getSize()
    if (currentWidth !== WINDOW_WIDTH || currentHeight !== height) {
        log.debug('Resizing window to fit screen:', WINDOW_WIDTH, height)
        // Not `setSize`: on Windows, it can't make a window that isn't resizable any smaller
        window.setBounds({ width: WINDOW_WIDTH, height })
    }
}

/**
 * Get where the window goes on Windows: against the taskbar, next to the
 * notification area icon.
 *
 * @param window - App window, at the size it is going to be shown at
 * @param trayBounds - Where the notification area icon is
 * @returns Where the top left corner of the window goes
 */
export function getWindowPositionByTaskbar(
    window: BrowserWindow,
    trayBounds: Rectangle
): { x: number; y: number } {
    const display = screen.getDisplayMatching(trayBounds)
    const [width, height] = window.getSize()
    return getWindowPlacement({ width, height }, trayBounds, display.bounds, display.workArea)
}
