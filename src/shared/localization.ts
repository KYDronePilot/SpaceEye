/**
 * The languages the app's text comes in, and looking text up in them. Shared by
 * the main and renderer processes.
 *
 * Text is asked for by its wording in English, as in `t('Settings')`, so the
 * English needs no table of its own, and text with no translation is shown in
 * English.
 *
 * The app is in one language for as long as it runs: the first of the user's
 * languages that it has. The main process works out which, and tells the window.
 */
import { ZH_HANS, ZH_HANS_VIEW_NAMES, ZH_HANS_WINDOWS } from './translations/zh_hans'
import { Skin } from './window_shell'

/**
 * A language the app's text comes in.
 */
export type Language = 'en' | 'zh-Hans'

export const LANGUAGES: Language[] = ['en', 'zh-Hans']

/**
 * What the app is in when it has none of the user's languages.
 */
export const DEFAULT_LANGUAGE: Language = 'en'

/**
 * Text of the app, in English.
 */
export type Text = keyof typeof ZH_HANS

/**
 * Values to put into a text, by the names of their places in it.
 */
export interface TextValues {
    [name: string]: string | number
}

// Where Chinese is written in traditional characters, if a language tag doesn't say which
const TRADITIONAL_CHINESE_REGIONS = ['tw', 'hk', 'mo']

/**
 * Make sure a value is one of the app's languages.
 *
 * @param value - Value that should be a language
 * @returns The value if it is a language, the default if not
 */
export function sanitizeLanguage(value: unknown): Language {
    return LANGUAGES.find(language => language === value) ?? DEFAULT_LANGUAGE
}

/**
 * Get the language of the app for a language of the user.
 *
 * Chinese in traditional characters is not Simplified Chinese: someone who
 * reads the one is not sure to be at ease with the other.
 *
 * @param tag - Language tag, such as `zh-Hans-CN`, `zh_CN` or `en-GB`
 * @returns Language the app has for it, if any
 */
export function matchLanguage(tag: string): Language | undefined {
    const [primary, ...subtags] = tag
        .trim()
        .toLowerCase()
        .split(/[-_]/)
    if (primary === 'en') {
        return 'en'
    }
    if (primary !== 'zh') {
        return undefined
    }
    if (subtags.includes('hans')) {
        return 'zh-Hans'
    }
    if (subtags.includes('hant')) {
        return undefined
    }
    return subtags.some(subtag => TRADITIONAL_CHINESE_REGIONS.includes(subtag))
        ? undefined
        : 'zh-Hans'
}

/**
 * Choose the language for the app: the first of the user's languages that the
 * app has.
 *
 * @param preferredLanguages - Language tags of the user's languages, most wanted first
 * @param override - Language tag to go by instead, if the app has that language
 * @returns Language for the app
 */
export function resolveLanguage(preferredLanguages: string[], override?: string): Language {
    const tags = override !== undefined ? [override, ...preferredLanguages] : preferredLanguages
    for (const tag of tags) {
        const language = matchLanguage(tag)
        if (language !== undefined) {
            return language
        }
    }
    return DEFAULT_LANGUAGE
}

// Start of the argument the main process tells the window its language with
const LANGUAGE_ARGUMENT = '--space-eye-language='

/**
 * Put a language into an argument for the window's process.
 *
 * @param language - Language of the app
 * @returns Argument to start the window's process with
 */
export function toLanguageArgument(language: Language): string {
    return `${LANGUAGE_ARGUMENT}${language}`
}

/**
 * Find the language among the arguments a process was started with.
 *
 * @param processArguments - Arguments of the process
 * @returns Language the main process chose, or the default if it didn't say
 */
export function getLanguageFromArguments(processArguments: string[]): Language {
    const argument = processArguments.find(candidate => candidate.startsWith(LANGUAGE_ARGUMENT))
    return sanitizeLanguage(argument?.slice(LANGUAGE_ARGUMENT.length))
}

let currentLanguage: Language = DEFAULT_LANGUAGE
let currentSkin: Skin = 'mac'

/**
 * Set the language text is looked up in from here on.
 *
 * @param language - Language of the app
 * @param skin - Look of the app, for text that is worded as the system words it
 */
export function setLanguage(language: Language, skin: Skin = 'mac'): void {
    currentLanguage = language
    currentSkin = skin
}

/**
 * Get the language text is looked up in.
 *
 * @returns Language of the app
 */
export function getLanguage(): Language {
    return currentLanguage
}

/**
 * Get a text of the app in the user's language.
 *
 * @param text - The text in English, with a name in braces for each value
 * @param values - Values to put into the text
 * @returns The text in the language of the app
 */
export function t(text: Text, values: TextValues = {}): string {
    let wording: string = text
    if (currentLanguage === 'zh-Hans') {
        wording = (currentSkin === 'windows' ? ZH_HANS_WINDOWS[text] : undefined) ?? ZH_HANS[text]
    }
    return wording.replace(/\{(\w+)\}/g, (placeholder: string, name: string) =>
        values[name] !== undefined ? String(values[name]) : placeholder
    )
}

/**
 * Get the name of a view from the satellite config in the user's language.
 *
 * The config names its views in English. A view that is new to the config
 * keeps that name until the app has a translation for it.
 *
 * @param name - Name of the view in the config
 * @returns Name of the view in the language of the app
 */
export function translateViewName(name: string): string {
    if (
        currentLanguage === 'zh-Hans' &&
        Object.prototype.hasOwnProperty.call(ZH_HANS_VIEW_NAMES, name)
    ) {
        return ZH_HANS_VIEW_NAMES[name]
    }
    return name
}
