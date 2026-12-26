import { createMuiTheme, Theme as MuiTheme } from '@material-ui/core/styles'
import * as React from 'react'
import { DefaultTheme } from 'styled-components'

import { getSystemSkin, Scheme, SkinTheme } from './skin'

/**
 * Matches while the system has its dark appearance. The page takes the
 * appearance of the system, as the window around it does.
 */
const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)'

/**
 * Make the Material UI components that are still in use (dialogs, sliders and
 * the like) match a look.
 *
 * @param skin - Look to match
 * @returns Material UI theme
 */
export function createMuiSkinTheme(skin: SkinTheme): MuiTheme {
    const isDark = skin.scheme === 'dark'
    return createMuiTheme({
        palette: {
            type: skin.scheme,
            primary: {
                main: skin.accent,
                contrastText: skin.onAccent
            },
            text: {
                primary: skin.text,
                secondary: skin.textSecondary
            }
        },
        typography: {
            fontFamily: skin.fontFamily,
            allVariants: {
                color: skin.text
            },
            button: {
                // Labels are shown as written, rather than in capitals
                textTransform: 'none'
            }
        },
        shape: {
            borderRadius: skin.name === 'mac' ? 8 : 4
        },
        overrides: {
            MuiDialog: {
                paper: {
                    backgroundColor: skin.dialogFill,
                    backgroundImage: 'none',
                    borderRadius: skin.dialogRadius,
                    border: `1px solid ${skin.separator}`,
                    boxShadow: isDark
                        ? '0 18px 50px rgba(0, 0, 0, 0.55)'
                        : '0 18px 50px rgba(0, 0, 0, 0.22)',
                    margin: 20
                }
            },
            MuiBackdrop: {
                root: {
                    backgroundColor: isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.25)'
                }
            },
            MuiTooltip: {
                tooltip: {
                    backgroundColor: isDark
                        ? 'rgba(30, 30, 32, 0.96)'
                        : 'rgba(250, 250, 250, 0.97)',
                    color: skin.text,
                    border: `1px solid ${skin.separator}`,
                    fontSize: 12
                }
            }
        }
    })
}

/**
 * Themes of the app's own components and of the Material UI ones, in each
 * scheme.
 */
const APP_THEMES: { [scheme in Scheme]: DefaultTheme } = {
    dark: { skin: getSystemSkin('dark') },
    light: { skin: getSystemSkin('light') }
}

const MUI_THEMES: { [scheme in Scheme]: MuiTheme } = {
    dark: createMuiSkinTheme(getSystemSkin('dark')),
    light: createMuiSkinTheme(getSystemSkin('light'))
}

/**
 * Get the theme of the app's own components.
 *
 * @param scheme - Whether to draw them light on dark, or dark on light
 * @returns Theme
 */
export function getAppTheme(scheme: Scheme): DefaultTheme {
    return APP_THEMES[scheme]
}

/**
 * Get the theme of the Material UI components.
 *
 * @param scheme - Whether to draw them light on dark, or dark on light
 * @returns Theme
 */
export function getAppMuiTheme(scheme: Scheme): MuiTheme {
    return MUI_THEMES[scheme]
}

/**
 * Follow the appearance the system is set to, light or dark, including when it
 * changes while the app is open.
 *
 * @returns Scheme to draw the app in
 */
export function useSystemScheme(): Scheme {
    const [isDark, setIsDark] = React.useState(() => window.matchMedia(DARK_SCHEME_QUERY).matches)
    React.useEffect(() => {
        const query = window.matchMedia(DARK_SCHEME_QUERY)
        const update = () => setIsDark(query.matches)
        // The system may have changed between the first drawing and now
        update()
        query.addEventListener('change', update)
        return () => query.removeEventListener('change', update)
    }, [])
    return isDark ? 'dark' : 'light'
}
