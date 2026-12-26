import {
    getSkin,
    getWindowHeight,
    getWindowMaterial,
    getWindowsBuild,
    MIN_WINDOW_HEIGHT,
    WINDOW_HEIGHT,
    WINDOW_SCREEN_MARGIN
} from './window_shell'

describe('getWindowsBuild', () => {
    it('reads the build number of a Windows version', () => {
        expect(getWindowsBuild('10.0.22631')).toBe(22631)
        expect(getWindowsBuild('10.0.19045')).toBe(19045)
    })

    it('has no answer for a version with no build number', () => {
        expect(getWindowsBuild('10.0')).toBeUndefined()
        expect(getWindowsBuild('')).toBeUndefined()
        expect(getWindowsBuild('10.0.preview')).toBeUndefined()
    })
})

describe('getWindowMaterial', () => {
    it('uses vibrancy on macOS', () => {
        expect(getWindowMaterial('darwin', '25.6.0')).toBe('vibrancy')
    })

    it('uses acrylic from Windows 11 22H2', () => {
        expect(getWindowMaterial('win32', '10.0.22621')).toBe('acrylic')
        expect(getWindowMaterial('win32', '10.0.26100')).toBe('acrylic')
    })

    it('uses a plain color on Windows 10 and the first Windows 11', () => {
        expect(getWindowMaterial('win32', '10.0.19045')).toBe('solid')
        expect(getWindowMaterial('win32', '10.0.22000')).toBe('solid')
    })

    it('uses a plain color when the version of Windows cannot be read', () => {
        expect(getWindowMaterial('win32', 'unknown')).toBe('solid')
    })

    it('uses a plain color anywhere else', () => {
        expect(getWindowMaterial('linux', '6.8.0')).toBe('solid')
    })
})

describe('getSkin', () => {
    it('follows the platform', () => {
        expect(getSkin('darwin')).toBe('mac')
        expect(getSkin('win32')).toBe('windows')
        expect(getSkin('linux')).toBe('windows')
    })

    it('can be asked for by name', () => {
        expect(getSkin('darwin', 'windows')).toBe('windows')
        expect(getSkin('win32', 'mac')).toBe('mac')
    })

    it('ignores a name it does not know', () => {
        expect(getSkin('darwin', 'gnome')).toBe('mac')
        expect(getSkin('win32', '')).toBe('windows')
    })
})

describe('getWindowHeight', () => {
    it('gives the full height on a screen with room for it', () => {
        expect(getWindowHeight(1080)).toBe(WINDOW_HEIGHT)
        expect(getWindowHeight(WINDOW_HEIGHT + 2 * WINDOW_SCREEN_MARGIN)).toBe(WINDOW_HEIGHT)
    })

    it('leaves a margin on a screen that is too short', () => {
        const workAreaHeight = WINDOW_HEIGHT - 20
        const expected = workAreaHeight - 2 * WINDOW_SCREEN_MARGIN
        expect(getWindowHeight(workAreaHeight)).toBe(expected)
        expect(getWindowHeight(workAreaHeight + 0.6)).toBe(expected)
    })

    it('never goes below the smallest height', () => {
        expect(getWindowHeight(300)).toBe(MIN_WINDOW_HEIGHT)
    })
})
