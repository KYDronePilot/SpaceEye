import { Dialog } from '@material-ui/core'
import { Moment as MomentType } from 'moment'
import * as React from 'react'
import Moment from 'react-moment'
import styled from 'styled-components'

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
    name: string
    value: string | React.ReactNode
    explanation?: string
}

const TableEntry: React.FC<TableEntryProps> = props => {
    return (
        <tr>
            <KeyTd>{props.name}:</KeyTd>
            <ValueTd>
                {props.value}
                {props.explanation && <Explanation>{props.explanation}</Explanation>}
            </ValueTd>
        </tr>
    )
}

enum StatusType {
    nominal = 'Nominal',
    backup = 'Backup mode',
    failed = 'Failed'
}

const statusExplanations = {
    [StatusType.nominal]: undefined,
    [StatusType.backup]:
        'A live image is currently unavailable, so one from a previous day is being shown instead.',
    [StatusType.failed]:
        'Failed to download the thumbnail (and likely the full sized image) for this view.'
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
    let status: StatusType
    if (failed === true) {
        status = StatusType.failed
    } else {
        status = isBackup === true ? StatusType.backup : StatusType.nominal
    }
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
                            name="Status"
                            value={status}
                            explanation={statusExplanations[status]}
                        />
                        {downloaded !== undefined && (
                            <TableEntry
                                name="Image downloaded"
                                value={<Moment date={downloaded} fromNow />}
                            />
                        )}
                        {imageTaken !== undefined && (
                            <TableEntry
                                name="Image taken"
                                value={<Moment date={imageTaken} fromNow />}
                            />
                        )}
                        <TableEntry
                            name="Updates every"
                            value={`${(updateInterval / 60).toFixed(0)} minutes`}
                        />
                    </tbody>
                </PropertyTable>
                <Button onClick={onClose}>Done</Button>
            </Content>
        </Dialog>
    )
}

export default ViewDetailsDialog
