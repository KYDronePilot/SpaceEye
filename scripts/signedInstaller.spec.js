const fs = require('fs')
const os = require('os')
const path = require('path')

const { describeFile, describeSignedInstaller, findSignatureProblem } = require('./signedInstaller')

const UNSIGNED = { sha512: 'dW5zaWduZWQ+/w==', size: 100 }
const SIGNED = { sha512: 'c2lnbmVk+/==', size: 110 }

/**
 * Write a feed file the way electron-builder does.
 *
 * @param installer - Hash and size of the installer it names
 * @returns Contents of the feed file
 */
function makeFeed({ sha512, size }) {
    return [
        'version: 3.1.0',
        'files:',
        '  - url: SpaceEye-Setup-3.1.0.exe',
        `    sha512: ${sha512}`,
        `    size: ${size}`,
        'path: SpaceEye-Setup-3.1.0.exe',
        `sha512: ${sha512}`,
        "releaseDate: '2027-01-01T00:00:00.000Z'",
        ''
    ].join('\n')
}

describe('the feed file for the signed installer', () => {
    test('has the hash and size of the signed installer, and nothing else changed', () => {
        expect(describeSignedInstaller(makeFeed(UNSIGNED), UNSIGNED, SIGNED)).toBe(makeFeed(SIGNED))
    })

    test('is not made from one that was written for another installer', () => {
        const other = { sha512: 'b3RoZXI=', size: 100 }
        expect(() => describeSignedInstaller(makeFeed(other), UNSIGNED, SIGNED)).toThrow(
            'not written for the installer'
        )
        expect(() =>
            describeSignedInstaller(makeFeed({ ...UNSIGNED, size: 1 }), UNSIGNED, SIGNED)
        ).toThrow('not written for the installer')
    })

    test('is not made from one that names several files, or none', () => {
        const url = '  - url: SpaceEye-Setup-3.1.0.exe\n'
        const feed = makeFeed(UNSIGNED)
        expect(() =>
            describeSignedInstaller(feed.replace(url, url + url), UNSIGNED, SIGNED)
        ).toThrow('must name one file')
        expect(() => describeSignedInstaller(feed.replace(url, ''), UNSIGNED, SIGNED)).toThrow(
            'must name one file'
        )
    })
})

test('a file is described by its hash and size', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'signed-installer-spec-'))
    const file = path.join(dir, 'file')
    fs.writeFileSync(file, 'abc')
    expect(describeFile(file)).toEqual({
        sha512:
            '3a81oZNherrMQXNJriBBMRLm+k6JqX6iCp7u5ktV05ohkpkqJ0/BqDa6PCOj/uu9RU1EI2Q86A4qmslPpUyknw==',
        size: 3
    })
    fs.rmSync(dir, { recursive: true })
})

describe('the signature of the installer', () => {
    const subject = 'CN=SignPath Foundation, O=SignPath Foundation, L=Lewes, S=Delaware, C=US'

    test('is accepted if Windows trusts it and it is by SignPath Foundation', () => {
        expect(findSignatureProblem({ status: 'Valid', subject })).toBeUndefined()
    })

    test('has to be there', () => {
        const unsigned = { status: 'NotSigned', subject: '' }
        expect(findSignatureProblem(unsigned)).toBe('is not signed')
        expect(findSignatureProblem(unsigned, true)).toBe('is not signed')
    })

    test('has to be for the installer as it is', () => {
        const changed = { status: 'HashMismatch', subject }
        expect(findSignatureProblem(changed)).toMatch('changed after it was signed')
        expect(findSignatureProblem(changed, true)).toMatch('changed after it was signed')
    })

    test('has to be by SignPath Foundation', () => {
        for (const other of ['CN=Someone Else, C=US', 'CN=Someone, O=SignPath Foundation']) {
            expect(findSignatureProblem({ status: 'Valid', subject: other })).toMatch(
                'not by SignPath Foundation'
            )
        }
    })

    test('only has to be trusted by Windows outside of a test', () => {
        const untrusted = { status: 'UnknownError', subject: 'CN=Test' }
        expect(findSignatureProblem(untrusted)).toMatch("doesn't accept")
        expect(findSignatureProblem(untrusted, true)).toBeUndefined()
    })
})
