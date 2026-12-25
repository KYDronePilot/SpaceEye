import { ScalingOption } from './config_types'
import {
    computeWallpaperLayout,
    DEFAULT_FIT_SCALE,
    DisplayGeometry,
    getDisplayCanvas,
    getDisplaySafeArea,
    getWallpaperLayoutKey,
    MAX_FIT_SCALE,
    MIN_FIT_SCALE,
    sanitizeFitScale,
    stabilizeSafeArea
} from './wallpaper_layout'

// A 14" MacBook Pro: 1512x982 points at 2x, with a 38 point menu bar (notch) and a Dock
const NOTCHED_MAC: DisplayGeometry = {
    bounds: { x: 0, y: 0, width: 1512, height: 982 },
    workArea: { x: 0, y: 38, width: 1512, height: 874 },
    scaleFactor: 2
}

// A 2560x1440 Windows monitor at 125%, to the left of the primary one, with a taskbar
const WINDOWS_SECONDARY: DisplayGeometry = {
    bounds: { x: -2048, y: 0, width: 2048, height: 1152 },
    workArea: { x: -2048, y: 0, width: 2048, height: 1104 },
    scaleFactor: 1.25
}

describe('sanitizeFitScale', () => {
    it('keeps values in range', () => {
        expect(sanitizeFitScale(0.75)).toBe(0.75)
    })

    it('limits values to the allowed range', () => {
        expect(sanitizeFitScale(0.1)).toBe(MIN_FIT_SCALE)
        expect(sanitizeFitScale(3)).toBe(MAX_FIT_SCALE)
    })

    it('falls back to the default for anything that is not a number', () => {
        expect(sanitizeFitScale(undefined)).toBe(DEFAULT_FIT_SCALE)
        expect(sanitizeFitScale('0.7')).toBe(DEFAULT_FIT_SCALE)
        expect(sanitizeFitScale(NaN)).toBe(DEFAULT_FIT_SCALE)
    })
})

describe('getDisplayCanvas', () => {
    it('is the display in physical pixels', () => {
        expect(getDisplayCanvas(NOTCHED_MAC)).toEqual({ width: 3024, height: 1964 })
        expect(getDisplayCanvas(WINDOWS_SECONDARY)).toEqual({ width: 2560, height: 1440 })
    })
})

describe('getDisplaySafeArea', () => {
    it('excludes the menu bar and Dock', () => {
        expect(getDisplaySafeArea(NOTCHED_MAC)).toEqual({ x: 0, y: 76, width: 3024, height: 1748 })
    })

    it('is relative to the display, wherever the display is', () => {
        expect(getDisplaySafeArea(WINDOWS_SECONDARY)).toEqual({
            x: 0,
            y: 0,
            width: 2560,
            height: 1380
        })
    })

    it('handles a taskbar on the left', () => {
        expect(
            getDisplaySafeArea({
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                workArea: { x: 60, y: 0, width: 1860, height: 1080 },
                scaleFactor: 1
            })
        ).toEqual({ x: 60, y: 0, width: 1860, height: 1080 })
    })

    it('never extends beyond the display', () => {
        expect(
            getDisplaySafeArea({
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                workArea: { x: -10, y: -10, width: 2000, height: 1200 },
                scaleFactor: 1
            })
        ).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
    })

    it('ignores a work area that makes no sense', () => {
        expect(
            getDisplaySafeArea({
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                workArea: { x: 0, y: 0, width: 0, height: 0 },
                scaleFactor: 1
            })
        ).toEqual({ x: 0, y: 0, width: 1920, height: 1080 })
    })
})

describe('stabilizeSafeArea', () => {
    const previous = { x: 0, y: 60, width: 3584, height: 1990 }

    it('uses the current safe area when there is no previous one', () => {
        expect(stabilizeSafeArea(undefined, previous, 32)).toBe(previous)
    })

    it('keeps the previous safe area when the Dock changes size slightly', () => {
        expect(stabilizeSafeArea(previous, { x: 0, y: 60, width: 3584, height: 1984 }, 32)).toBe(
            previous
        )
        expect(stabilizeSafeArea(previous, { x: 0, y: 60, width: 3584, height: 2022 }, 32)).toBe(
            previous
        )
    })

    it('uses the current safe area once an edge has moved further than the tolerance', () => {
        // Dock hidden
        const dockHidden = { x: 0, y: 60, width: 3584, height: 2180 }
        expect(stabilizeSafeArea(previous, dockHidden, 32)).toBe(dockHidden)
        // Dock moved to the left
        const dockOnLeft = { x: 140, y: 60, width: 3444, height: 2180 }
        expect(stabilizeSafeArea(previous, dockOnLeft, 32)).toBe(dockOnLeft)
        // Menu bar hidden: the top moves but the bottom stays put
        const menuBarHidden = { x: 0, y: 0, width: 3584, height: 2050 }
        expect(stabilizeSafeArea(previous, menuBarHidden, 32)).toBe(menuBarHidden)
    })

    it('compares against the safe area in use, not the last one seen', () => {
        // Several small changes in a row add up to a large one
        const step1 = stabilizeSafeArea(previous, { ...previous, height: 1970 }, 32)
        const step2 = stabilizeSafeArea(step1, { ...previous, height: 1950 }, 32)
        expect(step1).toBe(previous)
        expect(step2).toEqual({ ...previous, height: 1950 })
    })
})

describe('computeWallpaperLayout', () => {
    const canvas = getDisplayCanvas(NOTCHED_MAC)
    const safeArea = getDisplaySafeArea(NOTCHED_MAC)

    it('fits a full disk between the menu bar and the Dock', () => {
        const layout = computeWallpaperLayout(
            { width: 4320, height: 4320 },
            canvas,
            safeArea,
            ScalingOption.fit,
            1
        )
        expect(layout.canvas).toEqual(canvas)
        // The whole image is drawn
        expect(layout.source).toEqual({ x: 0, y: 0, width: 4320, height: 4320 })
        // As large as the safe area allows, and centered in it
        expect(layout.target).toEqual({ x: 638, y: 76, width: 1748, height: 1748 })
    })

    it('shrinks a full disk by the fit scale, keeping it centered in the safe area', () => {
        const layout = computeWallpaperLayout(
            { width: 4320, height: 4320 },
            canvas,
            safeArea,
            ScalingOption.fit,
            0.5
        )
        expect(layout.target).toEqual({ x: 1075, y: 513, width: 874, height: 874 })
    })

    it('scales a small full disk up to the safe area', () => {
        const layout = computeWallpaperLayout(
            { width: 928, height: 928 },
            canvas,
            safeArea,
            ScalingOption.fit,
            1
        )
        expect(layout.target.width).toBe(1748)
        expect(layout.target.height).toBe(1748)
    })

    it('fits within the width of a portrait display', () => {
        const layout = computeWallpaperLayout(
            { width: 4320, height: 4320 },
            { width: 1080, height: 1920 },
            { x: 0, y: 0, width: 1080, height: 1880 },
            ScalingOption.fit,
            1
        )
        expect(layout.target).toEqual({ x: 0, y: 400, width: 1080, height: 1080 })
    })

    it('never draws a fitted image outside the canvas', () => {
        for (const fitScale of [0.5, 0.63, 0.77, 0.9, 1]) {
            const { target } = computeWallpaperLayout(
                { width: 3712, height: 3712 },
                canvas,
                safeArea,
                ScalingOption.fit,
                fitScale
            )
            expect(target.x).toBeGreaterThanOrEqual(safeArea.x)
            expect(target.y).toBeGreaterThanOrEqual(safeArea.y)
            expect(target.x + target.width).toBeLessThanOrEqual(safeArea.x + safeArea.width)
            expect(target.y + target.height).toBeLessThanOrEqual(safeArea.y + safeArea.height)
        }
    })

    it('fills the whole display with a regional view, cropping the sides of a wider image', () => {
        const layout = computeWallpaperLayout(
            { width: 7200, height: 4320 },
            { width: 1920, height: 1200 },
            { x: 0, y: 0, width: 1920, height: 1160 },
            ScalingOption.fill,
            0.5
        )
        // The safe area and fit scale are ignored
        expect(layout.target).toEqual({ x: 0, y: 0, width: 1920, height: 1200 })
        expect(layout.source).toEqual({ x: 144, y: 0, width: 6912, height: 4320 })
    })

    it('crops the top and bottom of an image taller than the display', () => {
        const layout = computeWallpaperLayout(
            { width: 7200, height: 4320 },
            { width: 3440, height: 1440 },
            { x: 0, y: 0, width: 3440, height: 1440 },
            ScalingOption.fill,
            1
        )
        expect(layout.source).toEqual({ x: 0, y: 653, width: 7200, height: 3014 })
    })

    it('crops to the shape of the display', () => {
        const display = { width: 2560, height: 1440 }
        const { source } = computeWallpaperLayout(
            { width: 4800, height: 2880 },
            display,
            { x: 0, y: 0, width: 2560, height: 1440 },
            ScalingOption.fill,
            1
        )
        expect(source.width / source.height).toBeCloseTo(display.width / display.height, 2)
    })
})

describe('getWallpaperLayoutKey', () => {
    const canvas = { width: 3024, height: 1964 }
    const safeArea = { x: 0, y: 76, width: 3024, height: 1748 }

    it('changes with anything that affects a fitted image', () => {
        const key = getWallpaperLayoutKey(canvas, safeArea, ScalingOption.fit, 0.9)
        expect(getWallpaperLayoutKey(canvas, safeArea, ScalingOption.fit, 0.9)).toBe(key)
        expect(getWallpaperLayoutKey(canvas, safeArea, ScalingOption.fit, 0.8)).not.toBe(key)
        expect(
            getWallpaperLayoutKey(canvas, { ...safeArea, height: 1888 }, ScalingOption.fit, 0.9)
        ).not.toBe(key)
        expect(
            getWallpaperLayoutKey({ width: 2560, height: 1440 }, safeArea, ScalingOption.fit, 0.9)
        ).not.toBe(key)
        expect(getWallpaperLayoutKey(canvas, safeArea, ScalingOption.fill, 0.9)).not.toBe(key)
    })

    it('ignores the safe area and fit scale for images that fill the display', () => {
        const key = getWallpaperLayoutKey(canvas, safeArea, ScalingOption.fill, 0.9)
        expect(
            getWallpaperLayoutKey(canvas, { ...safeArea, height: 1888 }, ScalingOption.fill, 0.5)
        ).toBe(key)
    })
})
