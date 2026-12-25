/**
 * Choosing which displays and desktops SpaceEye sets the wallpaper of, shared
 * by the main and renderer processes.
 *
 * By default, SpaceEye sets the wallpaper everywhere: on every display and, on
 * macOS, on every desktop (Space) as the user switches to it. Users who want a
 * wallpaper of their own on some displays or desktops can have SpaceEye only
 * use the ones they choose instead:
 *
 * - Displays are turned on and off individually.
 * - Desktops can't be told apart, or reached unless they are the one being
 *   shown, so they are chosen by what they show. SpaceEye only replaces a
 *   wallpaper it set itself, plus whatever is on the current desktop when the
 *   user asks for SpaceEye to be shown there. Giving a desktop any other
 *   wallpaper takes it away from SpaceEye again.
 */

/**
 * Where SpaceEye sets the wallpaper.
 */
export enum WallpaperTargetMode {
    /**
     * On every display and desktop
     */
    all = 'all',

    /**
     * Only on the displays the user has turned on and the desktops already
     * showing a SpaceEye wallpaper
     */
    selected = 'selected'
}

/**
 * What is known about a display, for recognizing it again later.
 */
export interface DisplayInfo {
    /**
     * Identifier of the display. Can change while the display stays the same
     * (after a restart, or when a laptop switches graphics cards).
     */
    id: number

    /**
     * Name of the display, which can be empty
     */
    label: string

    /**
     * Size of the display in physical pixels
     */
    width: number
    height: number

    /**
     * Whether the display is built into the computer
     */
    isInternal: boolean
}

/**
 * A display and whether the user has turned SpaceEye on for it.
 */
export interface DisplayChoice extends DisplayInfo {
    isEnabled: boolean
}

/**
 * Everything the settings page shows about where the wallpaper is set.
 */
export interface DisplayTargetSettings {
    mode: WallpaperTargetMode

    /**
     * The displays currently connected
     */
    displays: DisplayChoice[]

    /**
     * Whether each display can have several desktops with wallpapers of their
     * own (as on macOS)
     */
    hasDesktops: boolean
}

export interface SetDisplayEnabledIpcRequest {
    displayId: number
    isEnabled: boolean
}

/**
 * Force a value to be a wallpaper target mode.
 *
 * @param value - Value to sanitize
 * @returns Valid mode (every display and desktop, unless the value says otherwise)
 */
export function sanitizeTargetMode(value: unknown): WallpaperTargetMode {
    return value === WallpaperTargetMode.selected
        ? WallpaperTargetMode.selected
        : WallpaperTargetMode.all
}

/**
 * Force a value to be a list of display choices, dropping anything that isn't
 * one.
 *
 * @param value - Value to sanitize
 * @returns Valid display choices
 */
export function sanitizeDisplayChoices(value: unknown): DisplayChoice[] {
    if (!Array.isArray(value)) {
        return []
    }
    return value
        .filter(
            entry =>
                typeof entry === 'object' &&
                entry !== null &&
                typeof entry.id === 'number' &&
                typeof entry.isEnabled === 'boolean'
        )
        .map(entry => ({
            id: entry.id,
            label: typeof entry.label === 'string' ? entry.label : '',
            width: typeof entry.width === 'number' ? entry.width : 0,
            height: typeof entry.height === 'number' ? entry.height : 0,
            isInternal: entry.isInternal === true,
            isEnabled: entry.isEnabled
        }))
}

/**
 * Check whether two displays could be the same one under a different ID.
 *
 * @param a - A display
 * @param b - Another display
 * @returns Whether the displays look the same
 */
function looksLikeSameDisplay(a: DisplayInfo, b: DisplayInfo): boolean {
    if (a.isInternal !== b.isInternal || a.label !== b.label) {
        return false
    }
    // Without a name to go by, the size has to match too
    return a.label !== '' || (a.width === b.width && a.height === b.height)
}

/**
 * Find the saved choice for each connected display.
 *
 * Displays are matched by ID first. Display IDs aren't permanent though, so
 * any display left over is matched with a leftover choice for a display that
 * looks the same.
 *
 * @param displays - Displays currently connected
 * @param saved - Choices saved for displays seen in the past
 * @returns For each display, the index of its saved choice (if it has one)
 */
export function matchDisplayChoices(
    displays: DisplayInfo[],
    saved: DisplayChoice[]
): (number | undefined)[] {
    const matches: (number | undefined)[] = displays.map(() => undefined)
    const used = new Set<number>()
    const match = (isMatch: (display: DisplayInfo, choice: DisplayChoice) => boolean) => {
        displays.forEach((display, i) => {
            if (matches[i] !== undefined) {
                return
            }
            const index = saved.findIndex((choice, j) => !used.has(j) && isMatch(display, choice))
            if (index !== -1) {
                matches[i] = index
                used.add(index)
            }
        })
    }
    match((display, choice) => display.id === choice.id)
    match(looksLikeSameDisplay)
    return matches
}

/**
 * Work out which of the connected displays SpaceEye is turned on for.
 *
 * @param mode - Where SpaceEye sets the wallpaper
 * @param displays - Displays currently connected
 * @param saved - Choices saved for displays seen in the past
 * @returns Whether SpaceEye is turned on for each display. A display the user
 * has never made a choice for is off, unless every display is being used.
 */
export function getEnabledDisplays(
    mode: WallpaperTargetMode,
    displays: DisplayInfo[],
    saved: DisplayChoice[]
): boolean[] {
    if (mode === WallpaperTargetMode.all) {
        return displays.map(() => true)
    }
    return matchDisplayChoices(displays, saved).map(index =>
        index !== undefined ? saved[index].isEnabled : false
    )
}

/**
 * Save whether SpaceEye is turned on for a display.
 *
 * @param displays - Displays currently connected
 * @param saved - Choices saved for displays seen in the past
 * @param displayId - ID of the connected display to save the choice for
 * @param isEnabled - Whether SpaceEye is turned on for the display
 * @returns New list of saved choices (unchanged if the display isn't connected)
 */
export function saveDisplayChoice(
    displays: DisplayInfo[],
    saved: DisplayChoice[],
    displayId: number,
    isEnabled: boolean
): DisplayChoice[] {
    const displayIndex = displays.findIndex(display => display.id === displayId)
    if (displayIndex === -1) {
        return saved
    }
    // Saved with the display's current details, which keeps its ID up to date
    const choice: DisplayChoice = { ...displays[displayIndex], isEnabled }
    const savedIndex = matchDisplayChoices(displays, saved)[displayIndex]
    if (savedIndex === undefined) {
        return [...saved, choice]
    }
    return saved.map((entry, i) => (i === savedIndex ? choice : entry))
}

/**
 * Turn SpaceEye on for every connected display that has no saved choice yet.
 *
 * Used when the user starts choosing displays, so the displays that have been
 * showing SpaceEye all along carry on doing so until they are turned off.
 *
 * @param displays - Displays currently connected
 * @param saved - Choices saved for displays seen in the past
 * @returns New list of saved choices
 */
export function enableUnknownDisplays(
    displays: DisplayInfo[],
    saved: DisplayChoice[]
): DisplayChoice[] {
    const matches = matchDisplayChoices(displays, saved)
    return [
        ...saved,
        ...displays
            .filter((_, i) => matches[i] === undefined)
            .map(display => ({ ...display, isEnabled: true }))
    ]
}

/**
 * What decides whether the wallpaper of a display is set.
 */
export interface WallpaperTargetCheck {
    mode: WallpaperTargetMode

    /**
     * Whether SpaceEye is turned on for the display
     */
    isEnabled: boolean

    /**
     * Whether the display can have several desktops with wallpapers of their
     * own
     */
    hasDesktops: boolean

    /**
     * Whether the desktop currently on the display has a wallpaper that
     * SpaceEye set
     */
    isShowingOurWallpaper: boolean

    /**
     * Whether the user has asked for SpaceEye to be shown on the desktop
     * currently on the display
     */
    isRequested: boolean
}

/**
 * Decide whether SpaceEye should set the wallpaper of a display right now.
 *
 * @param check - What the decision depends on
 * @returns Whether to set the wallpaper
 */
export function shouldSetWallpaper(check: WallpaperTargetCheck): boolean {
    if (check.mode === WallpaperTargetMode.all) {
        return true
    }
    if (!check.isEnabled) {
        return false
    }
    // Without desktops, turning the display on is all there is to it
    if (!check.hasDesktops) {
        return true
    }
    // Never take over a desktop showing a wallpaper the user chose, unless they ask
    return check.isShowingOurWallpaper || check.isRequested
}
