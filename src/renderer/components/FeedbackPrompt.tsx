import { Button, IconButton, Typography, withStyles } from '@material-ui/core'
import CloseIcon from '@material-ui/icons/Close'
import StarIcon from '@material-ui/icons/StarRounded'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import styled, { keyframes } from 'styled-components'

import { FeedbackPrompt as FeedbackPromptKind } from '../../shared/feedback'
import {
    DISMISS_STAR_PROMPT,
    GET_FEEDBACK_PROMPT,
    STAR_ON_GITHUB,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../shared/IpcDefinitions'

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
 * Strip along the bottom of the window that the prompt is centered in.
 *
 * Only the prompt itself takes clicks, so the thumbnails on either side of it
 * can still be used.
 */
const PromptAnchor = styled.div`
    position: fixed;
    left: 0;
    right: 0;
    bottom: 16px;
    padding: 0 16px;
    display: flex;
    justify-content: center;
    pointer-events: none;
    z-index: 20;
`

/**
 * Card floating above the thumbnails.
 */
const PromptCard = styled.div`
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: 420px;
    padding: 14px 16px 10px 16px;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 10px;
    background-color: rgb(48, 48, 48);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55), 0 2px 6px rgba(0, 0, 0, 0.35);
    pointer-events: auto;
    user-select: none;
    animation: ${slideIn} 250ms ease-out;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }
`

/**
 * Star icon and title, kept clear of the close button.
 */
const PromptTitle = styled.div`
    display: flex;
    align-items: center;
    gap: 6px;
    padding-right: 28px;
`

const PromptActions = styled.div`
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 10px;
`

const CloseButtonContainer = styled.div`
    position: absolute;
    top: 6px;
    right: 6px;
`

/**
 * Button whose label is shown as written, rather than in capitals.
 */
const PromptButton = withStyles({
    root: {
        textTransform: 'none'
    }
})(Button)

/**
 * Prompt asking the user for feedback, floating near the bottom of the window.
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
        <PromptAnchor>
            <PromptCard role="status">
                <PromptTitle>
                    <StarIcon style={{ color: STAR_COLOR, fontSize: 18 }} />
                    <Typography variant="subtitle2">Enjoying SpaceEye?</Typography>
                </PromptTitle>
                <Typography variant="body2" color="textSecondary" style={{ marginTop: 4 }}>
                    Give us a star on GitHub to let us know!
                </Typography>
                <PromptActions>
                    <PromptButton size="small" onClick={dismiss}>
                        Dismiss
                    </PromptButton>
                    <PromptButton size="small" variant="contained" color="primary" onClick={star}>
                        Star on GitHub
                    </PromptButton>
                </PromptActions>
                <CloseButtonContainer>
                    <IconButton size="small" aria-label="Close" onClick={dismiss}>
                        <CloseIcon style={{ fontSize: 16 }} />
                    </IconButton>
                </CloseButtonContainer>
            </PromptCard>
        </PromptAnchor>
    )
}

export default FeedbackPrompt
