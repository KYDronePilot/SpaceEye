/**
 * Deciding when to ask the user for feedback, shared by the main and renderer
 * processes.
 *
 * How the user is asked depends on where they got SpaceEye from:
 *
 * - A build downloaded directly shows a prompt to star the project on GitHub,
 *   until the user closes it.
 * - A build from the Mac App Store or the Microsoft Store asks the store to
 *   show its own prompt for rating and reviewing the app, and has no prompt of
 *   its own (Apple doesn't allow one).
 *
 * Either way, the user is only asked once they have opened the window a few
 * times after finishing the onboarding.
 */

/**
 * What is known about asking the user for feedback.
 */
export interface FeedbackState {
    /**
     * Number of times the user has opened the window since they finished the
     * onboarding
     */
    windowOpens: number

    /**
     * Whether the user has closed the prompt to star the project on GitHub,
     * after which it is never shown again
     */
    starPromptDismissed: boolean

    /**
     * When a store was last asked to show its review prompt (in milliseconds
     * since the Unix epoch), if it ever was
     */
    lastReviewRequestTime?: number

    /**
     * Version of the app that last asked a store to show its review prompt
     */
    lastReviewRequestVersion?: string

    /**
     * Whether the user has left a review (which only the Microsoft Store tells
     * the app), after which they are never asked for one again
     */
    reviewLeft: boolean
}

/**
 * A prompt asking for feedback, shown in the window.
 */
export type FeedbackPrompt = 'github-star'

/**
 * Stores with a review prompt of their own.
 */
export enum ReviewStore {
    macAppStore = 'mas',
    microsoftStore = 'ms'
}

const DAY = 24 * 60 * 60 * 1000

// T3 Code shows its star prompt once its count of the user's main action is greater than 5
export const STAR_PROMPT_WINDOW_OPENS = 5

// Apple's sample code asks for a review after 4 completed actions (used for both stores)
export const REVIEW_REQUEST_MIN_WINDOW_OPENS = 4

// Apple's sample code waits 2 seconds after the action before asking for a review
export const REVIEW_REQUEST_DELAY = 2000

// Apple's Human Interface Guidelines: allow at least a week or two between requests
export const MAC_APP_STORE_REVIEW_INTERVAL = 14 * DAY

// Microsoft's sample code doesn't ask for a review more than once in three months
export const MICROSOFT_STORE_REVIEW_INTERVAL = 90 * DAY

// Longest that the window is kept open for the Microsoft Store's dialog. After this the window
// can be hidden again, in case the dialog never reports that it was closed.
export const REVIEW_DIALOG_WINDOW_HOLD_LIMIT = 10 * 60 * 1000

/**
 * Force a value to be a feedback state, filling in anything missing or invalid
 * with what a new user starts out with.
 *
 * @param value - Value to sanitize
 * @returns Valid feedback state
 */
export function sanitizeFeedbackState(value: unknown): FeedbackState {
    const stored: Record<string, unknown> =
        typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
    const { windowOpens, lastReviewRequestTime, lastReviewRequestVersion } = stored
    const state: FeedbackState = {
        windowOpens:
            typeof windowOpens === 'number' && Number.isFinite(windowOpens) && windowOpens > 0
                ? Math.floor(windowOpens)
                : 0,
        starPromptDismissed: stored.starPromptDismissed === true,
        reviewLeft: stored.reviewLeft === true
    }
    if (typeof lastReviewRequestTime === 'number' && Number.isFinite(lastReviewRequestTime)) {
        state.lastReviewRequestTime = lastReviewRequestTime
    }
    if (typeof lastReviewRequestVersion === 'string') {
        state.lastReviewRequestVersion = lastReviewRequestVersion
    }
    return state
}

/**
 * Check whether the prompt to star the project on GitHub should be shown.
 *
 * Once the user has opened the window enough times, it is shown every time the
 * window is open until they close it.
 *
 * @param state - What is known about asking the user for feedback
 * @returns Whether to show the prompt
 */
export function isStarPromptDue(state: FeedbackState): boolean {
    return state.windowOpens > STAR_PROMPT_WINDOW_OPENS && !state.starPromptDismissed
}

/**
 * Check whether a store should be asked to show its review prompt.
 *
 * A store is asked once the user has opened the window enough times, at most
 * once for each version of the app, and no sooner after the last time than the
 * store's guidelines say. The Microsoft Store is never asked again once the
 * user has left a review.
 *
 * @param store - Store the app is from
 * @param state - What is known about asking the user for feedback
 * @param appVersion - Version of the app
 * @param now - Current time, in milliseconds since the Unix epoch
 * @returns Whether to ask the store
 */
export function isStoreReviewDue(
    store: ReviewStore,
    state: FeedbackState,
    appVersion: string,
    now: number
): boolean {
    if (state.windowOpens < REVIEW_REQUEST_MIN_WINDOW_OPENS) {
        return false
    }
    if (store === ReviewStore.microsoftStore && state.reviewLeft) {
        return false
    }
    if (appVersion === state.lastReviewRequestVersion) {
        return false
    }
    const interval =
        store === ReviewStore.macAppStore
            ? MAC_APP_STORE_REVIEW_INTERVAL
            : MICROSOFT_STORE_REVIEW_INTERVAL
    return (
        state.lastReviewRequestTime === undefined || now - state.lastReviewRequestTime >= interval
    )
}
