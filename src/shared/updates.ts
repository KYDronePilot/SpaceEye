/**
 * Update that the user can install from the settings, which is only offered to
 * users who have turned automatic updates off.
 */
export interface UpdateOffer {
    /**
     * Version of the app the update is to
     */
    version: string

    /**
     * How far along the update is. Nothing is downloaded until the user asks
     * for the update to be installed, which then follows by itself.
     *
     * - `available`: waiting for the user to ask for it
     * - `failed`: the same, after an attempt that didn't work out
     * - `downloading`: being downloaded, as the user has asked for it
     * - `installing`: downloaded, and about to restart the app
     */
    state: 'available' | 'failed' | 'downloading' | 'installing'

    /**
     * Progress of the download, from 0 to 100, once that is known
     */
    percentage?: number
}
