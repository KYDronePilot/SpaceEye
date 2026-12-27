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
 * Part of the screen, in the coordinates of the screen.
 */
interface ScreenArea {
    x: number
    y: number
    width: number
    height: number
}

/**
 * Get where the right edge of a part of the screen is.
 *
 * @param area - Part of the screen
 * @returns Horizontal position just past the area
 */
function getRight(area: ScreenArea): number {
    return area.x + area.width
}

/**
 * Get where the bottom edge of a part of the screen is.
 *
 * @param area - Part of the screen
 * @returns Vertical position just past the area
 */
function getBottom(area: ScreenArea): number {
    return area.y + area.height
}

/**
 * Whether windows can use the whole of a screen, as they can on the screen of
 * a taskbar that hides itself.
 *
 * @param displayBounds - The whole of the screen
 * @param workArea - The part of that screen windows can use
 * @returns Whether the two are the same
 */
function isWholeScreen(displayBounds: ScreenArea, workArea: ScreenArea): boolean {
    return (
        workArea.x === displayBounds.x &&
        workArea.y === displayBounds.y &&
        workArea.width === displayBounds.width &&
        workArea.height === displayBounds.height
    )
}

/**
 * How near an edge of the screen the notification area icon must come, in
 * pixels, to be taken to be in a taskbar that takes up no room of its own.
 */
const TASKBAR_EDGE_TOLERANCE = 2

/**
 * Whether the notification area icon is in the taskbar itself, going by where
 * Windows says the icon is.
 *
 * It is not while it is one of the icons Windows tucks away behind the ^ arrow
 * of the taskbar and the list of those is open: it is then in that list, which
 * floats above the taskbar. (While the list is closed, Windows gives the place
 * of the arrow for such an icon, which is in the taskbar.)
 *
 * @param iconBounds - Where Windows says the icon is
 * @param displayBounds - The whole of the screen the icon is on
 * @param workArea - The part of that screen windows can use
 * @returns Whether the icon is in the taskbar
 */
export function isInTaskbar(
    iconBounds: ScreenArea,
    displayBounds: ScreenArea,
    workArea: ScreenArea
): boolean {
    // Windows has not said where the icon is
    if (iconBounds.width <= 0 || iconBounds.height <= 0) {
        return false
    }
    // The taskbar takes up the part of the screen that windows can't use
    const centerX = iconBounds.x + iconBounds.width / 2
    const centerY = iconBounds.y + iconBounds.height / 2
    const isInWorkArea =
        centerX >= workArea.x &&
        centerX < getRight(workArea) &&
        centerY >= workArea.y &&
        centerY < getBottom(workArea)
    if (!isInWorkArea) {
        return true
    }
    // Only a taskbar that hides itself is in the part of the screen windows can use: it leaves
    // them the whole screen
    if (!isWholeScreen(displayBounds, workArea)) {
        return false
    }
    // The icons in such a taskbar reach the edge of the screen, which nothing in the list of
    // hidden icons does
    const isNear = (edge: number, screenEdge: number) =>
        Math.abs(edge - screenEdge) <= TASKBAR_EDGE_TOLERANCE
    return (
        isNear(iconBounds.x, displayBounds.x) ||
        isNear(iconBounds.y, displayBounds.y) ||
        isNear(getRight(iconBounds), getRight(displayBounds)) ||
        isNear(getBottom(iconBounds), getBottom(displayBounds))
    )
}

/**
 * Side of the screen the taskbar is along.
 */
export type TaskbarSide = 'top' | 'bottom' | 'left' | 'right'

/**
 * Get the side of the screen the Windows taskbar is along.
 *
 * @param iconBounds - Where Windows says the notification area icon is
 * @param displayBounds - The whole of the screen the icon is on
 * @param workArea - The part of that screen windows can use
 * @returns Side the taskbar is along
 */
export function getTaskbarSide(
    iconBounds: ScreenArea,
    displayBounds: ScreenArea,
    workArea: ScreenArea
): TaskbarSide {
    const hasIcon = iconBounds.width > 0 && iconBounds.height > 0
    const centerX = iconBounds.x + iconBounds.width / 2
    const centerY = iconBounds.y + iconBounds.height / 2
    // The taskbar takes its room from the part of the screen windows can use, and an icon in
    // the taskbar is in that room
    if (hasIcon) {
        if (centerY < workArea.y) {
            return 'top'
        }
        if (centerY >= getBottom(workArea)) {
            return 'bottom'
        }
        if (centerX < workArea.x) {
            return 'left'
        }
        if (centerX >= getRight(workArea)) {
            return 'right'
        }
    }
    // The icon is somewhere else (in the list of hidden icons), so go by where room was taken
    if (workArea.y > displayBounds.y) {
        return 'top'
    }
    if (getBottom(workArea) < getBottom(displayBounds)) {
        return 'bottom'
    }
    if (workArea.x > displayBounds.x) {
        return 'left'
    }
    if (getRight(workArea) < getRight(displayBounds)) {
        return 'right'
    }
    // A taskbar that hides itself takes no room. It is along the edge the icon is nearest.
    if (hasIcon) {
        const distances: [TaskbarSide, number][] = [
            ['bottom', getBottom(displayBounds) - centerY],
            ['top', centerY - displayBounds.y],
            ['left', centerX - displayBounds.x],
            ['right', getRight(displayBounds) - centerX]
        ]
        return distances.reduce((nearest, side) => (side[1] < nearest[1] ? side : nearest))[0]
    }
    return 'bottom'
}

/**
 * Get the part of the screen the taskbar leaves clear while it is out.
 *
 * That is the part windows can use, but for a taskbar that hides itself. Such
 * a taskbar takes no room from windows, yet it is out, over the edge of the
 * screen, when its icon has just been clicked: it would cover the edge of a
 * window put there. An icon in the taskbar is as thick as the taskbar is.
 *
 * @param side - Side of the screen the taskbar is along
 * @param iconBounds - Where Windows says the notification area icon is
 * @param displayBounds - The whole of the screen the icon is on
 * @param workArea - The part of that screen windows can use
 * @returns Part of the screen that is clear of the taskbar
 */
function getAreaClearOfTaskbar(
    side: TaskbarSide,
    iconBounds: ScreenArea,
    displayBounds: ScreenArea,
    workArea: ScreenArea
): ScreenArea {
    if (
        !isWholeScreen(displayBounds, workArea) ||
        !isInTaskbar(iconBounds, displayBounds, workArea)
    ) {
        return workArea
    }
    const { x, y, width, height } = workArea
    switch (side) {
        case 'top':
            return { x, y: y + iconBounds.height, width, height: height - iconBounds.height }
        case 'bottom':
            return { x, y, width, height: height - iconBounds.height }
        case 'left':
            return { x: x + iconBounds.width, y, width: width - iconBounds.width, height }
        default:
            return { x, y, width: width - iconBounds.width, height }
    }
}

/**
 * Get where the window goes on Windows: against the taskbar, whichever side of
 * the screen that is along, and as near the notification area icon as it can
 * be while all of it stays on the part of the screen that is clear of the
 * taskbar.
 *
 * @param windowSize - Size of the window
 * @param windowSize.width - Width of the window
 * @param windowSize.height - Height of the window
 * @param iconBounds - Where Windows says the notification area icon is
 * @param displayBounds - The whole of the screen the icon is on
 * @param workArea - The part of that screen windows can use
 * @returns Where the top left corner of the window goes
 */
export function getWindowPlacement(
    windowSize: { width: number; height: number },
    iconBounds: ScreenArea,
    displayBounds: ScreenArea,
    workArea: ScreenArea
): { x: number; y: number } {
    const side = getTaskbarSide(iconBounds, displayBounds, workArea)
    const area = getAreaClearOfTaskbar(side, iconBounds, displayBounds, workArea)
    // Furthest right and furthest down the window can go. A window too big for the screen
    // starts at the top left of it.
    const maxX = Math.max(area.x, getRight(area) - windowSize.width)
    const maxY = Math.max(area.y, getBottom(area) - windowSize.height)
    const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
    // Where there is no saying where the icon is, the window goes to the end of the taskbar
    // icons are usually at
    const hasIcon = iconBounds.width > 0 && iconBounds.height > 0
    const centerX = hasIcon ? iconBounds.x + iconBounds.width / 2 : getRight(area)
    const centerY = hasIcon ? iconBounds.y + iconBounds.height / 2 : getBottom(area)
    if (side === 'top' || side === 'bottom') {
        return {
            x: clamp(Math.round(centerX - windowSize.width / 2), area.x, maxX),
            y: side === 'top' ? area.y : maxY
        }
    }
    return {
        x: side === 'left' ? area.x : maxX,
        y: clamp(Math.round(centerY - windowSize.height / 2), area.y, maxY)
    }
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
