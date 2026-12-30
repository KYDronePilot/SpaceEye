/**
 * What prompts and notices floating over the views are built from.
 */
import styled, { css, keyframes } from 'styled-components'

import { byScheme, bySkin, ink } from '../../skin'

/**
 * Fade the prompt in while it slides up into place.
 */
const slideIn = keyframes`
    from {
        opacity: 0;
        transform: translateY(12px);
    }
    to {
        opacity: 1;
        transform: translateY(0);
    }
`

/**
 * Card floating over the bottom of the views, where it covers the status bar.
 *
 * The views leave room for it below them, which they know to do by its attribute.
 */
export const PromptCard = styled.div.attrs({ 'data-floating-prompt': true })`
    position: absolute;
    z-index: 20;
    user-select: none;
    animation: ${slideIn} 250ms ease-out;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }

    ${bySkin({
        mac: css`
            left: 12px;
            right: 12px;
            bottom: 12px;
            padding: 14px 14px 12px 16px;
            border-radius: 22px;
            background: ${byScheme({
                dark: 'rgba(52, 52, 58, 0.82)',
                light: 'rgba(250, 250, 252, 0.86)'
            })};
            backdrop-filter: blur(24px) saturate(1.6);
            box-shadow: ${byScheme({
                dark: `inset 0 1px 0 rgba(255, 255, 255, 0.28),
                    inset 0 0 0 1px rgba(255, 255, 255, 0.1), 0 10px 30px rgba(0, 0, 0, 0.45)`,
                light: `inset 0 1px 0 rgba(255, 255, 255, 0.9),
                    inset 0 0 0 1px rgba(0, 0, 0, 0.07), 0 10px 30px rgba(0, 0, 0, 0.18)`
            })};
        `,
        windows: css`
            left: 12px;
            right: 12px;
            bottom: 12px;
            padding: 12px 14px 14px 16px;
            border: 1px solid ${ink(0.1, 0.08)};
            border-radius: 8px;
            background: ${byScheme({ dark: '#2c2c2c', light: '#f9f9f9' })};
            box-shadow: 0 8px 24px
                ${byScheme({ dark: 'rgba(0, 0, 0, 0.5)', light: 'rgba(0, 0, 0, 0.18)' })};
        `
    })}
`

/**
 * Icon and title, kept clear of the close button.
 */
export const PromptTitle = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 32px;
    font-weight: 600;
`

export const PromptText = styled.p`
    margin: 2px 0 0;
    padding-left: 24px;
    color: ${props => props.theme.skin.textSecondary};
    font-size: 12px;
    line-height: 16px;
`

export const PromptActions = styled.div`
    display: flex;
    justify-content: flex-end;
    gap: ${bySkin({ mac: '4px', windows: '8px' })};
    margin-top: ${bySkin({ mac: '10px', windows: '12px' })};
`

export const CloseButtonContainer = styled.div`
    position: absolute;
    top: ${bySkin({ mac: '10px', windows: '6px' })};
    right: ${bySkin({ mac: '10px', windows: '6px' })};
`
