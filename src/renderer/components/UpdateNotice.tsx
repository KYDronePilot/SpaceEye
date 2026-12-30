import { shell } from 'electron'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'

import {
    DISMISS_UPDATE_NOTICE,
    GET_UPDATE_NOTICE,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { SKIN_NAME } from '../skin'
import { Button, IconButton } from './ui/controls'
import { CloseIcon, RefreshIcon } from './ui/icons'
import {
    CloseButtonContainer,
    PromptActions,
    PromptCard,
    PromptText,
    PromptTitle
} from './ui/prompt'

/**
 * Notice that SpaceEye has been updated, floating over the bottom of the window
 * the first time that it is opened after an update.
 *
 * The main process decides whether there is anything to tell. It is asked every
 * time the window is opened or closed.
 *
 * @returns Notice, if the app has been updated
 */
const UpdateNotice: React.FC = () => {
    const [version, setVersion] = React.useState<string | undefined>(undefined)

    React.useEffect(() => {
        let isMounted = true
        const update = async () => {
            const newVersion = await ipc.callMain<void, string | undefined>(GET_UPDATE_NOTICE)
            if (isMounted) {
                setVersion(newVersion)
            }
        }
        const cancelVisibilityChangeSub = ipc.answerMain<boolean>(
            VISIBILITY_CHANGE_ALERT_CHANNEL,
            update
        )
        update()
        return () => {
            isMounted = false
            cancelVisibilityChangeSub()
        }
    }, [])

    if (version === undefined) {
        return null
    }

    /**
     * Close the notice, for good.
     */
    const dismiss = () => {
        setVersion(undefined)
        ipc.callMain(DISMISS_UPDATE_NOTICE)
    }

    /**
     * Open what is written about the version on the page of its release.
     */
    const openReleaseNotes = () => {
        shell.openExternal(`${APP_HOMEPAGE}/releases/tag/v${version}`)
        dismiss()
    }

    return (
        <PromptCard role="status">
            <PromptTitle>
                <RefreshIcon />
                {t('SpaceEye has been updated')}
            </PromptTitle>
            <PromptText>{t('You now have version {version}.', { version })}</PromptText>
            <PromptActions>
                <Button variant={SKIN_NAME === 'mac' ? 'plain' : 'secondary'} onClick={dismiss}>
                    {t('Dismiss')}
                </Button>
                <Button variant="primary" onClick={openReleaseNotes}>
                    {t('What’s new')}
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

export default UpdateNotice
