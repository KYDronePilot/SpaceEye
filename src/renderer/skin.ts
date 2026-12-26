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
 * Whether a look is drawn light on dark, or dark on light. The app follows
 * the appearance the system is set to.
 */
export type Scheme = 'dark' | 'light'

/**
 * Colors, type and shapes that make up a look.
 */
export interface SkinTheme {
    name: Skin
    scheme: Scheme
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
    accentPressed: string
    /**
     * Color of text and icons on top of the accent color
     */
    onAccent: string
    /**
     * Outline around whatever has the keyboard focus
     */
    focusRing: string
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
type Tints = { [scheme in Scheme]: { [material in WindowMaterial]: string } }

const MAC_TINTS: Tints = {
    dark: {
        vibrancy: 'rgba(28, 28, 32, 0.3)',
        acrylic: 'rgba(30, 30, 34, 0.68)',
        solid: 'transparent'
    },
    light: {
        vibrancy: 'rgba(250, 250, 252, 0.34)',
        acrylic: 'rgba(246, 246, 248, 0.7)',
        solid: 'transparent'
    }
}

const WINDOWS_TINTS: Tints = {
    dark: {
        vibrancy: 'rgba(40, 40, 40, 0.6)',
        acrylic: 'rgba(40, 40, 40, 0.7)',
        solid: 'transparent'
    },
    light: {
        vibrancy: 'rgba(243, 243, 243, 0.62)',
        acrylic: 'rgba(243, 243, 243, 0.72)',
        solid: 'transparent'
    }
}

/**
 * Colors of a look that change with the scheme.
 */
type SchemeColors = Pick<
    SkinTheme,
    | 'text'
    | 'textSecondary'
    | 'textTertiary'
    | 'accent'
    | 'accentHover'
    | 'accentPressed'
    | 'onAccent'
    | 'focusRing'
    | 'separator'
    | 'cardFill'
    | 'controlFill'
    | 'controlFillHover'
    | 'dialogFill'
    | 'success'
    | 'warning'
    | 'danger'
>

const MAC_COLORS: { [scheme in Scheme]: SchemeColors } = {
    dark: {
        text: '#ffffff',
        textSecondary: 'rgba(235, 235, 245, 0.62)',
        textTertiary: 'rgba(235, 235, 245, 0.38)',
        accent: '#0a84ff',
        accentHover: '#339dff',
        accentPressed: '#339dff',
        onAccent: '#ffffff',
        focusRing: '3px solid rgba(10, 132, 255, 0.7)',
        separator: 'rgba(255, 255, 255, 0.1)',
        cardFill: 'rgba(120, 120, 128, 0.16)',
        controlFill: 'rgba(60, 60, 66, 0.42)',
        controlFillHover: 'rgba(96, 96, 104, 0.5)',
        dialogFill: 'rgba(44, 44, 48, 0.96)',
        success: '#30d158',
        warning: '#ff9f0a',
        danger: '#ff453a'
    },
    light: {
        text: 'rgba(0, 0, 0, 0.88)',
        textSecondary: 'rgba(60, 60, 67, 0.74)',
        textTertiary: 'rgba(60, 60, 67, 0.48)',
        accent: '#007aff',
        accentHover: '#0a6fe6',
        accentPressed: '#0a6fe6',
        onAccent: '#ffffff',
        focusRing: '3px solid rgba(0, 122, 255, 0.55)',
        separator: 'rgba(0, 0, 0, 0.1)',
        cardFill: 'rgba(255, 255, 255, 0.5)',
        controlFill: 'rgba(255, 255, 255, 0.62)',
        controlFillHover: 'rgba(255, 255, 255, 0.9)',
        dialogFill: 'rgba(246, 246, 248, 0.97)',
        success: '#28b24b',
        warning: '#f08c00',
        danger: '#d70015'
    }
}

const WINDOWS_COLORS: { [scheme in Scheme]: SchemeColors } = {
    dark: {
        text: '#ffffff',
        textSecondary: 'rgba(255, 255, 255, 0.66)',
        textTertiary: 'rgba(255, 255, 255, 0.44)',
        accent: '#60cdff',
        accentHover: '#56b9e6',
        accentPressed: '#4ca6cf',
        onAccent: '#000000',
        focusRing: '2px solid #ffffff',
        separator: 'rgba(255, 255, 255, 0.08)',
        cardFill: 'rgba(255, 255, 255, 0.05)',
        controlFill: 'rgba(255, 255, 255, 0.06)',
        controlFillHover: 'rgba(255, 255, 255, 0.09)',
        dialogFill: '#2b2b2b',
        success: '#6ccb5f',
        warning: '#fce100',
        danger: '#ff99a4'
    },
    light: {
        text: 'rgba(0, 0, 0, 0.9)',
        textSecondary: 'rgba(0, 0, 0, 0.62)',
        textTertiary: 'rgba(0, 0, 0, 0.45)',
        accent: '#005fb8',
        accentHover: '#1a6fbf',
        accentPressed: '#3380c6',
        onAccent: '#ffffff',
        focusRing: '2px solid rgba(0, 0, 0, 0.9)',
        separator: 'rgba(0, 0, 0, 0.08)',
        cardFill: 'rgba(255, 255, 255, 0.7)',
        controlFill: 'rgba(255, 255, 255, 0.7)',
        controlFillHover: 'rgba(249, 249, 249, 0.5)',
        dialogFill: '#f9f9f9',
        success: '#0f7b0f',
        warning: '#9d5d00',
        danger: '#c42b1c'
    }
}

/**
 * Put together the look for a platform.
 *
 * @param name - Look to use
 * @param material - What the system draws behind the window
 * @param scheme - Whether to draw the look light on dark, or dark on light
 * @returns Colors, type and shapes of the look
 */
export function createSkin(name: Skin, material: WindowMaterial, scheme: Scheme): SkinTheme {
    if (name === 'mac') {
        return {
            name,
            scheme,
            material,
            fontFamily: MAC_FONT,
            fontSize: '13px',
            lineHeight: '16px',
            windowTint: MAC_TINTS[scheme][material],
            cardRadius: '14px',
            controlRadius: '999px',
            tileRadius: '14px',
            dialogRadius: '18px',
            ...MAC_COLORS[scheme]
        }
    }
    return {
        name,
        scheme,
        material,
        fontFamily: WINDOWS_FONT,
        fontSize: '14px',
        lineHeight: '20px',
        windowTint: WINDOWS_TINTS[scheme][material],
        cardRadius: '4px',
        controlRadius: '4px',
        tileRadius: '4px',
        dialogRadius: '8px',
        ...WINDOWS_COLORS[scheme]
    }
}

/**
 * Look the app has on this system: that of macOS, or that of Windows.
 *
 * Set `SPACE_EYE_SKIN` to `mac` or `windows` to try out the other look.
 */
export const SKIN_NAME = getSkin(process.platform, process.env.SPACE_EYE_SKIN)

const WINDOW_MATERIAL = getWindowMaterial(process.platform, os.release())

const SKINS: { [scheme in Scheme]: SkinTheme } = {
    dark: createSkin(SKIN_NAME, WINDOW_MATERIAL, 'dark'),
    light: createSkin(SKIN_NAME, WINDOW_MATERIAL, 'light')
}

/**
 * Get the look of the app on this system.
 *
 * @param scheme - Whether to draw the look light on dark, or dark on light
 * @returns Colors, type and shapes of the look
 */
export function getSystemSkin(scheme: Scheme): SkinTheme {
    return SKINS[scheme]
}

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
 * Styles that differ between the dark and the light scheme, for use inside a
 * styled component.
 *
 * @param styles - Styles for each scheme
 * @param styles.dark - Styles for when the look is light on dark
 * @param styles.light - Styles for when the look is dark on light
 * @returns Interpolation that picks the styles of the scheme in use
 */
export function byScheme(styles: { dark: Styles; light: Styles }) {
    return (props: ThemeProps<DefaultTheme>): Styles => styles[props.theme.skin.scheme]
}

/**
 * A faint amount of the color text is drawn in: white on dark, black on
 * light. For fills, lines and highlights that stand out a little from what
 * they are on, in either scheme.
 *
 * @param opacity - How much of the color to use, from 0 to 1
 * @param lightOpacity - How much to use on light, where it differs
 * @returns Interpolation that gives the color for the scheme in use
 */
export function ink(opacity: number, lightOpacity = opacity) {
    return (props: ThemeProps<DefaultTheme>): string =>
        props.theme.skin.scheme === 'dark'
            ? `rgba(255, 255, 255, ${opacity})`
            : `rgba(0, 0, 0, ${lightOpacity})`
}

/**
 * Surface of a control on the macOS look: translucent, with a light edge along
 * the top.
 */
export const macGlass = css`
    background: ${props => props.theme.skin.controlFill};
    backdrop-filter: blur(18px) saturate(1.6);
    box-shadow: ${byScheme({
        dark: `inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.1),
        0 2px 10px rgba(0, 0, 0, 0.25)`,
        light: `inset 0 1px 0 rgba(255, 255, 255, 0.9), inset 0 0 0 1px rgba(0, 0, 0, 0.07),
        0 2px 8px rgba(0, 0, 0, 0.1)`
    })};
`
