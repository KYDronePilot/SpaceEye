import { CircularProgress, Dialog } from '@material-ui/core'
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
import { t } from '../../../shared/localization'
import { Button, Page } from '../ui/controls'
import { Group, PageHeader, Row, RowText, Select } from '../ui/form'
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

    // Says the resolution the wallpaper will have, which is cropped from the highest resolution
    // image
    let resolutionNote: string | undefined
    if (selectedView !== undefined) {
        const [imageWidth, imageHeight] = getLargestImageSource(selectedView).dimensions
        const { width, height } = cropRegionToPixels(crop, imageWidth, imageHeight)
        resolutionNote = t('The wallpaper will be {width} × {height} pixels.', { width, height })
    }

    /**
     * Go back to the views without saving, to the view that was being edited
     * if there is one.
     */
    const cancel = () => setRedirectPath(editViewId !== undefined ? `/?newView=${editViewId}` : '/')

    return (
        <Page>
            <PageHeader
                title={isEditing ? t('Edit custom view') : t('New custom view')}
                onBack={cancel}
                backLabel={t('Cancel')}
            />
            <Body>
                {configState === LoadingState.loaded && (
                    <Group>
                        <Row>
                            <RowText>{t('Satellite')}</RowText>
                            <Select
                                aria-label={t('Satellite')}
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
                                            {t('Couldn’t download the image')}
                                            <Button
                                                onClick={() =>
                                                    selectedView !== undefined &&
                                                    loadPreviewImage(selectedView)
                                                }
                                            >
                                                {t('Try again')}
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
                        {t('Drag the rectangle to move it, or its handles to resize it.')}
                        {resolutionNote !== undefined && (
                            <>
                                <br />
                                {resolutionNote}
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
                    <Message>{t('Unable to load the satellite views')}</Message>
                )}
                <Spacer />
                {saveFailed && (
                    <Hint isError style={{ margin: '0 24px 10px' }}>
                        {isEditing
                            ? t('Unable to save the custom view. Please try again.')
                            : t('Unable to create the custom view. Please try again.')}
                    </Hint>
                )}
                <ButtonRow>
                    {editedView !== undefined && (
                        <DangerButton
                            variant="plain"
                            disabled={isSaving}
                            onClick={() => setIsDeleteDialogOpen(true)}
                        >
                            {t('Delete')}
                        </DangerButton>
                    )}
                    <Spacer />
                    <Button onClick={cancel}>{t('Cancel')}</Button>
                    <Button
                        variant="primary"
                        disabled={
                            previewImage === undefined ||
                            isSaving ||
                            (isEditing && editedView === undefined)
                        }
                        onClick={onConfirm}
                    >
                        {isEditing ? t('Save changes') : t('Create view')}
                    </Button>
                </ButtonRow>
            </Body>
            <Dialog open={isDeleteDialogOpen} onClose={() => setIsDeleteDialogOpen(false)}>
                <DialogBody>
                    <h2>{t('Delete {name}?', { name: editedView?.name ?? '' })}</h2>
                    <p>
                        {t(
                            'If this view is on your desktop, the wallpaper will go back to the Full Disk view from the same satellite.'
                        )}
                    </p>
                    <DialogButtons>
                        <Button onClick={() => setIsDeleteDialogOpen(false)}>{t('Cancel')}</Button>
                        <DangerButton onClick={onDelete}>{t('Delete')}</DangerButton>
                    </DialogButtons>
                </DialogBody>
            </Dialog>
        </Page>
    )
}

export default CustomViewPage
