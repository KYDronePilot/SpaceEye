import {
    DisplayChoice,
    DisplayInfo,
    enableUnknownDisplays,
    getEnabledDisplays,
    matchDisplayChoices,
    sanitizeDisplayChoices,
    sanitizeTargetMode,
    saveDisplayChoice,
    shouldSetWallpaper,
    WallpaperTargetCheck,
    WallpaperTargetMode
} from './display_targets'

const BUILT_IN: DisplayInfo = {
    id: 1,
    label: 'Built-in Retina Display',
    width: 3584,
    height: 2240,
    isInternal: true
}
const DELL: DisplayInfo = {
    id: 2,
    label: 'DELL U2720Q',
    width: 3840,
    height: 2160,
    isInternal: false
}
const SECOND_DELL: DisplayInfo = { ...DELL, id: 3 }
const UNNAMED: DisplayInfo = { id: 4, label: '', width: 1920, height: 1080, isInternal: false }

/**
 * Make a saved choice for a display.
 *
 * @param display - Display the choice is for
 * @param isEnabled - Whether SpaceEye is turned on for the display
 * @returns Saved choice
 */
function choice(display: DisplayInfo, isEnabled: boolean): DisplayChoice {
    return { ...display, isEnabled }
}

describe('sanitizeTargetMode', () => {
    it('keeps a valid mode', () => {
        expect(sanitizeTargetMode('selected')).toBe(WallpaperTargetMode.selected)
        expect(sanitizeTargetMode('all')).toBe(WallpaperTargetMode.all)
    })

    it('uses every display and desktop when nothing valid is stored', () => {
        expect(sanitizeTargetMode(undefined)).toBe(WallpaperTargetMode.all)
        expect(sanitizeTargetMode('some')).toBe(WallpaperTargetMode.all)
    })
})

describe('sanitizeDisplayChoices', () => {
    it('keeps valid choices', () => {
        const saved = [choice(BUILT_IN, true), choice(DELL, false)]
        expect(sanitizeDisplayChoices(saved)).toEqual(saved)
    })

    it('drops anything that is not a choice', () => {
        expect(sanitizeDisplayChoices(undefined)).toEqual([])
        expect(sanitizeDisplayChoices('displays')).toEqual([])
        expect(
            sanitizeDisplayChoices([null, 5, { id: 1 }, { isEnabled: true }, choice(DELL, true)])
        ).toEqual([choice(DELL, true)])
    })

    it('fills in missing details', () => {
        expect(sanitizeDisplayChoices([{ id: 7, isEnabled: false }])).toEqual([
            { id: 7, label: '', width: 0, height: 0, isInternal: false, isEnabled: false }
        ])
    })
})

describe('matchDisplayChoices', () => {
    it('matches displays by ID', () => {
        const saved = [choice(DELL, false), choice(BUILT_IN, true)]
        expect(matchDisplayChoices([BUILT_IN, DELL], saved)).toEqual([1, 0])
    })

    it('leaves displays that were never seen unmatched', () => {
        expect(matchDisplayChoices([BUILT_IN, DELL], [choice(BUILT_IN, true)])).toEqual([
            0,
            undefined
        ])
    })

    it('recognizes a display whose ID has changed', () => {
        // The built-in display of a laptop gets a new ID when it switches graphics cards
        const saved = [choice(BUILT_IN, true), choice(DELL, false)]
        expect(matchDisplayChoices([{ ...BUILT_IN, id: 99 }, DELL], saved)).toEqual([0, 1])
    })

    it('prefers an exact ID over a display that looks the same', () => {
        const saved = [choice(DELL, false), choice(SECOND_DELL, true)]
        // Listed in the opposite order to the saved choices
        expect(matchDisplayChoices([SECOND_DELL, DELL], saved)).toEqual([1, 0])
    })

    it('never matches two displays with the same choice', () => {
        const saved = [choice(DELL, true)]
        expect(
            matchDisplayChoices(
                [
                    { ...DELL, id: 50 },
                    { ...DELL, id: 51 }
                ],
                saved
            )
        ).toEqual([0, undefined])
    })

    it('does not mistake a different kind of display for a saved one', () => {
        const saved = [choice(DELL, true)]
        expect(matchDisplayChoices([{ ...DELL, id: 50, label: 'LG HDR 4K' }], saved)).toEqual([
            undefined
        ])
        expect(matchDisplayChoices([{ ...DELL, id: 50, isInternal: true }], saved)).toEqual([
            undefined
        ])
    })

    it('goes by size as well for displays that have no name', () => {
        const saved = [choice(UNNAMED, true)]
        expect(matchDisplayChoices([{ ...UNNAMED, id: 50 }], saved)).toEqual([0])
        expect(matchDisplayChoices([{ ...UNNAMED, id: 50, width: 2560 }], saved)).toEqual([
            undefined
        ])
    })
})

describe('getEnabledDisplays', () => {
    const saved = [choice(BUILT_IN, false), choice(DELL, true)]

    it('uses every display when not choosing displays', () => {
        expect(getEnabledDisplays(WallpaperTargetMode.all, [BUILT_IN, DELL], saved)).toEqual([
            true,
            true
        ])
    })

    it('uses the saved choices when choosing displays', () => {
        expect(getEnabledDisplays(WallpaperTargetMode.selected, [BUILT_IN, DELL], saved)).toEqual([
            false,
            true
        ])
    })

    it('leaves a display off until the user turns it on', () => {
        expect(
            getEnabledDisplays(WallpaperTargetMode.selected, [BUILT_IN, DELL, UNNAMED], saved)
        ).toEqual([false, true, false])
    })
})

describe('saveDisplayChoice', () => {
    it('adds a choice for a display that has none', () => {
        expect(
            saveDisplayChoice([BUILT_IN, DELL], [choice(BUILT_IN, true)], DELL.id, true)
        ).toEqual([choice(BUILT_IN, true), choice(DELL, true)])
    })

    it('replaces the existing choice for a display', () => {
        const saved = [choice(BUILT_IN, true), choice(DELL, true)]
        expect(saveDisplayChoice([BUILT_IN, DELL], saved, DELL.id, false)).toEqual([
            choice(BUILT_IN, true),
            choice(DELL, false)
        ])
    })

    it('updates the saved ID of a display whose ID has changed', () => {
        const moved = { ...BUILT_IN, id: 99 }
        expect(saveDisplayChoice([moved], [choice(BUILT_IN, true)], 99, false)).toEqual([
            choice(moved, false)
        ])
    })

    it('keeps the choices of displays that are not connected', () => {
        const saved = [choice(BUILT_IN, true), choice(DELL, false)]
        expect(saveDisplayChoice([BUILT_IN], saved, BUILT_IN.id, false)).toEqual([
            choice(BUILT_IN, false),
            choice(DELL, false)
        ])
    })

    it('ignores a display that is not connected', () => {
        const saved = [choice(BUILT_IN, true)]
        expect(saveDisplayChoice([BUILT_IN], saved, DELL.id, true)).toBe(saved)
    })
})

describe('enableUnknownDisplays', () => {
    it('turns on displays that have no choice yet', () => {
        expect(enableUnknownDisplays([BUILT_IN, DELL], [])).toEqual([
            choice(BUILT_IN, true),
            choice(DELL, true)
        ])
    })

    it('keeps the choices already made', () => {
        const saved = [choice(DELL, false)]
        expect(enableUnknownDisplays([BUILT_IN, DELL], saved)).toEqual([
            choice(DELL, false),
            choice(BUILT_IN, true)
        ])
    })
})

describe('shouldSetWallpaper', () => {
    const base: WallpaperTargetCheck = {
        mode: WallpaperTargetMode.selected,
        isEnabled: true,
        hasDesktops: true,
        isShowingOurWallpaper: false,
        isRequested: false
    }

    it('always sets the wallpaper when using every display and desktop', () => {
        expect(shouldSetWallpaper({ ...base, mode: WallpaperTargetMode.all })).toBe(true)
        expect(
            shouldSetWallpaper({ ...base, mode: WallpaperTargetMode.all, isEnabled: false })
        ).toBe(true)
    })

    it('never touches a display that is turned off', () => {
        expect(
            shouldSetWallpaper({
                ...base,
                isEnabled: false,
                isShowingOurWallpaper: true,
                isRequested: true
            })
        ).toBe(false)
    })

    it('leaves a desktop showing a wallpaper the user chose alone', () => {
        expect(shouldSetWallpaper(base)).toBe(false)
    })

    it('keeps a desktop already showing SpaceEye up to date', () => {
        expect(shouldSetWallpaper({ ...base, isShowingOurWallpaper: true })).toBe(true)
    })

    it('takes over the current desktop when the user asks', () => {
        expect(shouldSetWallpaper({ ...base, isRequested: true })).toBe(true)
    })

    it('uses every display that is turned on where there are no desktops', () => {
        expect(shouldSetWallpaper({ ...base, hasDesktops: false })).toBe(true)
        expect(shouldSetWallpaper({ ...base, hasDesktops: false, isEnabled: false })).toBe(false)
    })
})
