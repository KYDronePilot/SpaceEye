import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import styled, { css } from 'styled-components'

import { DownloadedThumbnailIpc, DownloadThumbnailIpcRequest } from '../../../shared'
import { RootSatelliteConfig } from '../../../shared/config_types'
import { isFullDiskView } from '../../../shared/custom_views'
import {
    DOWNLOAD_THUMBNAIL_CHANNEL,
    GET_CURRENT_VIEW_CHANNEL,
    GET_SATELLITE_CONFIG_CHANNEL,
    OPEN_WINDOWS_ICON_SETTINGS,
    SET_AUTO_UPDATE,
    SET_START_ON_LOGIN
} from '../../../shared/IpcDefinitions'
import { t, translateViewName } from '../../../shared/localization'
import { bySkin, ink, macGlass, SKIN_NAME } from '../../skin'
import ThemePicker from '../ThemePicker'
import { Button, Page } from '../ui/controls'
import { Group, Row, RowText, Switch } from '../ui/form'
import { ArrowUpIcon, PinIcon, PowerIcon, RefreshIcon, ThemeIcon } from '../ui/icons'
import OnPicture from '../ui/OnPicture'

/**
 * Whether the app came from an app store, which then keeps it up to date.
 */
const IS_STORE_BUILD = process.mas === true || process.windowsStore === true

/**
 * Whether the app starts when the user logs in, unless they say otherwise.
 *
 * The Mac App Store only lets an app do so once the user has asked for it.
 */
const START_ON_LOGIN_DEFAULT = process.mas !== true

/**
 * Strip along the top of the window on macOS, pointing at the app's icon in
 * the menu bar, which the window opens under.
 */
const MenuBarPointer = styled.div`
    display: flex;
    align-items: center;
    /* The arrow at the end is right under the icon, which is above the end of the window */
    justify-content: flex-end;
    gap: 6px;
    flex: none;
    height: 38px;
    padding-right: 11px;
    background: ${props => props.theme.skin.accent};
    color: ${props => props.theme.skin.onAccent};
    font-size: 12px;
    line-height: 16px;
    font-weight: 600;
`

const Content = styled.div`
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: ${bySkin({ mac: '22px 0 16px', windows: '20px 0 16px' })};
`

const Title = styled.h1`
    margin: 0;
    font-weight: 600;

    ${bySkin({
        mac: css`
            padding: 0 28px;
            font-size: 20px;
            line-height: 25px;
            text-align: center;
        `,
        windows: css`
            padding: 0 20px;
            font-size: 20px;
            line-height: 28px;
        `
    })}
`

const Explanation = styled.p`
    margin: 0;
    color: ${props => props.theme.skin.textSecondary};
    /* Keeps the last line from being a single word */
    text-wrap: balance;

    ${bySkin({
        mac: css`
            padding: 8px 28px 0;
            text-align: center;
            line-height: 18px;
        `,
        windows: css`
            padding: 4px 20px 0;
        `
    })}
`

/**
 * Picture of the view that is on the desktop, with its name.
 */
const Preview = styled.div`
    position: relative;
    flex: none;
    overflow: hidden;
    background: #000000;
    /* Words on the picture are white, whichever scheme the app is in */
    color: #ffffff;
    border-radius: ${bySkin({ mac: '16px', windows: '4px' })};

    ${bySkin({
        mac: css`
            height: 220px;
            margin: 18px 16px 0;
            box-shadow: 0 0 0 1px ${ink(0.1)};
        `,
        windows: css`
            height: 180px;
            margin: 16px 16px 0;
        `
    })}
`

const PreviewImage = styled.img<{ showWhole: boolean }>`
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    object-fit: ${props => (props.showWhole ? 'contain' : 'cover')};
    padding: ${props => (props.showWhole ? '8px 0' : '0')};
`

const PreviewLabel = styled.div`
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 30px 14px 12px;
    background: linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.74));
    font-size: 15px;
    line-height: 20px;
    font-weight: 600;

    small {
        display: block;
        font-size: 12px;
        line-height: 15px;
        font-weight: 500;
        opacity: 0.78;
    }
`

/**
 * Button on the picture, which must stand out from whatever is in the picture.
 */
const PreviewButton = styled(Button)`
    position: absolute;
    right: 10px;
    bottom: 10px;

    ${bySkin({
        mac: css`
            ${macGlass}
            background: rgba(40, 40, 44, 0.6);
        `,
        windows: css`
            background: rgba(32, 32, 32, 0.82);
            border-color: rgba(255, 255, 255, 0.12);

            &:hover {
                background: rgba(52, 52, 52, 0.9);
            }
        `
    })}
`

const Settings = styled.div`
    margin-top: ${bySkin({ mac: '16px', windows: '12px' })};
`

/**
 * Pushes whatever follows it to the bottom of the window.
 */
const Spacer = styled.div`
    flex: 1;
    min-height: 16px;
`

const Actions = styled.div`
    display: flex;
    flex: none;
    justify-content: ${bySkin({ mac: 'stretch', windows: 'flex-end' })};
    padding: 0 16px;
`

/**
 * The view on the desktop, as far as it is needed to show a picture of it.
 */
interface CurrentView {
    satelliteName: string
    /**
     * Name of the view, in the user's language
     */
    viewName: string
    isFullDisk: boolean
    /**
     * Picture of the view, once it has been downloaded
     */
    image?: string
}

/**
 * Get the view that was put on the desktop for the user, with a picture of it.
 *
 * @param hasViewSet - Whether a view was set for the user
 * @returns The view, once it is known
 */
function useCurrentView(hasViewSet: boolean): CurrentView | undefined {
    const [currentView, setCurrentView] = React.useState<CurrentView | undefined>(undefined)

    React.useEffect(() => {
        if (!hasViewSet) {
            return undefined
        }
        let isCurrent = true
        const load = async () => {
            const [config, viewId] = await Promise.all([
                ipc.callMain<void, RootSatelliteConfig | undefined>(GET_SATELLITE_CONFIG_CHANNEL),
                ipc.callMain<void, number | undefined>(GET_CURRENT_VIEW_CHANNEL)
            ])
            if (!isCurrent || config === undefined || viewId === undefined) {
                return
            }
            for (const satellite of config.satellites) {
                const view = satellite.views.find(candidate => candidate.id === viewId)
                if (view !== undefined) {
                    const details = {
                        satelliteName: satellite.name,
                        viewName: translateViewName(view.name),
                        isFullDisk: isFullDiskView(view)
                    }
                    setCurrentView(details)
                    const thumbnail = view.imageSources.find(source => source.isThumbnail)
                    if (thumbnail === undefined) {
                        return
                    }
                    // eslint-disable-next-line no-await-in-loop
                    const response = await ipc.callMain<
                        DownloadThumbnailIpcRequest,
                        DownloadedThumbnailIpc
                    >(DOWNLOAD_THUMBNAIL_CHANNEL, { url: thumbnail.url })
                    if (isCurrent && response.dataUrl !== undefined) {
                        setCurrentView({ ...details, image: response.dataUrl })
                    }
                    return
                }
            }
        }
        load()
        return () => {
            isCurrent = false
        }
    }, [hasViewSet])

    return currentView
}

export interface FirstRunProps {
    /**
     * Whether a view has already been set for the user
     */
    hasViewSet: boolean
    /**
     * Called when the user is done with the page
     */
    onComplete: () => void
}

/**
 * Page a new user sees the first time the window opens: what the app has done
 * to their desktop, where to find the app again, and the two things it would
 * like to do on its own.
 *
 * @param props - Whether a view was set for the user, and what to do when they are done
 * @returns First run page
 */
const FirstRun: React.FC<FirstRunProps> = props => {
    const { hasViewSet, onComplete } = props
    const isMac = SKIN_NAME === 'mac'
    const [startOnLogin, setStartOnLogin] = React.useState(START_ON_LOGIN_DEFAULT)
    const [autoUpdate, setAutoUpdate] = React.useState(true)
    const currentView = useCurrentView(hasViewSet)

    /**
     * Save the user's choices, and move on to the views.
     */
    const finish = async () => {
        await ipc.callMain<boolean>(SET_START_ON_LOGIN, startOnLogin)
        // Builds from an app store are kept up to date by the store
        if (!IS_STORE_BUILD) {
            await ipc.callMain<boolean>(SET_AUTO_UPDATE, autoUpdate)
        }
        onComplete()
    }

    return (
        <Page>
            {isMac && (
                <MenuBarPointer>
                    {t('SpaceEye lives up here, in your menu bar')}
                    <ArrowUpIcon size={14} />
                </MenuBarPointer>
            )}
            <Content>
                <Title>
                    {hasViewSet ? t('Your desktop is now live') : t('Welcome to SpaceEye')}
                </Title>
                <Explanation>
                    {hasViewSet
                        ? t(
                              'SpaceEye picked a view of the Earth for your time zone and keeps it up to date in the background. Change it any time.'
                          )
                        : t(
                              'Pick a view of the Earth, and SpaceEye keeps it on your desktop, always up to date with the latest image from space.'
                          )}
                </Explanation>
                {hasViewSet && (
                    <Preview>
                        {currentView?.image !== undefined && (
                            <PreviewImage
                                src={currentView.image}
                                alt=""
                                showWhole={currentView.isFullDisk}
                            />
                        )}
                        {currentView !== undefined && (
                            <PreviewLabel>
                                {isMac && <small>{currentView.satelliteName}</small>}
                                {currentView.viewName}
                                {!isMac && <small>{currentView.satelliteName}</small>}
                            </PreviewLabel>
                        )}
                        <OnPicture>
                            <PreviewButton onClick={finish}>{t('Choose another')}</PreviewButton>
                        </OnPicture>
                    </Preview>
                )}
                <Settings>
                    <Group>
                        <Row>
                            {!isMac && <PowerIcon size={18} />}
                            <RowText>
                                {isMac ? t('Start at login') : t('Start with Windows')}
                                <small>{t('Keep the view live after a restart')}</small>
                            </RowText>
                            <Switch
                                label={isMac ? t('Start at login') : t('Start with Windows')}
                                isChecked={startOnLogin}
                                onChange={setStartOnLogin}
                            />
                        </Row>
                        {isMac && !IS_STORE_BUILD && (
                            <Row>
                                <RowText>
                                    {t('Update automatically')}
                                    <small>{t('Otherwise you are asked before each update')}</small>
                                </RowText>
                                <Switch
                                    label={t('Update automatically')}
                                    isChecked={autoUpdate}
                                    onChange={setAutoUpdate}
                                />
                            </Row>
                        )}
                        {isMac && (
                            <Row>
                                <RowText>
                                    {t('Theme')}
                                    <small>{t('Light, dark, or the same as your Mac')}</small>
                                </RowText>
                                <ThemePicker />
                            </Row>
                        )}
                    </Group>
                    {!isMac && !IS_STORE_BUILD && (
                        <Group>
                            <Row>
                                <RefreshIcon size={18} />
                                <RowText>
                                    {t('Update automatically')}
                                    <small>{t('Otherwise you are asked before each update')}</small>
                                </RowText>
                                <Switch
                                    label={t('Update automatically')}
                                    isChecked={autoUpdate}
                                    onChange={setAutoUpdate}
                                />
                            </Row>
                        </Group>
                    )}
                    {!isMac && (
                        <Group>
                            <Row>
                                <ThemeIcon size={18} />
                                <RowText>
                                    {t('Theme')}
                                    <small>{t('Light, dark, or the same as Windows')}</small>
                                </RowText>
                                <ThemePicker />
                            </Row>
                        </Group>
                    )}
                    {!isMac && (
                        <Group>
                            <Row>
                                <PinIcon size={18} />
                                <RowText>
                                    {t('Keep the icon in view')}
                                    <small>{t('Windows tucks new icons behind the ^ arrow')}</small>
                                </RowText>
                                <Button onClick={() => ipc.callMain(OPEN_WINDOWS_ICON_SETTINGS)}>
                                    {t('Taskbar settings')}
                                </Button>
                            </Row>
                        </Group>
                    )}
                </Settings>
                <Spacer />
                <Actions>
                    <Button variant="primary" large fullWidth={isMac} onClick={finish}>
                        {isMac ? t('Get Started') : t('Get started')}
                    </Button>
                </Actions>
            </Content>
        </Page>
    )
}

export default FirstRun
