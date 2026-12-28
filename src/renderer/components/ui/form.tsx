/**
 * What pages of settings are built from, drawn in the look of the platform:
 * a header with a way back, groups of rows, switches and sliders.
 */
import * as React from 'react'
import styled, { css } from 'styled-components'

import { t } from '../../../shared/localization'
import { byScheme, bySkin, ink, SKIN_NAME } from '../../skin'
import { IconButton } from './controls'
import { ArrowLeftIcon, ChevronLeftIcon } from './icons'

const HeaderBar = styled.div`
    display: flex;
    align-items: center;
    flex: none;

    ${bySkin({
        mac: css`
            gap: 10px;
            padding: 12px 16px 6px 12px;
        `,
        windows: css`
            gap: 8px;
            padding: 10px 16px 8px 10px;
        `
    })}
`

const HeaderTitle = styled.h1`
    flex: 1;
    min-width: 0;
    margin: 0;
    font-weight: 600;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;

    ${bySkin({
        mac: css`
            font-size: 15px;
            line-height: 20px;
        `,
        windows: css`
            font-size: 20px;
            line-height: 28px;
        `
    })}
`

interface PageHeaderProps {
    title: string
    /**
     * Called when the user asks to go back to the page they came from
     */
    onBack: () => void
    /**
     * What the button for going back is called, for screen readers
     */
    backLabel?: string
    /**
     * Anything to show at the end of the header, such as a button
     */
    children?: React.ReactNode
}

/**
 * Top of a page other than the gallery: a way back, and the name of the page.
 *
 * @param props - Name of the page, and what going back does
 * @returns Header
 */
export const PageHeader: React.FC<PageHeaderProps> = props => {
    const { title, onBack, backLabel = t('Back'), children } = props
    return (
        <HeaderBar>
            <IconButton aria-label={backLabel} title={backLabel} onClick={onBack}>
                {SKIN_NAME === 'mac' ? <ChevronLeftIcon /> : <ArrowLeftIcon />}
            </IconButton>
            <HeaderTitle>{title}</HeaderTitle>
            {children}
        </HeaderBar>
    )
}

/**
 * Part of a page that scrolls when it is taller than the window.
 */
export const PageBody = styled.div`
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    padding-bottom: ${bySkin({ mac: '14px', windows: '12px' })};

    &::-webkit-scrollbar {
        width: 9px;
    }

    &::-webkit-scrollbar-thumb {
        border: 2px solid transparent;
        border-radius: 5px;
        background: ${ink(0.28)};
        background-clip: content-box;
    }
`

/**
 * Name of a group of settings, shown above it.
 */
export const SectionLabel = styled.h2`
    margin: 0;
    font-weight: 600;

    ${bySkin({
        mac: css`
            padding: 14px 30px 6px;
            color: ${byScheme({
                dark: 'rgba(235, 235, 245, 0.6)',
                light: 'rgba(60, 60, 67, 0.72)'
            })};
            font-size: 12px;
            line-height: 16px;
        `,
        windows: css`
            padding: 14px 16px 6px;
            font-size: 14px;
            line-height: 20px;
        `
    })}
`

/**
 * Surface holding one or more rows of settings.
 *
 * On macOS, rows that belong together share one group, with a line between
 * them. On Windows, give each setting a group of its own.
 */
export const Group = styled.div`
    ${bySkin({
        mac: css`
            margin: 0 16px;
            border-radius: 14px;
            background: ${byScheme({
                dark: 'rgba(255, 255, 255, 0.07)',
                light: 'rgba(255, 255, 255, 0.55)'
            })};
            box-shadow: inset 0 0 0 1px ${ink(0.05, 0.06)};
        `,
        windows: css`
            margin: 0 16px 4px;
            border-radius: 4px;
            background: ${byScheme({
                dark: 'rgba(255, 255, 255, 0.05)',
                light: 'rgba(255, 255, 255, 0.7)'
            })};
            border: 1px solid ${ink(0.08, 0.06)};
        `
    })}
`

/**
 * Row of a group: what the setting is on one side, its control on the other.
 */
export const Row = styled.div`
    position: relative;
    display: flex;
    align-items: center;

    ${bySkin({
        mac: css`
            gap: 10px;
            min-height: 40px;
            padding: 6px 14px;

            /* Line between one row and the next */
            & + &::before {
                content: '';
                position: absolute;
                top: 0;
                left: 14px;
                right: 0;
                height: 1px;
                background: ${ink(0.09)};
            }
        `,
        windows: css`
            gap: 14px;
            min-height: 60px;
            padding: 10px 16px;

            & + & {
                border-top: 1px solid ${ink(0.08, 0.06)};
            }
        `
    })}
`

/**
 * What a row is about: a title, with an optional line of explanation under
 * it. Takes up whatever width the control leaves.
 */
export const RowText = styled.div`
    flex: 1;
    min-width: 0;

    small {
        display: block;
        color: ${props => props.theme.skin.textSecondary};
        font-size: ${bySkin({ mac: '11px', windows: '12px' })};
        line-height: ${bySkin({ mac: '14px', windows: '16px' })};
    }
`

/**
 * Value shown at the end of a row, such as a version number.
 */
export const RowValue = styled.span`
    flex: none;
    color: ${props => props.theme.skin.textSecondary};
`

/**
 * Explanation shown under a group, in small print.
 */
export const Footnote = styled.p`
    margin: 0;
    color: ${bySkin({
        mac: byScheme({ dark: 'rgba(235, 235, 245, 0.56)', light: 'rgba(60, 60, 67, 0.7)' }),
        windows: ink(0.66, 0.62)
    })};

    ${bySkin({
        mac: css`
            padding: 7px 30px 0;
            font-size: 11px;
            line-height: 14px;
        `,
        windows: css`
            padding: 2px 16px 8px;
            font-size: 12px;
            line-height: 16px;
        `
    })}
`

/**
 * Get the arrow shown at the end of a menu, pointing down.
 *
 * @param color - Color of the arrow
 * @returns Image of the arrow, for use as a background
 */
function getMenuArrow(color: string): string {
    return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='${color}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E")`
}

/**
 * Menu for choosing one of a few things, drawn as a button.
 */
export const Select = styled.select`
    appearance: none;
    flex: none;
    max-width: 200px;
    margin: 0;
    padding: 0 30px 0 12px;
    border: 0;
    color: inherit;
    font: inherit;
    /* The list of choices is drawn by the system, in the scheme of the app */
    color-scheme: ${props => props.theme.skin.scheme};
    cursor: default;
    background-image: ${byScheme({ dark: getMenuArrow('white'), light: getMenuArrow('black') })};
    background-repeat: no-repeat;
    background-position: right 9px center;
    background-size: 14px 14px;

    &:focus {
        outline: none;
    }

    &:focus-visible {
        outline: 2px solid ${props => props.theme.skin.accent};
        outline-offset: 1px;
    }

    /*
     * Where the list of choices is not a menu of the system (on Windows), it is drawn with the
     * colors of the button, whose fill is made to go on top of the window: on its own it is
     * all but white, whatever the scheme. So the choices are given a fill that stands by itself.
     */
    option {
        background-color: ${props => props.theme.skin.dialogFill};
        color: ${props => props.theme.skin.text};
    }

    ${bySkin({
        mac: css`
            height: 28px;
            border-radius: 8px;
            background-color: ${byScheme({
                dark: 'rgba(120, 120, 128, 0.32)',
                light: 'rgba(120, 120, 128, 0.2)'
            })};
            font-size: 13px;
        `,
        windows: css`
            height: 32px;
            border: 1px solid ${ink(0.08, 0.07)};
            border-radius: 4px;
            background-color: ${byScheme({
                dark: 'rgba(255, 255, 255, 0.06)',
                light: 'rgba(255, 255, 255, 0.7)'
            })};
        `
    })}
`

/**
 * Fill of the part of a switch or slider that is not on, on the macOS look.
 */
const TRACK_FILL = byScheme({
    dark: 'rgba(120, 120, 128, 0.42)',
    light: 'rgba(120, 120, 128, 0.3)'
})

const SwitchLabel = styled.label`
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 10px;
`

/**
 * The checkbox a switch really is. It takes up the whole switch and is not
 * drawn, so that clicks and the keyboard work as they do for a checkbox.
 */
const SwitchInput = styled.input.attrs({ type: 'checkbox', role: 'switch' })`
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
`

const SwitchTrack = styled.span<{ isOn: boolean; isDisabled: boolean }>`
    position: relative;
    flex: none;
    opacity: ${props => (props.isDisabled ? 0.4 : 1)};
    transition: background-color 150ms, border-color 150ms;

    &::after {
        content: '';
        position: absolute;
        transition: left 150ms, background-color 150ms;
    }

    &:focus-within {
        outline: ${props => props.theme.skin.focusRing};
        outline-offset: 2px;
    }

    ${bySkin({
        mac: css<{ isOn: boolean }>`
            width: 38px;
            height: 22px;
            border-radius: 11px;
            background: ${props => (props.isOn ? props.theme.skin.accent : TRACK_FILL)};

            &::after {
                top: 2px;
                left: ${props => (props.isOn ? '18px' : '2px')};
                width: 18px;
                height: 18px;
                border-radius: 9px;
                background: #ffffff;
                box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
            }
        `,
        windows: css<{ isOn: boolean }>`
            width: 40px;
            height: 20px;
            border-radius: 10px;
            border: 1px solid ${props => (props.isOn ? props.theme.skin.accent : ink(0.6))};
            background: ${props => (props.isOn ? props.theme.skin.accent : 'transparent')};

            &::after {
                top: 3px;
                left: ${props => (props.isOn ? '23px' : '3px')};
                width: 12px;
                height: 12px;
                border-radius: 6px;
                background: ${props => (props.isOn ? props.theme.skin.onAccent : ink(0.8, 0.62))};
            }
        `
    })}
`

interface SwitchProps {
    isChecked: boolean
    onChange: (isChecked: boolean) => void
    /**
     * What the switch turns on and off, for screen readers
     */
    label: string
    isDisabled?: boolean
}

/**
 * Switch for turning a setting on and off. On Windows, it says "On" or "Off"
 * beside it.
 *
 * @param props - Whether the switch is on, and what changing it does
 * @returns Switch
 */
export const Switch: React.FC<SwitchProps> = props => {
    const { isChecked, onChange, label, isDisabled = false } = props
    return (
        <SwitchLabel>
            {SKIN_NAME === 'windows' && (
                <span aria-hidden="true">{isChecked ? t('On') : t('Off')}</span>
            )}
            <SwitchTrack isOn={isChecked} isDisabled={isDisabled}>
                <SwitchInput
                    checked={isChecked}
                    disabled={isDisabled}
                    aria-label={label}
                    onChange={event => onChange(event.target.checked)}
                />
            </SwitchTrack>
        </SwitchLabel>
    )
}

interface SliderInputProps {
    /**
     * How far along the slider is, from 0 to 100
     */
    fraction: number
}

const SliderInput = styled.input.attrs({ type: 'range' })<SliderInputProps>`
    appearance: none;
    flex: 1;
    min-width: 0;
    height: 20px;
    margin: 0;
    background: none;

    &:focus {
        outline: none;
    }

    &::-webkit-slider-runnable-track {
        height: 4px;
        border-radius: 2px;
        background: linear-gradient(
            90deg,
            ${props => props.theme.skin.accent} ${props => props.fraction}%,
            ${bySkin({ mac: TRACK_FILL, windows: ink(0.55, 0.45) })} ${props => props.fraction}%
        );
    }

    &::-webkit-slider-thumb {
        appearance: none;
        margin-top: -8px;
        height: 20px;

        ${bySkin({
            mac: css`
                width: 26px;
                border-radius: 10px;
                background: #ffffff;
                box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
            `,
            windows: css`
                width: 20px;
                border-radius: 10px;
                border: 1px solid ${ink(0.12)};
                background: radial-gradient(
                    ${props => props.theme.skin.accent} 0 5px,
                    ${byScheme({ dark: '#454545', light: '#ffffff' })} 5.6px
                );
            `
        })}
    }

    &:focus-visible::-webkit-slider-thumb {
        outline: ${props => props.theme.skin.focusRing};
        outline-offset: 1px;
    }
`

interface SliderProps {
    value: number
    min: number
    max: number
    step: number
    /**
     * What the slider sets, for screen readers
     */
    label: string
    /**
     * Called as the slider is dragged
     */
    onChange: (value: number) => void
    /**
     * Called when the slider is let go of
     */
    onChangeCommitted?: (value: number) => void
}

/**
 * Slider for choosing a number from a range.
 *
 * @param props - Range of the slider, where it is, and what moving it does
 * @returns Slider
 */
export const Slider: React.FC<SliderProps> = props => {
    const { value, min, max, step, label, onChange, onChangeCommitted } = props
    const commit = (event: React.SyntheticEvent<HTMLInputElement>) => {
        if (onChangeCommitted !== undefined) {
            onChangeCommitted(Number(event.currentTarget.value))
        }
    }
    return (
        <SliderInput
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={value}
            fraction={max > min ? ((value - min) / (max - min)) * 100 : 0}
            onChange={event => onChange(Number(event.target.value))}
            onMouseUp={commit}
            onTouchEnd={commit}
            onKeyUp={commit}
            onBlur={commit}
        />
    )
}
