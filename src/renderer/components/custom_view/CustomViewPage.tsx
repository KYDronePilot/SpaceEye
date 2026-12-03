import { Button, CircularProgress, MenuItem, TextField, Typography } from '@material-ui/core'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import { Redirect } from 'react-router-dom'
import styled from 'styled-components'

import { DownloadedThumbnailIpc, DownloadThumbnailIpcRequest } from '../../../shared'
import { RootSatelliteConfig, Satellite, SatelliteView } from '../../../shared/config_types'
import {
    CreateCustomViewIpcRequest,
    CropRegion,
    cropRegionToPixels,
    CustomView,
    getCenteredCropRegion,
    getImageSourceWithWidth,
    getLargestImageSource,
    isFullDiskView
} from '../../../shared/custom_views'
import {
    CREATE_CUSTOM_VIEW_CHANNEL,
    DOWNLOAD_THUMBNAIL_CHANNEL,
    GET_CURRENT_VIEW_CHANNEL,
    GET_CUSTOM_VIEWS_CHANNEL,
    GET_SATELLITE_CONFIG_CHANNEL
} from '../../../shared/IpcDefinitions'
import CropFrame from './CropFrame'

// Width in pixels the full disk image in the crop frame should have (2x its displayed width)
const PREVIEW_IMAGE_WIDTH = 820

const PageContainer = styled.div`
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 18px 0;
    user-select: none;
`

const SatelliteSelectContainer = styled.div`
    width: 220px;
    margin: 12px 0 14px;
`

/**
 * Square area the crop frame is shown in.
 */
const CropFrameContainer = styled.div`
    position: relative;
    width: 410px;
    height: 410px;
    flex-shrink: 0;
`

/**
 * Placeholder shown in place of the crop frame.
 */
const CropFramePlaceholder = styled.div`
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background-color: black;
`

const Spacer = styled.div`
    flex-grow: 1;
`

const ButtonRow = styled.div`
    display: flex;
    flex-direction: row;
    align-items: center;
    & > * {
        margin: 0 6px;
    }
`

/**
 * A full disk view which a custom view can be created from.
 */
interface FullDiskSource {
    satellite: Satellite
    view: SatelliteView
}

/**
 * Get all full disk views in a satellite config.
 *
 * @param config - Satellite config
 * @returns Full disk views, with the satellites they are from
 */
function getFullDiskSources(config: RootSatelliteConfig): FullDiskSource[] {
    const sources: FullDiskSource[] = []
    for (const satellite of config.satellites) {
        for (const view of satellite.views) {
            if (isFullDiskView(view)) {
                sources.push({ satellite, view })
            }
        }
    }
    return sources
}

/**
 * Download the image of a full disk view to show in the crop frame.
 *
 * @param view - Full disk view
 * @returns Data URL of the image, or `undefined` if the download failed
 */
async function downloadPreviewImage(view: SatelliteView): Promise<string | undefined> {
    const response = await ipc.callMain<DownloadThumbnailIpcRequest, DownloadedThumbnailIpc>(
        DOWNLOAD_THUMBNAIL_CHANNEL,
        { url: getImageSourceWithWidth(view, PREVIEW_IMAGE_WIDTH).url }
    )
    return response.dataUrl
}

enum LoadingState {
    loading,
    loaded,
    failed
}

/**
 * Page for creating a custom view by choosing a region of a full disk view.
 *
 * @returns Custom view page
 */
const CustomViewPage: React.FC = () => {
    const [configState, setConfigState] = React.useState(LoadingState.loading)
    const [sources, setSources] = React.useState<FullDiskSource[]>([])
    const [sourceViewId, setSourceViewId] = React.useState<number>()
    // Start with a region shaped like the screen, since it's what the view will be shown on
    const [crop, setCrop] = React.useState<CropRegion>(() =>
        getCenteredCropRegion(window.screen.width / window.screen.height)
    )
    // Images to show in the crop frame, by the ID of the view they're for
    const [previewImages, setPreviewImages] = React.useState<{ [viewId: number]: string }>({})
    const [failedPreviews, setFailedPreviews] = React.useState<{ [viewId: number]: boolean }>({})
    const [isCreating, setIsCreating] = React.useState(false)
    const [createFailed, setCreateFailed] = React.useState(false)
    const [redirectPath, setRedirectPath] = React.useState<string>()
    const isMounted = React.useRef(true)

    React.useEffect(
        () => () => {
            isMounted.current = false
        },
        []
    )

    // Load the views that can be cropped, starting with the one the current view is from
    React.useEffect(() => {
        /**
         * Load the satellite config and select an initial full disk view.
         */
        async function load() {
            const [config, customViews, currentViewId] = await Promise.all([
                ipc.callMain<void, RootSatelliteConfig | undefined>(GET_SATELLITE_CONFIG_CHANNEL),
                ipc.callMain<void, CustomView[]>(GET_CUSTOM_VIEWS_CHANNEL),
                ipc.callMain<void, number | undefined>(GET_CURRENT_VIEW_CHANNEL)
            ])
            if (!isMounted.current) {
                return
            }
            const fullDiskSources = config !== undefined ? getFullDiskSources(config) : []
            if (fullDiskSources.length === 0) {
                setConfigState(LoadingState.failed)
                return
            }
            // If the current view is a custom view, use the view it was cropped from
            const currentConfigViewId =
                customViews.find(view => view.id === currentViewId)?.sourceViewId ?? currentViewId
            const currentSource = fullDiskSources.find(source =>
                source.satellite.views.some(view => view.id === currentConfigViewId)
            )
            setSources(fullDiskSources)
            setSourceViewId((currentSource ?? fullDiskSources[0]).view.id)
            setConfigState(LoadingState.loaded)
        }
        load()
    }, [])

    const selectedSource = sources.find(source => source.view.id === sourceViewId)
    const selectedView = selectedSource?.view
    const previewImage = sourceViewId !== undefined ? previewImages[sourceViewId] : undefined
    const previewFailed = sourceViewId !== undefined && failedPreviews[sourceViewId] === true

    /**
     * Download the image to show in the crop frame for a view.
     *
     * @param view - Full disk view to download the image of
     */
    const loadPreviewImage = React.useCallback(async (view: SatelliteView) => {
        setFailedPreviews(failed => ({ ...failed, [view.id]: false }))
        const dataUrl = await downloadPreviewImage(view)
        if (!isMounted.current) {
            return
        }
        if (dataUrl === undefined) {
            setFailedPreviews(failed => ({ ...failed, [view.id]: true }))
        } else {
            setPreviewImages(images => ({ ...images, [view.id]: dataUrl }))
        }
    }, [])

    // Load the image for the crop frame whenever a view is selected for the first time
    React.useEffect(() => {
        if (selectedView !== undefined && previewImage === undefined) {
            loadPreviewImage(selectedView)
        }
    }, [selectedView, previewImage, loadPreviewImage])

    /**
     * Create the custom view, then go back to the thumbnails with it selected.
     */
    const onConfirm = async () => {
        if (sourceViewId === undefined) {
            return
        }
        setIsCreating(true)
        setCreateFailed(false)
        const customView = await ipc.callMain<CreateCustomViewIpcRequest, CustomView | undefined>(
            CREATE_CUSTOM_VIEW_CHANNEL,
            { sourceViewId, crop }
        )
        if (!isMounted.current) {
            return
        }
        if (customView === undefined) {
            setIsCreating(false)
            setCreateFailed(true)
            return
        }
        setRedirectPath(`/?newView=${customView.id}`)
    }

    if (redirectPath !== undefined) {
        return <Redirect to={redirectPath} />
    }

    // Resolution the wallpaper will have, which is cropped from the highest resolution image
    let resolution: string | undefined
    if (selectedView !== undefined) {
        const [imageWidth, imageHeight] = getLargestImageSource(selectedView).dimensions
        const { width, height } = cropRegionToPixels(crop, imageWidth, imageHeight)
        resolution = `${width} × ${height} pixels`
    }

    return (
        <PageContainer>
            <Typography variant="h6">Choose your custom view</Typography>
            {configState === LoadingState.loaded && (
                <SatelliteSelectContainer>
                    <TextField
                        select
                        fullWidth
                        size="small"
                        variant="outlined"
                        label="Satellite"
                        value={sourceViewId ?? ''}
                        onChange={event => setSourceViewId(Number(event.target.value))}
                    >
                        {sources.map(source => (
                            <MenuItem value={source.view.id} key={source.view.id}>
                                {source.satellite.name}
                            </MenuItem>
                        ))}
                    </TextField>
                </SatelliteSelectContainer>
            )}
            {configState === LoadingState.loaded && (
                <CropFrameContainer>
                    {previewImage !== undefined ? (
                        <CropFrame src={previewImage} crop={crop} onChange={setCrop} />
                    ) : (
                        <CropFramePlaceholder>
                            {previewFailed ? (
                                <>
                                    <Typography variant="body2" color="textSecondary">
                                        Error downloading image
                                    </Typography>
                                    <Button
                                        color="primary"
                                        onClick={() =>
                                            selectedView !== undefined &&
                                            loadPreviewImage(selectedView)
                                        }
                                    >
                                        Try Again
                                    </Button>
                                </>
                            ) : (
                                <CircularProgress />
                            )}
                        </CropFramePlaceholder>
                    )}
                </CropFrameContainer>
            )}
            {configState === LoadingState.loaded && (
                <Typography variant="caption" color="textSecondary" style={{ marginTop: 8 }}>
                    Drag the rectangle to move it, or its handles to resize it
                    {resolution !== undefined && ` (${resolution})`}
                </Typography>
            )}
            <Spacer />
            {configState === LoadingState.loading && <CircularProgress />}
            {configState === LoadingState.failed && (
                <Typography variant="body1" color="textSecondary">
                    Unable to load the satellite views
                </Typography>
            )}
            <Spacer />
            {createFailed && (
                <Typography variant="caption" color="error" style={{ marginBottom: 6 }}>
                    Unable to create the custom view. Please try again.
                </Typography>
            )}
            <ButtonRow>
                <Button onClick={() => setRedirectPath('/')}>Cancel</Button>
                <Button
                    variant="contained"
                    color="primary"
                    disabled={previewImage === undefined || isCreating}
                    onClick={onConfirm}
                >
                    Confirm New View
                </Button>
            </ButtonRow>
        </PageContainer>
    )
}

export default CustomViewPage
