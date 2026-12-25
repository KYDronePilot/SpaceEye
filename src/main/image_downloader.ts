// eslint-disable-next-line max-classes-per-file
import Axios, { CancelTokenSource } from 'axios'
import electronLog from 'electron-log'
import Fs from 'fs'
import fse from 'fs-extra'
import moment from 'moment'
import { Readable } from 'stream'
import { promisify } from 'util'

import { ImageSource } from '../shared/config_types'
import { DownloadedImage } from './downloaded_image'
import { FileDoesNotExistError, RequestCancelledError } from './errors'
import { UpdateLock } from './update_lock'

const log = electronLog.scope('image-downloader')

const existsAsync = promisify(Fs.exists)
const unlinkAsync = promisify(Fs.unlink)

// eslint-disable-next-line jsdoc/require-returns
/**
 * Download a file as a cancellable stream.
 *
 * @param url - URL to download
 * @param destPath - Destination file path to save to
 * @param cancelToken - Cancel token
 * @param onProgress - Called whenever the percentage downloaded value is updated
 */
async function downloadStream(
    url: string,
    destPath: string,
    cancelToken: CancelTokenSource,
    onProgress: (percentage?: number) => void
): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        Axios.get(url, {
            responseType: 'stream',
            cancelToken: cancelToken.token
        })
            .then(({ data, headers }) => {
                const writer = Fs.createWriteStream(destPath)
                const dataStream = data as Readable
                // Get the content size (if available)
                const contentLength = parseInt(
                    String((headers ?? {})['content-length'] ?? '-1'),
                    10
                )
                // If none found, signal that the download has begun indeterminately
                if (contentLength === -1) {
                    onProgress(-1)
                } else {
                    // If length found, set up to send percentage updates
                    let lengthDownloaded = 0
                    let previousPercentage = -1
                    // TODO: NOT TYPESAFE!!!!!!!!!
                    dataStream.on('data', chunk => {
                        lengthDownloaded += chunk.length
                        const percentage = Math.round((lengthDownloaded / contentLength) * 100)
                        // Only send an update if a percentage point changed
                        if (percentage !== previousPercentage) {
                            previousPercentage = percentage
                            onProgress(percentage)
                        }
                    })
                }
                dataStream.pipe(writer)
                let isCancelled = false
                let hasFailed = false
                // A download that breaks off part way (a dropped connection, for example) is
                // reported as an error on the stream
                dataStream.on('error', async error => {
                    // Axios also reports a cancellation this way, which is dealt with below
                    if (cancelToken.token.reason !== undefined || hasFailed) {
                        return
                    }
                    log.debug('Download failed for:', url)
                    hasFailed = true
                    dataStream.unpipe(writer)
                    writer.destroy()
                    // Delete partially downloaded file
                    if (await existsAsync(destPath)) {
                        log.debug('Deleting partially downloaded file:', destPath)
                        await unlinkAsync(destPath)
                    }
                    reject(error)
                })
                cancelToken.token.promise.then(async cancellation => {
                    log.debug('Download canceled for:', url)
                    isCancelled = true
                    dataStream.unpipe(writer)
                    writer.destroy()
                    // Delete partially downloaded file
                    if (await existsAsync(destPath)) {
                        log.debug('Deleting partially downloaded file:', destPath)
                        await unlinkAsync(destPath)
                    }
                    // Reported even if the file hadn't been created yet, so the caller isn't
                    // left waiting forever
                    reject(cancellation)
                })
                // Closing the file while it is still being written to (as cancelling and a
                // failed download both do) makes it report an error. With nothing listening,
                // that error would stop the whole app.
                writer.on('error', async error => {
                    if (isCancelled || hasFailed) {
                        return
                    }
                    // Anything else means the file couldn't be written
                    log.debug('Failed to write download to:', destPath)
                    hasFailed = true
                    dataStream.unpipe(writer)
                    dataStream.destroy()
                    if (await existsAsync(destPath)) {
                        log.debug('Deleting partially downloaded file:', destPath)
                        await unlinkAsync(destPath)
                    }
                    reject(error)
                })
                writer.on('close', () => {
                    // Signal that we are done downloading
                    onProgress(undefined)
                    if (!isCancelled && !hasFailed) {
                        resolve()
                    }
                })
            })
            .catch(error => {
                reject(error)
            })
    })
}

/**
 * Download an image, canceling any other downloads with the same lock key
 * already in progress.
 *
 * If 2 downloads have the same key and one is already in progress when the
 * other is called, the first will be canceled so the second can begin.
 *
 * If 2+ downloads all have different keys, they will be allowed to download
 * in parallel.
 *
 * @param image - Image to download
 * @param cancelToken - Cancel token for this download
 * @param lock - Active lock on the download pipeline
 * @param onProgress - Called whenever the percentage downloaded value is updated
 * @throws {RequestCancelledError} If request is cancelled
 * @returns Downloaded image information
 */
export async function downloadImage(
    image: ImageSource,
    cancelToken: CancelTokenSource,
    lock: UpdateLock,
    onProgress: (percentage?: number) => void
): Promise<DownloadedImage> {
    // FIXME: Don't leave as hardcoded jpg
    const downloadedImage = new DownloadedImage(image.id, moment.utc(), 'jpg')
    log.debug('Downloading image to:', downloadedImage.getDownloadPath())

    try {
        await downloadStream(image.url, downloadedImage.getDownloadPath(), cancelToken, onProgress)
        lock.destroyCancelToken(cancelToken)
    } catch (error) {
        lock.destroyCancelToken(cancelToken)
        // Throw special error if request is cancelled
        if (Axios.isCancel(error)) {
            log.debug('Download cancelled for image:', image.id)
            throw new RequestCancelledError()
        }
        log.debug('Unknown error while downloading image:', image.id)
        // Rethrow if not
        throw error
    }
    // Sanity check to make sure the image actually exists
    if (await existsAsync(downloadedImage.getDownloadPath())) {
        log.debug('Successfully downloaded image:', image.id)
        await fse.rename(downloadedImage.getDownloadPath(), downloadedImage.getPath())
        return downloadedImage
    }
    // Else, throw an error
    log.debug("Image file doesn't exist at:", downloadedImage.getPath())
    throw new FileDoesNotExistError(
        `Downloaded image "${downloadedImage.getPath()}" does not exist`
    )
}
