/**
 * Which appearance the app has: light, dark, or whichever the system has.
 */
export type ThemeChoice = 'system' | 'light' | 'dark'

export const THEME_CHOICES: ThemeChoice[] = ['system', 'light', 'dark']

/**
 * The app follows the system until the user says otherwise.
 */
export const DEFAULT_THEME: ThemeChoice = 'system'

/**
 * Make sure a value that was stored, or sent by the window, is a theme.
 *
 * @param value - Value that should be a theme
 * @returns The value if it is a theme, the default if not
 */
export function sanitizeTheme(value: unknown): ThemeChoice {
    return THEME_CHOICES.find(choice => choice === value) ?? DEFAULT_THEME
}
