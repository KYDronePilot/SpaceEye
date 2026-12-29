/**
 * Asking the user for feedback, once they have used SpaceEye for a while.
 *
 * How much the user has used SpaceEye is measured by how many times they have
 * opened the window since finishing the onboarding. What they are then asked
 * depends on where they got SpaceEye from:
 *
 * - A build downloaded directly shows a prompt in the window to star the
 *   project on GitHub, every time the window is open until the user closes
 *   the prompt. The project is starred right away for a user of the GitHub
 *   CLI, and opened in the browser for anyone else.
 * - A build from the Mac App Store asks the store to show its own prompt for
 *   rating and reviewing the app, shortly after the window is opened. Nothing
 *   is shown in the window itself.
 * - A build from the Microsoft Store shows a prompt in the window asking
 *   whether the user would like to rate the app, every time the window is open
 *   until they answer. Only if they say yes is the store asked to show its
 *   rate and review dialog, which needs them to be signed in to a Microsoft
 *   account.
 */
import { shell } from 'electron'
import electronLog from 'electron-log'

import {
    FeedbackPrompt,
    isStarPromptDue,
    isStoreReviewDue,
    REVIEW_DIALOG_WINDOW_HOLD_LIMIT,
    REVIEW_REQUEST_DELAY,
    ReviewStore
} from '../shared/feedback'
import { AppConfigStore } from './app_config_store'
import { BUILD_TYPE, BuildType } from './consts'
import { starWithGitHubCli } from './github_cli'

const log = electronLog.scope('feedback')

/**
 * The part of `space-eye-mac-node-api` that asks for App Store reviews. Added
 * in version 1.2.0, so it is missing from an older addon.
 */
interface MacStoreReviewApi {
    StoreReview?: {
        RequestReview?: () => void
    }
}

/**
 * Result of the Microsoft Store's rate and review dialog.
 */
interface StoreRateAndReviewResult {
    /**
     * How the request ended (Windows' `StoreRateAndReviewStatus`)
     */
    status: number
    wasUpdated: boolean
    extendedError: number
}

/**
 * Asks the Microsoft Store to show its rate and review dialog over a window.
 */
type RequestRateAndReview = (windowHandle: Buffer) => Promise<StoreRateAndReviewResult>

/**
 * The part of `space-eye-windows-node-api` that asks for Microsoft Store
 * reviews. Added in version 1.2.0, so it is missing from an older addon.
 */
interface WindowsStoreReviewApi {
    StoreReview?: {
        RequestRateAndReview?: RequestRateAndReview
    }
}

// Status of a Microsoft Store rate and review request in which the user left a rating or review
// (Windows' `StoreRateAndReviewStatus.Succeeded`)
const STORE_REVIEW_SUCCEEDED = 0

// Review request waiting for the window to have been open for a moment
let reviewRequestTimeout: NodeJS.Timeout | undefined

// Whether the Microsoft Store's dialog is being shown (or is about to be)
let isReviewRequestInProgress = false

// Whether asking the store for a review turned out not to work. It isn't tried again until the
// app is next started.
let isReviewRequestUnavailable = false

// Whether the window is being kept open, rather than hidden when it loses focus
let isWindowKeptOpen = false

// Whether hiding the window has been made to depend on `isWindowKeptOpen`
let isHideWindowWrapped = false

/**
 * Get the store whose review prompt this build of the app uses.
 *
 * @returns Store the app is from, if it is from one
 */
function getReviewStore(): ReviewStore | undefined {
    if (BUILD_TYPE === BuildType.mas) {
        return ReviewStore.macAppStore
    }
    if (BUILD_TYPE === BuildType.ms) {
        return ReviewStore.microsoftStore
    }
    return undefined
}

/**
 * Check whether the window is open.
 *
 * @returns Whether the window can be seen
 */
function isWindowOpen(): boolean {
    return mb.window !== undefined && mb.window.isVisible()
}

/**
 * Count the user opening the window, once they have finished the onboarding.
 */
function recordWindowOpen(): void {
    if (AppConfigStore.firstRun) {
        return
    }
    const { feedback } = AppConfigStore
    AppConfigStore.feedback = { ...feedback, windowOpens: feedback.windowOpens + 1 }
}

/**
 * Save that the user has just been asked for a store review.
 */
function recordReviewRequest(): void {
    AppConfigStore.feedback = {
        ...AppConfigStore.feedback,
        lastReviewRequestTime: Date.now(),
        lastReviewRequestVersion: APP_VERSION
    }
}

/**
 * Keep the window open, rather than letting it be hidden when it loses focus
 * or the tray icon is clicked.
 */
function keepWindowOpen(): void {
    if (!isHideWindowWrapped) {
        // Whatever hides the window at this point is called to hide it, which is how this works
        // alongside the window being kept open during the first run
        const hideWindow = mb.hideWindow.bind(mb)
        mb.hideWindow = () => {
            if (!isWindowKeptOpen) {
                hideWindow()
            }
        }
        isHideWindowWrapped = true
    }
    isWindowKeptOpen = true
}

/**
 * Go back to hiding the window when it loses focus.
 */
function stopKeepingWindowOpen(): void {
    isWindowKeptOpen = false
    // A window that lost the focus while it was kept open would otherwise stay open until the
    // tray icon is clicked
    if (mb.window !== undefined && mb.window.isVisible() && !mb.window.isFocused()) {
        mb.window.focus()
    }
}

/**
 * Stop trying to ask the store for a review until the app is next started.
 *
 * Nothing is saved, so the store is asked as soon as asking works (once the
 * app comes with a native addon that can).
 */
function giveUpOnReviewRequests(): void {
    isReviewRequestUnavailable = true
}

/**
 * Ask the Mac App Store to show its review prompt. Whether it does is up to
 * macOS, which doesn't say.
 */
function requestMacAppStoreReview(): void {
    let requestReview: (() => void) | undefined
    try {
        // Loaded here rather than bundled by webpack because it is a native addon
        requestReview = (__non_webpack_require__('space-eye-mac-node-api') as MacStoreReviewApi)
            .StoreReview?.RequestReview
    } catch (error) {
        log.warn('Unable to request an App Store review; failed to load the native addon:', error)
        giveUpOnReviewRequests()
        return
    }
    if (typeof requestReview !== 'function') {
        log.warn('Unable to request an App Store review; not supported by the native addon')
        giveUpOnReviewRequests()
        return
    }
    log.info('Requesting an App Store review')
    try {
        requestReview()
    } catch (error) {
        log.error('Failed to request an App Store review:', error)
        giveUpOnReviewRequests()
        return
    }
    recordReviewRequest()
}

/**
 * Get the native function that asks the Microsoft Store to show its rate and
 * review dialog.
 *
 * @returns The function, if the app can ask the store
 */
function getRequestRateAndReview(): RequestRateAndReview | undefined {
    if (isReviewRequestUnavailable) {
        return undefined
    }
    let requestRateAndReview: RequestRateAndReview | undefined
    try {
        // Loaded here rather than bundled by webpack because it is a native addon
        requestRateAndReview = (__non_webpack_require__(
            'space-eye-windows-node-api'
        ) as WindowsStoreReviewApi).StoreReview?.RequestRateAndReview
    } catch (error) {
        log.warn(
            'Unable to request a Microsoft Store review; failed to load the native addon:',
            error
        )
        giveUpOnReviewRequests()
        return undefined
    }
    if (typeof requestRateAndReview !== 'function') {
        log.warn('Unable to request a Microsoft Store review; not supported by the native addon')
        giveUpOnReviewRequests()
        return undefined
    }
    return requestRateAndReview
}

/**
 * Ask the Microsoft Store to show its rate and review dialog, and wait for the
 * user to close it.
 *
 * The dialog belongs to the window, which is kept open for as long as the
 * dialog is.
 */
async function requestMicrosoftStoreReview(): Promise<void> {
    if (mb.window === undefined) {
        return
    }
    const requestRateAndReview = getRequestRateAndReview()
    if (requestRateAndReview === undefined) {
        return
    }
    log.info('Requesting a Microsoft Store review')
    let isRequestMade = false
    isReviewRequestInProgress = true
    // The window loses the focus to the dialog, which would hide it and the dialog with it
    keepWindowOpen()
    // Without this, a dialog that never reported back would leave the window impossible to hide
    // until the app is restarted
    const holdLimit = setTimeout(() => {
        log.warn('Microsoft Store review request has not finished; letting the window be hidden')
        isWindowKeptOpen = false
    }, REVIEW_DIALOG_WINDOW_HOLD_LIMIT)
    try {
        const request = requestRateAndReview(mb.window.getNativeWindowHandle())
        isRequestMade = true
        recordReviewRequest()
        const result = await request
        log.info('Microsoft Store review request finished:', result)
        if (result.status === STORE_REVIEW_SUCCEEDED) {
            // The user has left a review, so they are never asked for one again
            AppConfigStore.feedback = { ...AppConfigStore.feedback, reviewLeft: true }
        }
    } catch (error) {
        log.error('Failed to request a Microsoft Store review:', error)
        if (!isRequestMade) {
            giveUpOnReviewRequests()
        }
    } finally {
        clearTimeout(holdLimit)
        isReviewRequestInProgress = false
        stopKeepingWindowOpen()
    }
}

/**
 * Check whether the user is due to be asked for a review in a store.
 *
 * @param store - Store the app is from
 * @returns Whether to ask the user
 */
function isReviewDue(store: ReviewStore): boolean {
    return isStoreReviewDue(store, AppConfigStore.feedback, APP_VERSION, Date.now())
}

/**
 * Ask the Mac App Store for a review, if the window has stayed open and a
 * review request is still due.
 */
function requestMacAppStoreReviewIfDue(): void {
    if (isReviewRequestUnavailable) {
        return
    }
    // The user may have closed the window again by now
    if (!isWindowOpen() || AppConfigStore.firstRun) {
        return
    }
    if (isReviewDue(ReviewStore.macAppStore)) {
        requestMacAppStoreReview()
    }
}

/**
 * If the app is from the Mac App Store and a review request is due, ask the
 * store for a review once the window has been open for a moment.
 *
 * The Microsoft Store is only asked once the user has agreed to in the prompt.
 */
function scheduleMacAppStoreReviewRequest(): void {
    if (getReviewStore() !== ReviewStore.macAppStore || isReviewRequestUnavailable) {
        return
    }
    // Only the latest time the window was opened counts
    if (reviewRequestTimeout !== undefined) {
        clearTimeout(reviewRequestTimeout)
        reviewRequestTimeout = undefined
    }
    if (AppConfigStore.firstRun || !isReviewDue(ReviewStore.macAppStore)) {
        return
    }
    reviewRequestTimeout = setTimeout(() => {
        reviewRequestTimeout = undefined
        try {
            requestMacAppStoreReviewIfDue()
        } catch (error) {
            log.error('Failed to request a store review:', error)
        }
    }, REVIEW_REQUEST_DELAY)
}

/**
 * Check whether the prompt to rate the app in the Microsoft Store should be
 * shown.
 *
 * Once a review is due, it is shown every time the window is open until the
 * user answers it.
 *
 * @returns Whether to show the prompt
 */
function isStoreReviewPromptDue(): boolean {
    return (
        !isReviewRequestInProgress &&
        isReviewDue(ReviewStore.microsoftStore) &&
        // Not worth asking the user for something the app then can't do
        getRequestRateAndReview() !== undefined
    )
}

/**
 * Take note of the window being opened by the user, and ask them for feedback
 * if it is time to.
 *
 * Must be called when the window is about to be shown, before the renderer is
 * told that it is.
 */
export function handleWindowShown(): void {
    // Showing a window that is already open (which starting the app a second time does) isn't
    // the user opening it
    if (isWindowOpen()) {
        return
    }
    recordWindowOpen()
    scheduleMacAppStoreReviewRequest()
}

/**
 * Get the prompt asking for feedback that the window should be showing.
 *
 * @returns Prompt to show, if any
 */
export function getFeedbackPrompt(): FeedbackPrompt | undefined {
    // Nothing is shown during the onboarding, or while the window is closed, so that the prompt
    // appears as the window opens
    if (AppConfigStore.firstRun || !isWindowOpen()) {
        return undefined
    }
    switch (getReviewStore()) {
        case ReviewStore.macAppStore:
            // Asking is left to the store
            return undefined
        case ReviewStore.microsoftStore:
            return isStoreReviewPromptDue() ? 'microsoft-store-review' : undefined
        default:
            return isStarPromptDue(AppConfigStore.feedback) ? 'github-star' : undefined
    }
}

/**
 * Take "not now" for an answer to the prompt to rate the app in the Microsoft
 * Store.
 *
 * It counts as having asked, the same as the store's dialog being closed
 * without a review does: the user is asked again for a later version of the
 * app, once enough time has passed.
 */
export function dismissReviewPrompt(): void {
    if (getReviewStore() !== ReviewStore.microsoftStore) {
        return
    }
    log.info('Review prompt dismissed')
    recordReviewRequest()
}

/**
 * Ask the Microsoft Store to show its rate and review dialog, which the user
 * has agreed to in the prompt, and wait for them to close it.
 */
export async function rateInStore(): Promise<void> {
    if (getReviewStore() !== ReviewStore.microsoftStore || isReviewRequestInProgress) {
        return
    }
    // The prompt is the only way here, and it is only there while all of this holds
    if (AppConfigStore.firstRun || !isWindowOpen() || !isReviewDue(ReviewStore.microsoftStore)) {
        return
    }
    await requestMicrosoftStoreReview()
}

/**
 * Never show the prompt to star the project on GitHub again.
 */
export function dismissStarPrompt(): void {
    log.info('Star prompt dismissed')
    AppConfigStore.feedback = { ...AppConfigStore.feedback, starPromptDismissed: true }
}

/**
 * Star the project on GitHub, which the user has agreed to in the prompt. This
 * also dismisses the prompt.
 *
 * If it can't be starred for them, the project's page is opened in the browser
 * for the user to star it there.
 *
 * @returns Whether the project was starred, rather than opened in the browser
 */
export async function starOnGitHub(): Promise<boolean> {
    dismissStarPrompt()
    if (await starWithGitHubCli()) {
        log.info('Starred the project on GitHub')
        return true
    }
    log.info('Opening the project on GitHub')
    try {
        await shell.openExternal(APP_HOMEPAGE)
    } catch (error) {
        log.error('Failed to open the project on GitHub:', error)
    }
    return false
}
