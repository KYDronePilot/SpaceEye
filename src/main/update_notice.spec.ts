const VERSION = '3.1.0'

/**
 * Load the module under test, as when the app starts, with everything around it
 * replaced.
 *
 * @param saved - What is in the user's config
 * @param saved.firstRun - Whether the user is new
 * @param saved.lastSeenVersion - Version the user knows they have, if saved
 * @returns The module, and what it was given to work with
 */
function load(saved: { firstRun?: boolean; lastSeenVersion?: string }) {
    const config = { firstRun: false, ...saved }
    const isVisible = jest.fn(() => false)
    Object.assign(global, { APP_VERSION: VERSION, mb: { window: { isVisible } } })
    let notice: typeof import('./update_notice') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron-log', () => ({ scope: () => ({ info: jest.fn() }) }))
        jest.doMock('./app_config_store', () => ({ AppConfigStore: config }))
        notice = require('./update_notice')
    })
    notice!.recordFirstVersion()
    return { notice: notice!, config, isVisible }
}

/**
 * Set where the build of the app is from.
 *
 * @param build - Properties of the process that tell
 * @param build.mas - Set in builds from the Mac App Store
 * @param build.windowsStore - Set in builds from the Microsoft Store
 */
function setBuild(build: { mas?: boolean; windowsStore?: boolean }): void {
    Object.assign(process, { mas: undefined, windowsStore: undefined, ...build })
}

afterEach(() => setBuild({}))

describe('the notice that the app has been updated', () => {
    it('is shown the first time the window is open after an update', () => {
        const { notice, config, isVisible } = load({ lastSeenVersion: '3.0.3' })
        // The page asks as it loads, while the window is still closed
        expect(notice.getUpdateNotice()).toBeUndefined()
        expect(config.lastSeenVersion).toBe('3.0.3')

        isVisible.mockReturnValue(true)
        expect(notice.getUpdateNotice()).toBe(VERSION)
        expect(config.lastSeenVersion).toBe(VERSION)
    })

    it('stays while the window is open, until it is closed', () => {
        const { notice, isVisible } = load({ lastSeenVersion: '3.0.3' })
        isVisible.mockReturnValue(true)
        expect(notice.getUpdateNotice()).toBe(VERSION)
        // The user has been to the settings and back
        expect(notice.getUpdateNotice()).toBe(VERSION)
        expect(notice.isUpdateNoticeDue()).toBe(true)

        notice.dismissUpdateNotice()
        expect(notice.getUpdateNotice()).toBeUndefined()
        expect(notice.isUpdateNoticeDue()).toBe(false)
    })

    it('is not shown again once it was seen', () => {
        const { notice, isVisible } = load({ lastSeenVersion: VERSION })
        isVisible.mockReturnValue(true)
        expect(notice.getUpdateNotice()).toBeUndefined()
    })

    it('is shown to users of versions that did not save which one they were', () => {
        const { notice, isVisible } = load({})
        isVisible.mockReturnValue(true)
        expect(notice.getUpdateNotice()).toBe(VERSION)
    })

    it('is not shown to new users, to whom nothing was updated', () => {
        const { notice, config, isVisible } = load({ firstRun: true })
        isVisible.mockReturnValue(true)
        expect(notice.getUpdateNotice()).toBeUndefined()
        // Nor once they are done with the onboarding
        config.firstRun = false
        expect(notice.getUpdateNotice()).toBeUndefined()
        expect(config.lastSeenVersion).toBe(VERSION)
    })

    it('is not shown in builds from a store', () => {
        for (const build of [{ mas: true }, { windowsStore: true }]) {
            setBuild(build)
            const { notice, isVisible } = load({ lastSeenVersion: '3.0.3' })
            isVisible.mockReturnValue(true)
            expect(notice.isUpdateNoticeDue()).toBe(false)
            expect(notice.getUpdateNotice()).toBeUndefined()
        }
    })
})
