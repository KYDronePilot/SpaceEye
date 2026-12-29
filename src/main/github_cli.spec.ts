import * as path from 'path'

type ExecCallback = (error: Error | null) => void

const FIRST_DIRECTORY = path.resolve('/first')
const SECOND_DIRECTORY = path.resolve('/second')

/**
 * Get the path the GitHub CLI has in a directory, on the current platform.
 *
 * @param directory - Directory the CLI is in
 * @returns Path to the CLI
 */
function cliIn(directory: string): string {
    return path.join(directory, process.platform === 'win32' ? 'gh.exe' : 'gh')
}

/**
 * Load the module under test on a computer with the GitHub CLI installed in
 * some directories.
 *
 * @param directories - Directories that have the CLI in them
 * @param error - What running the CLI fails with, if it does
 * @returns The module's function, and the stand-in for running a program
 */
function load(directories: string[], error: Error | null = null) {
    const installed = directories.map(cliIn)
    const access = jest.fn(async (file: string) => {
        if (!installed.includes(file)) {
            throw new Error('ENOENT')
        }
    })
    const execFile = jest.fn(
        (_file: string, _args: string[], _options: unknown, callback: ExecCallback) =>
            callback(error)
    )
    const log = { info: jest.fn(), warn: jest.fn() }
    Object.assign(global, { APP_HOMEPAGE: 'https://github.com/KYDronePilot/SpaceEye' })
    let githubCli: typeof import('./github_cli') | undefined
    jest.isolateModules(() => {
        jest.doMock('child_process', () => ({ execFile }))
        jest.doMock('fs', () => ({ constants: { X_OK: 1 }, promises: { access } }))
        jest.doMock('electron-log', () => ({ scope: () => log }))
        githubCli = require('./github_cli')
    })
    return { starWithGitHubCli: githubCli!.starWithGitHubCli, access, execFile, log }
}

describe('starring with the GitHub CLI', () => {
    const originalPath = process.env.PATH
    const originalPlatform = process.platform

    /**
     * Change the platform the app is running on.
     *
     * @param platform - Platform to run on
     */
    function setPlatform(platform: string): void {
        Object.defineProperty(process, 'platform', { value: platform })
    }

    beforeEach(() => {
        process.env.PATH = [FIRST_DIRECTORY, SECOND_DIRECTORY].join(path.delimiter)
    })

    afterEach(() => {
        process.env.PATH = originalPath
        setPlatform(originalPlatform)
    })

    it('stars the project with the first CLI on the PATH', async () => {
        const { starWithGitHubCli, execFile } = load([FIRST_DIRECTORY, SECOND_DIRECTORY])
        await expect(starWithGitHubCli()).resolves.toBe(true)
        expect(execFile).toHaveBeenCalledTimes(1)
        const [file, args] = execFile.mock.calls[0]
        expect(file).toBe(cliIn(FIRST_DIRECTORY))
        expect(args).toEqual([
            'api',
            '--hostname',
            'github.com',
            '--method',
            'PUT',
            '--silent',
            'user/starred/KYDronePilot/SpaceEye'
        ])
    })

    it('runs nothing if the CLI is not installed', async () => {
        const { starWithGitHubCli, execFile } = load([])
        await expect(starWithGitHubCli()).resolves.toBe(false)
        expect(execFile).not.toHaveBeenCalled()
    })

    it('reports that the CLI failed, such as when it is not logged in', async () => {
        const { starWithGitHubCli, log } = load([SECOND_DIRECTORY], new Error('not logged in'))
        await expect(starWithGitHubCli()).resolves.toBe(false)
        expect(log.warn).toHaveBeenCalled()
    })

    it('never looks in a directory relative to the current one', async () => {
        process.env.PATH = ['', '.', 'bin', SECOND_DIRECTORY].join(path.delimiter)
        const { starWithGitHubCli, access } = load([SECOND_DIRECTORY])
        await expect(starWithGitHubCli()).resolves.toBe(true)
        expect(access.mock.calls.map(([file]) => file)).toEqual([cliIn(SECOND_DIRECTORY)])
    })

    it('finds a Homebrew CLI that is not on the PATH, only on a Mac', async () => {
        const homebrew = '/opt/homebrew/bin'
        setPlatform('linux')
        await expect(load([homebrew]).starWithGitHubCli()).resolves.toBe(false)
        setPlatform('darwin')
        await expect(load([homebrew]).starWithGitHubCli()).resolves.toBe(true)
    })
})
