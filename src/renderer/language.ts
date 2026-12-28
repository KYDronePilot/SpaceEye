/**
 * Puts the window in the language of the app, which the main process chose.
 */
import 'moment/locale/zh-cn'

import moment from 'moment'

import { getLanguageFromArguments, Language, setLanguage } from '../shared/localization'
import { SKIN_NAME } from './skin'

// What moment calls each language, for times such as "5 minutes ago"
const MOMENT_LOCALES: Record<Language, string> = {
    en: 'en',
    'zh-Hans': 'zh-cn'
}

/**
 * Set the language of everything the window shows.
 *
 * Has to be done once all of the app's code is loaded and before any of it is
 * drawn: moment starts using a language as soon as that language is loaded or
 * added to, which react-moment does to English as it is loaded.
 */
export function setUpLanguage(): void {
    const language = getLanguageFromArguments(process.argv)
    setLanguage(language, SKIN_NAME)
    moment.locale(MOMENT_LOCALES[language])
    // Has characters that Chinese shares with Japanese drawn the way they are written in Chinese
    document.documentElement.lang = language
}
