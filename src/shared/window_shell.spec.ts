import {
    getSkin,
    getTaskbarSide,
    getWindowHeight,
    getWindowMaterial,
    getWindowPlacement,
    getWindowsBuild,
    isInTaskbar,
    MIN_WINDOW_HEIGHT,
    WINDOW_HEIGHT,
    WINDOW_SCREEN_MARGIN
} from './window_shell'

describe('getWindowsBuild', () => {
    it('reads the build number of a Windows version', () => {
        expect(getWindowsBuild('10.0.22631')).toBe(22631)
        expect(getWindowsBuild('10.0.19045')).toBe(19045)
    })

    it('has no answer for a version with no build number', () => {
        expect(getWindowsBuild('10.0')).toBeUndefined()
        expect(getWindowsBuild('')).toBeUndefined()
        expect(getWindowsBuild('10.0.preview')).toBeUndefined()
    })
})

describe('getWindowMaterial', () => {
    it('uses vibrancy on macOS', () => {
        expect(getWindowMaterial('darwin', '25.6.0')).toBe('vibrancy')
    })

    it('uses acrylic from Windows 11 22H2', () => {
        expect(getWindowMaterial('win32', '10.0.22621')).toBe('acrylic')
        expect(getWindowMaterial('win32', '10.0.26100')).toBe('acrylic')
    })

    it('uses a plain color on Windows 10 and the first Windows 11', () => {
        expect(getWindowMaterial('win32', '10.0.19045')).toBe('solid')
        expect(getWindowMaterial('win32', '10.0.22000')).toBe('solid')
    })

    it('uses a plain color when the version of Windows cannot be read', () => {
        expect(getWindowMaterial('win32', 'unknown')).toBe('solid')
    })

    it('uses a plain color anywhere else', () => {
        expect(getWindowMaterial('linux', '6.8.0')).toBe('solid')
    })
})

describe('getSkin', () => {
    it('follows the platform', () => {
        expect(getSkin('darwin')).toBe('mac')
        expect(getSkin('win32')).toBe('windows')
        expect(getSkin('linux')).toBe('windows')
    })

    it('can be asked for by name', () => {
        expect(getSkin('darwin', 'windows')).toBe('windows')
        expect(getSkin('win32', 'mac')).toBe('mac')
    })

    it('ignores a name it does not know', () => {
        expect(getSkin('darwin', 'gnome')).toBe('mac')
        expect(getSkin('win32', '')).toBe('windows')
    })
})

describe('getWindowHeight', () => {
    it('gives the full height on a screen with room for it', () => {
        expect(getWindowHeight(1080)).toBe(WINDOW_HEIGHT)
        expect(getWindowHeight(WINDOW_HEIGHT + 2 * WINDOW_SCREEN_MARGIN)).toBe(WINDOW_HEIGHT)
    })

    it('leaves a margin on a screen that is too short', () => {
        const workAreaHeight = WINDOW_HEIGHT - 20
        const expected = workAreaHeight - 2 * WINDOW_SCREEN_MARGIN
        expect(getWindowHeight(workAreaHeight)).toBe(expected)
        expect(getWindowHeight(workAreaHeight + 0.6)).toBe(expected)
    })

    it('never goes below the smallest height', () => {
        expect(getWindowHeight(300)).toBe(MIN_WINDOW_HEIGHT)
    })
})

describe('isInTaskbar', () => {
    // A screen with a taskbar along the bottom
    const screenBounds = { x: 0, y: 0, width: 2560, height: 1440 }
    const workArea = { x: 0, y: 0, width: 2560, height: 1392 }

    it('is for an icon in the taskbar', () => {
        expect(
            isInTaskbar({ x: 2346, y: 1392, width: 32, height: 48 }, screenBounds, workArea)
        ).toBe(true)
    })

    it('is not for an icon in the list that opens above the taskbar', () => {
        expect(
            isInTaskbar({ x: 2263, y: 1295, width: 41, height: 41 }, screenBounds, workArea)
        ).toBe(false)
    })

    it('is not for the place the icon had before the taskbar was moved to another side', () => {
        // It was along the top, and is now down the left
        const workAreaNow = { x: 48, y: 0, width: 2512, height: 1440 }
        expect(
            isInTaskbar({ x: 2346, y: 0, width: 32, height: 48 }, screenBounds, workAreaNow)
        ).toBe(false)
    })

    it('is not when there is no saying where the icon is', () => {
        expect(isInTaskbar({ x: 0, y: 0, width: 0, height: 0 }, screenBounds, workArea)).toBe(false)
    })

    it('is for a taskbar along any side of the screen', () => {
        const icon = { width: 24, height: 40 }
        // Along the top
        expect(isInTaskbar({ ...icon, x: 1700, y: 0 }, screenBounds, { ...workArea, y: 48 })).toBe(
            true
        )
        // Down the left
        expect(
            isInTaskbar({ ...icon, x: 20, y: 1300 }, screenBounds, {
                x: 62,
                y: 0,
                width: 2498,
                height: 1440
            })
        ).toBe(true)
        // Down the right
        expect(
            isInTaskbar({ ...icon, x: 2520, y: 1300 }, screenBounds, {
                x: 0,
                y: 0,
                width: 2498,
                height: 1440
            })
        ).toBe(true)
    })

    it('is for a screen that is not at the origin', () => {
        const otherScreen = { x: -1536, y: 163, width: 1536, height: 961 }
        const otherWorkArea = { x: -1536, y: 163, width: 1536, height: 913 }
        expect(
            isInTaskbar({ x: -200, y: 1076, width: 32, height: 48 }, otherScreen, otherWorkArea)
        ).toBe(true)
        expect(
            isInTaskbar({ x: -200, y: 980, width: 40, height: 40 }, otherScreen, otherWorkArea)
        ).toBe(false)
    })

    describe('with a taskbar that hides itself', () => {
        // It leaves the whole screen to windows

        it('is for an icon that reaches the edge of the screen', () => {
            expect(
                isInTaskbar({ x: 2346, y: 1392, width: 32, height: 48 }, screenBounds, screenBounds)
            ).toBe(true)
            // Where the icon is can be a pixel out on a screen that is scaled
            expect(
                isInTaskbar({ x: 2346, y: 1392, width: 32, height: 47 }, screenBounds, screenBounds)
            ).toBe(true)
        })

        it('is not for an icon in the list that opens above the taskbar', () => {
            expect(
                isInTaskbar({ x: 2263, y: 1295, width: 41, height: 41 }, screenBounds, screenBounds)
            ).toBe(false)
        })
    })
})

// A screen of 2560 x 1440 with a taskbar 48 pixels thick along each of its sides in turn, and
// the place Windows 11 gives the icon there (or the arrow it is tucked behind)
const TASKBAR_SCREEN = { x: 0, y: 0, width: 2560, height: 1440 }
const TASKBARS = {
    bottom: {
        workArea: { x: 0, y: 0, width: 2560, height: 1392 },
        icon: { x: 2346, y: 1392, width: 32, height: 48 }
    },
    top: {
        workArea: { x: 0, y: 48, width: 2560, height: 1392 },
        icon: { x: 2346, y: 0, width: 32, height: 48 }
    },
    left: {
        workArea: { x: 48, y: 0, width: 2512, height: 1440 },
        icon: { x: 0, y: 1268, width: 48, height: 28 }
    },
    right: {
        workArea: { x: 0, y: 0, width: 2512, height: 1440 },
        icon: { x: 2512, y: 1268, width: 48, height: 28 }
    }
}
const NO_ICON = { x: 0, y: 0, width: 0, height: 0 }

describe('getTaskbarSide', () => {
    it('goes by where the icon is in the taskbar', () => {
        for (const side of ['bottom', 'top', 'left', 'right'] as const) {
            const { icon, workArea } = TASKBARS[side]
            expect(getTaskbarSide(icon, TASKBAR_SCREEN, workArea)).toBe(side)
        }
    })

    it('goes by where room was taken when the icon is not in the taskbar', () => {
        // In the list of hidden icons, which floats next to the taskbar
        expect(
            getTaskbarSide(
                { x: 64, y: 1182, width: 40, height: 40 },
                TASKBAR_SCREEN,
                TASKBARS.left.workArea
            )
        ).toBe('left')
        expect(
            getTaskbarSide(
                { x: 2262, y: 64, width: 40, height: 40 },
                TASKBAR_SCREEN,
                TASKBARS.top.workArea
            )
        ).toBe('top')
        for (const side of ['bottom', 'top', 'left', 'right'] as const) {
            expect(getTaskbarSide(NO_ICON, TASKBAR_SCREEN, TASKBARS[side].workArea)).toBe(side)
        }
    })

    it('goes by the edge the icon is nearest for a taskbar that hides itself', () => {
        for (const side of ['bottom', 'top', 'left', 'right'] as const) {
            expect(getTaskbarSide(TASKBARS[side].icon, TASKBAR_SCREEN, TASKBAR_SCREEN)).toBe(side)
        }
    })

    it('takes the taskbar to be along the bottom when there is nothing to go by', () => {
        expect(getTaskbarSide(NO_ICON, TASKBAR_SCREEN, TASKBAR_SCREEN)).toBe('bottom')
    })
})

describe('getWindowPlacement', () => {
    const size = { width: 460, height: 680 }

    /**
     * Check that a window is whole on the part of the screen windows can use.
     *
     * @param place - Where the top left corner of the window is
     * @param place.x - Horizontal position
     * @param place.y - Vertical position
     * @param workArea - Part of the screen windows can use
     * @param workArea.x - Horizontal position
     * @param workArea.y - Vertical position
     * @param workArea.width - Width
     * @param workArea.height - Height
     */
    function expectOnScreen(
        place: { x: number; y: number },
        workArea: { x: number; y: number; width: number; height: number }
    ) {
        expect(place.x).toBeGreaterThanOrEqual(workArea.x)
        expect(place.y).toBeGreaterThanOrEqual(workArea.y)
        expect(place.x + size.width).toBeLessThanOrEqual(workArea.x + workArea.width)
        expect(place.y + size.height).toBeLessThanOrEqual(workArea.y + workArea.height)
    }

    it('puts the window above a taskbar along the bottom', () => {
        const { icon, workArea } = TASKBARS.bottom
        // Centered on the icon it would go off the right of the screen
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({
            x: 2100,
            y: 712
        })
    })

    it('puts the window below a taskbar along the top', () => {
        const { icon, workArea } = TASKBARS.top
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({ x: 2100, y: 48 })
    })

    it('puts the window to the right of a taskbar down the left', () => {
        const { icon, workArea } = TASKBARS.left
        // Level with the icon it would go off the bottom of the screen
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({ x: 48, y: 760 })
    })

    it('puts the window to the left of a taskbar down the right', () => {
        const { icon, workArea } = TASKBARS.right
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({
            x: 2052,
            y: 760
        })
    })

    it('centers the window on an icon with room on either side of it', () => {
        const { workArea } = TASKBARS.bottom
        const icon = { x: 1200, y: 1392, width: 32, height: 48 }
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({ x: 986, y: 712 })
        // And level with one in a taskbar down the side
        const sideIcon = { x: 0, y: 600, width: 48, height: 28 }
        expect(getWindowPlacement(size, sideIcon, TASKBAR_SCREEN, TASKBARS.left.workArea)).toEqual({
            x: 48,
            y: 274
        })
    })

    it('keeps the window on the screen by an icon at the left end of the taskbar', () => {
        // Where the icons are in a language written from right to left
        const { workArea } = TASKBARS.bottom
        const icon = { x: 150, y: 1392, width: 32, height: 48 }
        expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)).toEqual({ x: 0, y: 712 })
    })

    it('keeps the window on the screen wherever the taskbar and the icon are', () => {
        for (const side of ['bottom', 'top', 'left', 'right'] as const) {
            const { icon, workArea } = TASKBARS[side]
            expectOnScreen(getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea), workArea)
            // The icon is in the list of hidden icons, or there is no saying where it is
            const listIcon = { x: 64, y: 1182, width: 40, height: 40 }
            expectOnScreen(getWindowPlacement(size, listIcon, TASKBAR_SCREEN, workArea), workArea)
            expectOnScreen(getWindowPlacement(size, NO_ICON, TASKBAR_SCREEN, workArea), workArea)
        }
    })

    it('goes to the end of the taskbar the icons are at when there is no saying where the icon is', () => {
        expect(
            getWindowPlacement(size, NO_ICON, TASKBAR_SCREEN, TASKBARS.bottom.workArea)
        ).toEqual({ x: 2100, y: 712 })
        expect(getWindowPlacement(size, NO_ICON, TASKBAR_SCREEN, TASKBARS.left.workArea)).toEqual({
            x: 48,
            y: 760
        })
    })

    describe('with a taskbar that hides itself', () => {
        // It leaves the whole screen to windows, and is out over the edge of the screen when its
        // icon is clicked

        it('keeps the window clear of the taskbar, as if the taskbar stayed where it is', () => {
            for (const side of ['bottom', 'top', 'left', 'right'] as const) {
                const { icon, workArea } = TASKBARS[side]
                expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, TASKBAR_SCREEN)).toEqual(
                    getWindowPlacement(size, icon, TASKBAR_SCREEN, workArea)
                )
            }
        })

        it('puts the window in the same place while the taskbar is hidden', () => {
            // Where Windows 11 says the icon is then: just off the bottom of the screen
            const icon = { x: 2346, y: 1439, width: 32, height: 49 }
            expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, TASKBAR_SCREEN)).toEqual({
                x: 2100,
                y: 711
            })
        })

        it('puts the window at the edge of the screen when the icon is not in the taskbar', () => {
            // In the list of hidden icons, with nothing to say how thick the taskbar is
            const icon = { x: 2262, y: 1295, width: 40, height: 40 }
            expect(getWindowPlacement(size, icon, TASKBAR_SCREEN, TASKBAR_SCREEN)).toEqual({
                x: 2052,
                y: 760
            })
        })
    })

    it('works on a screen that is not at the origin', () => {
        const screenBounds = { x: -1536, y: 163, width: 1536, height: 961 }
        const workArea = { x: -1536, y: 163, width: 1536, height: 913 }
        const icon = { x: -200, y: 1076, width: 32, height: 48 }
        expect(getWindowPlacement(size, icon, screenBounds, workArea)).toEqual({ x: -460, y: 396 })
    })

    it('starts a window that is too big for the screen at the top left of it', () => {
        const workArea = { x: 0, y: 0, width: 400, height: 552 }
        const screenBounds = { x: 0, y: 0, width: 400, height: 600 }
        const icon = { x: 300, y: 552, width: 32, height: 48 }
        expect(getWindowPlacement(size, icon, screenBounds, workArea)).toEqual({ x: 0, y: 0 })
    })
})
