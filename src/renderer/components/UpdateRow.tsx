import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'

import { INSTALL_UPDATE } from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { UpdateOffer } from '../../shared/updates'
import { SKIN_NAME } from '../skin'
import { Button } from './ui/controls'
import { Row, RowText } from './ui/form'
import { InfoCircleIcon } from './ui/icons'
import { useUpdateOffer } from './useUpdateOffer'

/**
 * Get what there is to say about an update.
 *
 * @param offer - Update that is offered to the user
 * @returns How far along it is, in words
 */
function getExplanation(offer: UpdateOffer): string {
    const { version, state, percentage } = offer
    switch (state) {
        case 'failed':
            return t('SpaceEye {version} couldn’t be installed.', { version })
        case 'downloading':
            return percentage === undefined
                ? t('Downloading SpaceEye {version}…', { version })
                : t('Downloading SpaceEye {version}… {percentage}%', { version, percentage })
        case 'installing':
            return t('SpaceEye is about to restart.')
        default:
            return t('SpaceEye {version} is out. The app restarts to install it.', { version })
    }
}

/**
 * Row of the settings offering an update, with a button to install it. Only
 * there for users who have automatic updates turned off.
 *
 * @returns Row, if there is an update to offer
 */
const UpdateRow: React.FC = () => {
    const offer = useUpdateOffer()
    if (offer === undefined) {
        return null
    }
    const isUnderWay = offer.state === 'downloading' || offer.state === 'installing'
    const label = offer.state === 'failed' ? t('Try again') : t('Install')
    return (
        <Row>
            {SKIN_NAME === 'windows' && <InfoCircleIcon size={18} />}
            <RowText>
                {t('Update available')}
                <small>{getExplanation(offer)}</small>
            </RowText>
            <Button
                variant="primary"
                disabled={isUnderWay}
                onClick={() => ipc.callMain(INSTALL_UPDATE)}
            >
                {isUnderWay ? t('Installing…') : label}
            </Button>
        </Row>
    )
}

export default UpdateRow
