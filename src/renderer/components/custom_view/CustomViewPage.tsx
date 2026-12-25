import {
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    MenuItem,
    TextField,
    Typography
} from '@material-ui/core'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import { Redirect, useLocation } from 'react-router-dom'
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
    isFullDiskView,
    UpdateCustomViewIpcRequest
} from '../../../shared/custom_views'
import {
    CREATE_CUSTOM_VIEW_CHANNEL,
    DELETE_CUSTOM_VIEW_CHANNEL,
    DOWNLOAD_THUMBNAIL_CHANNEL,
    GET_CURRENT_VIEW_CHANNEL,
    GET_CUSTOM_VIEWS_CHANNEL,
    GET_SATELLITE_CONFIG_CHANNEL,
    UPDATE_CUSTOM_VIEW_CHANNEL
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
 * Also used to change or delete an existing custom view, when its ID is passed
 * as the `edit` query parameter.
 *
 * @returns Custom view page
 */
const CustomViewPage: React.FC = () => {
    const editParam = new URLSearchParams(useLocation().search).get('edit')
    const editViewId = editParam !== null ? Number(editParam) : undefined
    const isEditing = editViewId !== undefined
    // The custom view being edited, once it has been loaded
    const [editedView, setEditedView] = React.useState<CustomView>()
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false)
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
    const [isSaving, setIsSaving] = React.useState(false)
    const [saveFailed, setSaveFailed] = React.useState(false)
    const [redirectPath, setRedirectPath] = React.useState<string>()
    const isMounted = React.useRef(true)

    React.useEffect(
        () => () => {
            isMounted.current = false
        },
        []
    )

    // Load the views that can be cropped, starting with the one the view being edited (or
    // otherwise the current view) is from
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
            let editing: CustomView | undefined
            if (editViewId !== undefined) {
                editing = customViews.find(view => view.id === editViewId)
                // Nothing to edit: the view has been deleted
                if (editing === undefined) {
                    setRedirectPath('/')
                    return
                }
                setEditedView(editing)
                setCrop(editing.crop)
            }
            // If the current view is a custom view, use the view it was cropped from
            const currentConfigViewId =
                editing?.sourceViewId ??
                customViews.find(view => view.id === currentViewId)?.sourceViewId ??
                currentViewId
            const currentSource = fullDiskSources.find(source =>
                source.satellite.views.some(view => view.id === currentConfigViewId)
            )
            setSources(fullDiskSources)
            setSourceViewId((currentSource ?? fullDiskSources[0]).view.id)
            setConfigState(LoadingState.loaded)
        }
        load()
    }, [editViewId])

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
     * Create the custom view (or save the changes to the one being edited), then
     * go back to the thumbnails and show it there.
     */
    const onConfirm = async () => {
        if (sourceViewId === undefined || (isEditing && editedView === undefined)) {
            return
        }
        setIsSaving(true)
        setSaveFailed(false)
        const customView =
            editedView !== undefined
                ? await ipc.callMain<UpdateCustomViewIpcRequest, CustomView | undefined>(
                      UPDATE_CUSTOM_VIEW_CHANNEL,
                      { viewId: editedView.id, sourceViewId, crop }
                  )
                : await ipc.callMain<CreateCustomViewIpcRequest, CustomView | undefined>(
                      CREATE_CUSTOM_VIEW_CHANNEL,
                      { sourceViewId, crop }
                  )
        if (!isMounted.current) {
            return
        }
        if (customView === undefined) {
            setIsSaving(false)
            setSaveFailed(true)
            return
        }
        setRedirectPath(`/?newView=${customView.id}`)
    }

    /**
     * Delete the custom view being edited, then go back to the thumbnails.
     */
    const onDelete = async () => {
        if (editedView === undefined) {
            return
        }
        setIsDeleteDialogOpen(false)
        setIsSaving(true)
        await ipc.callMain<number, boolean>(DELETE_CUSTOM_VIEW_CHANNEL, editedView.id)
        if (isMounted.current) {
            setRedirectPath('/')
        }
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
            <Typography variant="h6">
                {isEditing ? 'Edit your custom view' : 'Choose your custom view'}
            </Typography>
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
            {saveFailed && (
                <Typography variant="caption" color="error" style={{ marginBottom: 6 }}>
                    Unable to {isEditing ? 'save' : 'create'} the custom view. Please try again.
                </Typography>
            )}
            <ButtonRow>
                {editedView !== undefined && (
                    <Button
                        color="secondary"
                        disabled={isSaving}
                        onClick={() => setIsDeleteDialogOpen(true)}
                    >
                        Delete
                    </Button>
                )}
                <Button
                    onClick={() =>
                        // Back to the view that was being edited, if any
                        setRedirectPath(editViewId !== undefined ? `/?newView=${editViewId}` : '/')
                    }
                >
                    Cancel
                </Button>
                <Button
                    variant="contained"
                    color="primary"
                    disabled={
                        previewImage === undefined ||
                        isSaving ||
                        (isEditing && editedView === undefined)
                    }
                    onClick={onConfirm}
                >
                    {isEditing ? 'Save Changes' : 'Confirm New View'}
                </Button>
            </ButtonRow>
            <Dialog open={isDeleteDialogOpen} onClose={() => setIsDeleteDialogOpen(false)}>
                <DialogTitle>Delete {editedView?.name}?</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        If this view is on your desktop, the wallpaper will go back to the Full Disk
                        view from the same satellite.
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                    <Button color="secondary" onClick={onDelete}>
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>
        </PageContainer>
    )
}

export default CustomViewPage
