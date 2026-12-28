import {
    DEFAULT_LANGUAGE,
    getLanguage,
    getLanguageFromArguments,
    matchLanguage,
    resolveLanguage,
    sanitizeLanguage,
    setLanguage,
    t,
    Text,
    toLanguageArgument,
    translateViewName
} from './localization'
import { ZH_HANS, ZH_HANS_VIEW_NAMES, ZH_HANS_WINDOWS } from './translations/zh_hans'

/**
 * Get the names of the values a text has places for.
 *
 * @param text - Text with a name in braces for each value
 * @returns Names of the values, in alphabetical order
 */
function getPlaceholders(text: string): string[] {
    return (text.match(/\{\w+\}/g) ?? []).sort()
}

afterEach(() => {
    setLanguage('en')
})

describe('matchLanguage', () => {
    it('knows Simplified Chinese by its script', () => {
        expect(matchLanguage('zh-Hans')).toBe('zh-Hans')
        expect(matchLanguage('zh-Hans-CN')).toBe('zh-Hans')
        // Someone in the US whose Mac is in Simplified Chinese
        expect(matchLanguage('zh-Hans-US')).toBe('zh-Hans')
    })

    it('knows Simplified Chinese by where it is written, if the script is not given', () => {
        expect(matchLanguage('zh-CN')).toBe('zh-Hans')
        expect(matchLanguage('zh-SG')).toBe('zh-Hans')
        expect(matchLanguage('zh')).toBe('zh-Hans')
    })

    it('does not take Traditional Chinese for Simplified Chinese', () => {
        expect(matchLanguage('zh-Hant')).toBeUndefined()
        expect(matchLanguage('zh-Hant-TW')).toBeUndefined()
        // Traditional characters are used in mainland China by some
        expect(matchLanguage('zh-Hant-CN')).toBeUndefined()
        expect(matchLanguage('zh-TW')).toBeUndefined()
        expect(matchLanguage('zh-HK')).toBeUndefined()
        expect(matchLanguage('zh-MO')).toBeUndefined()
    })

    it('knows English, wherever it is spoken', () => {
        expect(matchLanguage('en')).toBe('en')
        expect(matchLanguage('en-US')).toBe('en')
        expect(matchLanguage('en-GB')).toBe('en')
    })

    it('takes tags however they are written', () => {
        expect(matchLanguage('zh_CN')).toBe('zh-Hans')
        expect(matchLanguage('ZH-HANS-cn')).toBe('zh-Hans')
        expect(matchLanguage(' en_US ')).toBe('en')
    })

    it('has nothing for other languages', () => {
        expect(matchLanguage('fr-FR')).toBeUndefined()
        expect(matchLanguage('ja')).toBeUndefined()
        // Not Chinese, though it starts the same
        expect(matchLanguage('zha')).toBeUndefined()
        expect(matchLanguage('')).toBeUndefined()
    })
})

describe('resolveLanguage', () => {
    it('goes by the language the user wants most', () => {
        expect(resolveLanguage(['zh-Hans-CN', 'en-CN'])).toBe('zh-Hans')
        expect(resolveLanguage(['en-US', 'zh-Hans-US'])).toBe('en')
    })

    it('skips languages the app does not have', () => {
        expect(resolveLanguage(['fr-FR', 'zh-Hans-FR', 'en-FR'])).toBe('zh-Hans')
        expect(resolveLanguage(['zh-Hant-TW', 'en-TW', 'zh-Hans-TW'])).toBe('en')
    })

    it('is in English when the app has none of the languages', () => {
        expect(DEFAULT_LANGUAGE).toBe('en')
        expect(resolveLanguage(['fr-FR', 'de-DE'])).toBe('en')
        expect(resolveLanguage([])).toBe('en')
    })

    it('goes by the override, if the app has that language', () => {
        expect(resolveLanguage(['en-US'], 'zh-Hans')).toBe('zh-Hans')
        expect(resolveLanguage(['zh-Hans-CN'], 'en')).toBe('en')
        expect(resolveLanguage(['zh-Hans-CN'], 'fr')).toBe('zh-Hans')
        expect(resolveLanguage(['zh-Hans-CN'], '')).toBe('zh-Hans')
    })
})

describe('telling the window its language', () => {
    it('finds the language among the arguments of the process', () => {
        const processArguments = ['/path/to/app', '--type=renderer', toLanguageArgument('zh-Hans')]
        expect(getLanguageFromArguments(processArguments)).toBe('zh-Hans')
        expect(getLanguageFromArguments([toLanguageArgument('en')])).toBe('en')
    })

    it('is in English when no language was given, or one the app does not have', () => {
        expect(getLanguageFromArguments(['/path/to/app', '--type=renderer'])).toBe('en')
        expect(getLanguageFromArguments(['--space-eye-language=fr'])).toBe('en')
        expect(getLanguageFromArguments(['--space-eye-language='])).toBe('en')
        expect(sanitizeLanguage(undefined)).toBe('en')
        expect(sanitizeLanguage('zh-Hans')).toBe('zh-Hans')
    })
})

describe('t', () => {
    it('gives the text as it is asked for, in English', () => {
        expect(getLanguage()).toBe('en')
        expect(t('Settings')).toBe('Settings')
        expect(t('Show on this desktop')).toBe('Show on this desktop')
    })

    it('gives the text in Simplified Chinese', () => {
        setLanguage('zh-Hans')
        expect(getLanguage()).toBe('zh-Hans')
        expect(t('Settings')).toBe('设置')
        expect(t('Show on this desktop')).toBe('在此桌面上显示')
    })

    it('fills in the values', () => {
        expect(t('Delete {name}?', { name: 'Custom 1' })).toBe('Delete Custom 1?')
        expect(
            t('The wallpaper will be {width} × {height} pixels.', { height: 2160, width: 3840 })
        ).toBe('The wallpaper will be 3840 × 2160 pixels.')
        setLanguage('zh-Hans')
        expect(t('Delete {name}?', { name: '自定义 1' })).toBe('删除“自定义 1”？')
        // The value goes where the language has it
        expect(t('Updated {duration} ago', { duration: '4 分钟' })).toBe('4 分钟前更新')
    })

    it('fills in a value as it is, even one with braces of its own', () => {
        expect(t('Delete {name}?', { name: '{name} $& $1' })).toBe('Delete {name} $& $1?')
    })

    it('leaves a place as it is when there is no value for it', () => {
        expect(t('Version {version}')).toBe('Version {version}')
    })

    it('words text about the wallpaper as the system does', () => {
        setLanguage('zh-Hans', 'mac')
        expect(t('Where to show the wallpaper')).toBe('墙纸的显示位置')
        setLanguage('zh-Hans', 'windows')
        expect(t('Where to show the wallpaper')).toBe('壁纸的显示位置')
        // Text that is worded the same everywhere
        expect(t('Settings')).toBe('设置')
        // English is the same on both
        setLanguage('en', 'windows')
        expect(t('Where to show the wallpaper')).toBe('Where to show the wallpaper')
    })
})

describe('translateViewName', () => {
    it('leaves the names of the config as they are, in English', () => {
        expect(translateViewName('Continental US')).toBe('Continental US')
    })

    it('gives the names in Simplified Chinese', () => {
        setLanguage('zh-Hans')
        expect(translateViewName('Continental US')).toBe('美国大陆')
        expect(translateViewName('Full Disk')).toBe('全盘')
        expect(translateViewName('Middle East & South Asia')).toBe('中东和南亚')
    })

    it('keeps a name it has no translation for', () => {
        setLanguage('zh-Hans')
        expect(translateViewName('Antarctica')).toBe('Antarctica')
        // Not something every object has
        expect(translateViewName('constructor')).toBe('constructor')
        expect(translateViewName('toString')).toBe('toString')
    })
})

describe('the Simplified Chinese text', () => {
    const texts = Object.keys(ZH_HANS) as Text[]

    it('has a place for every value of the text in English, and no others', () => {
        for (const text of texts) {
            expect([text, getPlaceholders(ZH_HANS[text])]).toEqual([text, getPlaceholders(text)])
        }
        for (const [text, wording] of Object.entries(ZH_HANS_WINDOWS)) {
            expect([text, getPlaceholders(wording ?? '')]).toEqual([text, getPlaceholders(text)])
        }
    })

    it('is in Chinese', () => {
        const hasChinese = (text: string) => /[一-鿿]/.test(text)
        for (const text of texts) {
            expect([text, hasChinese(ZH_HANS[text])]).toEqual([text, true])
        }
        for (const [name, translation] of Object.entries(ZH_HANS_VIEW_NAMES)) {
            expect([name, hasChinese(translation)]).toEqual([name, true])
        }
    })

    it('only words text differently on Windows where it differs from macOS', () => {
        for (const [text, wording] of Object.entries(ZH_HANS_WINDOWS)) {
            expect([text, wording]).not.toEqual([text, ZH_HANS[text as Text]])
        }
    })
})
