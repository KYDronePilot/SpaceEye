import AddIcon from '@material-ui/icons/Add'
import * as React from 'react'
import { useHistory } from 'react-router-dom'
import styled from 'styled-components'

import {
    ImageContainer,
    ImageContainerBackground,
    ThumbnailContainer,
    ThumbnailName
} from './Thumbnail'

/**
 * Image container holding a plus icon instead of an image.
 */
const PlusIconContainer = styled(ImageContainer)`
    background-color: ${props => props.theme.elevation.low.backgroundColor};
    color: #c7c7c7;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: color var(--transition-time), box-shadow var(--transition-time);
    &:hover {
        color: white;
    }
`

/**
 * Thumbnail which, instead of selecting a view, opens the page for creating a
 * custom view.
 *
 * @returns Add custom view thumbnail
 */
const AddCustomViewThumbnail: React.FC = () => {
    const history = useHistory()
    return (
        <ThumbnailContainer isSelected={false}>
            <ImageContainerBackground isSelected={false}>
                <PlusIconContainer isSelected={false} onClick={() => history.push('/custom-view')}>
                    <AddIcon style={{ fontSize: 64 }} />
                </PlusIconContainer>
            </ImageContainerBackground>
            <ThumbnailName isSelected={false}>Add A Custom View</ThumbnailName>
        </ThumbnailContainer>
    )
}

export default AddCustomViewThumbnail
