import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'

import { GET_UPDATE_OFFER, UPDATE_OFFER_ALERT_CHANNEL } from '../../shared/IpcDefinitions'
import { UpdateOffer } from '../../shared/updates'

/**
 * Follow the update that the user can install from the settings.
 *
 * @returns Update, if there is one and it isn't installed automatically
 */
export function useUpdateOffer(): UpdateOffer | undefined {
    const [offer, setOffer] = React.useState<UpdateOffer | undefined>(undefined)

    React.useEffect(() => {
        let isMounted = true
        const cancelOfferSub = ipc.answerMain<UpdateOffer | undefined>(
            UPDATE_OFFER_ALERT_CHANNEL,
            setOffer
        )
        ipc.callMain<void, UpdateOffer | undefined>(GET_UPDATE_OFFER).then(currentOffer => {
            if (isMounted) {
                setOffer(currentOffer)
            }
        })
        return () => {
            isMounted = false
            cancelOfferSub()
        }
    }, [])

    return offer
}
