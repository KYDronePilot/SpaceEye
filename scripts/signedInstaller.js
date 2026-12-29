/**
 * Puts the signed Windows installer in the place of the unsigned one.
 *
 * The installer is signed by SignPath (see "Code signing policy" in the README), which signs what
 * a build on GitHub has uploaded, once the request has been approved by hand. So electron-builder
 * can't sign it while it makes it: by the time the signed installer comes back, electron-builder
 * has written the files that installed copies of SpaceEye update from, and they describe the
 * unsigned one. Signing changes the installer, and an update that doesn't match them is refused.
 *
 * - `node scripts/signedInstaller.js take <directory> [--test]` checks the signature of the
 *   installer in the directory, puts it in the release directory, and writes the two files again
 *   that depend on what is in it: the feed file (gen2.yml, see updateFeed.js), which has its hash
 *   and size, and the block map, which lets an update download only the parts that changed. With
 *   --test, a signature that Windows doesn't trust will do, such as one made with SignPath's test
 *   certificate. Run it on Windows, which checks the signature.
 * - `node scripts/signedInstaller.js upload` puts the three files in this version's draft release
 *   on GitHub, over the unsigned ones that electron-builder uploaded. It needs the GitHub CLI.
 *
 * Only the installer is signed, not the SpaceEye.exe that it installs, which is Electron's own
 * program under another name and icon. Windows warns about files that were downloaded, and that is
 * the installer.
 *
 * Copies of SpaceEye that were installed by an unsigned installer do update to a signed one. An
 * app only wants its updates signed by someone in particular if its app-update.yml has a
 * publisherName, which electron-builder writes when it does the signing itself.
 */
const { execFileSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')

const { version } = require('../package.json')
const { getFeedFileName, getFeedFileUrls } = require('./updateFeed')

const RELEASE_DIR = path.join(__dirname, '..', 'release')
const INSTALLER = `SpaceEye Setup ${version}.exe`
const BLOCK_MAP = `${INSTALLER}.blockmap`
const FEED_FILE = getFeedFileName('win32')

// Who the certificate has to be issued to
const PUBLISHER = 'SignPath Foundation'

/**
 * Get what a feed file says about a file, from the file itself.
 *
 * @param file - Path of the file
 * @returns Its hash, as it is written in a feed file, and its size in bytes
 */
function describeFile(file) {
    const contents = fs.readFileSync(file)
    return {
        sha512: crypto
            .createHash('sha512')
            .update(contents)
            .digest('base64'),
        size: contents.length
    }
}

/**
 * Make a feed file name the signed installer rather than the unsigned one.
 *
 * @param feed - Contents of the feed file
 * @param unsigned - Hash and size of the installer that the feed file was written for
 * @param signed - Hash and size of the installer that takes its place
 * @returns Contents of the feed file for the signed installer
 */
function describeSignedInstaller(feed, unsigned, signed) {
    const files = getFeedFileUrls(feed)
    if (files.length !== 1) {
        throw new Error(
            `The feed file must name one file, but names: ${files.join(', ') || 'none'}`
        )
    }
    // The hash is there twice: under the file, and at the end for old versions of the updater
    const hash = `sha512: ${unsigned.sha512}`
    const size = `size: ${unsigned.size}`
    const lines = feed.split('\n')
    const describesUnsigned =
        lines.filter(line => line.includes('sha512:')).every(line => line.trim() === hash) &&
        lines.some(line => line.trim() === hash) &&
        lines.filter(line => line.trim() === size).length === 1
    if (!describesUnsigned) {
        throw new Error('The feed file was not written for the installer in the release directory')
    }
    return lines
        .map(line => {
            if (line.trim() === hash) {
                return line.replace(hash, `sha512: ${signed.sha512}`)
            }
            return line.trim() === size ? line.replace(size, `size: ${signed.size}`) : line
        })
        .join('\n')
}

/**
 * Check what Windows says about the signature of the installer.
 *
 * @param signature - What Windows says: the status, and who the certificate was issued to
 * @param isTest - Whether a signature that Windows doesn't trust will do
 * @returns What is wrong with it, if anything
 */
function findSignatureProblem({ status, subject }, isTest = false) {
    if (!subject || status === 'NotSigned') {
        return 'is not signed'
    }
    if (status === 'HashMismatch') {
        return 'was changed after it was signed'
    }
    if (isTest) {
        return undefined
    }
    if (status !== 'Valid') {
        return `has a signature that Windows doesn't accept: ${status}`
    }
    // The subject is a list of names, such as: CN=SignPath Foundation, O=SignPath Foundation, C=US
    if (!subject.split(/,\s*/).includes(`CN=${PUBLISHER}`)) {
        return `is signed by "${subject}", not by ${PUBLISHER}`
    }
    return undefined
}

/**
 * Ask Windows about the signature of a file.
 *
 * @param file - Path of the file
 * @returns The status, who the certificate was issued to, and whether the signature has a time
 */
function readSignature(file) {
    const command = [
        '$signature = Get-AuthenticodeSignature -LiteralPath $env:SIGNED_FILE',
        '@{',
        '  status = "$($signature.Status)"',
        '  subject = "$($signature.SignerCertificate.Subject)"',
        '  isTimestamped = $null -ne $signature.TimeStamperCertificate',
        '} | ConvertTo-Json'
    ].join('\n')
    const output = execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], {
        encoding: 'utf8',
        env: { ...process.env, SIGNED_FILE: file }
    })
    return JSON.parse(output)
}

/**
 * Put the signed installer in the release directory, and make the files that describe it anew.
 *
 * @param signedDir - Directory with the signed installer
 * @param isTest - Whether a signature that Windows doesn't trust will do
 */
async function takeSignedInstaller(signedDir, isTest) {
    const signedInstaller = path.join(signedDir, INSTALLER)
    const signature = readSignature(signedInstaller)
    const problem = findSignatureProblem(signature, isTest)
    if (problem !== undefined) {
        throw new Error(`${signedInstaller} ${problem}`)
    }
    console.log(`${INSTALLER}: signed by ${signature.subject} (${signature.status})`)
    if (!signature.isTimestamped) {
        // The "::warning::" makes it show on the page of the build
        console.log('::warning::The signature has no time, so it ends when the certificate does')
    }

    const installer = path.join(RELEASE_DIR, INSTALLER)
    const feedFile = path.join(RELEASE_DIR, FEED_FILE)
    const feed = describeSignedInstaller(
        fs.readFileSync(feedFile, 'utf8'),
        describeFile(installer),
        describeFile(signedInstaller)
    )

    // The function that electron-builder makes the block map with. It is not meant for others to
    // use, so it can move in a new version of electron-builder. Then this fails, and the release
    // keeps the unsigned installer with the files that go with it.
    // eslint-disable-next-line global-require
    const { buildBlockMap } = require('app-builder-lib/out/targets/blockmap/blockmap')
    fs.copyFileSync(signedInstaller, installer)
    await buildBlockMap(installer, 'gzip', path.join(RELEASE_DIR, BLOCK_MAP))
    fs.writeFileSync(feedFile, feed)
    console.log(`${FEED_FILE} and ${BLOCK_MAP}: written for the signed installer`)
}

/**
 * Put the signed installer and the files that describe it in this version's draft release.
 */
function uploadSignedInstaller() {
    // GitHub names a file in a release after the file on disk. electron-builder publishes these
    // with a hyphen for each space, and the feed file has that name.
    const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'signed-installer-'))
    // The feed file goes last: it is what makes the others an update
    const files = [INSTALLER, BLOCK_MAP, FEED_FILE].map(name => {
        const file = path.join(uploadDir, name.replace(/ /g, '-'))
        fs.copyFileSync(path.join(RELEASE_DIR, name), file)
        return file
    })
    const tag = `v${version}`
    const { isDraft } = JSON.parse(
        execFileSync('gh', ['release', 'view', tag, '--json', 'isDraft'], { encoding: 'utf8' })
    )
    if (!isDraft) {
        throw new Error(`Release ${tag} is already published, so its files are left as they are`)
    }
    for (const file of files) {
        execFileSync('gh', ['release', 'upload', tag, file, '--clobber'], { stdio: 'inherit' })
        console.log(`${path.basename(file)}: uploaded to the draft of ${tag}`)
    }
}

/**
 * Do what is asked for on the command line.
 */
async function main() {
    const [command, ...args] = process.argv.slice(2)
    const isTest = args.includes('--test')
    const [signedDir] = args.filter(arg => arg !== '--test')
    if (command === 'take' && signedDir !== undefined) {
        await takeSignedInstaller(signedDir, isTest)
    } else if (command === 'upload') {
        uploadSignedInstaller()
    } else {
        console.error('Usage: node scripts/signedInstaller.js take <directory> [--test] | upload')
        process.exit(2)
    }
}

module.exports = { describeFile, describeSignedInstaller, findSignatureProblem }

if (require.main === module) {
    main().catch(error => {
        console.error(error.message)
        process.exit(1)
    })
}
