/**
 * For reading and changing which displays SpaceEye sets the wallpaper of.
 */
import { Display, screen } from 'electron'
import electronLog from 'electron-log'

import {
    DisplayInfo,
    DisplayTargetSettings,
    enableUnknownDisplays,
    getEnabledDisplays,
    saveDisplayChoice,
    WallpaperTargetMode
} from '../shared/display_targets'
import { AppConfigStore } from './app_config_store'

const log = electronLog.scope('display-targets')

/**
 * Whether each display can have several desktops with wallpapers of their own.
 *
 * True on macOS, where they are called Spaces. Windows has virtual desktops
 * too, but offers no way to set the wallpaper of one of them.
 */
export const HAS_DESKTOPS = process.platform === 'darwin'

/**
 * Get what needs to be known about a display to recognize it again later.
 *
 * @param display - Display to describe
 * @returns Information about the display
 */
export function toDisplayInfo(display: Display): DisplayInfo {
    return {
        id: display.id,
        label: display.label ?? '',
        width: Math.round(display.size.width * display.scaleFactor),
        height: Math.round(display.size.height * display.scaleFactor),
        isInternal: display.internal === true
    }
}

/**
 * Work out which displays SpaceEye is turned on for.
 *
 * @param displays - Displays to check
 * @returns Whether SpaceEye is turned on for each display
 */
export function getEnabledStates(displays: Display[]): boolean[] {
    return getEnabledDisplays(
        AppConfigStore.wallpaperTargetMode,
        displays.map(toDisplayInfo),
        AppConfigStore.displayChoices
    )
}

/**
 * Get the settings for where the wallpaper is set, along with the displays
 * currently connected.
 *
 * @returns Display target settings
 */
export function getDisplayTargetSettings(): DisplayTargetSettings {
    const displays = screen.getAllDisplays()
    const isEnabled = getEnabledStates(displays)
    return {
        mode: AppConfigStore.wallpaperTargetMode,
        displays: displays.map((display, i) => ({
            ...toDisplayInfo(display),
            isEnabled: isEnabled[i]
        })),
        hasDesktops: HAS_DESKTOPS
    }
}

/**
 * Set whether the wallpaper is set everywhere or only where the user chooses.
 *
 * @param mode - New wallpaper target mode
 */
export function setWallpaperTargetMode(mode: WallpaperTargetMode): void {
    if (mode === AppConfigStore.wallpaperTargetMode) {
        return
    }
    log.info('Setting wallpaper target mode:', mode)
    if (mode === WallpaperTargetMode.selected) {
        // The displays that have been showing SpaceEye all along carry on doing so until the
        // user turns them off
        AppConfigStore.displayChoices = enableUnknownDisplays(
            screen.getAllDisplays().map(toDisplayInfo),
            AppConfigStore.displayChoices
        )
    }
    AppConfigStore.wallpaperTargetMode = mode
}

/**
 * Turn SpaceEye on or off for a display.
 *
 * @param displayId - ID of the display
 * @param isEnabled - Whether SpaceEye should set the wallpaper of the display
 */
export function setDisplayEnabled(displayId: number, isEnabled: boolean): void {
    log.info(`Turning display ${displayId} ${isEnabled ? 'on' : 'off'}`)
    AppConfigStore.displayChoices = saveDisplayChoice(
        screen.getAllDisplays().map(toDisplayInfo),
        AppConfigStore.displayChoices,
        displayId,
        isEnabled
    )
}
