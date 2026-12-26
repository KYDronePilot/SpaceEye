import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'

import {
    GET_VIEW_DOWNLOAD_TIME,
    VIEW_DOWNLOAD_PROGRESS,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../../shared/IpcDefinitions'

/**
 * How long the progress of a download stays on screen after the download is
 * done, giving the desktop time to change.
 */
const PROGRESS_LINGER_TIME = 400

/**
 * How often the current time is read again, so that anything said about it
 * ("next image in about 6 min") stays right.
 */
const CLOCK_INTERVAL = 20 * 1000

export interface ViewDownload {
    /**
     * When the image on the desktop was downloaded, in milliseconds, once that
     * is known
     */
    downloadedAt?: number
    /**
     * Progress of a download that is under way, from 0 to 100, or -1 while it
     * is not known
     */
    downloadPercentage?: number
    /**
     * Current time, in milliseconds
     */
    now: number
}

/**
 * Follow the downloads of the view that is on the desktop.
 *
 * @param viewId - ID of the view on the desktop, if there is one
 * @returns When its image was downloaded, and the progress of a new download
 */
export function useViewDownload(viewId: number | undefined): ViewDownload {
    const [downloadedAt, setDownloadedAt] = React.useState<number | undefined>(undefined)
    const [downloadPercentage, setDownloadPercentage] = React.useState<number | undefined>(
        undefined
    )
    const [now, setNow] = React.useState(() => Date.now())

    React.useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), CLOCK_INTERVAL)
        return () => clearInterval(timer)
    }, [])

    React.useEffect(() => {
        setDownloadedAt(undefined)
        setDownloadPercentage(undefined)
        if (viewId === undefined) {
            return undefined
        }
        let isCurrent = true
        let lingerTimer: NodeJS.Timeout | undefined

        const updateDownloadTime = async () => {
            const time = await ipc.callMain<number, number | undefined>(
                GET_VIEW_DOWNLOAD_TIME,
                viewId
            )
            if (isCurrent) {
                setDownloadedAt(time)
                setNow(Date.now())
            }
        }

        const cancelProgressSub = ipc.answerMain<number | undefined>(
            `${VIEW_DOWNLOAD_PROGRESS}_${viewId}`,
            percentage => {
                if (lingerTimer !== undefined) {
                    clearTimeout(lingerTimer)
                    lingerTimer = undefined
                }
                if (percentage !== undefined) {
                    setDownloadPercentage(percentage)
                    return
                }
                lingerTimer = setTimeout(() => {
                    if (isCurrent) {
                        setDownloadPercentage(undefined)
                        updateDownloadTime()
                    }
                }, PROGRESS_LINGER_TIME)
            }
        )
        const cancelVisibilitySub = ipc.answerMain<boolean>(
            VISIBILITY_CHANGE_ALERT_CHANNEL,
            visible => {
                if (visible) {
                    updateDownloadTime()
                }
            }
        )
        updateDownloadTime()

        return () => {
            isCurrent = false
            if (lingerTimer !== undefined) {
                clearTimeout(lingerTimer)
            }
            cancelProgressSub()
            cancelVisibilitySub()
        }
    }, [viewId])

    return { downloadedAt, downloadPercentage, now }
}
