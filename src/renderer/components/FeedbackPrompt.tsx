import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'

import { FeedbackPrompt as FeedbackPromptKind } from '../../shared/feedback'
import {
    DISMISS_REVIEW_PROMPT,
    DISMISS_STAR_PROMPT,
    GET_FEEDBACK_PROMPT,
    RATE_IN_STORE,
    STAR_ON_GITHUB,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { SKIN_NAME } from '../skin'
import { Button, IconButton } from './ui/controls'
import { CloseIcon, StarIcon } from './ui/icons'
import {
    CloseButtonContainer,
    PromptActions,
    PromptCard,
    PromptText,
    PromptTitle
} from './ui/prompt'

const STAR_COLOR = '#f5b942'

// How long the user is thanked for starring the project (in milliseconds)
const THANKS_DURATION = 5000

/**
 * How far along the prompt is: asking the user, starring the project now that
 * they have agreed to, or thanking them for the star.
 */
type PromptStage = 'asking' | 'starring' | 'thanking'

/**
 * What a prompt says, and what its buttons tell the main process.
 */
interface PromptContent {
    text: string
    dismissLabel: string
    acceptLabel: string
    dismissChannel: string
    acceptChannel: string
}

/**
 * Get what a prompt says and does.
 *
 * @param prompt - Prompt to show
 * @returns Its text, and the channels its buttons answer on
 */
function getPromptContent(prompt: FeedbackPromptKind): PromptContent {
    if (prompt === 'microsoft-store-review') {
        return {
            // Said up front, because the store puts its sign-in page in front of its dialog
            text: t(
                'Rate it in the Microsoft Store to let us know! You need a Microsoft account, and may be asked to sign in.'
            ),
            dismissLabel: t('Not now'),
            acceptLabel: t('Rate SpaceEye'),
            dismissChannel: DISMISS_REVIEW_PROMPT,
            acceptChannel: RATE_IN_STORE
        }
    }
    return {
        text: t('Give us a star on GitHub to let us know!'),
        dismissLabel: t('Dismiss'),
        acceptLabel: t('Star on GitHub'),
        dismissChannel: DISMISS_STAR_PROMPT,
        acceptChannel: STAR_ON_GITHUB
    }
}

/**
 * Prompt asking the user for feedback, floating over the bottom of the window:
 * to star the project on GitHub, or to rate the app in the Microsoft Store.
 *
 * The main process decides whether there is anything to ask. It is asked every
 * time the window is opened, which is also what makes the prompt appear anew
 * each time.
 *
 * @returns Prompt, if one is due
 */
const FeedbackPrompt: React.FC = () => {
    const [prompt, setPrompt] = React.useState<FeedbackPromptKind | undefined>(undefined)
    const [stage, setStage] = React.useState<PromptStage>('asking')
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
                setStage('asking')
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

    React.useEffect(() => {
        if (prompt === undefined || stage !== 'thanking') {
            return undefined
        }
        const timeout = setTimeout(() => setPrompt(undefined), THANKS_DURATION)
        return () => clearTimeout(timeout)
    }, [prompt, stage])

    if (prompt === undefined) {
        return null
    }
    const content = getPromptContent(prompt)

    /**
     * Close the prompt, taking no for an answer.
     */
    const dismiss = () => {
        // Keeps a project that is still being starred from bringing the prompt back
        latestRequest.current += 1
        setPrompt(undefined)
        if (stage === 'asking') {
            ipc.callMain(content.dismissChannel)
        }
    }

    /**
     * Star the project, then thank the user for it. The prompt is closed if
     * the project was opened in the browser instead.
     */
    const star = async () => {
        const request = latestRequest.current
        setStage('starring')
        const isStarred = await ipc.callMain<void, boolean>(STAR_ON_GITHUB)
        // The prompt or the window may have been closed by now
        if (request !== latestRequest.current) {
            return
        }
        if (isStarred) {
            setStage('thanking')
        } else {
            setPrompt(undefined)
        }
    }

    /**
     * Do what the prompt asks for, which also closes it.
     */
    const accept = () => {
        if (prompt === 'github-star') {
            star()
            return
        }
        setPrompt(undefined)
        ipc.callMain(content.acceptChannel)
    }

    return (
        <PromptCard role="status">
            <PromptTitle>
                <span style={{ color: STAR_COLOR, display: 'flex' }}>
                    <StarIcon />
                </span>
                {stage === 'thanking' ? t('Thanks for the star!') : t('Enjoying SpaceEye?')}
            </PromptTitle>
            <PromptText>
                {stage === 'thanking' ? t('It really helps SpaceEye grow.') : content.text}
            </PromptText>
            {stage !== 'thanking' && (
                <PromptActions>
                    <Button
                        variant={SKIN_NAME === 'mac' ? 'plain' : 'secondary'}
                        disabled={stage === 'starring'}
                        onClick={dismiss}
                    >
                        {content.dismissLabel}
                    </Button>
                    <Button variant="primary" disabled={stage === 'starring'} onClick={accept}>
                        {stage === 'starring' ? t('Starring…') : content.acceptLabel}
                    </Button>
                </PromptActions>
            )}
            <CloseButtonContainer>
                <IconButton small aria-label={t('Close')} title={t('Close')} onClick={dismiss}>
                    <CloseIcon size={11} />
                </IconButton>
            </CloseButtonContainer>
        </PromptCard>
    )
}

export default FeedbackPrompt
