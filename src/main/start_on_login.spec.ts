import { Event } from 'electron'

const PLATFORM = process.platform

const TASK_STATES = { disabled: 0, disabledByUser: 1, enabled: 2 }

/**
 * Load the module under test, as when the app starts, with everything around it
 * replaced.
 *
 * @param options - What the app is running as
 * @param options.firstRun - Whether the user is still in the onboarding
 * @param options.platform - System the app runs on
 * @param options.windowsStore - Whether the build is from the Microsoft Store
 * @returns The module, and what it was given to work with
 */
function load(options: { firstRun?: boolean; platform?: string; windowsStore?: boolean } = {}) {
    Object.defineProperty(process, 'platform', { value: options.platform ?? 'win32' })
    Object.assign(process, { windowsStore: options.windowsStore })
    const config = { firstRun: options.firstRun ?? true, startOnLogin: false }
    const app = { quit: jest.fn() }
    const identity = { isLoginItem: jest.fn(() => false), setLoginItem: jest.fn() }
    const startupTask = {
        StartupTaskState: TASK_STATES,
        GetState: jest.fn(() => Promise.resolve(TASK_STATES.disabled)),
        RequestEnable: jest.fn(() => Promise.resolve()),
        Disable: jest.fn(() => Promise.resolve())
    }
    Object.assign(global, { __non_webpack_require__: () => ({ StartupTask: startupTask }) })
    let startOnLogin: typeof import('./start_on_login') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron', () => ({ app }))
        jest.doMock('electron-log', () => ({
            scope: () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() })
        }))
        jest.doMock('./app_config_store', () => ({ AppConfigStore: config }))
        jest.doMock('./windows_identity', () => identity)
        startOnLogin = require('./start_on_login')
    })
    return { startOnLogin: startOnLogin!, config, app, identity, startupTask }
}

/**
 * Make a `before-quit` event.
 *
 * @returns The event
 */
function makeQuitEvent() {
    const preventDefault = jest.fn()
    return { event: ({ preventDefault } as unknown) as Event, preventDefault }
}

afterEach(() => {
    jest.useRealTimers()
    Object.defineProperty(process, 'platform', { value: PLATFORM })
    Object.assign(process, { windowsStore: undefined })
})

describe('what a new user on Windows chooses', () => {
    it('is saved right away, but the system is told later', () => {
        const { startOnLogin, config, identity } = load()
        startOnLogin.setStartOnLogin(true)
        expect(config.startOnLogin).toBe(true)
        expect(identity.setLoginItem).not.toHaveBeenCalled()

        startOnLogin.releaseStartOnLogin()
        // Not in a later turn, as Windows may be shutting down
        expect(identity.setLoginItem.mock.calls).toEqual([[true]])

        startOnLogin.releaseStartOnLogin()
        expect(identity.setLoginItem).toHaveBeenCalledTimes(1)
    })

    it('is not held back if it is not to start on login, which Windows has no notice for', () => {
        const { startOnLogin, identity } = load()
        identity.isLoginItem.mockReturnValue(true)
        startOnLogin.setStartOnLogin(false)
        expect(identity.setLoginItem.mock.calls).toEqual([[false]])
    })

    it('gives way to what they choose in the settings after that', () => {
        const { startOnLogin, config, identity } = load()
        startOnLogin.setStartOnLogin(true)
        config.firstRun = false
        startOnLogin.setStartOnLogin(false)
        startOnLogin.releaseStartOnLogin()
        expect(identity.setLoginItem).not.toHaveBeenCalled()
        expect(config.startOnLogin).toBe(false)
    })

    it('is done before the app quits', () => {
        const { startOnLogin, app, identity } = load()
        const { event, preventDefault } = makeQuitEvent()
        startOnLogin.setStartOnLogin(true)
        startOnLogin.releaseStartOnLoginBeforeQuit(event)
        expect(identity.setLoginItem.mock.calls).toEqual([[true]])
        expect(preventDefault).not.toHaveBeenCalled()
        expect(app.quit).not.toHaveBeenCalled()
    })
})

describe('everyone else', () => {
    it('has it done right away', () => {
        for (const options of [{ firstRun: false }, { platform: 'darwin' }]) {
            const { startOnLogin, identity } = load(options)
            startOnLogin.setStartOnLogin(true)
            expect(identity.setLoginItem.mock.calls).toEqual([[true]])
        }
    })

    it('can quit without anything being changed', () => {
        for (const windowsStore of [undefined, true]) {
            const { startOnLogin, identity, startupTask } = load({ firstRun: false, windowsStore })
            const { event, preventDefault } = makeQuitEvent()
            startOnLogin.releaseStartOnLoginBeforeQuit(event)
            expect(preventDefault).not.toHaveBeenCalled()
            expect(identity.setLoginItem).not.toHaveBeenCalled()
            expect(startupTask.GetState).not.toHaveBeenCalled()
        }
    })
})

describe('quitting a build from the Microsoft Store', () => {
    it('is put off until the system has been told', async () => {
        const { startOnLogin, app, startupTask } = load({ windowsStore: true })
        const { event, preventDefault } = makeQuitEvent()
        startOnLogin.setStartOnLogin(true)
        expect(startupTask.GetState).not.toHaveBeenCalled()

        app.quit.mockImplementation(() => {
            expect(startupTask.RequestEnable).toHaveBeenCalledTimes(1)
            startOnLogin.releaseStartOnLoginBeforeQuit(event)
        })
        startOnLogin.releaseStartOnLoginBeforeQuit(event)
        expect(preventDefault).toHaveBeenCalledTimes(1)
        expect(app.quit).not.toHaveBeenCalled()

        await new Promise(resolve => setTimeout(resolve, 20))
        expect(app.quit).toHaveBeenCalledTimes(1)
        // Not put off again
        expect(preventDefault).toHaveBeenCalledTimes(1)
    })

    it('is not put off forever', async () => {
        jest.useFakeTimers()
        const { startOnLogin, app, startupTask } = load({ windowsStore: true })
        startupTask.GetState.mockReturnValue(new Promise(() => undefined))
        startOnLogin.setStartOnLogin(true)
        startOnLogin.releaseStartOnLoginBeforeQuit(makeQuitEvent().event)
        await jest.advanceTimersByTimeAsync(1000)
        expect(app.quit).not.toHaveBeenCalled()
        await jest.advanceTimersByTimeAsync(2000)
        expect(app.quit).toHaveBeenCalledTimes(1)
    })
})
