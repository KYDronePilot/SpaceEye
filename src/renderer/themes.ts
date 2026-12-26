import { createMuiTheme, Theme as MuiTheme } from '@material-ui/core/styles'
import { DefaultTheme } from 'styled-components'

import { SKIN, SkinTheme } from './skin'

/**
 * Theme of the app's own components.
 */
export const AppTheme: DefaultTheme = {
    skin: SKIN
}

/**
 * Make the Material UI components that are still in use (dialogs, sliders and
 * the like) match a look.
 *
 * @param skin - Look to match
 * @returns Material UI theme
 */
export function createMuiSkinTheme(skin: SkinTheme): MuiTheme {
    return createMuiTheme({
        palette: {
            type: 'dark',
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
                color: 'white'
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
                    boxShadow: '0 18px 50px rgba(0, 0, 0, 0.55)',
                    margin: 20
                }
            },
            MuiBackdrop: {
                root: {
                    backgroundColor: 'rgba(0, 0, 0, 0.45)'
                }
            },
            MuiTooltip: {
                tooltip: {
                    backgroundColor: 'rgba(30, 30, 32, 0.96)',
                    border: `1px solid ${skin.separator}`,
                    fontSize: 12
                }
            }
        }
    })
}

export const AppMuiTheme = createMuiSkinTheme(SKIN)
