import { DEFAULT_THEME, sanitizeTheme } from './theme'

describe('sanitizeTheme', () => {
    it('keeps a theme', () => {
        expect(sanitizeTheme('system')).toBe('system')
        expect(sanitizeTheme('light')).toBe('light')
        expect(sanitizeTheme('dark')).toBe('dark')
    })

    it('follows the system when nothing was stored', () => {
        expect(DEFAULT_THEME).toBe('system')
        expect(sanitizeTheme(undefined)).toBe('system')
    })

    it('follows the system when what was stored is not a theme', () => {
        expect(sanitizeTheme('blue')).toBe('system')
        expect(sanitizeTheme(1)).toBe('system')
        expect(sanitizeTheme(null)).toBe('system')
        expect(sanitizeTheme({ theme: 'dark' })).toBe('system')
    })
})
