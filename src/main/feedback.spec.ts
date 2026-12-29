import {
    FeedbackState,
    REVIEW_DIALOG_WINDOW_HOLD_LIMIT,
    REVIEW_REQUEST_DELAY,
    sanitizeFeedbackState
} from '../shared/feedback'

const DAY = 24 * 60 * 60 * 1000
const VERSION = '1.3.0'
const HOMEPAGE = 'https://github.com/KYDronePilot/SpaceEye'
const WINDOW_HANDLE = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])

/**
 * Stand-in for the app's window.
 */
interface FakeWindow {
    isVisible: jest.Mock
    isFocused: jest.Mock
    focus: jest.Mock
    getNativeWindowHandle: jest.Mock
}

/**
 * Everything the module under test talks to.
 */
interface Harness {
    feedbackModule: typeof import('./feedback')
    config: { firstRun: boolean; feedback: FeedbackState }
    window: FakeWindow
    hideWindow: jest.Mock
    openExternal: jest.Mock
    starWithGitHubCli: jest.Mock
    log: { info: jest.Mock; warn: jest.Mock; error: jest.Mock; debug: jest.Mock }
}

/**
 * Change the version of the app, as an update does. Loading the module again
 * goes back to the original version.
 *
 * @param version - New version of the app
 */
function setAppVersion(version: string): void {
    Object.assign(global, { APP_VERSION: version })
}

/**
 * Load the module under test in a build of the app, with everything around it
 * replaced.
 *
 * @param buildType - Where the build is from (`mac`, `win`, `mas` or `ms`)
 * @param nativeAddon - What loading a native addon returns (or a function to
 * load it with, which may throw)
 * @param feedback - Feedback state the user starts with
 * @returns The module, and what it was given to work with
 */
function load(
    buildType: string,
    nativeAddon: unknown = {},
    feedback: Partial<FeedbackState> = {}
): Harness {
    const config = { firstRun: false, feedback: sanitizeFeedbackState(feedback) }
    const window: FakeWindow = {
        isVisible: jest.fn(() => false),
        isFocused: jest.fn(() => true),
        focus: jest.fn(),
        getNativeWindowHandle: jest.fn(() => WINDOW_HANDLE)
    }
    const hideWindow = jest.fn()
    const openExternal = jest.fn(async () => undefined)
    const starWithGitHubCli = jest.fn(async () => false)
    const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }
    Object.assign(global, {
        APP_VERSION: VERSION,
        APP_HOMEPAGE: HOMEPAGE,
        mb: { window, hideWindow },
        __non_webpack_require__:
            typeof nativeAddon === 'function' ? nativeAddon : jest.fn(() => nativeAddon)
    })
    let feedbackModule: typeof import('./feedback') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron', () => ({ shell: { openExternal } }))
        jest.doMock('electron-log', () => ({ scope: () => log }))
        jest.doMock('./github_cli', () => ({ starWithGitHubCli }))
        jest.doMock('./consts', () => ({
            BuildType: { mac: 'mac', win: 'win', mas: 'mas', ms: 'ms', unknown: 'unknown' },
            BUILD_TYPE: buildType
        }))
        jest.doMock('./app_config_store', () => ({
            AppConfigStore: {
                get firstRun() {
                    return config.firstRun
                },
                get feedback() {
                    return sanitizeFeedbackState(config.feedback)
                },
                set feedback(value: FeedbackState) {
                    config.feedback = sanitizeFeedbackState(value)
                }
            }
        }))
        feedbackModule = require('./feedback')
    })
    return {
        feedbackModule: feedbackModule!,
        config,
        window,
        hideWindow,
        openExternal,
        starWithGitHubCli,
        log
    }
}

/**
 * Open the window the way the menubar does: the module is told while the
 * window is still hidden, and the window is shown straight after.
 *
 * @param harness - Loaded module
 */
function openWindow(harness: Harness): void {
    harness.window.isVisible.mockReturnValue(false)
    harness.feedbackModule.handleWindowShown()
    harness.window.isVisible.mockReturnValue(true)
}

/**
 * Close the window.
 *
 * @param harness - Loaded module
 */
function closeWindow(harness: Harness): void {
    harness.window.isVisible.mockReturnValue(false)
}

/**
 * Let the promises that are ready to settle do so.
 */
async function settle(): Promise<void> {
    for (let i = 0; i < 5; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        await Promise.resolve()
    }
}

beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(Date.UTC(2026, 11, 25))
})

afterEach(() => {
    jest.useRealTimers()
})

describe('counting window opens', () => {
    it('counts each time the window is opened', () => {
        const harness = load('mac')
        openWindow(harness)
        closeWindow(harness)
        openWindow(harness)
        expect(harness.config.feedback.windowOpens).toBe(2)
    })

    it('does not count the window being opened during the onboarding', () => {
        const harness = load('mac')
        harness.config.firstRun = true
        openWindow(harness)
        closeWindow(harness)
        expect(harness.config.feedback.windowOpens).toBe(0)
        harness.config.firstRun = false
        openWindow(harness)
        expect(harness.config.feedback.windowOpens).toBe(1)
    })

    it('does not count a window that is already open being shown again', () => {
        const harness = load('mac')
        openWindow(harness)
        harness.feedbackModule.handleWindowShown()
        expect(harness.config.feedback.windowOpens).toBe(1)
    })
})

describe('star prompt', () => {
    it('is shown from the 6th time the window is opened', () => {
        const harness = load('mac', {}, { windowOpens: 4 })
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        closeWindow(harness)
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBe('github-star')
    })

    it('is shown every time the window is open, but not while it is closed', () => {
        const harness = load('win', {}, { windowOpens: 20 })
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBe('github-star')
        closeWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBe('github-star')
    })

    it('is not shown during the onboarding', () => {
        const harness = load('mac', {}, { windowOpens: 20 })
        harness.config.firstRun = true
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
    })

    it.each(['mas', 'ms'])('is never shown in a %s build', buildType => {
        const harness = load(
            buildType,
            { StoreReview: { RequestReview: jest.fn(), RequestRateAndReview: jest.fn() } },
            { windowOpens: 20 }
        )
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).not.toBe('github-star')
        harness.feedbackModule.dismissStarPrompt()
        closeWindow(harness)
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).not.toBe('github-star')
    })

    it('is gone for good once dismissed', () => {
        const harness = load('mac', {}, { windowOpens: 20 })
        openWindow(harness)
        harness.feedbackModule.dismissStarPrompt()
        expect(harness.config.feedback.starPromptDismissed).toBe(true)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        closeWindow(harness)
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        expect(harness.openExternal).not.toHaveBeenCalled()
        expect(harness.starWithGitHubCli).not.toHaveBeenCalled()
    })

    it('stars the project with the GitHub CLI, only once asked to', async () => {
        const harness = load('mac', {}, { windowOpens: 20 })
        harness.starWithGitHubCli.mockResolvedValue(true)
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBe('github-star')
        expect(harness.starWithGitHubCli).not.toHaveBeenCalled()
        await expect(harness.feedbackModule.starOnGitHub()).resolves.toBe(true)
        expect(harness.starWithGitHubCli).toHaveBeenCalledTimes(1)
        expect(harness.openExternal).not.toHaveBeenCalled()
        expect(harness.config.feedback.starPromptDismissed).toBe(true)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
    })

    it('opens the project on GitHub if the GitHub CLI cannot star it', async () => {
        const harness = load('mac', {}, { windowOpens: 20 })
        openWindow(harness)
        await expect(harness.feedbackModule.starOnGitHub()).resolves.toBe(false)
        expect(harness.openExternal).toHaveBeenCalledWith(HOMEPAGE)
        expect(harness.config.feedback.starPromptDismissed).toBe(true)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
    })

    it('is dismissed even if the browser cannot be opened', async () => {
        const harness = load('mac', {}, { windowOpens: 20 })
        harness.openExternal.mockRejectedValue(new Error('no browser'))
        await expect(harness.feedbackModule.starOnGitHub()).resolves.toBe(false)
        expect(harness.config.feedback.starPromptDismissed).toBe(true)
        expect(harness.log.error).toHaveBeenCalled()
    })

    it('never asks a store for a review in a direct build', () => {
        const requestReview = jest.fn()
        const harness = load(
            'mac',
            { StoreReview: { RequestReview: requestReview } },
            { windowOpens: 20 }
        )
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY * 10)
        expect(requestReview).not.toHaveBeenCalled()
        expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
    })
})

describe('Mac App Store review request', () => {
    /**
     * Load a Mac App Store build whose native addon can ask for reviews.
     *
     * @param feedback - Feedback state the user starts with
     * @returns The module, and the native function for asking
     */
    function loadWithAddon(feedback: Partial<FeedbackState>) {
        const requestReview = jest.fn()
        const harness = load('mas', { StoreReview: { RequestReview: requestReview } }, feedback)
        return { harness, requestReview }
    }

    it('is made 2 seconds after the window is opened for the 4th time', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 2 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).not.toHaveBeenCalled()
        closeWindow(harness)

        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY - 1)
        expect(requestReview).not.toHaveBeenCalled()
        jest.advanceTimersByTime(1)
        expect(requestReview).toHaveBeenCalledTimes(1)
        expect(harness.config.feedback).toEqual({
            windowOpens: 4,
            starPromptDismissed: false,
            lastReviewRequestTime: Date.now(),
            lastReviewRequestVersion: VERSION,
            reviewLeft: false
        })
    })

    it('is not made if the window was closed in the meantime', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY - 1)
        closeWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).not.toHaveBeenCalled()
        expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
    })

    it('waits for the window to have been open for 2 seconds in one go', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY - 500)
        closeWindow(harness)
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY - 1)
        expect(requestReview).not.toHaveBeenCalled()
        jest.advanceTimersByTime(1)
        expect(requestReview).toHaveBeenCalledTimes(1)
    })

    it('is made once for a version, and again for the next one after 14 days', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).toHaveBeenCalledTimes(1)
        closeWindow(harness)

        jest.advanceTimersByTime(30 * DAY)
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).toHaveBeenCalledTimes(1)
        closeWindow(harness)

        // The same user after an update
        const updated = loadWithAddon(harness.config.feedback)
        setAppVersion('1.3.1')
        openWindow(updated.harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(updated.requestReview).toHaveBeenCalledTimes(1)
        expect(updated.harness.config.feedback.lastReviewRequestVersion).toBe('1.3.1')
    })

    it('is not made during the onboarding', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        harness.config.firstRun = true
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).not.toHaveBeenCalled()
    })

    it('is skipped without being recorded when the native addon cannot make it', () => {
        // What version 1.1.0 of the addon exports
        const requireAddon = jest.fn(() => ({ DesktopWallpaper: {} }))
        const harness = load('mas', requireAddon, { windowOpens: 10 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requireAddon).toHaveBeenCalledWith('space-eye-mac-node-api')
        expect(harness.log.warn).toHaveBeenCalledTimes(1)
        expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
        expect(harness.config.feedback.lastReviewRequestVersion).toBeUndefined()

        // Not tried again until the app is restarted
        closeWindow(harness)
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requireAddon).toHaveBeenCalledTimes(1)
        expect(harness.log.warn).toHaveBeenCalledTimes(1)
    })

    it('is skipped without being recorded when the native addon fails to load', () => {
        const requireAddon = jest.fn(() => {
            throw new Error('Cannot find module')
        })
        const harness = load('mas', requireAddon, { windowOpens: 10 })
        openWindow(harness)
        expect(() => jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)).not.toThrow()
        expect(harness.log.warn).toHaveBeenCalledTimes(1)
        expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()

        closeWindow(harness)
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requireAddon).toHaveBeenCalledTimes(1)
    })

    it('logs an error from the native call instead of throwing it', async () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        requestReview.mockImplementation(() => {
            throw new Error('native failure')
        })
        openWindow(harness)
        expect(() => jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)).not.toThrow()
        await settle()
        expect(harness.log.error).toHaveBeenCalledTimes(1)
        expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
    })

    it('leaves the window to be hidden as usual', () => {
        const { harness } = loadWithAddon({ windowOpens: 10 })
        openWindow(harness)
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        mb.hideWindow()
        expect(harness.hideWindow).toHaveBeenCalledTimes(1)
    })

    it('shows no prompt in the window, before or after the store is asked', () => {
        const { harness, requestReview } = loadWithAddon({ windowOpens: 10 })
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        jest.advanceTimersByTime(REVIEW_REQUEST_DELAY)
        expect(requestReview).toHaveBeenCalledTimes(1)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
    })
})

describe('Microsoft Store review', () => {
    const PROMPT = 'microsoft-store-review'

    /**
     * Load a Microsoft Store build whose native addon can ask for reviews.
     *
     * @param feedback - Feedback state the user starts with
     * @returns The module, the native function for asking, and functions that
     * end the request it makes
     */
    function loadWithAddon(feedback: Partial<FeedbackState>) {
        let finish: (result: unknown) => void = () => undefined
        let fail: (error: Error) => void = () => undefined
        const requestRateAndReview = jest.fn(
            () =>
                new Promise((resolve, reject) => {
                    finish = resolve
                    fail = reject
                })
        )
        const harness = load(
            'ms',
            { StoreReview: { RequestRateAndReview: requestRateAndReview } },
            feedback
        )
        return {
            harness,
            requestRateAndReview,
            finish: (result: unknown) => finish(result),
            fail: (error: Error) => fail(error)
        }
    }

    /**
     * Open the window and say yes to the prompt, which leaves the store's
     * dialog open.
     *
     * @param harness - Loaded module
     */
    function openWindowAndAgree(harness: Harness): void {
        openWindow(harness)
        expect(harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
        harness.feedbackModule.rateInStore()
    }

    describe('prompt', () => {
        it('is shown from the 4th time the window is opened', () => {
            const { harness } = loadWithAddon({ windowOpens: 2 })
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            closeWindow(harness)
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
        })

        it('is shown every time the window is open until it is answered', () => {
            const { harness } = loadWithAddon({ windowOpens: 10 })
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
            closeWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
        })

        it('is not shown during the onboarding', () => {
            const { harness } = loadWithAddon({ windowOpens: 10 })
            harness.config.firstRun = true
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        })

        it('does not ask the store, or keep the window open, by being shown', () => {
            const { harness, requestRateAndReview } = loadWithAddon({ windowOpens: 10 })
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
            jest.advanceTimersByTime(REVIEW_REQUEST_DELAY * 10)
            expect(requestRateAndReview).not.toHaveBeenCalled()
            expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
            expect(harness.config.feedback.lastReviewRequestVersion).toBeUndefined()
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)
        })

        it('takes "not now" for an answer without asking the store', () => {
            const { harness, requestRateAndReview } = loadWithAddon({ windowOpens: 3 })
            openWindow(harness)
            harness.feedbackModule.dismissReviewPrompt()
            expect(requestRateAndReview).not.toHaveBeenCalled()
            // Counts as having asked
            expect(harness.config.feedback).toEqual({
                windowOpens: 4,
                starPromptDismissed: false,
                lastReviewRequestTime: Date.now(),
                lastReviewRequestVersion: VERSION,
                reviewLeft: false
            })
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            closeWindow(harness)
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        })

        it('is shown again for a later version, 90 days after "not now"', () => {
            const { harness } = loadWithAddon({ windowOpens: 10 })
            openWindow(harness)
            harness.feedbackModule.dismissReviewPrompt()
            closeWindow(harness)

            // The same version long after
            jest.advanceTimersByTime(89 * DAY)
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            closeWindow(harness)

            // A new version too soon after, then one long enough after
            const tooSoon = loadWithAddon(harness.config.feedback)
            setAppVersion('1.3.1')
            openWindow(tooSoon.harness)
            expect(tooSoon.harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            closeWindow(tooSoon.harness)

            const later = loadWithAddon(harness.config.feedback)
            setAppVersion('1.3.1')
            jest.advanceTimersByTime(DAY)
            openWindow(later.harness)
            expect(later.harness.feedbackModule.getFeedbackPrompt()).toBe(PROMPT)
        })

        it('is not shown when the native addon cannot ask the store', () => {
            // What version 1.1.0 of the addon exports
            const requireAddon = jest.fn(() => ({ IDesktopWallpaper: {}, StartupTask: {} }))
            const harness = load('ms', requireAddon, { windowOpens: 10 })
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            expect(requireAddon).toHaveBeenCalledWith('space-eye-windows-node-api')
            expect(harness.log.warn).toHaveBeenCalledTimes(1)
            expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)

            // Not tried again until the app is restarted
            closeWindow(harness)
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            expect(requireAddon).toHaveBeenCalledTimes(1)
            expect(harness.log.warn).toHaveBeenCalledTimes(1)
        })

        it('is not shown when the native addon fails to load', () => {
            const requireAddon = jest.fn(() => {
                throw new Error('Cannot find module')
            })
            const harness = load('ms', requireAddon, { windowOpens: 10 })
            openWindow(harness)
            expect(() => harness.feedbackModule.getFeedbackPrompt()).not.toThrow()
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            expect(requireAddon).toHaveBeenCalledTimes(1)
            expect(harness.log.warn).toHaveBeenCalledTimes(1)
            expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
        })

        it('is not there in a build that is not from the Microsoft Store', async () => {
            const requestRateAndReview = jest.fn(async () => ({ status: 0 }))
            for (const buildType of ['win', 'mac', 'mas']) {
                const harness = load(
                    buildType,
                    { StoreReview: { RequestRateAndReview: requestRateAndReview } },
                    { windowOpens: 4 }
                )
                openWindow(harness)
                expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
                // Nor does such a build act on an answer to it
                harness.feedbackModule.dismissReviewPrompt()
                // eslint-disable-next-line no-await-in-loop
                await harness.feedbackModule.rateInStore()
                expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
            }
            expect(requestRateAndReview).not.toHaveBeenCalled()
        })
    })

    describe('request', () => {
        it('is made for the window once the user agrees', () => {
            const { harness, requestRateAndReview } = loadWithAddon({ windowOpens: 3 })
            openWindowAndAgree(harness)
            expect(requestRateAndReview).toHaveBeenCalledTimes(1)
            expect(requestRateAndReview).toHaveBeenCalledWith(WINDOW_HANDLE)
            // Recorded as soon as the request is made, before the user has answered
            expect(harness.config.feedback).toEqual({
                windowOpens: 4,
                starPromptDismissed: false,
                lastReviewRequestTime: Date.now(),
                lastReviewRequestVersion: VERSION,
                reviewLeft: false
            })
            // The prompt has done its job
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        })

        it('is not made for an agreement that no prompt asked for', async () => {
            // Not enough window opens yet
            const early = loadWithAddon({ windowOpens: 1 })
            openWindow(early.harness)
            await early.harness.feedbackModule.rateInStore()
            expect(early.requestRateAndReview).not.toHaveBeenCalled()

            // The window is closed
            const closed = loadWithAddon({ windowOpens: 10 })
            await closed.harness.feedbackModule.rateInStore()
            expect(closed.requestRateAndReview).not.toHaveBeenCalled()

            // The user is still in the onboarding
            const onboarding = loadWithAddon({ windowOpens: 10 })
            onboarding.harness.config.firstRun = true
            openWindow(onboarding.harness)
            await onboarding.harness.feedbackModule.rateInStore()
            expect(onboarding.requestRateAndReview).not.toHaveBeenCalled()

            // The user has already answered for this version
            const answered = loadWithAddon({ windowOpens: 10 })
            openWindow(answered.harness)
            answered.harness.feedbackModule.dismissReviewPrompt()
            await answered.harness.feedbackModule.rateInStore()
            expect(answered.requestRateAndReview).not.toHaveBeenCalled()
        })

        it('keeps the window open until the user has closed the dialog', async () => {
            const { harness, finish } = loadWithAddon({ windowOpens: 10 })
            openWindow(harness)
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)

            openWindowAndAgree(harness)
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)

            finish({ status: 1, wasUpdated: false, extendedError: 0 })
            await settle()
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(2)
        })

        it('lets the window be hidden again if the dialog never reports back', () => {
            const { harness } = loadWithAddon({ windowOpens: 10 })
            openWindowAndAgree(harness)
            jest.advanceTimersByTime(REVIEW_DIALOG_WINDOW_HOLD_LIMIT - 1)
            mb.hideWindow()
            expect(harness.hideWindow).not.toHaveBeenCalled()
            jest.advanceTimersByTime(1)
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)
        })

        it('goes back to hiding the window when the request fails', async () => {
            const { harness, fail } = loadWithAddon({ windowOpens: 10 })
            openWindowAndAgree(harness)
            fail(new Error('-2147467262'))
            await settle()
            expect(harness.log.error).toHaveBeenCalledTimes(1)
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)
            // The request was made, so the user isn't asked again for this version
            expect(harness.config.feedback.lastReviewRequestVersion).toBe(VERSION)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        })

        it('works alongside the window being kept open during the first run', async () => {
            const { harness, finish } = loadWithAddon({ windowOpens: 10 })
            // What `keepWindowOpenDuringFirstRun` does, which happens before any review request
            let isKeptOpenForFirstRun = true
            const hideWindow = mb.hideWindow.bind(mb)
            mb.hideWindow = () => {
                if (!isKeptOpenForFirstRun) {
                    hideWindow()
                }
            }

            openWindowAndAgree(harness)
            isKeptOpenForFirstRun = false
            mb.hideWindow()
            expect(harness.hideWindow).not.toHaveBeenCalled()

            finish({ status: 1, wasUpdated: false, extendedError: 0 })
            await settle()
            isKeptOpenForFirstRun = true
            mb.hideWindow()
            expect(harness.hideWindow).not.toHaveBeenCalled()
            isKeptOpenForFirstRun = false
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)
        })

        it('gives the focus back to a window that lost it to the dialog', async () => {
            const { harness, finish } = loadWithAddon({ windowOpens: 10 })
            openWindowAndAgree(harness)
            harness.window.isFocused.mockReturnValue(false)
            finish({ status: 1, wasUpdated: false, extendedError: 0 })
            await settle()
            expect(harness.window.focus).toHaveBeenCalledTimes(1)
        })

        it('never asks again once the user has left a review', async () => {
            const { harness, requestRateAndReview, finish } = loadWithAddon({ windowOpens: 10 })
            openWindowAndAgree(harness)
            finish({ status: 0, wasUpdated: false, extendedError: 0 })
            await settle()
            expect(harness.config.feedback.reviewLeft).toBe(true)
            closeWindow(harness)

            const updated = loadWithAddon(harness.config.feedback)
            setAppVersion('1.4.0')
            jest.advanceTimersByTime(400 * DAY)
            openWindow(updated.harness)
            expect(updated.harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            await updated.harness.feedbackModule.rateInStore()
            expect(updated.requestRateAndReview).not.toHaveBeenCalled()
            expect(requestRateAndReview).toHaveBeenCalledTimes(1)
        })

        it.each([1, 2, 3])(
            'asks again later when the request ends with status %d',
            async status => {
                const { harness, finish } = loadWithAddon({ windowOpens: 10 })
                openWindowAndAgree(harness)
                finish({ status, wasUpdated: false, extendedError: 0 })
                await settle()
                expect(harness.config.feedback.reviewLeft).toBe(false)
                expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
                closeWindow(harness)

                // A new version too soon after, then one long enough after
                const tooSoon = loadWithAddon(harness.config.feedback)
                setAppVersion('1.3.1')
                jest.advanceTimersByTime(89 * DAY)
                openWindow(tooSoon.harness)
                expect(tooSoon.harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
                closeWindow(tooSoon.harness)

                const later = loadWithAddon(harness.config.feedback)
                setAppVersion('1.3.1')
                jest.advanceTimersByTime(DAY)
                openWindowAndAgree(later.harness)
                expect(later.requestRateAndReview).toHaveBeenCalledTimes(1)
            }
        )

        it('does not start a second request while the dialog is open', () => {
            const { harness, requestRateAndReview } = loadWithAddon({ windowOpens: 10 })
            openWindowAndAgree(harness)
            setAppVersion('9.9.9')
            jest.advanceTimersByTime(400 * DAY)
            closeWindow(harness)
            openWindow(harness)
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
            harness.feedbackModule.rateInStore()
            expect(requestRateAndReview).toHaveBeenCalledTimes(1)
        })

        it('logs an error thrown by the native call and lets the window be hidden', async () => {
            const requestRateAndReview = jest.fn(() => {
                throw new TypeError('The window handle must be a Buffer')
            })
            const harness = load(
                'ms',
                { StoreReview: { RequestRateAndReview: requestRateAndReview } },
                { windowOpens: 10 }
            )
            openWindow(harness)
            await expect(harness.feedbackModule.rateInStore()).resolves.toBeUndefined()
            expect(harness.log.error).toHaveBeenCalledTimes(1)
            expect(harness.config.feedback.lastReviewRequestTime).toBeUndefined()
            mb.hideWindow()
            expect(harness.hideWindow).toHaveBeenCalledTimes(1)
            // Asking didn't work, so the user isn't asked again until the app is restarted
            expect(harness.feedbackModule.getFeedbackPrompt()).toBeUndefined()
        })
    })
})
