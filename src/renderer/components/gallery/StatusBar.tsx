import * as React from 'react'
import styled, { css, useTheme } from 'styled-components'

import { describeViewStatus, ViewStatusKind } from '../../../shared/gallery'
import { t } from '../../../shared/localization'
import { byScheme, bySkin, ink, macGlass, SKIN_NAME, SkinTheme } from '../../skin'
import { Button, StatusDot } from '../ui/controls'
import { PlusIcon } from '../ui/icons'
import { ViewDownload } from './useViewDownload'

/**
 * Fades out the views behind the bar on macOS, where the bar floats over them.
 */
const Fade = styled.div`
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 96px;
    background: ${byScheme({
        dark: 'linear-gradient(rgba(20, 20, 24, 0), rgba(20, 20, 24, 0.92) 70%)',
        light: 'linear-gradient(rgba(240, 240, 244, 0), rgba(240, 240, 244, 0.92) 70%)'
    })};
    pointer-events: none;
`

const Bar = styled.div`
    display: flex;
    align-items: center;
    gap: 8px;

    ${bySkin({
        mac: css`
            ${macGlass}
            position: absolute;
            left: 12px;
            right: 12px;
            bottom: 12px;
            height: 44px;
            padding: 0 7px 0 16px;
            border-radius: 22px;
            font-size: 12px;
            line-height: 16px;
            font-weight: 500;
        `,
        windows: css`
            flex: none;
            height: 44px;
            padding: 0 16px;
            background: ${byScheme({
                dark: 'rgba(0, 0, 0, 0.2)',
                light: 'rgba(255, 255, 255, 0.5)'
            })};
            border-top: 1px solid ${props => props.theme.skin.separator};
            color: ${ink(0.8, 0.7)};
            font-size: 12px;
            line-height: 16px;
        `
    })}
`

const StatusText = styled.span`
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
`

/**
 * Button in the bar, which stands out from the bar it is on.
 */
const BarButton = styled(Button)`
    background: ${ink(0.16, 0.07)};

    &:hover {
        background: ${ink(0.24, 0.12)};
    }
`

/**
 * Get the color of the dot for a status.
 *
 * @param kind - How the view on the desktop is doing
 * @param skin - Look of the app
 * @returns Color of the dot
 */
function getDotColor(kind: ViewStatusKind, skin: SkinTheme): string {
    switch (kind) {
        case 'live':
            return skin.success
        case 'backup':
            return skin.warning
        case 'working':
            return skin.accent
        default:
            return skin.textTertiary
    }
}

interface StatusBarProps {
    /**
     * Whether a view has been chosen
     */
    hasView: boolean
    /**
     * How often the view on the desktop gets a new image, in seconds
     */
    updateInterval?: number
    /**
     * Whether an image from an earlier day is standing in for the live one
     */
    isBackup?: boolean
    /**
     * Downloads of the view on the desktop
     */
    download: ViewDownload
    onNewView: () => void
}

/**
 * Bottom of the gallery: one line on how the view on the desktop is doing.
 *
 * @param props - What is known about the view on the desktop
 * @returns Status bar
 */
const StatusBar: React.FC<StatusBarProps> = props => {
    const { hasView, updateInterval, isBackup, download, onNewView } = props
    const { skin } = useTheme()
    const isMac = SKIN_NAME === 'mac'
    const status = describeViewStatus({
        hasView,
        now: download.now,
        downloadedAt: download.downloadedAt,
        updateInterval,
        downloadPercentage: download.downloadPercentage,
        isBackup,
        // The macOS bar shares its width with a button
        showAge: !isMac
    })
    return (
        <>
            {isMac && <Fade />}
            <Bar role="status">
                <StatusDot color={getDotColor(status.kind, skin)} />
                <StatusText>{status.text}</StatusText>
                {isMac && (
                    <BarButton onClick={onNewView}>
                        <PlusIcon size={13} />
                        {t('New view')}
                    </BarButton>
                )}
            </Bar>
        </>
    )
}

export default StatusBar
