/**
 * Check the macOS builds that electron-builder leaves in the release directory. Run it on a Mac,
 * with Node.js 22 or newer, after packaging:
 *
 *     node scripts/checkMacBuilds.js
 *
 * For the Intel build and the Apple Silicon build, it checks that:
 *
 * - Every binary in the app is built for that architecture. One that isn't, such as a native
 *   addon with only an Intel build, would stop the app from starting.
 * - The app's copy of Electron runs and loads the wallpaper addon.
 * - The app starts and its window renders.
 *
 * The last two need a Mac that can run the build. An Apple Silicon Mac runs both (the Intel one
 * through Rosetta). An Intel Mac only runs the Intel build, so there those two checks are skipped
 * for the Apple Silicon build.
 *
 * It also checks that the auto-update manifest names both builds (see checkUpdateManifest), and
 * warns, without failing, about a build that isn't signed and notarized.
 *
 * The apps are started with a temporary home directory, so they don't touch the settings or the
 * wallpaper of whoever runs this.
 */
const { execFileSync, spawn, spawnSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const { getFeedFileName, getFeedFileUrls } = require('./updateFeed')

const RELEASE_DIR = path.join(__dirname, '..', 'release')
const BUILDS = [
    { name: 'Intel', dir: 'mac', nodeArch: 'x64', binaryArch: 'x86_64' },
    { name: 'Apple Silicon', dir: 'mac-arm64', nodeArch: 'arm64', binaryArch: 'arm64' }
]
// First four bytes of a Mach-O binary: 64-bit, universal, and universal with 64-bit offsets
const BINARY_SIGNATURES = ['cffaedfe', 'cafebabe', 'cafebabf']
// Generous, because the first start of the Intel build through Rosetta is slow
const START_TIMEOUT_MS = 180000
const QUIT_TIMEOUT_MS = 10000
const POLL_INTERVAL_MS = 500
const OUTPUT_LINES_ON_FAILURE = 40

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Check whether this Mac has an Apple Silicon processor, even if Node.js itself is an Intel build.
 *
 * @returns Whether the processor is Apple Silicon
 */
function isAppleSiliconMac() {
    if (process.arch === 'arm64') {
        return true
    }
    // 1 for an Intel program that runs through Rosetta. Intel Macs print nothing.
    const translated = execFileSync('sysctl', ['-in', 'sysctl.proc_translated'], {
        encoding: 'utf8'
    })
    return translated.trim() === '1'
}

/**
 * Check that the auto-update manifest names the ZIP for Intel Macs and the one for Apple Silicon.
 *
 * A build picks the ZIP for the Mac it runs on, by the "arm64" in its name, so a manifest without
 * one of them leaves those Macs without updates.
 *
 * Their order doesn't matter. It would to builds from before the move to Electron 45, which
 * install the first ZIP in a manifest whatever its architecture. But those never read this
 * manifest, which has a name they don't look for (see updateFeed.js).
 *
 * @returns Name of the manifest
 */
function checkUpdateManifest() {
    const feedFile = getFeedFileName('darwin')
    const manifest = fs.readFileSync(path.join(RELEASE_DIR, feedFile), 'utf8')
    const zips = getFeedFileUrls(manifest).filter(url => url.endsWith('.zip'))
    const appleSiliconZips = zips.filter(zip => zip.includes('arm64'))
    if (zips.length !== 2 || appleSiliconZips.length !== 1) {
        throw new Error(
            `${feedFile} must name the Intel ZIP and the Apple Silicon ZIP. It names: ${zips.join(
                ', '
            )}`
        )
    }
    return feedFile
}

/**
 * Find the binaries (executables, libraries and native addons) in a directory.
 *
 * @param dir - Directory to search, including its subdirectories
 * @returns Paths to the binaries
 */
function findBinaries(dir) {
    const binaries = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const entryPath = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            binaries.push(...findBinaries(entryPath))
        } else if (entry.isFile()) {
            const signature = Buffer.alloc(4)
            const file = fs.openSync(entryPath, 'r')
            fs.readSync(file, signature, 0, 4, 0)
            fs.closeSync(file)
            if (BINARY_SIGNATURES.includes(signature.toString('hex'))) {
                binaries.push(entryPath)
            }
        }
    }
    return binaries
}

/**
 * Check that every binary in an app is built for the app's architecture.
 *
 * @param appPath - Path to the app
 * @param build - Which build the app is
 * @returns Number of binaries checked
 */
function checkArchitecture(appPath, build) {
    const binaries = findBinaries(appPath)
    const wrong = binaries.filter(binary => {
        const archs = execFileSync('lipo', ['-archs', binary], { encoding: 'utf8' })
        return !archs
            .trim()
            .split(' ')
            .includes(build.binaryArch)
    })
    if (wrong.length > 0) {
        throw new Error(`Not built for ${build.binaryArch}:\n${wrong.join('\n')}`)
    }
    return binaries.length
}

/**
 * Find out why macOS would block a downloaded copy of an app, if it would.
 *
 * @param appPath - Path to the app
 * @returns What is missing, or nothing if the app is signed and notarized
 */
function findSigningProblem(appPath) {
    const verification = spawnSync('codesign', ['--verify', '--deep', '--strict', appPath])
    // codesign prints the details of a signature to stderr
    const signature = spawnSync('codesign', ['-dv', '--verbose=2', appPath], { encoding: 'utf8' })
    if (
        verification.status !== 0 ||
        !signature.stderr.includes('Authority=Developer ID Application')
    ) {
        return 'not signed with a Developer ID certificate'
    }
    // Notarizing staples a ticket from Apple to the app
    if (spawnSync('xcrun', ['stapler', 'validate', appPath]).status !== 0) {
        return 'not notarized'
    }
    return undefined
}

/**
 * Print a warning. On GitHub Actions it also shows on the summary page of the run.
 *
 * @param message - Warning to print
 */
function warn(message) {
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${message}` : `Warning: ${message}`)
}

/**
 * Check that an app's copy of Electron runs and loads the wallpaper addon.
 *
 * @param appPath - Path to the app
 * @param executable - Path to the app's executable
 * @param build - Which build the app is
 */
function checkAddon(appPath, executable, build) {
    const addonPackage = path.join(
        appPath,
        'Contents',
        'Resources',
        'app.asar',
        'node_modules',
        'space-eye-mac-node-api'
    )
    // No display has the ID -1, so the addon answers with an empty path
    const script = `
        const { DesktopWallpaper } = require(${JSON.stringify(addonPackage)})
        const wallpaperPath = DesktopWallpaper.GetWallpaperPathForScreen(-1)
        process.stdout.write(process.arch + ' ' + JSON.stringify(wallpaperPath))
    `
    const answer = execFileSync(executable, ['-e', script], {
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        encoding: 'utf8'
    })
    if (answer !== `${build.nodeArch} ""`) {
        throw new Error(`Unexpected answer from the wallpaper addon: ${answer}`)
    }
}

/**
 * Evaluate an expression in a window of a running app.
 *
 * @param debuggerUrl - WebSocket debugger URL of the window
 * @param expression - JavaScript to evaluate
 * @returns Value of the expression
 */
function evaluateInWindow(debuggerUrl, expression) {
    return new Promise((resolve, reject) => {
        const socket = new WebSocket(debuggerUrl)
        socket.onopen = () => {
            socket.send(
                JSON.stringify({
                    id: 1,
                    method: 'Runtime.evaluate',
                    params: { expression, returnByValue: true }
                })
            )
        }
        socket.onmessage = event => {
            socket.close()
            resolve(JSON.parse(event.data).result.result.value)
        }
        socket.onerror = () => reject(new Error('Unable to connect to the app window'))
    })
}

/**
 * Check that an app starts and renders its window.
 *
 * @param executable - Path to the app's executable
 */
async function checkStart(executable) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'space-eye-check-'))
    // Port 0 lets the app pick a free port, which it prints
    const app = spawn(executable, ['--remote-debugging-port=0'], {
        env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home },
        stdio: ['ignore', 'pipe', 'pipe']
    })
    let output = ''
    app.stdout.on('data', data => (output += data))
    app.stderr.on('data', data => (output += data))
    const quit = new Promise(resolve => app.once('exit', resolve))

    const deadline = Date.now() + START_TIMEOUT_MS
    /**
     * Wait for a step of the startup to give a result.
     *
     * @param description - What is being waited for
     * @param attempt - Gives the result, or nothing if it isn't ready yet
     * @returns The result
     */
    async function waitFor(description, attempt) {
        while (Date.now() < deadline) {
            if (app.exitCode !== null || app.signalCode !== null) {
                throw new Error(`The app quit while waiting for ${description}`)
            }
            // The app isn't listening yet while it starts, so failed attempts are expected
            const result = await Promise.resolve()
                .then(attempt)
                .catch(() => undefined)
            if (result) {
                return result
            }
            await sleep(POLL_INTERVAL_MS)
        }
        throw new Error(`Timed out waiting for ${description}`)
    }

    try {
        const port = await waitFor('the app to start', () => {
            const match = output.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//)
            return match && match[1]
        })
        const appWindow = await waitFor('the app window to open', async () => {
            const response = await fetch(`http://127.0.0.1:${port}/json/list`)
            const targets = await response.json()
            return targets.find(
                target => target.type === 'page' && target.url.includes('index.html')
            )
        })
        await waitFor('the app window to render', () =>
            evaluateInWindow(
                appWindow.webSocketDebuggerUrl,
                'document.querySelectorAll("body > div *").length > 0'
            )
        )
    } catch (error) {
        const lastLines = output
            .trim()
            .split('\n')
            .slice(-OUTPUT_LINES_ON_FAILURE)
        error.message += `\nLast output of the app:\n${lastLines.join('\n')}`
        throw error
    } finally {
        app.kill()
        const forceQuit = setTimeout(() => app.kill('SIGKILL'), QUIT_TIMEOUT_MS)
        await quit
        clearTimeout(forceQuit)
        fs.rmSync(home, { recursive: true, force: true })
    }
}

/**
 * Run all checks.
 */
async function main() {
    const feedFile = checkUpdateManifest()
    console.log(`Update manifest: ${feedFile} names the Intel ZIP and the Apple Silicon ZIP`)

    const canRunAppleSilicon = isAppleSiliconMac()
    for (const build of BUILDS) {
        const appPath = path.join(RELEASE_DIR, build.dir, 'SpaceEye.app')
        const executable = path.join(appPath, 'Contents', 'MacOS', 'SpaceEye')

        const binaryCount = checkArchitecture(appPath, build)
        console.log(`${build.name}: all ${binaryCount} binaries are built for ${build.binaryArch}`)

        const signingProblem = findSigningProblem(appPath)
        if (signingProblem) {
            warn(`The ${build.name} build is ${signingProblem}, so macOS blocks a downloaded copy`)
        } else {
            console.log(`${build.name}: signed with a Developer ID certificate and notarized`)
        }

        if (build.nodeArch === 'arm64' && !canRunAppleSilicon) {
            console.log(`${build.name}: not started, because this is an Intel Mac`)
        } else {
            checkAddon(appPath, executable, build)
            console.log(`${build.name}: Electron runs and loads the wallpaper addon`)
            await checkStart(executable)
            console.log(`${build.name}: the app starts and renders its window`)
        }
    }
}

main().catch(error => {
    console.error(error.message)
    process.exit(1)
})
