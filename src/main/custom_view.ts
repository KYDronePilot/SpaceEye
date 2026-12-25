/**
 * For producing the cropped images used by custom views.
 */
import { nativeImage } from 'electron'
import electronLog from 'electron-log'
import fse from 'fs-extra'

import { CropRegion, cropRegionToPixels, CustomView } from '../shared/custom_views'
import { DownloadedImage } from './downloaded_image'
import { FileDoesNotExistError } from './errors'

const log = electronLog.scope('custom-view')

// JPEG quality of cropped wallpaper images (high, since the source is already a JPEG)
const WALLPAPER_JPEG_QUALITY = 95

// JPEG quality of cropped thumbnails
const THUMBNAIL_JPEG_QUALITY = 85

// Size cropped thumbnails are scaled down to cover (2x the size they are displayed at)
const THUMBNAIL_WIDTH = 400
const THUMBNAIL_HEIGHT = 240

/**
 * Get the image a custom view's crop of a downloaded image is (or would be)
 * stored as.
 *
 * Cropped images are stored like downloaded images, using the custom view's ID
 * in place of an image ID and the timestamp of the image that was cropped. This
 * way, they get cleaned up along with the images they were cropped from.
 *
 * @param source - Downloaded image being cropped
 * @param customView - Custom view the crop is for
 * @returns Cropped image (which may not exist yet)
 */
export function getCroppedImage(source: DownloadedImage, customView: CustomView): DownloadedImage {
    return new DownloadedImage(customView.id, source.timestamp, 'jpg')
}

/**
 * Crop a downloaded full disk image to a custom view, if not already done.
 *
 * @param source - Downloaded image to crop
 * @param customView - Custom view to crop the image to
 * @throws {FileDoesNotExistError} if the downloaded image can't be read
 * @returns Cropped image
 */
export async function cropImageToCustomView(
    source: DownloadedImage,
    customView: CustomView
): Promise<DownloadedImage> {
    const croppedImage = getCroppedImage(source, customView)
    if (await fse.pathExists(croppedImage.getPath())) {
        log.debug('Image already cropped:', croppedImage.getPath())
        return croppedImage
    }
    log.debug(`Cropping "${source.getPath()}" for custom view ${customView.id}`)
    const image = nativeImage.createFromPath(source.getPath())
    if (image.isEmpty()) {
        throw new FileDoesNotExistError(`Unable to read image "${source.getPath()}" to crop it`)
    }
    const { width, height } = image.getSize()
    const data = image
        .crop(cropRegionToPixels(customView.crop, width, height))
        .toJPEG(WALLPAPER_JPEG_QUALITY)
    // Write to a temporary path first so a partially written image is never used
    await fse.writeFile(croppedImage.getDownloadPath(), data)
    await fse.rename(croppedImage.getDownloadPath(), croppedImage.getPath())
    log.debug('Cropped image saved to:', croppedImage.getPath())
    return croppedImage
}

/**
 * Crop an image to use as the thumbnail of a custom view.
 *
 * @param data - Encoded image to crop
 * @param crop - Region to crop the image to
 * @returns Data URL of the cropped image, or `undefined` if the image can't be read
 */
export function cropThumbnail(data: Buffer, crop: CropRegion): string | undefined {
    const image = nativeImage.createFromBuffer(data)
    if (image.isEmpty()) {
        return undefined
    }
    const size = image.getSize()
    let thumbnail = image.crop(cropRegionToPixels(crop, size.width, size.height))
    // Scale down to the smallest size that still covers the thumbnail area
    const { width, height } = thumbnail.getSize()
    const scale = Math.max(THUMBNAIL_WIDTH / width, THUMBNAIL_HEIGHT / height)
    if (scale < 1) {
        thumbnail = thumbnail.resize({
            width: Math.round(width * scale),
            height: Math.round(height * scale),
            quality: 'best'
        })
    }
    return `data:image/jpeg;base64,${thumbnail.toJPEG(THUMBNAIL_JPEG_QUALITY).toString('base64')}`
}
