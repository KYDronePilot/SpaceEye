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

import {
    getWindowHeight,
    getWindowMaterial,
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
 * Background of the window where there is no material.
 */
const SOLID_BACKGROUND_COLOR = '#202020'

/**
 * Give everything the system draws for the app (the material behind the
 * window above all) its dark appearance, whatever the system is set to. The
 * app only has a dark look.
 */
export function useDarkAppearance(): void {
    nativeTheme.themeSource = 'dark'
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
            return { ...size, backgroundColor: SOLID_BACKGROUND_COLOR }
    }
}

/**
 * Make the window as tall as it should be on the screen it is about to open
 * on: its full height, or less on a screen that is too short for that.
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
        window.setSize(WINDOW_WIDTH, height)
    }
}
