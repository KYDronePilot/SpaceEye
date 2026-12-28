import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import styled, { css, keyframes } from 'styled-components'

import { FeedbackPrompt as FeedbackPromptKind } from '../../shared/feedback'
import {
    DISMISS_STAR_PROMPT,
    GET_FEEDBACK_PROMPT,
    STAR_ON_GITHUB,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { byScheme, bySkin, ink, SKIN_NAME } from '../skin'
import { Button, IconButton } from './ui/controls'
import { CloseIcon, StarIcon } from './ui/icons'

const STAR_COLOR = '#f5b942'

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
 */
const PromptCard = styled.div`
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
 * Star icon and title, kept clear of the close button.
 */
const PromptTitle = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;
    padding-right: 32px;
    font-weight: 600;
`

const PromptText = styled.p`
    margin: 2px 0 0;
    padding-left: 24px;
    color: ${props => props.theme.skin.textSecondary};
    font-size: 12px;
    line-height: 16px;
`

const PromptActions = styled.div`
    display: flex;
    justify-content: flex-end;
    gap: ${bySkin({ mac: '4px', windows: '8px' })};
    margin-top: ${bySkin({ mac: '10px', windows: '12px' })};
`

const CloseButtonContainer = styled.div`
    position: absolute;
    top: ${bySkin({ mac: '10px', windows: '6px' })};
    right: ${bySkin({ mac: '10px', windows: '6px' })};
`

/**
 * Prompt asking the user for feedback, floating over the bottom of the window.
 *
 * The main process decides whether there is anything to ask. It is asked every
 * time the window is opened, which is also what makes the prompt appear anew
 * each time.
 *
 * @returns Prompt, if one is due
 */
const FeedbackPrompt: React.FC = () => {
    const [prompt, setPrompt] = React.useState<FeedbackPromptKind | undefined>(undefined)
    // Number of the latest question to the main process, for ignoring answers to older ones
    const latestRequest = React.useRef(0)

    React.useEffect(() => {
        const update = async () => {
            latestRequest.current += 1
            const request = latestRequest.current
            const duePrompt = await ipc.callMain<void, FeedbackPromptKind | undefined>(
                GET_FEEDBACK_PROMPT
            )
            if (request === latestRequest.current) {
                setPrompt(duePrompt)
            }
        }
        const cancelVisibilityChangeSub = ipc.answerMain<boolean>(
            VISIBILITY_CHANGE_ALERT_CHANNEL,
            visible => {
                if (visible) {
                    update()
                } else {
                    // Taken away while the window is closed, so it appears again as it is opened
                    latestRequest.current += 1
                    setPrompt(undefined)
                }
            }
        )
        update()
        return () => {
            latestRequest.current += 1
            cancelVisibilityChangeSub()
        }
    }, [])

    /**
     * Close the prompt for good.
     */
    const dismiss = () => {
        setPrompt(undefined)
        ipc.callMain(DISMISS_STAR_PROMPT)
    }

    /**
     * Open the project on GitHub, which also closes the prompt for good.
     */
    const star = () => {
        setPrompt(undefined)
        ipc.callMain(STAR_ON_GITHUB)
    }

    if (prompt !== 'github-star') {
        return null
    }
    return (
        <PromptCard role="status" data-floating-prompt>
            <PromptTitle>
                <span style={{ color: STAR_COLOR, display: 'flex' }}>
                    <StarIcon />
                </span>
                {t('Enjoying SpaceEye?')}
            </PromptTitle>
            <PromptText>{t('Give us a star on GitHub to let us know!')}</PromptText>
            <PromptActions>
                <Button variant={SKIN_NAME === 'mac' ? 'plain' : 'secondary'} onClick={dismiss}>
                    {t('Dismiss')}
                </Button>
                <Button variant="primary" onClick={star}>
                    {t('Star on GitHub')}
                </Button>
            </PromptActions>
            <CloseButtonContainer>
                <IconButton small aria-label={t('Close')} title={t('Close')} onClick={dismiss}>
                    <CloseIcon size={11} />
                </IconButton>
            </CloseButtonContainer>
        </PromptCard>
    )
}

export default FeedbackPrompt
