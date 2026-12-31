import fs from 'fs'

const PLATFORM = process.platform

const ENTRY = {
    name: 'electron.app.SpaceEye',
    path: 'C:\\SpaceEye.exe',
    args: [],
    scope: 'user',
    enabled: true
}

/**
 * Load the module under test, with Electron replaced.
 *
 * @param build - What kind of build it is in
 * @param build.platform - System it runs on
 * @param build.isPackaged - Whether it is packaged
 * @param build.windowsStore - Whether it is from the Microsoft Store
 * @param loginItemSettings - What Electron finds out about starting on login
 * @returns The module and the replacement for Electron's `app`
 */
function load(
    build: { platform?: string; isPackaged?: boolean; windowsStore?: boolean } = {},
    loginItemSettings: Record<string, unknown> = { openAtLogin: false, launchItems: [] }
) {
    Object.defineProperty(process, 'platform', { value: build.platform ?? 'win32' })
    Object.assign(process, { windowsStore: build.windowsStore })
    const app = {
        isPackaged: build.isPackaged ?? true,
        setAppUserModelId: jest.fn(),
        getLoginItemSettings: jest.fn(() => loginItemSettings),
        setLoginItemSettings: jest.fn()
    }
    let identity: typeof import('./windows_identity') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron', () => ({ app }))
        identity = require('./windows_identity')
    })
    return { identity: identity!, app }
}

afterAll(() => {
    Object.defineProperty(process, 'platform', { value: PLATFORM })
    Object.assign(process, { windowsStore: undefined })
})

describe('the ID of the app', () => {
    it('is the one the installer gives the shortcut', () => {
        const { identity, app } = load()
        identity.setAppId()
        const config = fs.readFileSync('electron-builder.yml', 'utf8')
        const [, appId] = config.match(/^appId: (.+?)\r?$/m)!
        expect(app.setAppUserModelId.mock.calls).toEqual([[appId]])
    })

    it('is left alone in every other build', () => {
        for (const build of [
            { windowsStore: true },
            { isPackaged: false },
            { platform: 'darwin' }
        ]) {
            const { identity, app } = load(build)
            identity.setAppId()
            expect(app.setAppUserModelId).not.toHaveBeenCalled()
        }
    })
})

describe('starting on login', () => {
    it('finds the entry of earlier versions, which Electron no longer does', () => {
        const { identity } = load({}, { openAtLogin: false, launchItems: [ENTRY] })
        expect(identity.isLoginItem()).toBe(true)
    })

    it('counts an entry that is turned off in Task Manager, so that it stays that way', () => {
        const { identity } = load(
            {},
            { openAtLogin: false, launchItems: [{ ...ENTRY, enabled: false }] }
        )
        expect(identity.isLoginItem()).toBe(true)
    })

    it('does not count entries that are not its own', () => {
        const { identity } = load(
            {},
            {
                openAtLogin: false,
                launchItems: [
                    { ...ENTRY, name: 'Something else' },
                    { ...ENTRY, scope: 'machine' }
                ]
            }
        )
        expect(identity.isLoginItem()).toBe(false)
    })

    it('keeps the name of the entry', () => {
        const { identity, app } = load()
        identity.setLoginItem(true)
        identity.setLoginItem(false)
        expect(app.setLoginItemSettings.mock.calls).toEqual([
            [{ openAtLogin: true, name: ENTRY.name }],
            [{ openAtLogin: false, name: ENTRY.name }]
        ])
    })

    it('is left to Electron in every other build', () => {
        for (const build of [{ isPackaged: false }, { platform: 'darwin' }]) {
            const { identity, app } = load(build, { openAtLogin: true, launchItems: [] })
            expect(identity.isLoginItem()).toBe(true)
            identity.setLoginItem(false)
            expect(app.setLoginItemSettings.mock.calls).toEqual([[{ openAtLogin: false }]])
        }
    })
})
