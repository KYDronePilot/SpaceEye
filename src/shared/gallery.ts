/**
 * What the gallery of views shows, kept apart from how it is drawn.
 */

/**
 * Kind of a view:
 *
 * - `full-disk`: The whole face of the Earth a satellite sees
 * - `region`: Part of it, as offered by the satellite's operator
 * - `custom`: Part of it, as cropped by the user
 */
export type ViewKind = 'full-disk' | 'region' | 'custom'

/**
 * Choice of which views the gallery lists.
 */
export type ViewFilter = 'all' | ViewKind

/**
 * Filters in the order they are offered, with their labels.
 */
export const VIEW_FILTERS: { id: ViewFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'full-disk', label: 'Full disk' },
    { id: 'region', label: 'Regions' },
    { id: 'custom', label: 'Custom' }
]

/**
 * Check whether a view of a kind is listed under a filter.
 *
 * @param filter - Filter that is chosen
 * @param kind - Kind of the view
 * @returns Whether the view is listed
 */
export function matchesViewFilter(filter: ViewFilter, kind: ViewKind): boolean {
    return filter === 'all' || filter === kind
}

/**
 * How the view on the desktop is doing:
 *
 * - `none`: No view has been chosen
 * - `live`: The image is up to date
 * - `working`: A new image is being downloaded
 * - `backup`: An older image is standing in for the live one
 */
export type ViewStatusKind = 'none' | 'live' | 'working' | 'backup'

export interface ViewStatus {
    kind: ViewStatusKind
    /**
     * One line saying how the view is doing
     */
    text: string
}

export interface ViewStatusInput {
    /**
     * Whether a view has been chosen
     */
    hasView: boolean
    /**
     * Current time, in milliseconds
     */
    now: number
    /**
     * When the image on the desktop was downloaded, in milliseconds
     */
    downloadedAt?: number
    /**
     * How often the view gets a new image, in seconds
     */
    updateInterval?: number
    /**
     * Progress of a download that is under way, from 0 to 100, or -1 while it
     * is not known
     */
    downloadPercentage?: number
    /**
     * Whether an image from an earlier day is standing in for the live one
     */
    isBackup?: boolean
    /**
     * Say when the image was downloaded, where there is room for it
     */
    showAge?: boolean
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

/**
 * Put a length of time into words, to the nearest sensible unit.
 *
 * @param minutes - Length of time in whole minutes (at least 1)
 * @returns Words such as "6 min" or "2 hr"
 */
function formatDuration(minutes: number): string {
    if (minutes < 60) {
        return `${minutes} min`
    }
    return `${Math.round(minutes / 60)} hr`
}

/**
 * Say when the next image is due.
 *
 * The app looks for a new image once a minute, and downloads one as soon as
 * the image it has is older than the view's update interval.
 *
 * @param now - Current time, in milliseconds
 * @param downloadedAt - When the image on the desktop was downloaded
 * @param updateInterval - How often the view gets a new image, in seconds
 * @returns Words such as "next image in about 6 min"
 */
export function describeNextImage(
    now: number,
    downloadedAt: number,
    updateInterval: number
): string {
    const remaining = downloadedAt + updateInterval * 1000 - now
    if (remaining <= 0) {
        return 'next image any moment'
    }
    if (remaining > 24 * HOUR) {
        // Only seen if the clock was changed
        return 'next image later'
    }
    return `next image in about ${formatDuration(Math.ceil(remaining / MINUTE))}`
}

/**
 * Say how long ago an image was downloaded.
 *
 * @param now - Current time, in milliseconds
 * @param downloadedAt - When the image was downloaded, in milliseconds
 * @returns Words such as "Updated 4 min ago"
 */
export function describeImageAge(now: number, downloadedAt: number): string {
    const minutes = Math.floor((now - downloadedAt) / MINUTE)
    if (minutes < 1) {
        return 'Updated just now'
    }
    return `Updated ${formatDuration(minutes)} ago`
}

/**
 * Describe how the view on the desktop is doing, in one line.
 *
 * @param input - What is known about the view
 * @returns Kind of status, and the line to show
 */
export function describeViewStatus(input: ViewStatusInput): ViewStatus {
    const {
        hasView,
        now,
        downloadedAt,
        updateInterval,
        downloadPercentage,
        isBackup,
        showAge
    } = input
    if (!hasView) {
        return { kind: 'none', text: 'Choose a view for your desktop' }
    }
    if (downloadPercentage !== undefined) {
        const percentage =
            downloadPercentage >= 0 && downloadPercentage < 100
                ? ` ${Math.round(downloadPercentage)}%`
                : ''
        return { kind: 'working', text: `Downloading the latest image…${percentage}` }
    }
    const nextImage =
        downloadedAt !== undefined && updateInterval !== undefined
            ? describeNextImage(now, downloadedAt, updateInterval)
            : undefined
    if (isBackup === true) {
        return {
            kind: 'backup',
            text: nextImage !== undefined ? `Backup image · ${nextImage}` : 'Backup image'
        }
    }
    const lead =
        showAge === true && downloadedAt !== undefined
            ? describeImageAge(now, downloadedAt)
            : 'Live'
    return { kind: 'live', text: nextImage !== undefined ? `${lead} · ${nextImage}` : lead }
}
