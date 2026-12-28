/**
 * The update feed: the file on GitHub in which SpaceEye looks for newer versions of itself, and
 * checks that builds are published under the right one.
 *
 * Why the feed has a name of its own
 * ----------------------------------
 *
 * SpaceEye updates itself from the newest release on GitHub. Next to its files, a release holds a
 * feed file for each system, which names the version and the files to install. An installed copy
 * looks for the feed file it was built to look for, and installs what that names.
 *
 * Versions up to 1.2.1 were built on Electron 9. They run on Windows 7 and macOS 10.10 or later,
 * and look for the feed files with electron-builder's default names: latest.yml on Windows and
 * latest-mac.yml on macOS. Their updater knows nothing about what system a version needs. As soon
 * as one of those files names a newer version, it downloads it and installs it: on Windows by
 * running its installer, on macOS by replacing the app. It doesn't ask first when the app is set
 * to update automatically, and installs when the app is next quit otherwise.
 *
 * Builds since the move to Electron 45 need Windows 10 or macOS 13. Installed over an old version
 * on an older system, they don't start, and the version that worked is gone. Nothing in a feed
 * file can stop that: the old updater reads no system requirements from it.
 *
 * So these builds are published under feed files with other names, gen2.yml and gen2-mac.yml
 * ("gen2" for the second generation of system requirements), which the old versions never look
 * for. To them, a release without latest.yml or latest-mac.yml is one with no update in it: they
 * log that the file is missing, and keep running as they are.
 *
 * The price is that the old versions no longer update themselves on any system, including the
 * ones that could run these builds: their updater can't tell the two apart. People on those
 * systems get the new version by installing it themselves.
 *
 * The rule that follows: a release must never hold a file named latest.yml or latest-mac.yml,
 * unless that file only names builds that run on every system the old versions run on.
 *
 * The next time the system requirements go up, there is no need for another feed. The updater in
 * these builds skips a version whose feed file has a minimumSystemVersion line with a version
 * above the system's, which it reads from os.release(): the version of Windows (10.0.19045), or
 * of the Darwin kernel on macOS (22.1.0 for macOS 13). electron-builder doesn't write that line:
 * it has to be added to the feed files of the release before the release is published.
 *
 * What this file does
 * -------------------
 *
 * - As electron-builder's afterPack hook (see electron-builder.yml), it stops a build whose app
 *   would look for another feed than gen2, before any installer is made or uploaded.
 * - `node scripts/updateFeed.js check-builds` checks what electron-builder left in the release
 *   directory: no feed file that the old versions read, and the gen2 feed file for the builds.
 * - `node scripts/updateFeed.js check-release [tag]` checks the files of a release on GitHub in
 *   the same way: the release of this version, unless given the tag of another. It needs the
 *   GitHub CLI, signed in to an account that can see the release, which can still be a draft.
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const { version } = require('../package.json')

// Name of the feed. Also set as the channel to publish to, in electron-builder.yml.
const UPDATE_FEED_CHANNEL = 'gen2'

// Feed files read by the versions built on Electron 9: latest.yml and latest-mac.yml. The others
// that electron-builder can write under that name (latest-linux.yml, latest-mac.json) are covered
// as well: nothing is lost by never publishing them.
const LEGACY_FEED_FILE = /^latest(-[a-z0-9]+)*\.(yml|json)$/i

const RELEASE_DIR = path.join(__dirname, '..', 'release')

/**
 * Check whether a file is a feed file that the versions built on Electron 9 read.
 *
 * @param fileName - Name of the file, without its directory
 * @returns Whether those versions would take an update from it
 */
function isLegacyFeedFile(fileName) {
    return LEGACY_FEED_FILE.test(fileName)
}

/**
 * Get the name of the feed file for a system.
 *
 * @param platform - Node.js name of the system: "darwin" or "win32"
 * @returns Name of the feed file that the builds for that system look for
 */
function getFeedFileName(platform) {
    return platform === 'darwin' ? `${UPDATE_FEED_CHANNEL}-mac.yml` : `${UPDATE_FEED_CHANNEL}.yml`
}

/**
 * Read a setting from the update settings that electron-builder writes into an app
 * (app-update.yml), which is a list of `name: value` lines.
 *
 * @param settings - Contents of the file
 * @param name - Name of the setting
 * @returns Value of the setting, if the file has it
 */
function readUpdateSetting(settings, name) {
    for (const line of settings.split(/\r?\n/)) {
        const match = /^([A-Za-z]+):\s*(.*?)\s*$/.exec(line)
        if (match !== null && match[1] === name) {
            return match[2].replace(/^(['"])(.*)\1$/, '$2')
        }
    }
    return undefined
}

/**
 * Check the update settings of a packaged app.
 *
 * @param settings - Contents of the app's app-update.yml
 * @returns What is wrong with them, if anything
 */
function findUpdateSettingsProblem(settings) {
    const channel = readUpdateSetting(settings, 'channel')
    if (channel === UPDATE_FEED_CHANNEL) {
        return undefined
    }
    const found =
        channel === undefined
            ? 'no channel, so the app would look for latest.yml or latest-mac.yml'
            : `the channel "${channel}"`
    return (
        `must have the channel "${UPDATE_FEED_CHANNEL}", but has ${found}. ` +
        `Publish with "channel: ${UPDATE_FEED_CHANNEL}" in electron-builder.yml`
    )
}

/**
 * Get the files that a feed file names.
 *
 * @param feed - Contents of the feed file
 * @returns Names of the files, in the order they are listed
 */
function getFeedFileUrls(feed) {
    return [...feed.matchAll(/^\s*- url: (.+?)\s*$/gm)].map(match => match[1])
}

/**
 * Check a set of files that are published together, by their names.
 *
 * @param fileNames - Names of the files
 * @param expectedFeedFiles - Feed files that have to be among them
 * @returns What is wrong with the set, one line for each problem
 */
function findFeedFileProblems(fileNames, expectedFeedFiles = []) {
    const problems = fileNames
        .filter(isLegacyFeedFile)
        .map(
            fileName =>
                `${fileName} is a feed file that versions up to 1.2.1 update from, on systems ` +
                'that this build may not run on'
        )
    for (const feedFile of expectedFeedFiles) {
        if (!fileNames.includes(feedFile)) {
            problems.push(`${feedFile}, the feed file that this build updates from, is missing`)
        }
    }
    return problems
}

/**
 * Find the update settings of the apps that electron-builder packaged.
 *
 * @param releaseDir - Directory that electron-builder builds into
 * @returns Paths of the app-update.yml files
 */
function findUpdateSettingsFiles(releaseDir) {
    const files = []
    for (const entry of fs.readdirSync(releaseDir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            const dir = path.join(releaseDir, entry.name)
            const candidates = [
                // Windows
                path.join(dir, 'resources', 'app-update.yml'),
                // macOS
                ...fs
                    .readdirSync(dir)
                    .filter(name => name.endsWith('.app'))
                    .map(name => path.join(dir, name, 'Contents', 'Resources', 'app-update.yml'))
            ]
            files.push(...candidates.filter(candidate => fs.existsSync(candidate)))
        }
    }
    return files
}

/**
 * Check what electron-builder left in the release directory.
 *
 * @param releaseDir - Directory that electron-builder builds into
 * @returns What is wrong, one line for each problem
 */
function findBuildProblems(releaseDir) {
    const fileNames = fs
        .readdirSync(releaseDir, { withFileTypes: true })
        .filter(entry => entry.isFile())
        .map(entry => entry.name)

    // The builds that update themselves are the ZIPs for macOS and the installer for Windows
    const expectedFeedFiles = []
    if (fileNames.some(fileName => fileName.endsWith('.zip'))) {
        expectedFeedFiles.push(getFeedFileName('darwin'))
    }
    if (fileNames.some(fileName => fileName.endsWith('.exe'))) {
        expectedFeedFiles.push(getFeedFileName('win32'))
    }
    const problems = findFeedFileProblems(fileNames, expectedFeedFiles)

    // A feed file names the files as they are called once published, with a hyphen for each space
    const publishedNames = fileNames.map(fileName => fileName.replace(/ /g, '-'))
    for (const feedFile of expectedFeedFiles.filter(name => fileNames.includes(name))) {
        const feed = fs.readFileSync(path.join(releaseDir, feedFile), 'utf8')
        const missing = getFeedFileUrls(feed).filter(url => !publishedNames.includes(url))
        if (missing.length > 0) {
            problems.push(`${feedFile} names files that were not built: ${missing.join(', ')}`)
        }
    }

    for (const file of findUpdateSettingsFiles(releaseDir)) {
        const problem = findUpdateSettingsProblem(fs.readFileSync(file, 'utf8'))
        if (problem !== undefined) {
            problems.push(`${path.relative(releaseDir, file)} ${problem}`)
        }
    }
    return problems
}

/**
 * Get the names of the files of a release on GitHub, which can still be a draft.
 *
 * @param tag - Tag of the release
 * @returns Names of the files
 */
function getReleaseFileNames(tag) {
    const output = execFileSync('gh', ['release', 'view', tag, '--json', 'assets'], {
        encoding: 'utf8'
    })
    return JSON.parse(output).assets.map(asset => asset.name)
}

/**
 * electron-builder's afterPack hook: stop the build if the app that was just packaged would look
 * for another feed than the one these builds are published under.
 *
 * By the time this runs, electron-builder has written the app's update settings, and has not yet
 * made or uploaded anything from the app. A build that doesn't update itself (for a store, or one
 * that is only packaged into a directory) has no update settings, and passes.
 *
 * @param context - What electron-builder packaged
 */
async function checkPackagedApp(context) {
    const file = path.join(context.packager.getResourcesDir(context.appOutDir), 'app-update.yml')
    if (!fs.existsSync(file)) {
        return
    }
    const problem = findUpdateSettingsProblem(fs.readFileSync(file, 'utf8'))
    if (problem !== undefined) {
        throw new Error(`${file} ${problem}. See scripts/updateFeed.js for why.`)
    }
}

/**
 * Print the outcome of a check, and fail if anything is wrong.
 *
 * @param subject - What was checked
 * @param problems - What is wrong with it
 * @param advice - What to do about it
 */
function report(subject, problems, advice) {
    if (problems.length === 0) {
        console.log(`${subject}: updates come from the "${UPDATE_FEED_CHANNEL}" feed only`)
        return
    }
    console.error(`${subject}:`)
    for (const problem of problems) {
        console.error(`- ${problem}`)
    }
    console.error(`${advice} See scripts/updateFeed.js for why.`)
    process.exit(1)
}

/**
 * Run the check asked for on the command line.
 */
function main() {
    // electron-builder publishes to the release with the version as its tag
    const [command, tag = `v${version}`] = process.argv.slice(2)
    if (command === 'check-builds') {
        report(
            'Builds in the release directory',
            findBuildProblems(RELEASE_DIR),
            'Do not publish these builds.'
        )
    } else if (command === 'check-release') {
        report(
            `Release ${tag} on GitHub`,
            findFeedFileProblems(getReleaseFileNames(tag), [getFeedFileName(process.platform)]),
            'Delete the feed files named above from the release, and do not publish it as it is.'
        )
    } else {
        console.error('Usage: node scripts/updateFeed.js check-builds | check-release [tag]')
        process.exit(2)
    }
}

module.exports = {
    // What electron-builder calls as the afterPack hook
    default: checkPackagedApp,
    UPDATE_FEED_CHANNEL,
    findBuildProblems,
    findFeedFileProblems,
    findUpdateSettingsProblem,
    getFeedFileName,
    getFeedFileUrls,
    isLegacyFeedFile,
    readUpdateSetting
}

if (require.main === module) {
    main()
}
