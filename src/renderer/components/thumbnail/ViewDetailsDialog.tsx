import { Dialog } from '@material-ui/core'
import { Moment as MomentType } from 'moment'
import * as React from 'react'
import Moment from 'react-moment'
import styled from 'styled-components'

import { t } from '../../../shared/localization'
import { Button } from '../ui/controls'

const Content = styled.div`
    padding: 20px 20px 16px;
    text-align: center;
    user-select: none;
`

const Title = styled.h2`
    margin: 0;
    font-size: 15px;
    line-height: 20px;
    font-weight: 600;
`

const Description = styled.p`
    margin: 4px 0 0;
    color: ${props => props.theme.skin.textSecondary};
    font-size: 12px;
    line-height: 16px;
`

const PropertyTable = styled.table`
    margin: 14px auto 16px;
    border-spacing: 0;
    font-size: 13px;
    line-height: 18px;
`

const KeyTd = styled.td`
    padding: 2px 4px 2px 0;
    color: ${props => props.theme.skin.textSecondary};
    white-space: nowrap;
    text-align: right;
    vertical-align: top;
`

const ValueTd = styled.td`
    padding: 2px 0 2px 4px;
    text-align: left;
    vertical-align: top;
`

const Explanation = styled.div`
    max-width: 190px;
    color: ${props => props.theme.skin.textSecondary};
    font-size: 12px;
    line-height: 16px;
`

interface TableEntryProps {
    /**
     * What the entry is about, with the colon that ends it
     */
    name: string
    value: string | React.ReactNode
    explanation?: string
}

const TableEntry: React.FC<TableEntryProps> = props => {
    return (
        <tr>
            <KeyTd>{props.name}</KeyTd>
            <ValueTd>
                {props.value}
                {props.explanation && <Explanation>{props.explanation}</Explanation>}
            </ValueTd>
        </tr>
    )
}

/**
 * How a view is doing, in the user's language.
 */
interface Status {
    name: string
    /**
     * What it means for the user, if it needs saying
     */
    explanation?: string
}

/**
 * Describe how a view is doing.
 *
 * @param isBackup - Whether an image from an earlier day is standing in for the live one
 * @param failed - Whether the image couldn't be downloaded
 * @returns Status of the view
 */
function getStatus(isBackup?: boolean, failed?: boolean): Status {
    if (failed === true) {
        return {
            name: t('Failed'),
            explanation: t(
                'Failed to download the thumbnail (and likely the full sized image) for this view.'
            )
        }
    }
    if (isBackup === true) {
        return {
            name: t('Backup mode'),
            explanation: t(
                'A live image is currently unavailable, so one from a previous day is being shown instead.'
            )
        }
    }
    return { name: t('Nominal') }
}

interface ViewDetailsDialogProps {
    visible: boolean
    onClose: () => void
    viewTitle: string
    viewDescription?: string
    isBackup?: boolean
    /**
     * When the image on the desktop was downloaded (known for the view in use)
     */
    downloaded?: MomentType
    imageTaken?: MomentType
    /**
     * How often the view gets a new image, in seconds
     */
    updateInterval: number
    failed?: boolean
}

/**
 * Dialog with the details of a view: how it is doing, how old its image is,
 * and how often it gets a new one.
 *
 * @param props - Details of the view
 * @returns Dialog
 */
const ViewDetailsDialog: React.FC<ViewDetailsDialogProps> = props => {
    const {
        visible,
        onClose,
        viewTitle,
        viewDescription,
        isBackup,
        downloaded,
        imageTaken,
        updateInterval,
        failed
    } = props
    const status = getStatus(isBackup, failed)
    return (
        <Dialog
            open={visible}
            onClose={onClose}
            // Clicks and key presses in the dialog must not reach the view it was opened from
            onClick={event => event.stopPropagation()}
            onKeyDown={event => event.stopPropagation()}
        >
            <Content>
                <Title>{viewTitle}</Title>
                {viewDescription !== undefined && <Description>{viewDescription}</Description>}
                <PropertyTable>
                    <tbody>
                        <TableEntry
                            name={t('Status:')}
                            value={status.name}
                            explanation={status.explanation}
                        />
                        {downloaded !== undefined && (
                            <TableEntry
                                name={t('Image downloaded:')}
                                value={<Moment date={downloaded} fromNow />}
                            />
                        )}
                        {imageTaken !== undefined && (
                            <TableEntry
                                name={t('Image taken:')}
                                value={<Moment date={imageTaken} fromNow />}
                            />
                        )}
                        <TableEntry
                            name={t('Updates every:')}
                            value={t('{count} minutes', {
                                count: (updateInterval / 60).toFixed(0)
                            })}
                        />
                    </tbody>
                </PropertyTable>
                <Button onClick={onClose}>{t('Done')}</Button>
            </Content>
        </Dialog>
    )
}

export default ViewDetailsDialog
