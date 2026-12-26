import { CircularProgress, Dialog } from '@material-ui/core'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import { Redirect, useLocation } from 'react-router-dom'
import styled, { css } from 'styled-components'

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
import { byScheme, bySkin, ink } from '../../skin'
import { Button, Page } from '../ui/controls'
import { Group, PageHeader, Row, RowText } from '../ui/form'
import OnPicture from '../ui/OnPicture'
import CropFrame from './CropFrame'

// Width and height in pixels of the square the full disk image is shown in
const CROP_FRAME_SIZE = 368

// Width in pixels the full disk image in the crop frame should have (2x its displayed width)
const PREVIEW_IMAGE_WIDTH = 2 * CROP_FRAME_SIZE

const Body = styled.div`
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    padding-bottom: 16px;
`

/**
 * Get the arrow shown at the end of a menu, pointing down.
 *
 * @param color - Color of the arrow
 * @returns Image of the arrow, for use as a background
 */
function getMenuArrow(color: string): string {
    return `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' fill='none' stroke='${color}' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 6l4 4 4-4'/%3E%3C/svg%3E")`
}

/**
 * Menu for choosing the satellite, drawn as a button.
 */
const Select = styled.select`
    appearance: none;
    flex: none;
    max-width: 200px;
    margin: 0;
    padding: 0 30px 0 12px;
    border: 0;
    color: inherit;
    font: inherit;
    /* The list of choices is drawn by the system, in the scheme of the app */
    color-scheme: ${props => props.theme.skin.scheme};
    cursor: default;
    background-image: ${byScheme({ dark: getMenuArrow('white'), light: getMenuArrow('black') })};
    background-repeat: no-repeat;
    background-position: right 9px center;
    background-size: 14px 14px;

    &:focus {
        outline: none;
    }

    &:focus-visible {
        outline: 2px solid ${props => props.theme.skin.accent};
        outline-offset: 1px;
    }

    ${bySkin({
        mac: css`
            height: 28px;
            border-radius: 8px;
            background-color: ${byScheme({
                dark: 'rgba(120, 120, 128, 0.32)',
                light: 'rgba(120, 120, 128, 0.2)'
            })};
            font-size: 13px;
        `,
        windows: css`
            height: 32px;
            border: 1px solid ${ink(0.08, 0.07)};
            border-radius: 4px;
            background-color: ${byScheme({
                dark: 'rgba(255, 255, 255, 0.06)',
                light: 'rgba(255, 255, 255, 0.7)'
            })};
        `
    })}
`

/**
 * Square area the crop frame is shown in.
 */
const CropFrameContainer = styled.div`
    position: relative;
    width: ${CROP_FRAME_SIZE}px;
    height: ${CROP_FRAME_SIZE}px;
    margin: 14px auto 0;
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
    gap: 10px;
    border-radius: 10px;
    background-color: black;
    color: ${props => props.theme.skin.textSecondary};
`

/**
 * Small print under the crop frame.
 */
const Hint = styled.p<{ isError?: boolean }>`
    margin: 10px 24px 0;
    color: ${props => (props.isError ? props.theme.skin.danger : props.theme.skin.textSecondary)};
    font-size: 12px;
    line-height: 16px;
    text-align: center;
`

/**
 * Message taking the place of the crop frame while there is nothing to crop.
 */
const Message = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding-top: 120px;
    color: ${props => props.theme.skin.textSecondary};
`

const Spacer = styled.div`
    flex-grow: 1;
`

const ButtonRow = styled.div`
    display: flex;
    flex: none;
    align-items: center;
    gap: 8px;
    padding: 0 16px;
`

/**
 * Button for something that cannot be undone.
 */
const DangerButton = styled(Button)`
    color: ${props => props.theme.skin.danger};
`

const DialogBody = styled.div`
    padding: 20px 20px 16px;
    user-select: none;

    h2 {
        margin: 0;
        font-size: 15px;
        line-height: 20px;
        font-weight: 600;
    }

    p {
        margin: 6px 0 16px;
        color: ${props => props.theme.skin.textSecondary};
    }
`

const DialogButtons = styled.div`
    display: flex;
    justify-content: flex-end;
    gap: 8px;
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

    /**
     * Go back to the views without saving, to the view that was being edited
     * if there is one.
     */
    const cancel = () => setRedirectPath(editViewId !== undefined ? `/?newView=${editViewId}` : '/')

    return (
        <Page>
            <PageHeader
                title={isEditing ? 'Edit custom view' : 'New custom view'}
                onBack={cancel}
                backLabel="Cancel"
            />
            <Body>
                {configState === LoadingState.loaded && (
                    <Group>
                        <Row>
                            <RowText>Satellite</RowText>
                            <Select
                                aria-label="Satellite"
                                value={sourceViewId ?? ''}
                                onChange={event => setSourceViewId(Number(event.target.value))}
                            >
                                {sources.map(source => (
                                    <option value={source.view.id} key={source.view.id}>
                                        {source.satellite.name}
                                    </option>
                                ))}
                            </Select>
                        </Row>
                    </Group>
                )}
                {configState === LoadingState.loaded && (
                    <CropFrameContainer>
                        {previewImage !== undefined ? (
                            <CropFrame src={previewImage} crop={crop} onChange={setCrop} />
                        ) : (
                            <OnPicture>
                                <CropFramePlaceholder>
                                    {previewFailed ? (
                                        <>
                                            Couldn’t download the image
                                            <Button
                                                onClick={() =>
                                                    selectedView !== undefined &&
                                                    loadPreviewImage(selectedView)
                                                }
                                            >
                                                Try again
                                            </Button>
                                        </>
                                    ) : (
                                        <CircularProgress size={28} />
                                    )}
                                </CropFramePlaceholder>
                            </OnPicture>
                        )}
                    </CropFrameContainer>
                )}
                {configState === LoadingState.loaded && (
                    <Hint>
                        Drag the rectangle to move it, or its handles to resize it.
                        {resolution !== undefined && (
                            <>
                                <br />
                                The wallpaper will be {resolution}.
                            </>
                        )}
                    </Hint>
                )}
                {configState === LoadingState.loading && (
                    <Message>
                        <CircularProgress size={28} />
                    </Message>
                )}
                {configState === LoadingState.failed && (
                    <Message>Unable to load the satellite views</Message>
                )}
                <Spacer />
                {saveFailed && (
                    <Hint isError style={{ margin: '0 24px 10px' }}>
                        Unable to {isEditing ? 'save' : 'create'} the custom view. Please try again.
                    </Hint>
                )}
                <ButtonRow>
                    {editedView !== undefined && (
                        <DangerButton
                            variant="plain"
                            disabled={isSaving}
                            onClick={() => setIsDeleteDialogOpen(true)}
                        >
                            Delete
                        </DangerButton>
                    )}
                    <Spacer />
                    <Button onClick={cancel}>Cancel</Button>
                    <Button
                        variant="primary"
                        disabled={
                            previewImage === undefined ||
                            isSaving ||
                            (isEditing && editedView === undefined)
                        }
                        onClick={onConfirm}
                    >
                        {isEditing ? 'Save changes' : 'Create view'}
                    </Button>
                </ButtonRow>
            </Body>
            <Dialog open={isDeleteDialogOpen} onClose={() => setIsDeleteDialogOpen(false)}>
                <DialogBody>
                    <h2>Delete {editedView?.name}?</h2>
                    <p>
                        If this view is on your desktop, the wallpaper will go back to the Full Disk
                        view from the same satellite.
                    </p>
                    <DialogButtons>
                        <Button onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                        <DangerButton onClick={onDelete}>Delete</DangerButton>
                    </DialogButtons>
                </DialogBody>
            </Dialog>
        </Page>
    )
}

export default CustomViewPage
