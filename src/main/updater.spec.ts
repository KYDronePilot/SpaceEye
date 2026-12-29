import { EventEmitter } from 'events'

/**
 * Stand-in for the updater of `electron-updater`.
 */
class FakeAutoUpdater extends EventEmitter {
    quitAndInstall = jest.fn()
}

/**
 * Load the module under test, with everything around it replaced.
 *
 * @param autoUpdate - Whether the user has updates installed automatically
 * @returns The module, and what it was given to work with
 */
function load(autoUpdate: boolean) {
    const autoUpdater = new FakeAutoUpdater()
    const showMessageBox = jest.fn(async () => ({ response: 1 }))
    const log = { info: jest.fn() }
    let updater: typeof import('./updater') | undefined
    jest.isolateModules(() => {
        jest.doMock('electron', () => ({ dialog: { showMessageBox } }))
        jest.doMock('electron-log', () => ({ scope: () => log }))
        jest.doMock('electron-updater', () => ({ autoUpdater }))
        jest.doMock('./app_config_store', () => ({ AppConfigStore: { autoUpdate } }))
        updater = require('./updater')
    })
    return { updater: updater!, autoUpdater, showMessageBox }
}

/**
 * Wait for what was put off with `setImmediate` to have run.
 */
async function nextTurn(): Promise<void> {
    await new Promise(resolve => setImmediate(resolve))
}

describe('installing an update automatically', () => {
    it('waits for the window to be done hiding', async () => {
        const { updater, autoUpdater } = load(true)
        updater.setWindowVisibility(true)
        autoUpdater.emit('update-downloaded', { version: '9.9.9' })
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()

        // Called by the menubar while it hides the window. Installing closes the window, which
        // the menubar still needs when this returns.
        updater.setWindowVisibility(false)
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
    })

    it('is done as soon as the update is downloaded if the window is closed', async () => {
        const { autoUpdater, showMessageBox } = load(true)
        autoUpdater.emit('update-downloaded', { version: '9.9.9' })
        await nextTurn()
        expect(autoUpdater.quitAndInstall).toHaveBeenCalledTimes(1)
        expect(showMessageBox).not.toHaveBeenCalled()
    })

    it('is not done without an update', async () => {
        const { updater, autoUpdater } = load(true)
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    })

    it('is left to the user if they turned it off', async () => {
        const { updater, autoUpdater, showMessageBox } = load(false)
        autoUpdater.emit('update-downloaded', { version: '9.9.9' })
        updater.setWindowVisibility(true)
        updater.setWindowVisibility(false)
        await nextTurn()
        expect(showMessageBox).toHaveBeenCalledTimes(1)
        expect(autoUpdater.quitAndInstall).not.toHaveBeenCalled()
    })
})
