/**
 * Starring the project with the GitHub CLI (`gh`), for users who have it.
 *
 * The CLI makes the request with the login it already has, so the user doesn't
 * have to star the project in the browser, and SpaceEye never sees their
 * token. It must only be run when the user has asked to star the project.
 */
import { execFile } from 'child_process'
import electronLog from 'electron-log'
import { constants, promises as fs } from 'fs'
import * as path from 'path'

const log = electronLog.scope('github-cli')

// Longest to wait for the CLI before leaving the user to star the project in the browser
const STAR_TIMEOUT = 10 * 1000

// Where Homebrew (on Apple Silicon and on Intel) and MacPorts install the CLI. An app opened from
// the Finder isn't given the `PATH` that the user's shell has, which is what these are on.
const MAC_INSTALL_DIRECTORIES = ['/opt/homebrew/bin', '/usr/local/bin', '/opt/local/bin']

/**
 * Find the GitHub CLI.
 *
 * It is looked for here, rather than being run by name, because Windows would
 * run a `gh.exe` in the current directory before one on the `PATH`.
 *
 * @returns Path to the CLI, if it is installed
 */
async function findGitHubCli(): Promise<string | undefined> {
    const directories = (process.env.PATH ?? '').split(path.delimiter)
    if (process.platform === 'darwin') {
        directories.push(...MAC_INSTALL_DIRECTORIES)
    }
    const fileName = process.platform === 'win32' ? 'gh.exe' : 'gh'
    for (const directory of directories.filter(path.isAbsolute)) {
        const cliPath = path.join(directory, fileName)
        try {
            // One at a time, because the first one found is the one to use
            // eslint-disable-next-line no-await-in-loop
            await fs.access(cliPath, constants.X_OK)
            return cliPath
        } catch {
            // Not in this directory
        }
    }
    return undefined
}

/**
 * Star the project on GitHub as the user that the GitHub CLI is logged in as.
 *
 * @returns Whether the project is now starred. It isn't if the user doesn't
 * have the CLI, isn't logged in to it, or the request failed.
 */
export async function starWithGitHubCli(): Promise<boolean> {
    const cliPath = await findGitHubCli()
    if (cliPath === undefined) {
        log.info('GitHub CLI not found')
        return false
    }
    log.info('Starring the project with the GitHub CLI:', cliPath)
    // The path of the project's page is its owner and name
    const endpoint = `user/starred${new URL(APP_HOMEPAGE).pathname}`
    return new Promise(resolve => {
        execFile(
            cliPath,
            ['api', '--hostname', 'github.com', '--method', 'PUT', '--silent', endpoint],
            {
                // Debug output would end up in the log, with the details of the request
                env: { ...process.env, GH_DEBUG: '', GH_PROMPT_DISABLED: '1' },
                timeout: STAR_TIMEOUT,
                windowsHide: true
            },
            error => {
                if (error) {
                    log.warn('Failed to star the project with the GitHub CLI:', error.message)
                }
                resolve(!error)
            }
        )
    })
}
