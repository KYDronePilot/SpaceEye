/**
 * Types and helpers for custom views, shared by the main and renderer processes.
 *
 * A custom view is a user-defined crop of a satellite's full disk view.
 */
import { ImageSource, SatelliteView } from './config_types'
import { t } from './localization'

/**
 * Region of an image, with all values as fractions (0 to 1) of the image's
 * width (`x`, `width`) and height (`y`, `height`).
 */
export interface CropRegion {
    x: number
    y: number
    width: number
    height: number
}

/**
 * Region of an image in pixels.
 */
export interface PixelRegion {
    x: number
    y: number
    width: number
    height: number
}

/**
 * A view created by the user by cropping a full disk view.
 */
export interface CustomView {
    id: number
    name: string
    /**
     * ID of the full disk view the custom view is cropped from
     */
    sourceViewId: number
    crop: CropRegion
}

export interface CreateCustomViewIpcRequest {
    sourceViewId: number
    crop: CropRegion
}

export interface UpdateCustomViewIpcRequest {
    /**
     * ID of the custom view to change
     */
    viewId: number
    sourceViewId: number
    crop: CropRegion
}

/**
 * Custom view IDs start here so they can never collide with the IDs of views
 * (or images) in the satellite config.
 */
export const CUSTOM_VIEW_ID_OFFSET = 1000000

/**
 * Smallest width/height a crop region can have, as a fraction of the image.
 */
export const MIN_CROP_SIZE = 0.1

/**
 * Check whether a view ID belongs to a custom view.
 *
 * @param viewId - ID of the view
 * @returns Whether the ID is a custom view ID
 */
export function isCustomViewId(viewId: number): boolean {
    return viewId >= CUSTOM_VIEW_ID_OFFSET
}

/**
 * Get the ID to give a custom view that is being created or changed.
 *
 * IDs are never reused, not even by a view whose region changes, so images
 * cropped for one region can't be mistaken for those of another.
 *
 * @param customViews - Custom views that exist
 * @param nextId - Lowest ID never given out so far, if known
 * @returns ID no custom view has had before
 */
export function getNextCustomViewId(customViews: CustomView[], nextId = 0): number {
    return Math.max(CUSTOM_VIEW_ID_OFFSET, nextId, ...customViews.map(view => view.id + 1))
}

/**
 * Get the name to give a new custom view: "Custom" followed by the lowest
 * number that isn't taken.
 *
 * The name is in the user's language, and stays as it is from then on.
 *
 * @param customViews - Custom views that exist
 * @returns Name no existing custom view has
 */
export function getNewCustomViewName(customViews: CustomView[]): string {
    const names = new Set(customViews.map(view => view.name))
    let number = 1
    while (names.has(t('Custom {number}', { number }))) {
        number += 1
    }
    return t('Custom {number}', { number })
}

/**
 * Check whether a view is a full disk view (the only kind custom views can be
 * created from).
 *
 * @param view - View to check
 * @returns Whether the view is a full disk view
 */
export function isFullDiskView(view: SatelliteView): boolean {
    return view.name.trim().toLowerCase() === 'full disk'
}

/**
 * Get the highest resolution image source of a view.
 *
 * Custom views always use this image (8k for most satellites), since cropping
 * leaves only a fraction of its pixels.
 *
 * @param view - View to get the image source for
 * @returns Highest resolution image source
 */
export function getLargestImageSource(view: SatelliteView): ImageSource {
    return view.imageSources.reduce((largest, source) =>
        source.dimensions[0] * source.dimensions[1] > largest.dimensions[0] * largest.dimensions[1]
            ? source
            : largest
    )
}

/**
 * Get the smallest image source of a view that is at least a certain width.
 *
 * @param view - View to get the image source for
 * @param minWidth - Minimum width of the image in pixels
 * @returns Smallest image source that is wide enough, else the widest one
 */
export function getImageSourceWithWidth(view: SatelliteView, minWidth: number): ImageSource {
    const sources = [...view.imageSources].sort((a, b) => a.dimensions[0] - b.dimensions[0])
    return sources.find(source => source.dimensions[0] >= minWidth) ?? sources[sources.length - 1]
}

/**
 * Limit a value to a range.
 *
 * @param value - Value to limit
 * @param min - Lowest allowed value
 * @param max - Highest allowed value
 * @returns Value within the range
 */
export function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}

/**
 * Force a crop region to be within the image and no smaller than the minimum
 * crop size.
 *
 * @param crop - Crop region to sanitize
 * @returns Valid crop region
 */
export function sanitizeCropRegion(crop: CropRegion): CropRegion {
    const toNumber = (value: number, fallback: number) =>
        Number.isFinite(value) ? value : fallback
    const width = clamp(toNumber(crop.width, 1), MIN_CROP_SIZE, 1)
    const height = clamp(toNumber(crop.height, 1), MIN_CROP_SIZE, 1)
    return {
        x: clamp(toNumber(crop.x, 0), 0, 1 - width),
        y: clamp(toNumber(crop.y, 0), 0, 1 - height),
        width,
        height
    }
}

/**
 * Convert a crop region to the pixels it covers in an image.
 *
 * @param crop - Crop region
 * @param imageWidth - Width of the image in pixels
 * @param imageHeight - Height of the image in pixels
 * @returns Region in pixels, always within the image and at least 1x1
 */
export function cropRegionToPixels(
    crop: CropRegion,
    imageWidth: number,
    imageHeight: number
): PixelRegion {
    const x = clamp(Math.round(crop.x * imageWidth), 0, imageWidth - 1)
    const y = clamp(Math.round(crop.y * imageHeight), 0, imageHeight - 1)
    return {
        x,
        y,
        width: clamp(Math.round(crop.width * imageWidth), 1, imageWidth - x),
        height: clamp(Math.round(crop.height * imageHeight), 1, imageHeight - y)
    }
}

/**
 * Part of a crop region being dragged: the whole region (`move`) or one of its
 * edges/corners, named by compass direction.
 */
export type CropDragTarget = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/**
 * Compute the crop region resulting from dragging part of it.
 *
 * @param start - Crop region when the drag started
 * @param target - Part of the crop region being dragged
 * @param dx - Horizontal distance dragged, as a fraction of the image width
 * @param dy - Vertical distance dragged, as a fraction of the image height
 * @returns New crop region, kept within the image and above the minimum size
 */
export function dragCropRegion(
    start: CropRegion,
    target: CropDragTarget,
    dx: number,
    dy: number
): CropRegion {
    if (target === 'move') {
        return {
            ...start,
            x: clamp(start.x + dx, 0, 1 - start.width),
            y: clamp(start.y + dy, 0, 1 - start.height)
        }
    }
    let left = start.x
    let top = start.y
    let right = start.x + start.width
    let bottom = start.y + start.height
    if (target.includes('w')) {
        left = clamp(left + dx, 0, right - MIN_CROP_SIZE)
    }
    if (target.includes('e')) {
        right = clamp(right + dx, left + MIN_CROP_SIZE, 1)
    }
    if (target.includes('n')) {
        top = clamp(top + dy, 0, bottom - MIN_CROP_SIZE)
    }
    if (target.includes('s')) {
        bottom = clamp(bottom + dy, top + MIN_CROP_SIZE, 1)
    }
    return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Get a centered crop region with a particular aspect ratio.
 *
 * @param aspectRatio - Width / height of the region in pixels (the image is
 * assumed to be square, as full disk images are)
 * @param size - Size of the region's longest side, as a fraction of the image
 * @returns Centered crop region
 */
export function getCenteredCropRegion(aspectRatio: number, size = 0.5): CropRegion {
    const ratio = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : 1
    const width = ratio >= 1 ? size : size * ratio
    const height = ratio >= 1 ? size / ratio : size
    return sanitizeCropRegion({ x: (1 - width) / 2, y: (1 - height) / 2, width, height })
}
