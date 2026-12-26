/**
 * Buttons and other controls, drawn in the look of the platform.
 */
import * as React from 'react'
import styled, { createGlobalStyle, css } from 'styled-components'

import { byScheme, bySkin, ink, macGlass } from '../../skin'

/**
 * Styles of the page as a whole.
 *
 * The page has no background of its own: the system draws a material behind
 * the window, which must show through.
 */
export const GlobalStyle = createGlobalStyle`
    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }

    html,
    body {
        height: 100%;
        margin: 0;
        overflow: hidden;
        background: transparent;
    }

    body {
        color: ${props => props.theme.skin.text};
        font-family: ${props => props.theme.skin.fontFamily};
        font-size: ${props => props.theme.skin.fontSize};
        line-height: ${props => props.theme.skin.lineHeight};
        -webkit-font-smoothing: antialiased;
        user-select: none;
        cursor: default;
    }

    img {
        -webkit-user-drag: none;
    }
`

/**
 * Fills the window, laying a color over the material behind it.
 */
export const WindowSurface = styled.div`
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: ${props => props.theme.skin.windowTint};
`

/**
 * A page that fills the window.
 */
export const Page = styled.div`
    position: relative;
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
`

/**
 * Takes away the look a browser gives a button, leaving one to build on.
 */
const buttonReset = css`
    appearance: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: default;
    -webkit-app-region: no-drag;

    &:disabled {
        opacity: 0.4;
        pointer-events: none;
    }

    &:focus {
        outline: none;
    }

    &:focus-visible {
        outline: ${props => props.theme.skin.focusRing};
        outline-offset: 1px;
    }
`

interface IconButtonProps {
    /**
     * Draw the button smaller, for use on top of a picture
     */
    small?: boolean
}

/**
 * Button holding nothing but an icon. Give it an `aria-label`.
 */
export const IconButton = styled.button.attrs({ type: 'button' })<IconButtonProps>`
    ${buttonReset}
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    transition: background-color 120ms, transform 120ms;

    ${bySkin({
        mac: css<IconButtonProps>`
            ${macGlass}
            width: ${props => (props.small ? '24px' : '30px')};
            height: ${props => (props.small ? '24px' : '30px')};
            border-radius: 50%;

            &:hover {
                background: ${props => props.theme.skin.controlFillHover};
            }

            &:active {
                transform: scale(0.94);
            }
        `,
        windows: css<IconButtonProps>`
            width: ${props => (props.small ? '24px' : '32px')};
            height: ${props => (props.small ? '24px' : '32px')};
            border-radius: 4px;
            border: 1px solid transparent;
            background: ${props =>
                props.small
                    ? byScheme({
                          dark: 'rgba(32, 32, 32, 0.78)',
                          light: 'rgba(249, 249, 249, 0.86)'
                      })
                    : 'transparent'};
            border-color: ${props => (props.small ? ink(0.1) : 'transparent')};

            &:hover {
                background: ${props =>
                    props.small
                        ? byScheme({
                              dark: 'rgba(56, 56, 56, 0.9)',
                              light: 'rgba(255, 255, 255, 0.96)'
                          })
                        : ink(0.07, 0.04)};
            }

            &:active {
                background: ${props =>
                    props.small
                        ? byScheme({
                              dark: 'rgba(44, 44, 44, 0.9)',
                              light: 'rgba(240, 240, 240, 0.92)'
                          })
                        : ink(0.04, 0.025)};
                color: ${props => props.theme.skin.textSecondary};
            }
        `
    })}
`

interface ButtonProps {
    /**
     * - `primary`: The main thing to do, in the accent color
     * - `secondary`: Anything else (the default)
     * - `plain`: Words alone, for the least important thing to do
     */
    variant?: 'primary' | 'secondary' | 'plain'
    /**
     * Make the button as wide as what it is in
     */
    fullWidth?: boolean
    /**
     * Make the button taller, for the one button a page is about
     */
    large?: boolean
}

/**
 * Button with a label.
 */
export const Button = styled.button.attrs({ type: 'button' })<ButtonProps>`
    ${buttonReset}
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    white-space: nowrap;
    width: ${props => (props.fullWidth ? '100%' : 'auto')};
    transition: background-color 120ms, transform 120ms;

    ${bySkin({
        mac: css<ButtonProps>`
            gap: 6px;
            height: ${props => (props.large ? '36px' : '30px')};
            padding: 0 ${props => (props.large ? '18px' : '12px')};
            border-radius: 999px;
            font-size: ${props => (props.large ? '13px' : '12px')};
            line-height: 16px;
            font-weight: ${props => (props.variant === 'primary' ? 600 : 500)};

            ${props =>
                props.variant === 'primary' &&
                css`
                    background: ${props.theme.skin.accent};
                    color: ${props.theme.skin.onAccent};
                    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.3),
                        0 2px 10px
                            ${byScheme({
                                dark: 'rgba(10, 132, 255, 0.35)',
                                light: 'rgba(0, 122, 255, 0.28)'
                            })};

                    &:hover {
                        background: ${props.theme.skin.accentHover};
                    }
                `}

            ${props =>
                (props.variant === undefined || props.variant === 'secondary') &&
                css`
                    ${macGlass}

                    &:hover {
                        background: ${props.theme.skin.controlFillHover};
                    }
                `}

            ${props =>
                props.variant === 'plain' &&
                css`
                    &:hover {
                        background: ${ink(0.1, 0.06)};
                    }
                `}

            &:active {
                transform: scale(0.97);
            }
        `,
        windows: css<ButtonProps>`
            gap: 8px;
            height: 32px;
            padding: 0 12px;
            border-radius: 4px;
            border: 1px solid ${ink(0.08, 0.07)};
            font-size: 14px;
            line-height: 20px;

            ${props =>
                props.variant === 'primary' &&
                css`
                    background: ${props.theme.skin.accent};
                    border-color: ${ink(0.08, 0.07)};
                    color: ${props.theme.skin.onAccent};
                    font-weight: 600;

                    &:hover {
                        background: ${props.theme.skin.accentHover};
                    }

                    &:active {
                        background: ${props.theme.skin.accentPressed};
                    }
                `}

            ${props =>
                (props.variant === undefined || props.variant === 'secondary') &&
                css`
                    background: ${props.theme.skin.controlFill};

                    &:hover {
                        background: ${props.theme.skin.controlFillHover};
                    }

                    &:active {
                        background: ${byScheme({
                            dark: 'rgba(255, 255, 255, 0.03)',
                            light: 'rgba(249, 249, 249, 0.3)'
                        })};
                        color: ${props.theme.skin.textSecondary};
                    }
                `}

            ${props =>
                props.variant === 'plain' &&
                css`
                    border-color: transparent;

                    &:hover {
                        background: ${props.theme.skin.controlFill};
                    }
                `}
        `
    })}
`

const TabList = styled.div`
    display: flex;
    flex: none;

    ${bySkin({
        mac: css`
            padding: 2px;
            border-radius: 999px;
            background: ${byScheme({
                dark: 'rgba(120, 120, 128, 0.26)',
                light: 'rgba(120, 120, 128, 0.18)'
            })};
            font-size: 12px;
            line-height: 16px;
            font-weight: 500;
        `,
        windows: css`
            gap: 2px;
        `
    })}
`

interface TabProps {
    isCurrent: boolean
}

const Tab = styled.button.attrs({ type: 'button' })<TabProps>`
    ${buttonReset}
    position: relative;
    text-align: center;
    white-space: nowrap;

    ${bySkin({
        mac: css<TabProps>`
            flex: 1;
            height: 24px;
            border-radius: 999px;
            transition: background-color 150ms;

            ${props =>
                props.isCurrent &&
                css`
                    background: ${byScheme({
                        dark: 'rgba(255, 255, 255, 0.2)',
                        light: 'rgba(255, 255, 255, 0.95)'
                    })};
                    box-shadow: ${byScheme({
                        dark:
                            'inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 1px 3px rgba(0, 0, 0, 0.3)',
                        light: '0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.14)'
                    })};
                    font-weight: 600;
                `}
        `,
        windows: css<TabProps>`
            height: 36px;
            padding: 0 10px;
            border-radius: 4px;
            color: ${props => (props.isCurrent ? props.theme.skin.text : ink(0.8, 0.7))};
            font-weight: ${props => (props.isCurrent ? 600 : 400)};

            &:hover {
                background: ${ink(0.06, 0.04)};
            }

            &::after {
                content: '';
                position: absolute;
                left: 50%;
                bottom: 3px;
                width: 16px;
                height: 3px;
                margin-left: -8px;
                border-radius: 2px;
                background: ${props => props.theme.skin.accent};
                opacity: ${props => (props.isCurrent ? 1 : 0)};
                transition: opacity 120ms;
            }
        `
    })}
`

export interface TabOption<T extends string> {
    id: T
    label: string
}

interface TabsProps<T extends string> {
    /**
     * What the tabs choose between, for screen readers
     */
    label: string
    options: TabOption<T>[]
    value: T
    onChange: (value: T) => void
}

/**
 * Row of choices, one of which is current: a segmented control on macOS, and
 * tabs with a line under the current one on Windows.
 *
 * @param props - Choices, and the current one
 * @returns Row of choices
 */
export function Tabs<T extends string>(props: TabsProps<T>): JSX.Element {
    const { label, options, value, onChange } = props
    return (
        <TabList role="tablist" aria-label={label}>
            {options.map(option => (
                <Tab
                    key={option.id}
                    role="tab"
                    aria-selected={option.id === value}
                    isCurrent={option.id === value}
                    onClick={() => onChange(option.id)}
                >
                    {option.label}
                </Tab>
            ))}
        </TabList>
    )
}

/**
 * Small dot showing how something is doing, by its color.
 */
export const StatusDot = styled.span<{ color: string }>`
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: ${props => props.color};
`
