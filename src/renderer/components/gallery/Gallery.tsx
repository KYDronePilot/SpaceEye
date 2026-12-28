import 'simplebar/dist/simplebar.min.css'

import { CircularProgress } from '@material-ui/core'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import SimpleBar from 'simplebar-react'
import styled, { css } from 'styled-components'

import { RootSatelliteConfig } from '../../../shared/config_types'
import {
    CropRegion,
    CustomView,
    getImageSourceWithWidth,
    getLargestImageSource,
    isFullDiskView
} from '../../../shared/custom_views'
import {
    getViewFilterLabel,
    matchesViewFilter,
    VIEW_FILTERS,
    ViewFilter,
    ViewKind
} from '../../../shared/gallery'
import {
    GET_CURRENT_VIEW_CHANNEL,
    GET_CUSTOM_VIEWS_CHANNEL,
    GET_SATELLITE_CONFIG_CHANNEL,
    RELOAD_VIEW,
    SET_WALLPAPER_CHANNEL,
    VISIBILITY_CHANGE_ALERT_CHANNEL
} from '../../../shared/IpcDefinitions'
import { t, translateViewName } from '../../../shared/localization'
import { bySkin, ink } from '../../skin'
import Thumbnail, { ThumbnailStatus } from '../thumbnail/Thumbnail'
import { Button, Page, Tabs } from '../ui/controls'
import { PlusIcon } from '../ui/icons'
import GalleryHeader from './GalleryHeader'
import StatusBar from './StatusBar'
import { useViewDownload } from './useViewDownload'

// Width in pixels a custom view's thumbnail should have after cropping (2x its displayed width)
const CUSTOM_THUMBNAIL_WIDTH = 420

// Don't download images much wider than this just to crop a thumbnail out of them
const CUSTOM_THUMBNAIL_MAX_SOURCE_WIDTH = 2500

/**
 * Information about a thumbnail to display.
 */
interface ThumbnailInformation {
    satelliteId: number
    viewId: number
    imageId: number
    /**
     * Full name of the view, with the name of its satellite
     */
    name: string
    satelliteName: string
    /**
     * Name of the view, in the user's language
     */
    viewName: string
    kind: ViewKind
    description?: string
    updateInterval: number
    url: string
    dimensions: [number, number]
    crop?: CropRegion
}

/**
 * Get the thumbnails to show for a satellite config and the user's custom views.
 *
 * @param satelliteConfig - Satellites and their views
 * @param customViews - Views the user has made
 * @returns Thumbnails, in the order they are shown
 */
function getThumbnailInformation(
    satelliteConfig: RootSatelliteConfig,
    customViews: CustomView[]
): ThumbnailInformation[] {
    const thumbnails: ThumbnailInformation[] = []

    for (const satellite of satelliteConfig.satellites) {
        for (const view of satellite.views) {
            // The config names its views in English
            const viewName = translateViewName(view.name)
            for (const imageSource of view.imageSources) {
                if (imageSource.isThumbnail) {
                    thumbnails.push({
                        satelliteId: satellite.id,
                        viewId: view.id,
                        imageId: imageSource.id,
                        name: `${satellite.name} - ${viewName}`,
                        satelliteName: satellite.name,
                        viewName,
                        kind: isFullDiskView(view) ? 'full-disk' : 'region',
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
    for (const customView of customViews) {
        for (const satellite of satelliteConfig.satellites) {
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
                    satelliteName: satellite.name,
                    viewName: customView.name,
                    kind: 'custom',
                    description: t('Custom view of {satellite}', { satellite: satellite.name }),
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
 * Holds the choice of which views to list.
 */
const FilterBar = styled.div`
    flex: none;
    margin: ${bySkin({ mac: '0 16px 12px', windows: '0 8px 8px' })};
`

/**
 * Space the grid of views scrolls in.
 */
const ScrollArea = styled.div`
    position: relative;
    flex: 1;
    min-height: 0;
`

const ScrollableContainer = styled(SimpleBar)`
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;

    .simplebar-track.simplebar-vertical {
        width: 9px;
        /* Stops short of the bar floating over the bottom of the views on macOS */
        bottom: ${bySkin({ mac: '64px', windows: '0' })};
    }

    .simplebar-scrollbar::before {
        background-color: ${ink(0.5, 0.4)};
    }
`

/**
 * Grid of views, two to a row.
 */
const ViewGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));

    &[hidden] {
        display: none;
    }

    ${bySkin({
        mac: css`
            gap: 12px;
            /* Leaves room at the bottom for the bar floating over the views */
            padding: 5px 16px 74px;
        `,
        windows: css`
            gap: 14px 8px;
            padding: 3px 16px 14px;
        `
    })}

    /* Leaves room for a prompt floating over the bottom of the views, which is taller */
    ${Page}:has([data-floating-prompt]) & {
        padding-bottom: ${bySkin({ mac: '140px', windows: '100px' })};
    }
`

/**
 * Message taking the place of the views, when there are none to show.
 */
const Message = styled.div`
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    /* The room at the bottom keeps the shadow of a button from being cut off */
    padding: 72px 40px 24px;
    text-align: center;
    color: ${props => props.theme.skin.textSecondary};

    strong {
        color: ${props => props.theme.skin.text};
        font-weight: 600;
    }

    button {
        margin-top: 10px;
    }
`

// Filter last chosen, kept for as long as the app is running
let lastFilter: ViewFilter = 'all'

export interface GalleryProps {
    /**
     * ID of a view to scroll to once the views are loaded
     */
    scrollToViewId?: number

    /**
     * Called when the user asks to change or delete a custom view
     */
    onEditCustomView: (viewId: number) => void

    /**
     * Called when the user asks to make a custom view
     */
    onNewCustomView: () => void

    onOpenSettings: () => void
}

/**
 * The views to choose from, with the one that is on the desktop marked.
 *
 * @param props - What to do when the user asks to go to another page
 * @returns Gallery
 */
const Gallery: React.FC<GalleryProps> = props => {
    const { scrollToViewId, onEditCustomView, onNewCustomView, onOpenSettings } = props
    // Kept together, so that the views are never drawn with one but not the other
    const [views, setViews] = React.useState<{
        satelliteConfig?: RootSatelliteConfig
        customViews: CustomView[]
    }>({ customViews: [] })
    const { satelliteConfig, customViews } = views
    const [selectedId, setSelectedId] = React.useState<number | undefined>(undefined)
    const [filter, setFilter] = React.useState<ViewFilter>(() =>
        // A view that was just made must be among the views that are listed
        scrollToViewId !== undefined && !matchesViewFilter(lastFilter, 'custom')
            ? 'all'
            : lastFilter
    )
    const [statuses, setStatuses] = React.useState<{ [viewId: number]: ThumbnailStatus }>({})
    const [refreshToken, setRefreshToken] = React.useState(0)
    const gridRef = React.useRef<HTMLDivElement>(null)
    const scrollAreaRef = React.useRef<HTMLDivElement>(null)
    const download = useViewDownload(selectedId)

    /**
     * Update the satellite config, custom views, and current view.
     */
    const update = React.useCallback(async () => {
        const [configResponse, customViewsResponse, currentViewResponse] = await Promise.all([
            ipc.callMain<void, RootSatelliteConfig>(GET_SATELLITE_CONFIG_CHANNEL),
            ipc.callMain<void, CustomView[]>(GET_CUSTOM_VIEWS_CHANNEL),
            ipc.callMain<void, number | undefined>(GET_CURRENT_VIEW_CHANNEL)
        ])
        setViews({ satelliteConfig: configResponse, customViews: customViewsResponse })
        setSelectedId(currentViewResponse)
    }, [])

    // The scroll area names itself for screen readers as it is set up, always in English
    React.useEffect(() => {
        if (scrollAreaRef.current !== null) {
            scrollAreaRef.current.setAttribute('aria-label', t('scrollable content'))
        }
    }, [])

    React.useEffect(() => {
        const cancelVisibilityChangeSub = ipc.answerMain<boolean>(
            VISIBILITY_CHANGE_ALERT_CHANNEL,
            visible => {
                if (visible) {
                    update()
                }
            }
        )
        update()
        return cancelVisibilityChangeSub
    }, [update])

    const thumbnails = React.useMemo(
        () =>
            satelliteConfig !== undefined
                ? getThumbnailInformation(satelliteConfig, customViews)
                : [],
        [satelliteConfig, customViews]
    )

    // Scroll to the view that was asked for, once, when the views are there to scroll to
    const hasScrolled = React.useRef(false)
    React.useEffect(() => {
        if (scrollToViewId === undefined || hasScrolled.current || gridRef.current === null) {
            return
        }
        const thumbnail = gridRef.current.querySelector(`[data-view-id="${scrollToViewId}"]`)
        if (thumbnail !== null) {
            hasScrolled.current = true
            thumbnail.scrollIntoView({ block: 'center' })
        }
    }, [scrollToViewId, thumbnails])

    /**
     * Put a view on the desktop.
     *
     * @param viewId - ID of the view
     */
    const selectView = async (viewId: number) => {
        if (selectedId === viewId) {
            return
        }
        setSelectedId(viewId)
        await ipc.callMain<number, void>(SET_WALLPAPER_CHANNEL, viewId)
    }

    /**
     * Download the latest image for the view on the desktop.
     */
    const reloadView = async () => {
        if (selectedId === undefined) {
            return
        }
        await ipc.callMain<number, void>(RELOAD_VIEW, selectedId)
    }

    /**
     * Bring everything up to date: the views there are, their pictures, and
     * the image on the desktop.
     */
    const refresh = () => {
        setRefreshToken(token => token + 1)
        update()
        reloadView()
    }

    const changeFilter = (newFilter: ViewFilter) => {
        lastFilter = newFilter
        setFilter(newFilter)
    }

    const setStatus = React.useCallback((viewId: number, status: ThumbnailStatus) => {
        setStatuses(current => ({ ...current, [viewId]: status }))
    }, [])

    const selected = thumbnails.find(thumbnail => thumbnail.viewId === selectedId)
    const hasMatches = thumbnails.some(thumbnail => matchesViewFilter(filter, thumbnail.kind))

    return (
        <>
            <GalleryHeader
                isRefreshing={download.downloadPercentage !== undefined}
                onRefresh={refresh}
                onOpenSettings={onOpenSettings}
                onNewView={onNewCustomView}
            />
            <FilterBar>
                <Tabs
                    label={t('Views to show')}
                    options={VIEW_FILTERS.map(id => ({ id, label: getViewFilterLabel(id) }))}
                    value={filter}
                    onChange={changeFilter}
                />
            </FilterBar>
            <ScrollArea>
                <ScrollableContainer scrollableNodeProps={{ ref: scrollAreaRef }}>
                    {satelliteConfig === undefined && (
                        <Message>
                            <CircularProgress size={28} />
                            {t('Loading the views')}
                        </Message>
                    )}
                    <ViewGrid ref={gridRef} hidden={!hasMatches}>
                        {thumbnails.map(image => (
                            <Thumbnail
                                id={image.viewId}
                                src={image.url}
                                name={image.name}
                                satelliteName={image.satelliteName}
                                viewName={image.viewName}
                                kind={image.kind}
                                description={image.description}
                                updateInterval={image.updateInterval}
                                crop={image.crop}
                                onEdit={
                                    image.crop !== undefined
                                        ? () => onEditCustomView(image.viewId)
                                        : undefined
                                }
                                isSelected={image.viewId === selectedId}
                                isHidden={!matchesViewFilter(filter, image.kind)}
                                refreshToken={refreshToken}
                                onClick={selectView}
                                onReloadView={reloadView}
                                onStatusChange={setStatus}
                                key={image.viewId}
                            />
                        ))}
                    </ViewGrid>
                    {satelliteConfig !== undefined && !hasMatches && filter === 'custom' && (
                        <Message>
                            <strong>{t('No custom views yet')}</strong>
                            {t(
                                'Crop any full disk view to the part of the Earth you want on your desktop.'
                            )}
                            <Button onClick={onNewCustomView}>
                                <PlusIcon size={13} />
                                {t('New view')}
                            </Button>
                        </Message>
                    )}
                    {satelliteConfig !== undefined && !hasMatches && filter !== 'custom' && (
                        <Message>
                            <strong>{t('Nothing to show')}</strong>
                            {t('There are no views of this kind right now.')}
                        </Message>
                    )}
                </ScrollableContainer>
            </ScrollArea>
            <StatusBar
                hasView={selectedId !== undefined}
                updateInterval={selected?.updateInterval}
                isBackup={selectedId !== undefined ? statuses[selectedId]?.isBackup : undefined}
                download={download}
                onNewView={onNewCustomView}
            />
        </>
    )
}

export default Gallery
