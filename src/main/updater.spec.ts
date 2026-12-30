import { EventEmitter } from 'events'

/**
 * Stand-in for the updater of `electron-updater`, set to what that is set to
 * unless the app says otherwise.
 */
class FakeAutoUpdater extends EventEmitter {
    autoDownload = true

    autoInstallOnAppQuit = true

    quitAndInstall = jest.fn()

    finishDownload: () => void = () => undefined

    failDownload: () => void = () => undefined

    downloadUpdate = jest.fn(
        () =>
            new Promise<void>((resolve, reject) => {
                this.finishDownload = resolve
                this.failDownload = () => reject(new Error('Not connected'))
            })
    )
}

/**
 * Load the module under test, with everything around it replaced.
 *
 * @param autoUpdate - Whether the user has updates installed automatically
 * @returns The module, and what it was given to work with
 */
function load(autoUpdate: boolean) {
    const autoUpdater = new FakeAutoUpdater()
    const log = { info: jest.fn(), warn: jest.fn() }
    const config = { autoUpdate }
    let loaded: typeof import('./updater') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron-log', () => ({ scope: () => log }))
        jest.doMock('electron-updater', () => ({ autoUpdater }))
        jest.doMock('./app_config_store', () => ({ AppConfigStore: config }))
        loaded = require('./updater')
    })
    const updater = loaded!
    const setAutoUpdate = (value: boolean) => {
        config.autoUpdate = value
        updater.applyAutoUpdateSetting()
    }
    return { updater, autoUpdater, setAutoUpdate }
}

/**
 * Wait for what was put off with promises or `setImmediate` to have run.
 */
async function nextTurn(): Promise<void> {
    await new Promise(resolve => setImmediate(resolve))
    await new Promise(resolve => setImmediate(resolve))
}

const UPDATE = { version: '9.9.9' }

describe('with automatic updates turned on', () => {
    it('downloads an update as soon as it is found, and installs it out of sight', async () => {
        const { autoUpdater } = load(true)
        autoUpdater.emit('update-available', UPDATE)
        expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(1)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()

        autoUpdater.finishDownload()
        await nextTurn()
        // Nothing of the installer is shown. It would then leave the app closed, unless told not to.
        expect(autoUpdater.quitAndInstall.mock.calls).toEqual([[true, true]])
    })

    it('waits for the window to be done hiding', async () => {
        const { updater, autoUpdater } = load(true)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()

        // Called by the menubar while it hides the window. Installing closes the window, which
        // the menubar still needs when this returns.
        updater.setWindowVisibility(false)
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
        await nextTurn()
        expect(autoUpdater.quitAndInstall.mock.calls).toEqual([[true, true]])
    })

    it('installs an update that is waiting when the app is quit', () => {
        expect(load(true).autoUpdater.autoInstallOnAppQuit).toBe(true)
    })

    it('installs nothing without an update', async () => {
        const { updater, autoUpdater } = load(true)
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    })

    it('offers nothing in the settings', async () => {
        const { updater, autoUpdater } = load(true)
        const listener = jest.fn()
        updater.onUpdateOfferChange(listener)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.emit('download-progress', { percent: 50 })
        autoUpdater.finishDownload()
        await nextTurn()
        expect(updater.getUpdateOffer()).toBeUndefined()
        expect(listener).not.toHaveBeenCalled()
    })

    it('downloads and installs once, however often it checks and the window is closed', async () => {
        const { updater, autoUpdater } = load(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()
        autoUpdater.emit('update-available', UPDATE)
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(1)
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('downloads again at the next check if it failed', async () => {
        const { autoUpdater } = load(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.failDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('installs again as the window is next closed if that failed', async () => {
        const { updater, autoUpdater } = load(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()
        autoUpdater.emit('error', new Error('Cannot install'))
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(2)
    })
})

describe('with automatic updates turned off', () => {
    it('only offers an update, without downloading it', async () => {
        const { updater, autoUpdater } = load(false)
        // The updater would download it by itself otherwise
        expect(autoUpdater.autoDownload).toBe(false)
        expect(updater.getUpdateOffer()).toBeUndefined()

        autoUpdater.emit('update-available', UPDATE)
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'available' })
        expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    })

    it('installs nothing when the app is quit', () => {
        expect(load(false).autoUpdater.autoInstallOnAppQuit).toBe(false)
    })

    it('downloads and installs the update when asked to, letting it be known', async () => {
        const { updater, autoUpdater } = load(false)
        const listener = jest.fn()
        updater.onUpdateOfferChange(listener)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        // Nothing new
        autoUpdater.emit('update-available', UPDATE)
        updater.installUpdate()
        // The button can't be clicked again, but better safe than sorry
        updater.installUpdate()
        autoUpdater.emit('download-progress', { percent: 41.2 })
        autoUpdater.emit('download-progress', { percent: 41.8 })
        // A check in the meantime changes nothing
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()

        expect(listener.mock.calls.map(([offer]) => offer)).toEqual([
            { version: '9.9.9', state: 'available' },
            { version: '9.9.9', state: 'downloading', percentage: undefined },
            { version: '9.9.9', state: 'downloading', percentage: 41 },
            { version: '9.9.9', state: 'installing' }
        ])
        expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(1)
        // The user is looking at the window, so the installer shows its progress
        expect(autoUpdater.quitAndInstall.mock.calls).toEqual([[false, true]])
    })

    it('installs out of sight if the user has closed the window in the meantime', async () => {
        const { updater, autoUpdater } = load(false)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        updater.installUpdate()
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall.mock.calls).toEqual([[true, true]])
    })

    it('says so if the download fails, and can be asked again', async () => {
        const { updater, autoUpdater } = load(false)
        autoUpdater.emit('update-available', UPDATE)
        updater.installUpdate()
        autoUpdater.failDownload()
        await nextTurn()
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'failed' })
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()

        updater.installUpdate()
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'downloading' })
        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('is not put off by a failed check during the download', async () => {
        const { updater, autoUpdater } = load(false)
        autoUpdater.emit('update-available', UPDATE)
        updater.installUpdate()
        autoUpdater.emit('error', new Error('Cannot check for updates'))
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'downloading' })
        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('offers the newest version, and nothing once a release is taken back', () => {
        const { updater, autoUpdater } = load(false)
        autoUpdater.emit('update-available', { version: '9.9.8' })
        autoUpdater.emit('update-available', UPDATE)
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'available' })
        autoUpdater.emit('update-not-available', { version: '9.9.7' })
        expect(updater.getUpdateOffer()).toBeUndefined()
    })

    it('does nothing when asked to install without an update', async () => {
        const { updater, autoUpdater } = load(false)
        updater.installUpdate()
        await nextTurn()
        expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    })
})

describe('changing the setting', () => {
    it('downloads the update that was offered once turned on', async () => {
        const { updater, autoUpdater, setAutoUpdate } = load(false)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        setAutoUpdate(true)
        expect(updater.getUpdateOffer()).toBeUndefined()
        expect(autoUpdater.autoInstallOnAppQuit).toBe(true)
        expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(1)

        autoUpdater.finishDownload()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall.mock.calls).toEqual([[true, true]])
    })

    it('offers an update that was downloaded before it was turned off', async () => {
        const { updater, autoUpdater, setAutoUpdate } = load(true)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-available', UPDATE)
        autoUpdater.finishDownload()
        await nextTurn()
        setAutoUpdate(false)
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'available' })

        // Neither quitting the app nor closing the window installs it
        expect(autoUpdater.autoInstallOnAppQuit).toBe(false)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()

        updater.installUpdate()
        expect(updater.getUpdateOffer()).toEqual({ version: '9.9.9', state: 'installing' })
        await nextTurn()
        expect(autoUpdater.downloadUpdate).toHaveBeenCalledTimes(1)
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })
})
