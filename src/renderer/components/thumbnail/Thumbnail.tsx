import AsyncLock from 'async-lock'
import { ipcRenderer } from 'electron'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import electronLog from 'electron-log'
import moment, { Moment } from 'moment'
import * as React from 'react'
import styled, { css, keyframes } from 'styled-components'

import { DownloadedThumbnailIpc, DownloadThumbnailIpcRequest } from '../../../shared'
import { CropRegion } from '../../../shared/custom_views'
import { ViewKind } from '../../../shared/gallery'
import {
    DOWNLOAD_THUMBNAIL_CHANNEL,
    GET_VIEW_DOWNLOAD_TIME,
    VIEW_DOWNLOAD_PROGRESS,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../../shared/IpcDefinitions'
import { t } from '../../../shared/localization'
import { bySkin, ink, SKIN_NAME } from '../../skin'
import { IconButton } from '../ui/controls'
import { CheckIcon, InfoIcon, PencilIcon, RefreshIcon, WarningIcon } from '../ui/icons'
import OnPicture from '../ui/OnPicture'
import ViewDetailsDialog from './ViewDetailsDialog'

ipcRenderer.setMaxListeners(40)
const log = electronLog.scope('thumbnail-component')

interface IsSelectedStyleProps {
    readonly isSelected: boolean
}

/**
 * Buttons for a view, shown at the top of its picture while the pointer is over
 * it (or while one of them has the keyboard focus).
 */
const Actions = styled.div`
    position: absolute;
    top: ${bySkin({ mac: '8px', windows: '6px' })};
    right: ${bySkin({ mac: '8px', windows: '6px' })};
    z-index: 2;
    display: flex;
    gap: ${bySkin({ mac: '6px', windows: '4px' })};
    opacity: 0;
    transition: opacity 120ms;
`

/**
 * Check mark on the picture of the view that is on the desktop.
 */
const SelectedBadge = styled.span`
    position: absolute;
    z-index: 1;
    display: grid;
    place-items: center;
    background: ${props => props.theme.skin.accent};
    color: ${props => props.theme.skin.onAccent};
    transition: opacity 120ms;

    ${bySkin({
        mac: css`
            top: 8px;
            right: 8px;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
        `,
        windows: css`
            top: 6px;
            right: 6px;
            width: 20px;
            height: 20px;
            border-radius: 4px;
        `
    })}
`

/**
 * A view in the gallery: its picture and its name. Clicking it puts the view
 * on the desktop.
 */
const Tile = styled.div<IsSelectedStyleProps>`
    position: relative;
    display: block;
    min-width: 0;
    text-align: left;

    &[hidden] {
        display: none;
    }

    &:focus {
        outline: none;
    }

    &:hover ${Actions}, &:focus-within ${Actions} {
        opacity: 1;
    }

    /* The buttons take the corner the check mark is in */
    &:hover ${SelectedBadge}, &:focus-within ${SelectedBadge} {
        opacity: 0;
    }
`

/**
 * Picture of the view, with a ring around it if the view is on the desktop.
 */
const Picture = styled.div<IsSelectedStyleProps>`
    position: relative;
    overflow: hidden;
    background: #000000;
    /* Words on the picture are white, whichever scheme the app is in */
    color: #ffffff;
    border-radius: ${props => props.theme.skin.tileRadius};
    outline-style: solid;
    outline-color: ${props => (props.isSelected ? props.theme.skin.accent : 'transparent')};
    outline-offset: 2px;
    transition: outline-color 150ms, box-shadow 150ms;

    ${bySkin({
        mac: css`
            height: 125px;
            outline-width: 3px;
            box-shadow: 0 0 0 1px ${ink(0.1)};
        `,
        windows: css`
            height: 126px;
            outline-width: 2px;
        `
    })}

    ${Tile}:focus-visible & {
        box-shadow: 0 0 0 2px ${props => props.theme.skin.text};
    }
`

interface ImageStyleProps {
    /**
     * Show the whole image, rather than filling the picture with it
     */
    readonly showWhole: boolean
}

const Image = styled.img<ImageStyleProps>`
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    object-fit: ${props => (props.showWhole ? 'contain' : 'cover')};
    /* Keeps the Earth of a full disk view clear of the edge */
    padding: ${props => (props.showWhole ? '5px 0' : '0')};
`

/**
 * Names of the satellite and the view, written over the bottom of the picture
 * (the macOS look).
 */
const OverlayLabel = styled.div`
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 24px 10px 8px;
    background: linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.74));
    font-size: 13px;
    line-height: 16px;
    font-weight: 600;
    pointer-events: none;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;

    small {
        display: block;
        font-size: 10.5px;
        line-height: 13px;
        opacity: 0.78;
        overflow: hidden;
        text-overflow: ellipsis;
    }
`

/**
 * Names of the view and the satellite, written under the picture (the Windows
 * look).
 */
const CaptionLabel = styled.div<IsSelectedStyleProps>`
    margin-top: 5px;
    font-weight: ${props => (props.isSelected ? 600 : 400)};
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;

    small {
        display: block;
        color: ${props => props.theme.skin.textSecondary};
        font-size: 12px;
        line-height: 16px;
        font-weight: 400;
        overflow: hidden;
        text-overflow: ellipsis;
    }
`

/**
 * Label on the picture of a view that is showing an image from an earlier day.
 */
const BackupBadge = styled.span`
    position: absolute;
    z-index: 1;
    font-weight: 600;
    pointer-events: none;

    ${bySkin({
        mac: css`
            top: 8px;
            left: 8px;
            padding: 2px 7px;
            border-radius: 999px;
            background: rgba(255, 159, 10, 0.92);
            color: #201400;
            font-size: 10.5px;
            line-height: 14px;
        `,
        windows: css`
            top: 6px;
            left: 6px;
            padding: 1px 6px;
            border-radius: 4px;
            background: #fce100;
            color: #1a1700;
            font-size: 11px;
            line-height: 16px;
        `
    })}
`

const shimmer = keyframes`
    from {
        opacity: 0.35;
    }
    to {
        opacity: 0.9;
    }
`

/**
 * Stands in for the image while it is being downloaded.
 */
const LoadingPlaceholder = styled.div`
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    background: linear-gradient(135deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.12));
    animation: ${shimmer} 900ms ease-in-out infinite alternate;

    @media (prefers-reduced-motion: reduce) {
        animation: none;
    }
`

/**
 * Stands in for an image that could not be downloaded.
 */
const FailedPlaceholder = styled.div`
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    height: ${bySkin({ mac: '76px', windows: '100%' })};
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    color: ${props => props.theme.skin.textTertiary};
    font-size: 11px;
    line-height: 14px;
`

const indeterminate = keyframes`
    from {
        transform: translateX(-100%);
    }
    to {
        transform: translateX(250%);
    }
`

interface ProgressProps {
    /**
     * Progress from 0 to 100, or -1 while it is not known
     */
    readonly percentage: number
}

/**
 * Line along the bottom of the picture, filling up as a new image for the
 * desktop is downloaded.
 */
const Progress = styled.div<ProgressProps>`
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 1;
    height: 3px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.22);

    &::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        background: ${props => props.theme.skin.accent};
        ${props =>
            props.percentage < 0
                ? css`
                      width: 40%;
                      animation: ${indeterminate} 1.2s ease-in-out infinite;
                  `
                : css`
                      width: ${Math.min(100, props.percentage)}%;
                      transition: width 200ms;
                  `}
    }
`

enum ThumbnailLoadingState {
    loading,
    loaded,
    failed
}

/**
 * How a view is doing, as far as its thumbnail knows.
 */
export interface ThumbnailStatus {
    isBackup?: boolean
    failed: boolean
}

interface CachedImage {
    dataUrl: string
    expiration: Moment
    isBackup?: boolean
    timeTaken?: Moment
    etag?: string
}

const lock = new AsyncLock()

interface ThumbnailProps {
    id: number
    src: string
    /**
     * Full name of the view, with the name of its satellite
     */
    name: string
    satelliteName: string
    viewName: string
    kind: ViewKind
    description?: string
    updateInterval: number
    /**
     * Region of the image at `src` to show (for custom views)
     */
    crop?: CropRegion
    /**
     * Whether the view is the one on the desktop
     */
    isSelected: boolean
    /**
     * Whether the view is left out of the gallery by the filter that is
     * chosen. It is kept up to date all the same.
     */
    isHidden: boolean
    /**
     * Changes whenever the user asks for everything to be refreshed
     */
    refreshToken: number
    onClick: (id: number) => void
    onReloadView: () => void
    /**
     * Called when the user asks to change or delete the view (given for custom
     * views only)
     */
    onEdit?: () => void
    /**
     * Called when it becomes known how the view is doing
     */
    onStatusChange?: (id: number, status: ThumbnailStatus) => void
}

interface ThumbnailState {
    b64Image?: string
    isBackup?: boolean
    timeTaken?: Moment
    timeDownloaded?: Moment
    loadingState: ThumbnailLoadingState
    cancelVisibilityChangeSub?: () => void
    cancelProgressChangeSub?: () => void
    downloadPercentage?: number
    /**
     * Whether the dialog with the details of the view is open
     */
    areDetailsVisible: boolean
}

const thumbnailCache: { [key: number]: CachedImage | undefined } = {}

export default class Thumbnail extends React.Component<ThumbnailProps, ThumbnailState> {
    constructor(props: ThumbnailProps) {
        super(props)

        this.state = {
            loadingState: ThumbnailLoadingState.loading,
            areDetailsVisible: false
        }

        this.updateUnsafe = this.updateUnsafe.bind(this)
        this.update = this.update.bind(this)
        this.updateTimeDownloaded = this.updateTimeDownloaded.bind(this)
        this.showDetails = this.showDetails.bind(this)
        this.onKeyDown = this.onKeyDown.bind(this)
    }

    async componentDidMount(): Promise<void> {
        const cancelVisChange = ipc.answerMain<boolean>(
            VISIBILITY_CHANGE_ALERT_CHANNEL,
            visible => {
                if (visible) {
                    this.update()
                }
            }
        )
        const cancelProgressChange = ipc.answerMain<number | undefined>(
            `${VIEW_DOWNLOAD_PROGRESS}_${this.props.id}`,
            percentage => {
                // Delay before resetting to give time for background to change
                if (percentage === undefined) {
                    setTimeout(() => {
                        this.setState({ downloadPercentage: percentage })
                    }, 400)
                } else {
                    this.setState({ downloadPercentage: percentage })
                }
            }
        )
        this.setState({
            cancelVisibilityChangeSub: cancelVisChange,
            cancelProgressChangeSub: cancelProgressChange
        })
        await this.update()
    }

    async componentDidUpdate(prevProps: ThumbnailProps, prevState: ThumbnailState): Promise<void> {
        if (
            prevState.loadingState !== this.state.loadingState ||
            prevState.isBackup !== this.state.isBackup
        ) {
            this.reportStatus()
        }
        if (prevProps.refreshToken !== this.props.refreshToken) {
            // Have the image checked for a newer one, even if it was only just downloaded
            const cachedImage = thumbnailCache[this.props.id]
            if (cachedImage !== undefined) {
                cachedImage.expiration = moment.utc()
            }
            await this.update()
        }
    }

    async componentWillUnmount(): Promise<void> {
        if (this.state.cancelVisibilityChangeSub !== undefined) {
            this.state.cancelVisibilityChangeSub()
        }
        if (this.state.cancelProgressChangeSub !== undefined) {
            this.state.cancelProgressChangeSub()
        }
    }

    /**
     * Handle a key being pressed while the view has the keyboard focus.
     *
     * @param event - Key press
     */
    private onKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
        // Not for keys pressed on the buttons inside the view
        if (event.target !== event.currentTarget) {
            return
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            this.props.onClick(this.props.id)
        }
    }

    /**
     * Let the gallery know how the view is doing.
     */
    private reportStatus(): void {
        if (this.props.onStatusChange !== undefined) {
            this.props.onStatusChange(this.props.id, {
                isBackup: this.state.isBackup,
                failed: this.state.loadingState === ThumbnailLoadingState.failed
            })
        }
    }

    /**
     * Open the dialog with the details of the view.
     */
    private showDetails(): void {
        this.setState({ areDetailsVisible: true })
        this.updateTimeDownloaded()
    }

    /**
     * Update the time the image was last downloaded from main.
     */
    private async updateTimeDownloaded(): Promise<void> {
        const timeDownloaded = await ipc.callMain<number, number | undefined>(
            GET_VIEW_DOWNLOAD_TIME,
            this.props.id
        )
        if (timeDownloaded !== undefined) {
            this.setState({ timeDownloaded: moment(timeDownloaded) })
        }
    }

    /**
     * Update the thumbnail with no concurrent locking mechanism.
     */
    private async updateUnsafe(): Promise<void> {
        const cachedImage = thumbnailCache[this.props.id] ?? undefined
        // If no image in state, try to get from cache
        if (this.state.b64Image === undefined) {
            if (cachedImage !== undefined) {
                // Set the cached image
                this.setState({
                    loadingState: ThumbnailLoadingState.loaded,
                    b64Image: cachedImage.dataUrl,
                    isBackup: cachedImage.isBackup,
                    timeTaken: cachedImage.timeTaken
                })
            } else {
                // Set the loading animation
                this.setState({
                    loadingState: ThumbnailLoadingState.loading
                })
            }
        }
        // If there's a cached image that's in date, it has already been set; nothing to do
        if (cachedImage !== undefined && moment.utc().diff(cachedImage.expiration, 'seconds') < 0) {
            return
        }
        // Fetch a new image
        const response = await ipc.callMain<DownloadThumbnailIpcRequest, DownloadedThumbnailIpc>(
            DOWNLOAD_THUMBNAIL_CHANNEL,
            { url: this.props.src, etag: cachedImage?.etag, crop: this.props.crop }
        )
        const newExpiration = moment(moment.utc().add(5, 'minutes'))
        // If not modified, update expiration and exit
        if (response.isModified === false) {
            ;(cachedImage as CachedImage).expiration = newExpiration
            return
        }
        // If download failed, report and exit
        if (response.dataUrl === undefined) {
            this.setState({ loadingState: ThumbnailLoadingState.failed })
            return
        }
        // Update cache and state
        const momentTaken =
            response.timeTaken !== undefined ? moment(response.timeTaken) : undefined
        thumbnailCache[this.props.id] = {
            dataUrl: response.dataUrl,
            expiration: newExpiration,
            etag: response.etag,
            isBackup: response.isBackup,
            timeTaken: momentTaken
        }
        this.setState({
            loadingState: ThumbnailLoadingState.loaded,
            b64Image: response.dataUrl,
            isBackup: response.isBackup,
            timeTaken: momentTaken
        })
    }

    /**
     * Update the thumbnail with a locking mechanism.
     */
    async update(): Promise<void> {
        await lock.acquire(this.props.id.toString(), async () => {
            await this.updateUnsafe()
        })
    }

    public render(): React.ReactNode {
        const {
            id,
            name,
            satelliteName,
            viewName,
            kind,
            description,
            isSelected,
            isHidden,
            onClick,
            onReloadView,
            onEdit
        } = this.props
        const { loadingState, b64Image, isBackup, downloadPercentage } = this.state
        const isMac = SKIN_NAME === 'mac'

        return (
            <Tile
                isSelected={isSelected}
                hidden={isHidden}
                data-view-id={id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${satelliteName}, ${viewName}`}
                onClick={() => onClick(id)}
                onKeyDown={this.onKeyDown}
            >
                <Picture isSelected={isSelected}>
                    {loadingState === ThumbnailLoadingState.loading && <LoadingPlaceholder />}
                    {loadingState === ThumbnailLoadingState.loaded && (
                        <Image src={b64Image ?? ''} alt="" showWhole={kind === 'full-disk'} />
                    )}
                    {loadingState === ThumbnailLoadingState.failed && (
                        <OnPicture>
                            <FailedPlaceholder>
                                <WarningIcon size={18} />
                                {t('Couldn’t load')}
                            </FailedPlaceholder>
                        </OnPicture>
                    )}
                    {isMac && (
                        <OverlayLabel>
                            <small>{satelliteName}</small>
                            {viewName}
                        </OverlayLabel>
                    )}
                    {isBackup === true && <BackupBadge>{t('Backup image')}</BackupBadge>}
                    {isSelected && (
                        <SelectedBadge>
                            <CheckIcon size={14} />
                        </SelectedBadge>
                    )}
                    <OnPicture>
                        <Actions>
                            {isSelected && (
                                <IconButton
                                    small
                                    aria-label={t('Download the latest image')}
                                    title={t('Download the latest image')}
                                    onClick={event => {
                                        event.stopPropagation()
                                        onReloadView()
                                        this.update()
                                    }}
                                >
                                    <RefreshIcon size={13} />
                                </IconButton>
                            )}
                            {onEdit !== undefined && (
                                <IconButton
                                    small
                                    aria-label={t('Change or delete this view')}
                                    title={t('Change or delete this view')}
                                    onClick={event => {
                                        event.stopPropagation()
                                        onEdit()
                                    }}
                                >
                                    <PencilIcon size={13} />
                                </IconButton>
                            )}
                            <IconButton
                                small
                                aria-label={t('Image details')}
                                title={t('Image details')}
                                onClick={event => {
                                    event.stopPropagation()
                                    this.showDetails()
                                }}
                            >
                                <InfoIcon size={13} />
                            </IconButton>
                        </Actions>
                    </OnPicture>
                    {isSelected && downloadPercentage !== undefined && (
                        <Progress percentage={downloadPercentage} />
                    )}
                </Picture>
                {!isMac && (
                    <CaptionLabel isSelected={isSelected}>
                        {viewName}
                        <small>
                            {satelliteName}
                            {isSelected ? ` · ${t('on your desktop')}` : ''}
                        </small>
                    </CaptionLabel>
                )}
                <ViewDetailsDialog
                    visible={this.state.areDetailsVisible}
                    onClose={() => this.setState({ areDetailsVisible: false })}
                    viewTitle={name}
                    viewDescription={description}
                    updateInterval={this.props.updateInterval}
                    downloaded={this.state.timeDownloaded}
                    imageTaken={this.state.timeTaken}
                    isBackup={isBackup}
                    failed={loadingState === ThumbnailLoadingState.failed}
                />
            </Tile>
        )
    }
}
