import { IconButton, withStyles } from '@material-ui/core'
import EditIcon from '@material-ui/icons/Edit'
import * as React from 'react'

const EditButtonComp = withStyles({
    root: {
        position: 'absolute',
        bottom: '4px',
        right: '4px',
        'z-index': '1',
        transform: 'scale(0.70)',
        padding: '0'
    }
})(IconButton)

const DROP_SHADOW = `drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))
 drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))
 drop-shadow(0 2px 6px rgba(0, 0, 0, 0.6))`

const ImageEditIcon = withStyles({
    root: {
        filter: DROP_SHADOW
    }
})(EditIcon)

interface EditButtonProps {
    onClick: () => void
}

/**
 * Button on the thumbnail of a custom view for changing or deleting the view.
 *
 * @param props - Component props
 * @returns Edit button
 */
const EditButton: React.FC<EditButtonProps> = props => {
    return (
        <EditButtonComp
            id="edit-icon"
            aria-label="Edit custom view"
            onClick={event => {
                event.stopPropagation()
                props.onClick()
            }}
        >
            <ImageEditIcon />
        </EditButtonComp>
    )
}

export default EditButton
