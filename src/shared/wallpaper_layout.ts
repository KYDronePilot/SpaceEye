/**
 * Geometry for composing the wallpaper image of a display, shared by the main
 * and renderer processes.
 *
 * SpaceEye draws each display's wallpaper itself (on a black canvas the exact
 * size of the display) rather than leaving scaling and background fill to the
 * operating system.
 */
import { ScalingOption } from './config_types'
import { clamp, PixelRegion } from './custom_views'

/**
 * Size of something in pixels.
 */
export interface PixelSize {
    width: number
    height: number
}

/**
 * Rectangle in the coordinates Electron reports displays in.
 */
export interface DisplayRectangle {
    x: number
    y: number
    width: number
    height: number
}

/**
 * The parts of an Electron `Display` needed to lay out its wallpaper.
 */
export interface DisplayGeometry {
    /**
     * Identifier of the display, if it has one
     */
    id?: number

    /**
     * The whole display
     */
    bounds: DisplayRectangle

    /**
     * The part of the display not taken up by the menu bar (including a notch),
     * Dock or taskbar
     */
    workArea: DisplayRectangle

    /**
     * How many physical pixels each unit of `bounds` and `workArea` covers
     */
    scaleFactor: number
}

/**
 * How a source image is drawn to make a display's wallpaper.
 */
export interface WallpaperLayout {
    /**
     * Size of the wallpaper image (the display in physical pixels)
     */
    canvas: PixelSize

    /**
     * Region of the source image that is drawn
     */
    source: PixelRegion

    /**
     * Where on the canvas the source region is drawn. The rest of the canvas is
     * black.
     */
    target: PixelRegion
}

/**
 * Smallest and largest size of a `fit` image, as a fraction of the space
 * available to it, and the size used until the user changes it.
 */
export const MIN_FIT_SCALE = 0.5
export const MAX_FIT_SCALE = 1
export const DEFAULT_FIT_SCALE = 1

/**
 * A safe area smaller than this fraction of the display (in either direction)
 * is treated as bogus and ignored.
 */
const MIN_SAFE_AREA_FRACTION = 0.5

/**
 * How far any edge of a display's safe area can move (in the units the display
 * is measured in, before its scale factor) without its wallpaper being laid out
 * again.
 *
 * The macOS Dock grows and shrinks by a few points as apps are opened and
 * closed. Following every one of those changes would make a full disk shift by
 * a pixel or two each time.
 */
export const SAFE_AREA_TOLERANCE = 16

/**
 * Force a fit scale to be a number in the allowed range.
 *
 * @param value - Value to sanitize
 * @returns Valid fit scale
 */
export function sanitizeFitScale(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return DEFAULT_FIT_SCALE
    }
    return clamp(value, MIN_FIT_SCALE, MAX_FIT_SCALE)
}

/**
 * Get the size of a display's wallpaper in physical pixels.
 *
 * @param display - Display to get the size of
 * @returns Size of the wallpaper image for the display
 */
export function getDisplayCanvas(display: DisplayGeometry): PixelSize {
    return {
        width: Math.max(1, Math.round(display.bounds.width * display.scaleFactor)),
        height: Math.max(1, Math.round(display.bounds.height * display.scaleFactor))
    }
}

/**
 * Get the region of a display's wallpaper that nothing is drawn over: the area
 * clear of the menu bar (and a notch), the Dock, and the taskbar.
 *
 * @param display - Display to get the safe area of
 * @returns Safe area in physical pixels, relative to the top left of the display
 */
export function getDisplaySafeArea(display: DisplayGeometry): PixelRegion {
    const canvas = getDisplayCanvas(display)
    const { bounds, workArea, scaleFactor } = display
    const left = clamp(Math.round((workArea.x - bounds.x) * scaleFactor), 0, canvas.width)
    const top = clamp(Math.round((workArea.y - bounds.y) * scaleFactor), 0, canvas.height)
    const right = clamp(
        Math.round((workArea.x + workArea.width - bounds.x) * scaleFactor),
        left,
        canvas.width
    )
    const bottom = clamp(
        Math.round((workArea.y + workArea.height - bounds.y) * scaleFactor),
        top,
        canvas.height
    )
    // If the work area makes no sense, use the whole display
    if (
        right - left < canvas.width * MIN_SAFE_AREA_FRACTION ||
        bottom - top < canvas.height * MIN_SAFE_AREA_FRACTION
    ) {
        return { x: 0, y: 0, width: canvas.width, height: canvas.height }
    }
    return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Keep using the safe area a display's wallpaper was last laid out with, unless
 * the safe area has changed by more than a tolerance.
 *
 * @param previous - Safe area last used for the display, if any
 * @param current - Safe area of the display now
 * @param tolerance - How far (in pixels) any edge can have moved for the
 * previous safe area to still be used
 * @returns Safe area to lay the wallpaper out with
 */
export function stabilizeSafeArea(
    previous: PixelRegion | undefined,
    current: PixelRegion,
    tolerance: number
): PixelRegion {
    if (previous === undefined) {
        return current
    }
    const edges = (region: PixelRegion) => [
        region.x,
        region.y,
        region.x + region.width,
        region.y + region.height
    ]
    const currentEdges = edges(current)
    const isCloseEnough = edges(previous).every(
        (edge, i) => Math.abs(edge - currentEdges[i]) <= tolerance
    )
    return isCloseEnough ? previous : current
}

/**
 * Work out how to draw an image as the wallpaper of a display.
 *
 * - `fill` images (regional views) cover the whole display. Whatever doesn't
 *   fit the display's shape is cropped off equally on both sides.
 * - `fit` images (full disks) are shown whole, centered in the safe area, so
 *   nothing covers the edge of the disk. `fitScale` shrinks them further.
 *
 * @param image - Size of the source image
 * @param canvas - Size of the wallpaper (the display in physical pixels)
 * @param safeArea - Region of the canvas nothing is drawn over
 * @param scaling - How the image should be scaled
 * @param fitScale - Size of a `fit` image as a fraction of the safe area
 * @returns Layout of the wallpaper
 */
export function computeWallpaperLayout(
    image: PixelSize,
    canvas: PixelSize,
    safeArea: PixelRegion,
    scaling: ScalingOption,
    fitScale: number
): WallpaperLayout {
    if (scaling === ScalingOption.fill) {
        // Largest centered region of the image with the same shape as the canvas
        const canvasRatio = canvas.width / canvas.height
        let { width, height } = image
        if (image.width / image.height > canvasRatio) {
            width = clamp(Math.round(image.height * canvasRatio), 1, image.width)
        } else {
            height = clamp(Math.round(image.width / canvasRatio), 1, image.height)
        }
        return {
            canvas,
            source: {
                x: Math.round((image.width - width) / 2),
                y: Math.round((image.height - height) / 2),
                width,
                height
            },
            target: { x: 0, y: 0, width: canvas.width, height: canvas.height }
        }
    }
    // Largest size at which the whole image is within the safe area, then scaled down
    const scale =
        Math.min(safeArea.width / image.width, safeArea.height / image.height) *
        sanitizeFitScale(fitScale)
    const width = clamp(Math.round(image.width * scale), 1, safeArea.width)
    const height = clamp(Math.round(image.height * scale), 1, safeArea.height)
    return {
        canvas,
        source: { x: 0, y: 0, width: image.width, height: image.height },
        target: {
            x: safeArea.x + Math.round((safeArea.width - width) / 2),
            y: safeArea.y + Math.round((safeArea.height - height) / 2),
            width,
            height
        }
    }
}

/**
 * Get a string identifying everything about a display and the settings that
 * affects how an image is drawn as its wallpaper. Wallpapers composed with the
 * same key from the same image are identical.
 *
 * @param canvas - Size of the wallpaper
 * @param safeArea - Region of the canvas nothing is drawn over
 * @param scaling - How the image is scaled
 * @param fitScale - Size of a `fit` image as a fraction of the safe area
 * @returns Key for the layout
 */
export function getWallpaperLayoutKey(
    canvas: PixelSize,
    safeArea: PixelRegion,
    scaling: ScalingOption,
    fitScale: number
): string {
    // The safe area and fit scale make no difference to images that fill the display
    if (scaling === ScalingOption.fill) {
        return `fill:${canvas.width}x${canvas.height}`
    }
    return [
        'fit',
        `${canvas.width}x${canvas.height}`,
        `${safeArea.x},${safeArea.y},${safeArea.width}x${safeArea.height}`,
        sanitizeFitScale(fitScale).toFixed(3)
    ].join(':')
}
