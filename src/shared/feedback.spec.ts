import {
    FeedbackState,
    isStarPromptDue,
    isStoreReviewDue,
    MAC_APP_STORE_REVIEW_INTERVAL,
    MICROSOFT_STORE_REVIEW_INTERVAL,
    REVIEW_REQUEST_DELAY,
    REVIEW_REQUEST_MIN_WINDOW_OPENS,
    ReviewStore,
    sanitizeFeedbackState,
    STAR_PROMPT_WINDOW_OPENS
} from './feedback'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 25)
const VERSION = '1.3.0'
const NEW_USER: FeedbackState = { windowOpens: 0, starPromptDismissed: false, reviewLeft: false }

/**
 * Make the feedback state of a user who has opened the window a number of
 * times.
 *
 * @param windowOpens - Number of times the window has been opened
 * @param changes - Anything else that differs from a new user
 * @returns Feedback state
 */
function opened(windowOpens: number, changes: Partial<FeedbackState> = {}): FeedbackState {
    return { ...NEW_USER, windowOpens, ...changes }
}

describe('thresholds', () => {
    it('are the ones the prompts were designed with', () => {
        expect(STAR_PROMPT_WINDOW_OPENS).toBe(5)
        expect(REVIEW_REQUEST_MIN_WINDOW_OPENS).toBe(4)
        expect(REVIEW_REQUEST_DELAY).toBe(2000)
        expect(MAC_APP_STORE_REVIEW_INTERVAL).toBe(14 * DAY)
        expect(MICROSOFT_STORE_REVIEW_INTERVAL).toBe(90 * DAY)
    })
})

describe('sanitizeFeedbackState', () => {
    it('keeps a valid state', () => {
        const state: FeedbackState = {
            windowOpens: 12,
            starPromptDismissed: true,
            lastReviewRequestTime: NOW,
            lastReviewRequestVersion: VERSION,
            reviewLeft: true
        }
        expect(sanitizeFeedbackState(state)).toEqual(state)
        expect(sanitizeFeedbackState(opened(3))).toEqual(opened(3))
    })

    it('starts a new user off with nothing', () => {
        expect(sanitizeFeedbackState(undefined)).toEqual(NEW_USER)
    })

    it('uses the state of a new user when what is stored is not a state at all', () => {
        expect(sanitizeFeedbackState(null)).toEqual(NEW_USER)
        expect(sanitizeFeedbackState('feedback')).toEqual(NEW_USER)
        expect(sanitizeFeedbackState(7)).toEqual(NEW_USER)
        expect(sanitizeFeedbackState([])).toEqual(NEW_USER)
    })

    it('replaces values of the wrong type', () => {
        expect(
            sanitizeFeedbackState({
                windowOpens: '9',
                starPromptDismissed: 'yes',
                lastReviewRequestTime: '2026-12-25',
                lastReviewRequestVersion: 130,
                reviewLeft: 1
            })
        ).toEqual(NEW_USER)
    })

    it('leaves out a review request that was never made', () => {
        const state = sanitizeFeedbackState({ windowOpens: 2, lastReviewRequestTime: null })
        expect(state).toEqual(opened(2))
        expect('lastReviewRequestTime' in state).toBe(false)
        expect('lastReviewRequestVersion' in state).toBe(false)
    })

    it('only accepts a whole, positive number of window opens', () => {
        expect(sanitizeFeedbackState({ windowOpens: -3 }).windowOpens).toBe(0)
        expect(sanitizeFeedbackState({ windowOpens: 6.8 }).windowOpens).toBe(6)
        expect(sanitizeFeedbackState({ windowOpens: NaN }).windowOpens).toBe(0)
        expect(sanitizeFeedbackState({ windowOpens: Infinity }).windowOpens).toBe(0)
    })

    it('ignores a time that is not a number', () => {
        expect(sanitizeFeedbackState({ lastReviewRequestTime: NaN })).toEqual(NEW_USER)
        expect(sanitizeFeedbackState({ lastReviewRequestTime: Infinity })).toEqual(NEW_USER)
    })

    it('drops anything that is not part of the state', () => {
        expect(sanitizeFeedbackState({ windowOpens: 1, other: true })).toEqual(opened(1))
    })
})

describe('isStarPromptDue', () => {
    it('waits until the window has been opened more than 5 times', () => {
        expect(isStarPromptDue(opened(0))).toBe(false)
        expect(isStarPromptDue(opened(5))).toBe(false)
        expect(isStarPromptDue(opened(6))).toBe(true)
    })

    it('stays due however many times the window is opened', () => {
        expect(isStarPromptDue(opened(7))).toBe(true)
        expect(isStarPromptDue(opened(500))).toBe(true)
    })

    it('is never due again once the user has closed the prompt', () => {
        expect(isStarPromptDue(opened(6, { starPromptDismissed: true }))).toBe(false)
        expect(isStarPromptDue(opened(500, { starPromptDismissed: true }))).toBe(false)
    })

    it('has nothing to do with store reviews', () => {
        expect(
            isStarPromptDue(
                opened(6, {
                    lastReviewRequestTime: NOW,
                    lastReviewRequestVersion: VERSION,
                    reviewLeft: true
                })
            )
        ).toBe(true)
    })
})

describe.each([
    [ReviewStore.macAppStore, 14],
    [ReviewStore.microsoftStore, 90]
])('isStoreReviewDue for %s', (store, intervalDays) => {
    it('waits until the window has been opened 4 times', () => {
        expect(isStoreReviewDue(store, opened(0), VERSION, NOW)).toBe(false)
        expect(isStoreReviewDue(store, opened(3), VERSION, NOW)).toBe(false)
        expect(isStoreReviewDue(store, opened(4), VERSION, NOW)).toBe(true)
        expect(isStoreReviewDue(store, opened(40), VERSION, NOW)).toBe(true)
    })

    it('asks once for each version of the app', () => {
        // Long enough ago that only the version stands in the way
        const asked = opened(40, {
            lastReviewRequestTime: NOW - 400 * DAY,
            lastReviewRequestVersion: VERSION
        })
        expect(isStoreReviewDue(store, asked, VERSION, NOW)).toBe(false)
        expect(isStoreReviewDue(store, asked, '1.3.1', NOW)).toBe(true)
    })

    it(`leaves ${intervalDays} days between requests`, () => {
        const askedAt = (time: number) =>
            opened(40, { lastReviewRequestTime: time, lastReviewRequestVersion: '1.2.9' })
        expect(isStoreReviewDue(store, askedAt(NOW), VERSION, NOW)).toBe(false)
        expect(isStoreReviewDue(store, askedAt(NOW - (intervalDays - 1) * DAY), VERSION, NOW)).toBe(
            false
        )
        expect(isStoreReviewDue(store, askedAt(NOW - intervalDays * DAY + 1), VERSION, NOW)).toBe(
            false
        )
        expect(isStoreReviewDue(store, askedAt(NOW - intervalDays * DAY), VERSION, NOW)).toBe(true)
        expect(isStoreReviewDue(store, askedAt(NOW - (intervalDays + 1) * DAY), VERSION, NOW)).toBe(
            true
        )
    })

    it('needs enough window opens even for a new version long after the last request', () => {
        const asked = opened(3, {
            lastReviewRequestTime: NOW - 400 * DAY,
            lastReviewRequestVersion: '1.2.9'
        })
        expect(isStoreReviewDue(store, asked, VERSION, NOW)).toBe(false)
    })

    it('does not depend on the star prompt', () => {
        expect(
            isStoreReviewDue(store, opened(4, { starPromptDismissed: true }), VERSION, NOW)
        ).toBe(true)
    })
})

describe('isStoreReviewDue', () => {
    it('waits 14 days for the Mac App Store and 90 for the Microsoft Store', () => {
        const state = opened(40, {
            lastReviewRequestTime: NOW - 14 * DAY,
            lastReviewRequestVersion: '1.2.9'
        })
        expect(isStoreReviewDue(ReviewStore.macAppStore, state, VERSION, NOW)).toBe(true)
        expect(isStoreReviewDue(ReviewStore.microsoftStore, state, VERSION, NOW)).toBe(false)
    })

    it('never asks the Microsoft Store again once the user has left a review', () => {
        const reviewed = opened(40, {
            lastReviewRequestTime: NOW - 400 * DAY,
            lastReviewRequestVersion: '1.2.9',
            reviewLeft: true
        })
        expect(isStoreReviewDue(ReviewStore.microsoftStore, reviewed, VERSION, NOW)).toBe(false)
        expect(
            isStoreReviewDue(
                ReviewStore.microsoftStore,
                { ...reviewed, reviewLeft: false },
                VERSION,
                NOW
            )
        ).toBe(true)
    })

    it('still asks the Mac App Store, which never says whether a review was left', () => {
        const state = opened(40, { reviewLeft: true })
        expect(isStoreReviewDue(ReviewStore.macAppStore, state, VERSION, NOW)).toBe(true)
    })
})
