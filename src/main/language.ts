/**
 * Works out which language the app is in: the first of the user's languages
 * that it has.
 */
import { app } from 'electron'
import electronLog from 'electron-log'

import { Language, resolveLanguage, setLanguage } from '../shared/localization'
import { getSkin } from '../shared/window_shell'

const log = electronLog.scope('language')

/**
 * Get the languages the user has chosen in the system's settings.
 *
 * @returns Language tags, most wanted first
 */
function getPreferredLanguages(): string[] {
    try {
        return app.getPreferredSystemLanguages()
    } catch (error) {
        log.warn('Unable to get the languages of the user:', error)
        return []
    }
}

const preferredLanguages = getPreferredLanguages()

/**
 * Language the app is in, for as long as it runs.
 *
 * Set `SPACE_EYE_LANGUAGE` to `en` or `zh-Hans` to try out one of the two,
 * whatever the languages of the user are.
 */
export const LANGUAGE: Language = resolveLanguage(
    preferredLanguages,
    process.env.SPACE_EYE_LANGUAGE
)

setLanguage(LANGUAGE, getSkin(process.platform, process.env.SPACE_EYE_SKIN))

log.info('Language:', LANGUAGE, 'for the languages of the user:', preferredLanguages)
