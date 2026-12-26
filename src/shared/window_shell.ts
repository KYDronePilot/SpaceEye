/**
 * What the app window is made of, shared by the main and renderer processes.
 *
 * The window is a small panel next to the menu bar/notification area icon. On
 * systems that have one, it is drawn on a translucent material provided by the
 * system, so the page itself must not paint an opaque background.
 */

/**
 * Size of the window, in pixels.
 *
 * Wide enough for two views to a row in the gallery, at a size their 450 pixel
 * wide thumbnails stay sharp at on a display with twice the pixels. Tall
 * enough for the settings to be shown whole, without scrolling, and short
 * enough to fit, with its margins, on a 768 pixel high screen with a taskbar.
 */
export const WINDOW_WIDTH = 460
export const WINDOW_HEIGHT = 680

/**
 * Least space, in pixels, to leave between the window and the edges of the
 * screen when the screen is too short for the whole window.
 */
export const WINDOW_SCREEN_MARGIN = 12

/**
 * Smallest height the window is given on a short screen, in pixels.
 */
export const MIN_WINDOW_HEIGHT = 420

/**
 * Material behind the contents of the window.
 *
 * - `vibrancy`: The blurred material macOS draws behind popovers
 * - `acrylic`: The blurred material Windows 11 draws behind flyouts
 * - `solid`: A plain color, where there is no such material
 */
export type WindowMaterial = 'vibrancy' | 'acrylic' | 'solid'

/**
 * Look of the controls in the window: those of macOS, or those of Windows.
 */
export type Skin = 'mac' | 'windows'

/**
 * First build of Windows 11 22H2, the first version that can draw a material
 * behind a window that asks for one.
 */
const WINDOWS_MATERIAL_MIN_BUILD = 22621

/**
 * Get the build number from a Windows version.
 *
 * @param osRelease - Version of Windows, such as "10.0.22631"
 * @returns Build number, if the version has one
 */
export function getWindowsBuild(osRelease: string): number | undefined {
    const parts = osRelease.split('.')
    if (parts.length < 3) {
        return undefined
    }
    const build = Number.parseInt(parts[2], 10)
    return Number.isNaN(build) ? undefined : build
}

/**
 * Get the material the window is drawn on.
 *
 * @param platform - Platform the app is running on (`process.platform`)
 * @param osRelease - Version of the operating system (`os.release()`)
 * @returns Material behind the contents of the window
 */
export function getWindowMaterial(platform: string, osRelease: string): WindowMaterial {
    if (platform === 'darwin') {
        return 'vibrancy'
    }
    if (platform === 'win32') {
        const build = getWindowsBuild(osRelease)
        return build !== undefined && build >= WINDOWS_MATERIAL_MIN_BUILD ? 'acrylic' : 'solid'
    }
    return 'solid'
}

/**
 * Get the look the controls in the window should have.
 *
 * A look can be asked for by name, which is how the Windows look is tried out
 * on a Mac (and the other way round) while working on the app.
 *
 * @param platform - Platform the app is running on (`process.platform`)
 * @param override - Look asked for by name, if any
 * @returns Look of the controls
 */
export function getSkin(platform: string, override?: string): Skin {
    if (override === 'mac' || override === 'windows') {
        return override
    }
    return platform === 'darwin' ? 'mac' : 'windows'
}

/**
 * Get the height to give the window on a screen.
 *
 * @param workAreaHeight - Height of the part of the screen windows can use
 * @returns Full height of the window if it fits, else as much of it as does
 */
export function getWindowHeight(workAreaHeight: number): number {
    const available = Math.floor(workAreaHeight) - 2 * WINDOW_SCREEN_MARGIN
    return Math.max(MIN_WINDOW_HEIGHT, Math.min(WINDOW_HEIGHT, available))
}
