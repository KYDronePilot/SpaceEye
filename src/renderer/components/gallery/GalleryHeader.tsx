import * as React from 'react'
import styled, { css, keyframes } from 'styled-components'

import { t } from '../../../shared/localization'
import { bySkin, SKIN_NAME } from '../../skin'
import { IconButton } from '../ui/controls'
import { EyeIcon, GearIcon, PlusIcon, RefreshIcon } from '../ui/icons'

const Header = styled.div`
    display: flex;
    align-items: center;
    flex: none;

    ${bySkin({
        mac: css`
            gap: 8px;
            padding: 14px 12px 12px 18px;
        `,
        windows: css`
            gap: 4px;
            padding: 10px 10px 2px 16px;
        `
    })}
`

const Title = styled.h1`
    flex: 1;
    margin: 0;
    font-weight: 600;

    ${bySkin({
        mac: css`
            font-size: 15px;
            line-height: 20px;
        `,
        windows: css`
            margin-left: 8px;
            font-size: 14px;
            line-height: 20px;
        `
    })}
`

const spin = keyframes`
    to {
        transform: rotate(360deg);
    }
`

/**
 * Turns the icon inside it while something is being downloaded.
 */
const Spinner = styled.span<{ isSpinning: boolean }>`
    display: block;
    ${props =>
        props.isSpinning &&
        css`
            animation: ${spin} 900ms linear infinite;

            @media (prefers-reduced-motion: reduce) {
                animation: none;
            }
        `}
`

interface GalleryHeaderProps {
    /**
     * Whether a new image is being downloaded right now
     */
    isRefreshing: boolean
    onRefresh: () => void
    onOpenSettings: () => void
    onNewView: () => void
}

/**
 * Top of the gallery: the name of the app, and what can be done to all of the
 * views at once.
 *
 * @param props - What the buttons do
 * @returns Header
 */
const GalleryHeader: React.FC<GalleryHeaderProps> = props => {
    const { isRefreshing, onRefresh, onOpenSettings, onNewView } = props
    const isMac = SKIN_NAME === 'mac'
    return (
        <Header>
            {!isMac && <EyeIcon size={18} />}
            <Title>SpaceEye</Title>
            {/* On macOS, this button is in the bar at the bottom */}
            {!isMac && (
                <IconButton
                    aria-label={t('New custom view')}
                    title={t('New custom view')}
                    onClick={onNewView}
                >
                    <PlusIcon />
                </IconButton>
            )}
            <IconButton aria-label={t('Refresh now')} title={t('Refresh now')} onClick={onRefresh}>
                <Spinner isSpinning={isRefreshing}>
                    <RefreshIcon />
                </Spinner>
            </IconButton>
            <IconButton aria-label={t('Settings')} title={t('Settings')} onClick={onOpenSettings}>
                <GearIcon />
            </IconButton>
        </Header>
    )
}

export default GalleryHeader
