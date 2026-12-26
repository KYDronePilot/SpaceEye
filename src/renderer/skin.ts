/**
 * The look of the app on each platform.
 *
 * The same pages are drawn with the controls, type and colors of the system
 * the app is running on: those of macOS, or those of Windows 11.
 */
import os from 'os'
import { css, DefaultTheme, Interpolation, ThemeProps } from 'styled-components'

import { getSkin, getWindowMaterial, Skin, WindowMaterial } from '../shared/window_shell'

/**
 * Colors, type and shapes that make up a look.
 */
export interface SkinTheme {
    name: Skin
    /**
     * What the system draws behind the window
     */
    material: WindowMaterial
    fontFamily: string
    /**
     * Size and line height of body text
     */
    fontSize: string
    lineHeight: string
    /**
     * Color laid over the material behind the window, to keep text readable
     * whatever is behind it
     */
    windowTint: string
    text: string
    textSecondary: string
    textTertiary: string
    /**
     * Color of the selected view, switches that are on, and the main button
     */
    accent: string
    accentHover: string
    /**
     * Color of text and icons on top of the accent color
     */
    onAccent: string
    /**
     * Hairline between rows and around surfaces
     */
    separator: string
    /**
     * Surface that groups rows of settings
     */
    cardFill: string
    cardRadius: string
    /**
     * Fill of a button, and of one the pointer is over
     */
    controlFill: string
    controlFillHover: string
    controlRadius: string
    /**
     * Corner radius of the picture of a view
     */
    tileRadius: string
    /**
     * Surface of a dialog shown over the page
     */
    dialogFill: string
    dialogRadius: string
    success: string
    warning: string
    danger: string
}

const MAC_FONT =
    '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", Helvetica, sans-serif'
const WINDOWS_FONT = '"Segoe UI Variable Text", "Segoe UI", "Noto Sans", sans-serif'

/**
 * Colors laid over each material. Where the system draws nothing behind the
 * window, the window has a color of its own, and nothing is laid over it.
 */
const MAC_TINTS: { [key in WindowMaterial]: string } = {
    vibrancy: 'rgba(28, 28, 32, 0.3)',
    acrylic: 'rgba(30, 30, 34, 0.68)',
    solid: 'transparent'
}

const WINDOWS_TINTS: { [key in WindowMaterial]: string } = {
    vibrancy: 'rgba(40, 40, 40, 0.6)',
    acrylic: 'rgba(40, 40, 40, 0.7)',
    solid: 'transparent'
}

/**
 * Put together the look for a platform.
 *
 * @param name - Look to use
 * @param material - What the system draws behind the window
 * @returns Colors, type and shapes of the look
 */
export function createSkin(name: Skin, material: WindowMaterial): SkinTheme {
    if (name === 'mac') {
        return {
            name,
            material,
            fontFamily: MAC_FONT,
            fontSize: '13px',
            lineHeight: '16px',
            windowTint: MAC_TINTS[material],
            text: '#ffffff',
            textSecondary: 'rgba(235, 235, 245, 0.62)',
            textTertiary: 'rgba(235, 235, 245, 0.38)',
            accent: '#0a84ff',
            accentHover: '#339dff',
            onAccent: '#ffffff',
            separator: 'rgba(255, 255, 255, 0.1)',
            cardFill: 'rgba(120, 120, 128, 0.16)',
            cardRadius: '14px',
            controlFill: 'rgba(60, 60, 66, 0.42)',
            controlFillHover: 'rgba(96, 96, 104, 0.5)',
            controlRadius: '999px',
            tileRadius: '14px',
            dialogFill: 'rgba(44, 44, 48, 0.96)',
            dialogRadius: '18px',
            success: '#30d158',
            warning: '#ff9f0a',
            danger: '#ff453a'
        }
    }
    return {
        name,
        material,
        fontFamily: WINDOWS_FONT,
        fontSize: '14px',
        lineHeight: '20px',
        windowTint: WINDOWS_TINTS[material],
        text: '#ffffff',
        textSecondary: 'rgba(255, 255, 255, 0.66)',
        textTertiary: 'rgba(255, 255, 255, 0.44)',
        accent: '#60cdff',
        accentHover: '#56b9e6',
        onAccent: '#000000',
        separator: 'rgba(255, 255, 255, 0.08)',
        cardFill: 'rgba(255, 255, 255, 0.05)',
        cardRadius: '4px',
        controlFill: 'rgba(255, 255, 255, 0.06)',
        controlFillHover: 'rgba(255, 255, 255, 0.09)',
        controlRadius: '4px',
        tileRadius: '4px',
        dialogFill: '#2b2b2b',
        dialogRadius: '8px',
        success: '#6ccb5f',
        warning: '#fce100',
        danger: '#ff99a4'
    }
}

/**
 * Look of the app on this system.
 *
 * Set `SPACE_EYE_SKIN` to `mac` or `windows` to try out the other look.
 */
export const SKIN = createSkin(
    getSkin(process.platform, process.env.SPACE_EYE_SKIN),
    getWindowMaterial(process.platform, os.release())
)

/**
 * Styles that can be put inside a styled component, whatever its props.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Styles = Interpolation<any>

/**
 * Styles that differ between the two looks, for use inside a styled component.
 *
 * @param styles - Styles for each look
 * @param styles.mac - Styles for the macOS look
 * @param styles.windows - Styles for the Windows look
 * @returns Interpolation that picks the styles of the look in use
 */
export function bySkin(styles: { mac: Styles; windows: Styles }) {
    return (props: ThemeProps<DefaultTheme>): Styles => styles[props.theme.skin.name]
}

/**
 * Surface of a control on the macOS look: translucent, with a light edge along
 * the top.
 */
export const macGlass = css`
    background: ${props => props.theme.skin.controlFill};
    backdrop-filter: blur(18px) saturate(1.6);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.1),
        0 2px 10px rgba(0, 0, 0, 0.25);
`
