import { Box, CircularProgress, Grid, Typography } from '@material-ui/core'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import { ReactNode } from 'react'
import styled from 'styled-components'

import { RootSatelliteConfig } from '../../../shared/config_types'
import {
    CropRegion,
    CustomView,
    getImageSourceWithWidth,
    getLargestImageSource
} from '../../../shared/custom_views'
import {
    GET_CURRENT_VIEW_CHANNEL,
    GET_CUSTOM_VIEWS_CHANNEL,
    GET_SATELLITE_CONFIG_CHANNEL,
    RELOAD_VIEW,
    SET_WALLPAPER_CHANNEL,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../../shared/IpcDefinitions'
import { ThumbnailsContainer } from '../ThumbnailsContainer'
import AddCustomViewThumbnail from './AddCustomViewThumbnail'
import Thumbnail from './Thumbnail'

// Width in pixels a custom view's thumbnail should have after cropping (2x its displayed width)
const CUSTOM_THUMBNAIL_WIDTH = 400

// Don't download images much wider than this just to crop a thumbnail out of them
const CUSTOM_THUMBNAIL_MAX_SOURCE_WIDTH = 2500

/**
 * Information about a thumbnail to display.
 */
interface ThumbnailInformation {
    satelliteId: number
    viewId: number
    imageId: number
    name: string
    description?: string
    updateInterval: number
    url: string
    dimensions: [number, number]
    crop?: CropRegion
}

export interface ThumbnailManagerProps {
    /**
     * ID of a view to scroll to once the thumbnails are loaded
     */
    scrollToViewId?: number

    /**
     * Called when the user asks to change or delete a custom view
     */
    onEditCustomView: (viewId: number) => void
}

export interface ThumbnailManagerState {
    satelliteConfig?: RootSatelliteConfig
    customViews: CustomView[]
    selectedId?: number
    cancelVisibilityChangeSub?: () => void
}

const ContentContainer = styled.div`
    position: absolute;
    top: var(--header-height);
    left: 0;
    width: 100%;
    height: calc(100vh - var(--header-height));
    user-select: none;
`

export default class ThumbnailManager extends React.Component<
    ThumbnailManagerProps,
    ThumbnailManagerState
> {
    constructor(props: ThumbnailManagerProps) {
        super(props)

        this.state = {
            satelliteConfig: undefined,
            customViews: [],
            selectedId: undefined
        }

        this.onSelectImage = this.onSelectImage.bind(this)
        this.getThumbnailInformation = this.getThumbnailInformation.bind(this)
        this.update = this.update.bind(this)
        this.onReloadView = this.onReloadView.bind(this)
    }

    async componentDidMount(): Promise<void> {
        const cancel = ipc.answerMain<boolean>(VISIBILITY_CHANGE_ALERT_CHANNEL, visible => {
            if (visible) {
                this.update()
            }
        })
        this.setState({ cancelVisibilityChangeSub: cancel })
        await this.update()
    }

    async componentWillUnmount(): Promise<void> {
        if (this.state.cancelVisibilityChangeSub !== undefined) {
            this.state.cancelVisibilityChangeSub()
        }
    }

    /**
     * Action to perform when new image is selected.
     *
     * @param viewId - ID of the selected image
     */
    async onSelectImage(viewId: number): Promise<void> {
        if (this.state.selectedId === viewId) {
            return
        }
        this.setState({ selectedId: viewId })
        await ipc.callMain<number, void>(SET_WALLPAPER_CHANNEL, viewId)
    }

    /**
     * Reload the currently selected view.
     */
    async onReloadView(): Promise<void> {
        if (this.state.selectedId === undefined) {
            return
        }
        await ipc.callMain<number, void>(RELOAD_VIEW, this.state.selectedId)
    }

    /**
     * Get thumbnail information for the current config.
     */
    getThumbnailInformation(): ThumbnailInformation[] {
        if (this.state.satelliteConfig === undefined) {
            return []
        }
        const timestamp = new Date().getTime()
        const thumbnails: ThumbnailInformation[] = []

        for (const satellite of this.state.satelliteConfig.satellites) {
            for (const view of satellite.views) {
                for (const imageSource of view.imageSources) {
                    if (imageSource.isThumbnail) {
                        thumbnails.push({
                            satelliteId: satellite.id,
                            viewId: view.id,
                            imageId: imageSource.id,
                            name: `${satellite.name} - ${view.name}`,
                            description: view.description,
                            updateInterval: imageSource.updateInterval,
                            url: imageSource.url,
                            dimensions: imageSource.dimensions
                        })
                    }
                }
            }
        }
        // Custom views always come last, in the order they were created
        for (const customView of this.state.customViews) {
            for (const satellite of this.state.satelliteConfig.satellites) {
                const sourceView = satellite.views.find(view => view.id === customView.sourceViewId)
                // Views whose source is no longer in the config can't be shown
                if (sourceView !== undefined) {
                    // Use an image just big enough for the cropped region to look sharp
                    const imageSource = getImageSourceWithWidth(
                        sourceView,
                        Math.min(
                            CUSTOM_THUMBNAIL_WIDTH / customView.crop.width,
                            CUSTOM_THUMBNAIL_MAX_SOURCE_WIDTH
                        )
                    )
                    thumbnails.push({
                        satelliteId: satellite.id,
                        viewId: customView.id,
                        imageId: imageSource.id,
                        name: `${satellite.name} - ${customView.name}`,
                        description: `Custom view of ${satellite.name}`,
                        updateInterval: getLargestImageSource(sourceView).updateInterval,
                        url: imageSource.url,
                        dimensions: imageSource.dimensions,
                        crop: customView.crop
                    })
                }
            }
        }
        return thumbnails
    }

    /**
     * Update the satellite config, thumbnails, and current view.
     */
    async update(): Promise<void> {
        const [configResponse, customViewsResponse, currentViewResponse] = await Promise.all([
            ipc.callMain<void, RootSatelliteConfig>(GET_SATELLITE_CONFIG_CHANNEL),
            ipc.callMain<void, CustomView[]>(GET_CUSTOM_VIEWS_CHANNEL),
            ipc.callMain<void, number>(GET_CURRENT_VIEW_CHANNEL)
        ])
        this.setState({
            satelliteConfig: configResponse,
            customViews: customViewsResponse,
            selectedId: currentViewResponse
        })
    }

    public render(): ReactNode {
        // Show loading symbol if config not loaded
        if (!this.state.satelliteConfig) {
            return (
                <ContentContainer>
                    <Box my={25} />
                    <Box mx={7}>
                        <Grid
                            container
                            direction="column"
                            alignContent="center"
                            alignItems="center"
                        >
                            <CircularProgress />
                            <Box my={1} />
                            <Typography variant="body1" color="textSecondary">
                                Loading satellite config
                            </Typography>
                        </Grid>
                    </Box>
                </ContentContainer>
            )
        }

        return (
            <ThumbnailsContainer scrollToViewId={this.props.scrollToViewId}>
                {this.getThumbnailInformation().map(image => (
                    <Thumbnail
                        id={image.viewId}
                        src={image.url}
                        name={image.name}
                        description={image.description}
                        updateInterval={image.updateInterval}
                        crop={image.crop}
                        onEdit={
                            image.crop !== undefined
                                ? () => this.props.onEditCustomView(image.viewId)
                                : undefined
                        }
                        isSelected={(id: number) => id === this.state.selectedId}
                        onClick={(id: number) => this.onSelectImage(id)}
                        onReloadView={() => this.onReloadView()}
                        key={image.viewId}
                    />
                ))}
                <AddCustomViewThumbnail />
            </ThumbnailsContainer>
        )
    }
}
