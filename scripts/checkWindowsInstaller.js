/**
 * Check the Windows installer that electron-builder leaves in the release directory, by
 * installing SpaceEye with it. Run it on Windows, after packaging:
 *
 *     node scripts/checkWindowsInstaller.js --install
 *
 * It is made for the build machine: it installs SpaceEye for the current user, over any copy
 * they have, and leaves it installed. So it does nothing unless it is given --install.
 *
 * The installer turns away versions of Windows that SpaceEye doesn't run on (see
 * build/installer.nsh). This checks that it doesn't turn away one that SpaceEye does run on:
 *
 * - The installer ends without an error, when run without a window, the way an installed copy
 *   runs it to update itself.
 * - The app is then where the installer puts it for one user.
 * - The installed app looks for updates in the right feed (see updateFeed.js).
 */
const { spawnSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const { findUpdateSettingsProblem } = require('./updateFeed')

const RELEASE_DIR = path.join(__dirname, '..', 'release')
const INSTALLER_NAME = /^SpaceEye Setup .+\.exe$/
const APP_EXECUTABLE = 'SpaceEye.exe'
const INSTALL_TIMEOUT_MS = 300000

/**
 * Find the installer among the builds.
 *
 * @returns Path of the installer
 */
function findInstaller() {
    const installers = fs
        .readdirSync(RELEASE_DIR)
        // electron-builder leaves the program that writes the uninstaller beside the installer
        .filter(name => INSTALLER_NAME.test(name) && !name.includes('__uninstaller'))
    if (installers.length !== 1) {
        throw new Error(
            `Expected one installer in ${RELEASE_DIR}, but found: ${installers.join(', ') ||
                'none'}`
        )
    }
    return path.join(RELEASE_DIR, installers[0])
}

/**
 * Find where the installer put the app. An installation for one user goes into a directory of its
 * own under Programs in the user's local application data.
 *
 * @returns Directory of the installed app, if it is installed
 */
function findInstalledApp() {
    const programsDir = path.join(process.env.LOCALAPPDATA, 'Programs')
    if (!fs.existsSync(programsDir)) {
        return undefined
    }
    return fs
        .readdirSync(programsDir)
        .map(name => path.join(programsDir, name))
        .find(dir => fs.existsSync(path.join(dir, APP_EXECUTABLE)))
}

/**
 * Run all checks.
 */
function main() {
    if (process.platform !== 'win32') {
        throw new Error('The installer can only be checked on Windows')
    }
    if (!process.argv.includes('--install')) {
        throw new Error(
            'This installs SpaceEye for the current user, over any copy they have. ' +
                'Run it with --install to go ahead.'
        )
    }
    if (findInstalledApp() !== undefined) {
        throw new Error(
            `SpaceEye is already installed in ${findInstalledApp()}, so this would not show ` +
                'whether the installer works'
        )
    }

    const installer = findInstaller()
    // /S for a silent installation
    const result = spawnSync(installer, ['/S'], { stdio: 'inherit', timeout: INSTALL_TIMEOUT_MS })
    if (result.error) {
        throw new Error(`${path.basename(installer)} could not be run: ${result.error.message}`)
    }
    if (result.status !== 0) {
        throw new Error(
            `${path.basename(installer)} ended with exit code ${result.status}. Exit code 2 ` +
                'is what it ends with on a version of Windows that it turns away.'
        )
    }
    console.log(`${path.basename(installer)}: ended without an error`)

    const appDir = findInstalledApp()
    if (appDir === undefined) {
        throw new Error(`The installer did not put ${APP_EXECUTABLE} under Programs`)
    }
    console.log(`Installed app: found in ${appDir}`)

    const settingsFile = path.join(appDir, 'resources', 'app-update.yml')
    if (!fs.existsSync(settingsFile)) {
        throw new Error(`The installed app has no update settings (${settingsFile})`)
    }
    const problem = findUpdateSettingsProblem(fs.readFileSync(settingsFile, 'utf8'))
    if (problem !== undefined) {
        throw new Error(`${settingsFile} ${problem}`)
    }
    console.log('Installed app: looks for updates in the right feed')
}

try {
    main()
} catch (error) {
    console.error(error.message)
    process.exit(1)
}
