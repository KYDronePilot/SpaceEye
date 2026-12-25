/**
 * For composing the image set as the wallpaper of each display.
 *
 * Rather than handing a satellite image to the operating system to scale and
 * pad, SpaceEye draws the image on a black canvas the exact size of the
 * display. This keeps full disks clear of the menu bar (and notch), Dock and
 * taskbar, lets their size be adjusted, and means the background around them is
 * always black, whatever fill color the operating system is using.
 */
import { createHash } from 'crypto'
import { nativeImage } from 'electron'
import electronLog from 'electron-log'
import fse from 'fs-extra'
import moment from 'moment'
import Path from 'path'

import { ScalingOption } from '../shared/config_types'
import { PixelRegion } from '../shared/custom_views'
import {
    computeWallpaperLayout,
    DisplayGeometry,
    getDisplayCanvas,
    getDisplaySafeArea,
    getWallpaperLayoutKey,
    PixelSize,
    SAFE_AREA_TOLERANCE,
    stabilizeSafeArea,
    WallpaperLayout
} from '../shared/wallpaper_layout'
import { IMAGE_RETENTION_TIME, LOCK_TIMEOUT } from './consts'
import { FileDoesNotExistError } from './errors'
import { IMAGES_DIR } from './paths'

const log = electronLog.scope('wallpaper-composer')

// JPEG quality of composed wallpapers (high, since the source is already a JPEG)
const WALLPAPER_JPEG_QUALITY = 95

// Changing this makes wallpapers composed by earlier versions of this code be composed again
const COMPOSER_VERSION = 1

// Number of characters of the layout hash used in file names
const LAYOUT_HASH_LENGTH = 10

// One pixel of opaque black. Every channel but alpha is 0, so the channel order doesn't matter
const OPAQUE_BLACK = Buffer.from([0, 0, 0, 255])

// Safe area each display's wallpaper was last laid out with, by display ID and size
const lastSafeAreas = new Map<string, PixelRegion>()

// Names of composed wallpapers: the name of the image they were composed from (image/view ID
// and timestamp), then the hash of the layout they were composed with
const COMPOSED_FILE_REGEX = new RegExp(
    `^(\\d+-(\\d+))-[0-9a-f]{${LAYOUT_HASH_LENGTH}}\\.jpg(\\.download)?$`
)

/**
 * Get the path the wallpaper composed from an image for a layout is (or would
 * be) stored at.
 *
 * Composed wallpapers are stored next to the image they were composed from,
 * under the same name plus a hash of the layout.
 *
 * @param sourcePath - Path to the image the wallpaper is composed from
 * @param layoutKey - Key of the layout the wallpaper is composed with
 * @returns Path to the composed wallpaper (which may not exist yet)
 */
export function getComposedWallpaperPath(sourcePath: string, layoutKey: string): string {
    const hash = createHash('sha1')
        .update(`${COMPOSER_VERSION}:${layoutKey}`)
        .digest('hex')
        .slice(0, LAYOUT_HASH_LENGTH)
    const { dir, name } = Path.parse(sourcePath)
    return Path.join(dir, `${name}-${hash}.jpg`)
}

/**
 * Draw an image on a black canvas.
 *
 * @param image - Image to draw, already at the size it should be drawn at
 * @param canvas - Size of the canvas
 * @param x - Where on the canvas the left of the image goes
 * @param y - Where on the canvas the top of the image goes
 * @throws {Error} if the pixels of the image can't be read as expected
 * @returns Canvas with the image drawn on it
 */
function drawOnBlackCanvas(
    image: Electron.NativeImage,
    canvas: PixelSize,
    x: number,
    y: number
): Electron.NativeImage {
    const { width, height } = image.getSize()
    const pixels = image.toBitmap()
    // 4 bytes per pixel, with no padding between rows
    if (pixels.length !== width * height * 4) {
        throw new Error(
            `Unexpected bitmap size for a ${width}x${height} image: ${pixels.length} bytes`
        )
    }
    const canvasPixels = Buffer.alloc(canvas.width * canvas.height * 4, OPAQUE_BLACK)
    // Only the part of the image that is on the canvas can be copied
    const left = Math.max(x, 0)
    const top = Math.max(y, 0)
    const right = Math.min(x + width, canvas.width)
    const bottom = Math.min(y + height, canvas.height)
    for (let row = top; row < bottom; row += 1) {
        const sourceStart = ((row - y) * width + (left - x)) * 4
        pixels.copy(
            canvasPixels,
            (row * canvas.width + left) * 4,
            sourceStart,
            sourceStart + (right - left) * 4
        )
    }
    return nativeImage.createFromBitmap(canvasPixels, {
        width: canvas.width,
        height: canvas.height
    })
}

/**
 * Draw an image as a wallpaper.
 *
 * @param image - Image to draw
 * @param layout - How the image should be drawn
 * @returns Wallpaper image
 */
function drawWallpaper(image: Electron.NativeImage, layout: WallpaperLayout): Electron.NativeImage {
    const { canvas, source, target } = layout
    const size = image.getSize()
    let drawn = image
    // Crop to the part of the image that is shown, if it isn't all of it
    if (
        source.x !== 0 ||
        source.y !== 0 ||
        source.width !== size.width ||
        source.height !== size.height
    ) {
        drawn = drawn.crop(source)
    }
    if (source.width !== target.width || source.height !== target.height) {
        drawn = drawn.resize({ width: target.width, height: target.height, quality: 'best' })
    }
    // No canvas is needed if the image covers all of it
    const drawnSize = drawn.getSize()
    if (
        target.x === 0 &&
        target.y === 0 &&
        drawnSize.width === canvas.width &&
        drawnSize.height === canvas.height
    ) {
        return drawn
    }
    return drawOnBlackCanvas(drawn, canvas, target.x, target.y)
}

/**
 * Compose the wallpaper of a display from an image, if not already done.
 *
 * The result depends only on the image, the size and safe area of the display,
 * and the settings, so displays that match share a wallpaper, and nothing is
 * composed again until one of those changes (by more than a little, in the
 * case of the safe area).
 *
 * @param sourcePath - Path to the image to make the wallpaper from
 * @param display - Display the wallpaper is for
 * @param scaling - Whether the image should fill the display or fit within it
 * @param fitScale - Size of an image that fits within the display, as a
 * fraction of the space available to it
 * @throws {FileDoesNotExistError} if the image can't be read
 * @returns Path to the composed wallpaper
 */
export async function composeWallpaper(
    sourcePath: string,
    display: DisplayGeometry,
    scaling: ScalingOption,
    fitScale: number
): Promise<string> {
    const canvas = getDisplayCanvas(display)
    // Small changes to the safe area (the Dock resizing as apps open and close) are ignored, so
    // the wallpaper doesn't keep shifting slightly
    const displayKey = `${display.id ?? ''}:${canvas.width}x${canvas.height}`
    const safeArea = stabilizeSafeArea(
        lastSafeAreas.get(displayKey),
        getDisplaySafeArea(display),
        SAFE_AREA_TOLERANCE * display.scaleFactor
    )
    lastSafeAreas.set(displayKey, safeArea)
    const layoutKey = getWallpaperLayoutKey(canvas, safeArea, scaling, fitScale)
    const composedPath = getComposedWallpaperPath(sourcePath, layoutKey)
    if (await fse.pathExists(composedPath)) {
        return composedPath
    }
    log.debug(`Composing "${sourcePath}" as a wallpaper with layout "${layoutKey}"`)
    const startTime = Date.now()
    const image = nativeImage.createFromPath(sourcePath)
    if (image.isEmpty()) {
        throw new FileDoesNotExistError(`Unable to read image "${sourcePath}" to compose it`)
    }
    const layout = computeWallpaperLayout(image.getSize(), canvas, safeArea, scaling, fitScale)
    const data = drawWallpaper(image, layout).toJPEG(WALLPAPER_JPEG_QUALITY)
    // Write to a temporary path first so a partially written image is never used
    const temporaryPath = `${composedPath}.download`
    await fse.writeFile(temporaryPath, data)
    await fse.rename(temporaryPath, composedPath)
    log.debug(`Composed wallpaper saved to "${composedPath}" in ${Date.now() - startTime} ms`)
    return composedPath
}

/**
 * Check whether a file was last written to long enough ago that nothing can
 * still be writing it.
 *
 * @param path - Path to the file
 * @returns Whether the file has been abandoned
 */
async function isAbandoned(path: string): Promise<boolean> {
    try {
        // Nothing is written for longer than an update can hold its lock
        return Date.now() - (await fse.stat(path)).mtimeMs > LOCK_TIMEOUT
    } catch (error) {
        // Already gone
        return false
    }
}

/**
 * Delete composed wallpapers that are no longer needed: those that are too old,
 * were composed from an image that has since been deleted, or were never
 * finished.
 */
export async function cleanUpComposedWallpapers(): Promise<void> {
    const files = await fse.readdir(IMAGES_DIR)
    const now = moment.utc()
    const shouldDelete = await Promise.all(
        files.map(async file => {
            const match = file.match(COMPOSED_FILE_REGEX)
            if (match === null) {
                return false
            }
            const [, sourceName, timestamp, unfinished] = match
            // A wallpaper still being written by another update must be left alone
            if (unfinished !== undefined) {
                return isAbandoned(Path.join(IMAGES_DIR, file))
            }
            return (
                now.diff(moment(parseInt(timestamp, 10)), 'minutes') > IMAGE_RETENTION_TIME ||
                !files.includes(`${sourceName}.jpg`)
            )
        })
    )
    const filesToDelete = files.filter((_, i) => shouldDelete[i])
    log.debug('Deleting composed wallpapers:', filesToDelete)
    await Promise.all(filesToDelete.map(file => fse.remove(Path.join(IMAGES_DIR, file))))
}
