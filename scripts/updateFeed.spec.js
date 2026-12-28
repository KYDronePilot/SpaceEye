const fs = require('fs')
const os = require('os')
const path = require('path')

const {
    default: checkPackagedApp,
    UPDATE_FEED_CHANNEL,
    findBuildProblems,
    findFeedFileProblems,
    findUpdateSettingsProblem,
    getFeedFileName,
    getFeedFileUrls,
    isLegacyFeedFile,
    readUpdateSetting
} = require('./updateFeed')

// Update settings as electron-builder writes them into an app
const SETTINGS = [
    'owner: KYDronePilot',
    'repo: SpaceEye',
    'provider: github',
    `channel: ${UPDATE_FEED_CHANNEL}`,
    'updaterCacheDirName: space-eye-updater',
    ''
].join('\n')
// The same without a channel, as in every version up to 1.2.1
const LEGACY_SETTINGS = SETTINGS.replace(`channel: ${UPDATE_FEED_CHANNEL}\n`, '')

const MAC_FEED = [
    'version: 2.0.0',
    'files:',
    '  - url: SpaceEye-2.0.0-mac.zip',
    '    sha512: a',
    '    size: 1',
    '  - url: SpaceEye-2.0.0-arm64-mac.zip',
    '    sha512: b',
    '    size: 2',
    'path: SpaceEye-2.0.0-mac.zip',
    'sha512: a',
    "releaseDate: '2027-01-01T00:00:00.000Z'",
    ''
].join('\n')

const WINDOWS_FEED = [
    'version: 2.0.0',
    'files:',
    '  - url: SpaceEye-Setup-2.0.0.exe',
    '    sha512: c',
    '    size: 3',
    'path: SpaceEye-Setup-2.0.0.exe',
    'sha512: c',
    "releaseDate: '2027-01-01T00:00:00.000Z'",
    ''
].join('\n')

describe('the name of the update feed', () => {
    test('is not the one that versions up to 1.2.1 update from', () => {
        expect(UPDATE_FEED_CHANNEL).not.toBe('latest')
        expect(isLegacyFeedFile(getFeedFileName('darwin'))).toBe(false)
        expect(isLegacyFeedFile(getFeedFileName('win32'))).toBe(false)
    })

    test('gives each system its own feed file', () => {
        expect(getFeedFileName('darwin')).toBe('gen2-mac.yml')
        expect(getFeedFileName('win32')).toBe('gen2.yml')
    })

    test('is the channel that electron-builder.yml publishes to, for both systems', () => {
        const config = fs.readFileSync(path.join(__dirname, '..', 'electron-builder.yml'), 'utf8')
        const channels = [...config.matchAll(/^\s+channel: (\S+)$/gm)].map(match => match[1])
        expect(channels).toEqual([UPDATE_FEED_CHANNEL, UPDATE_FEED_CHANNEL])
        // Nothing is published without a channel, which would be to the "latest" feed
        expect(config).not.toMatch(/publish:\s*\[/)
        expect(config).not.toMatch(/publish:\s*github/)
        expect(config).toMatch(/^afterPack: \.\/scripts\/updateFeed\.js$/m)
    })
})

describe('isLegacyFeedFile', () => {
    test.each(['latest.yml', 'latest-mac.yml', 'latest-mac.json', 'latest-linux-arm64.yml'])(
        'takes %s for a feed file of the old versions',
        fileName => {
            expect(isLegacyFeedFile(fileName)).toBe(true)
        }
    )

    test.each([
        'gen2.yml',
        'gen2-mac.yml',
        'SpaceEye-Setup-2.0.0.exe',
        'SpaceEye-2.0.0-mac.zip.blockmap',
        'builder-debug.yml',
        'latest.yml.old.yml',
        'not-latest.yml'
    ])('takes %s for something else', fileName => {
        expect(isLegacyFeedFile(fileName)).toBe(false)
    })
})

describe('readUpdateSetting', () => {
    test('reads a setting', () => {
        expect(readUpdateSetting(SETTINGS, 'channel')).toBe(UPDATE_FEED_CHANNEL)
        expect(readUpdateSetting(SETTINGS, 'provider')).toBe('github')
    })

    test('reads a setting in quotes, or from a file with Windows line endings', () => {
        expect(readUpdateSetting('channel: \'gen2\'\r\nprovider: "github"\r\n', 'channel')).toBe(
            'gen2'
        )
        expect(readUpdateSetting('channel: \'gen2\'\r\nprovider: "github"\r\n', 'provider')).toBe(
            'github'
        )
    })

    test('finds nothing for a setting that is not there', () => {
        expect(readUpdateSetting(LEGACY_SETTINGS, 'channel')).toBeUndefined()
        // Not misled by another setting that ends in the same letters
        expect(readUpdateSetting('otherchannel: gen2\n', 'channel')).toBeUndefined()
    })
})

describe('findUpdateSettingsProblem', () => {
    test('accepts an app that updates from the feed', () => {
        expect(findUpdateSettingsProblem(SETTINGS)).toBeUndefined()
    })

    test('rejects an app with no channel, which would update from the old feed', () => {
        expect(findUpdateSettingsProblem(LEGACY_SETTINGS)).toMatch(/no channel/)
    })

    test('rejects an app with another channel', () => {
        expect(findUpdateSettingsProblem(SETTINGS.replace('gen2', 'latest'))).toMatch(
            /the channel "latest"/
        )
    })
})

describe('getFeedFileUrls', () => {
    test('lists the files a feed names, in order', () => {
        expect(getFeedFileUrls(MAC_FEED)).toEqual([
            'SpaceEye-2.0.0-mac.zip',
            'SpaceEye-2.0.0-arm64-mac.zip'
        ])
    })
})

describe('findFeedFileProblems', () => {
    test('accepts the files of a release for both systems', () => {
        expect(
            findFeedFileProblems(
                [
                    'SpaceEye-2.0.0.dmg',
                    'SpaceEye-2.0.0-mac.zip',
                    'SpaceEye-Setup-2.0.0.exe',
                    'gen2-mac.yml',
                    'gen2.yml'
                ],
                ['gen2-mac.yml', 'gen2.yml']
            )
        ).toEqual([])
    })

    test('rejects each feed file of the old versions', () => {
        const problems = findFeedFileProblems(
            ['SpaceEye-Setup-2.0.0.exe', 'gen2.yml', 'latest.yml', 'latest-mac.yml'],
            ['gen2.yml']
        )
        expect(problems).toHaveLength(2)
        expect(problems[0]).toMatch(/^latest\.yml is a feed file that versions up to 1\.2\.1/)
        expect(problems[1]).toMatch(/^latest-mac\.yml is a feed file/)
    })

    test('rejects a release without the feed file of its builds', () => {
        expect(findFeedFileProblems(['SpaceEye-Setup-2.0.0.exe'], ['gen2.yml'])).toEqual([
            'gen2.yml, the feed file that this build updates from, is missing'
        ])
    })
})

describe('checks on what was built', () => {
    let releaseDir

    /**
     * Write a file into the release directory, with the directories above it.
     *
     * @param relativePath - Path of the file in the release directory
     * @param contents - Contents of the file
     */
    function write(relativePath, contents = '') {
        const file = path.join(releaseDir, relativePath)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, contents)
    }

    /**
     * Fill the release directory as a build for macOS and Windows does.
     *
     * @param settings - Update settings of the packaged apps
     */
    function writeBuilds(settings = SETTINGS) {
        write('SpaceEye-2.0.0.dmg')
        write('SpaceEye-2.0.0-mac.zip')
        write('SpaceEye-2.0.0-arm64-mac.zip')
        // The installer has spaces in its name until it is published
        write('SpaceEye Setup 2.0.0.exe')
        write('builder-debug.yml')
        write('mac/SpaceEye.app/Contents/Resources/app-update.yml', settings)
        write('mac-arm64/SpaceEye.app/Contents/Resources/app-update.yml', settings)
        write('win-unpacked/resources/app-update.yml', settings)
        // A build for a store has no update settings
        write('mas-universal/SpaceEye.app/Contents/Resources/app.asar')
    }

    beforeEach(() => {
        releaseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'space-eye-update-feed-'))
    })

    afterEach(() => {
        fs.rmSync(releaseDir, { recursive: true, force: true })
    })

    test('accept builds that update from the feed', () => {
        writeBuilds()
        write('gen2-mac.yml', MAC_FEED)
        write('gen2.yml', WINDOWS_FEED)
        expect(findBuildProblems(releaseDir)).toEqual([])
    })

    test('accept builds that do not update themselves', () => {
        write('SpaceEye-2.0.0.appx')
        write('SpaceEye-2.0.0.pkg')
        expect(findBuildProblems(releaseDir)).toEqual([])
    })

    test('reject builds published the way versions up to 1.2.1 were', () => {
        writeBuilds(LEGACY_SETTINGS)
        write('latest-mac.yml', MAC_FEED)
        write('latest.yml', WINDOWS_FEED)
        const problems = findBuildProblems(releaseDir)
        expect(problems).toEqual(
            expect.arrayContaining([
                expect.stringMatching(/^latest-mac\.yml is a feed file/),
                expect.stringMatching(/^latest\.yml is a feed file/),
                'gen2-mac.yml, the feed file that this build updates from, is missing',
                'gen2.yml, the feed file that this build updates from, is missing',
                expect.stringMatching(
                    /^mac[\\/]SpaceEye\.app.*app-update\.yml must have the channel/
                ),
                expect.stringMatching(/^mac-arm64[\\/]SpaceEye\.app.*must have the channel/),
                expect.stringMatching(/^win-unpacked[\\/]resources.*must have the channel/)
            ])
        )
        expect(problems).toHaveLength(7)
    })

    test('reject a feed that names a file that was not built', () => {
        writeBuilds()
        write('gen2-mac.yml', MAC_FEED.replace('SpaceEye-2.0.0-arm64-mac.zip', 'Other.zip'))
        write('gen2.yml', WINDOWS_FEED)
        expect(findBuildProblems(releaseDir)).toEqual([
            'gen2-mac.yml names files that were not built: Other.zip'
        ])
    })

    describe('as the hook that electron-builder calls after packaging an app', () => {
        /**
         * Make what electron-builder passes to the hook for an app in the release directory.
         *
         * @returns Context of the hook
         */
        function getContext() {
            return {
                appOutDir: path.join(releaseDir, 'win-unpacked'),
                packager: { getResourcesDir: appOutDir => path.join(appOutDir, 'resources') }
            }
        }

        test('let an app through that updates from the feed', async () => {
            write('win-unpacked/resources/app-update.yml', SETTINGS)
            await expect(checkPackagedApp(getContext())).resolves.toBeUndefined()
        })

        test('let an app through that does not update itself', async () => {
            write('win-unpacked/resources/app.asar')
            await expect(checkPackagedApp(getContext())).resolves.toBeUndefined()
        })

        test('stop the build of an app that would update from the old feed', async () => {
            write('win-unpacked/resources/app-update.yml', LEGACY_SETTINGS)
            await expect(checkPackagedApp(getContext())).rejects.toThrow(
                /app-update\.yml must have the channel "gen2", but has no channel/
            )
        })
    })
})
