import { EventEmitter } from 'events'

const PLATFORM = process.platform

const ICON_PATH = 'windows_toolbar.ico'

/**
 * Load the module under test, as when the app starts, with everything around it
 * replaced.
 *
 * @param isDue - Whether the user is yet to see the notice, as saved in their config
 * @returns The module, and what it was given to work with
 */
function load(isDue = false) {
    const config = { isStillRunningNoticeDue: isDue }
    const tray = Object.assign(new EventEmitter(), { displayBalloon: jest.fn() })
    const showWindow = jest.fn(() => Promise.resolve())
    Object.assign(global, { mb: { tray, showWindow } })
    let notice: typeof import('./still_running_notice') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron-log', () => ({ scope: () => ({ info: jest.fn() }) }))
        jest.doMock('./app_config_store', () => ({ AppConfigStore: config }))
        notice = require('./still_running_notice')
    })
    return { notice: notice!, config, tray, showWindow }
}

/**
 * Check whether a promise is settled by now.
 *
 * @param promise - The promise
 * @returns Whether it is
 */
async function isSettled(promise: Promise<void>): Promise<boolean> {
    let settled = false
    promise.then(() => {
        settled = true
    })
    await jest.advanceTimersByTimeAsync(0)
    return settled
}

/**
 * Set the system the app runs on.
 *
 * @param platform - Name of the platform
 */
function setPlatform(platform: string): void {
    Object.defineProperty(process, 'platform', { value: platform })
}

beforeEach(() => {
    jest.useFakeTimers()
    setPlatform('win32')
})

afterEach(() => jest.useRealTimers())

afterAll(() => setPlatform(PLATFORM))

describe('the notice that the app is still running', () => {
    it('is shown the first time the window closes after the onboarding, and not again', () => {
        const { notice, tray } = load()
        notice.requestStillRunningNotice()
        expect(tray.displayBalloon).not.toHaveBeenCalled()

        notice.showStillRunningNotice(ICON_PATH)
        expect(tray.displayBalloon).toHaveBeenCalledTimes(1)
        expect(tray.displayBalloon.mock.calls[0]).toMatchObject([{ icon: ICON_PATH }])

        notice.showStillRunningNotice(ICON_PATH)
        expect(tray.displayBalloon).toHaveBeenCalledTimes(1)
    })

    it('is still shown if the app was quit before the window was closed', () => {
        const { notice, config, tray } = load(true)
        notice.showStillRunningNotice(ICON_PATH)
        expect(tray.displayBalloon).toHaveBeenCalledTimes(1)
        expect(config.isStillRunningNoticeDue).toBe(false)
    })

    it('is not shown to users who were done with the onboarding before there was a notice', () => {
        const { notice, tray } = load()
        notice.showStillRunningNotice(ICON_PATH)
        expect(tray.displayBalloon).not.toHaveBeenCalled()
    })

    it('opens the window when it is clicked', () => {
        const { notice, tray, showWindow } = load(true)
        notice.showStillRunningNotice(ICON_PATH)
        expect(showWindow).not.toHaveBeenCalled()
        tray.emit('balloon-click')
        expect(showWindow).toHaveBeenCalledTimes(1)
    })

    it('lets it be known when it is gone', async () => {
        const { notice, tray } = load(true)
        const gone = notice.showStillRunningNotice(ICON_PATH)
        expect(await isSettled(gone)).toBe(false)
        // The window was opened and closed again in the meantime
        expect(await isSettled(notice.showStillRunningNotice(ICON_PATH))).toBe(false)
        tray.emit('balloon-closed')
        expect(await isSettled(gone)).toBe(true)
        expect(await isSettled(notice.showStillRunningNotice(ICON_PATH))).toBe(true)
    })

    it('is gone when it is clicked, once the window is open', async () => {
        const { notice, tray, showWindow } = load(true)
        let finishOpening: () => void = () => undefined
        showWindow.mockReturnValue(
            new Promise(resolve => {
                finishOpening = resolve
            })
        )
        const gone = notice.showStillRunningNotice(ICON_PATH)
        tray.emit('balloon-click')
        expect(await isSettled(gone)).toBe(false)
        finishOpening()
        expect(await isSettled(gone)).toBe(true)
    })

    it('counts as gone after a while if Windows does not show it', async () => {
        const { notice } = load(true)
        const gone = notice.showStillRunningNotice(ICON_PATH)
        await jest.advanceTimersByTimeAsync(29000)
        expect(await isSettled(gone)).toBe(false)
        await jest.advanceTimersByTimeAsync(1000)
        expect(await isSettled(gone)).toBe(true)
    })

    it('is not waited for if there is none', async () => {
        const { notice } = load()
        expect(await isSettled(notice.showStillRunningNotice(ICON_PATH))).toBe(true)
    })

    it('is only for Windows', () => {
        setPlatform('darwin')
        const { notice, config, tray } = load()
        notice.requestStillRunningNotice()
        expect(config.isStillRunningNoticeDue).toBe(false)
        notice.showStillRunningNotice(ICON_PATH)
        expect(tray.displayBalloon).not.toHaveBeenCalled()
    })
})
