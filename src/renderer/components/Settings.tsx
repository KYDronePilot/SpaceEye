import { shell } from 'electron'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import path from 'path'
import * as React from 'react'
import { Redirect } from 'react-router-dom'
import infoIcon from 'space-eye-icons/dist/info_app.png'
import styled from 'styled-components'

import {
    DisplayChoice,
    DisplayTargetSettings,
    SetDisplayEnabledIpcRequest,
    WallpaperTargetMode
} from '../../shared/display_targets'
import {
    GET_AUTO_UPDATE,
    GET_DISPLAY_TARGETS,
    GET_FULL_DISK_SCALE,
    GET_START_ON_LOGIN,
    QUIT_APPLICATION_CHANNEL,
    SET_AUTO_UPDATE,
    SET_DISPLAY_ENABLED,
    SET_FULL_DISK_SCALE,
    SET_START_ON_LOGIN,
    SET_WALLPAPER_TARGET_MODE,
    SHOW_ON_CURRENT_DESKTOPS
} from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { DEFAULT_FIT_SCALE, MAX_FIT_SCALE, MIN_FIT_SCALE } from '../../shared/wallpaper_layout'
import { byScheme, ink, SKIN_NAME } from '../skin'
import ThemePicker from './ThemePicker'
import { Button, Page, Tabs } from './ui/controls'
import {
    Footnote,
    Group,
    PageBody,
    PageHeader,
    Row,
    RowText,
    RowValue,
    SectionLabel,
    Slider,
    Switch
} from './ui/form'
import {
    ChevronRightIcon,
    DisplayIcon,
    GlobeIcon,
    InfoCircleIcon,
    PowerIcon,
    RefreshIcon,
    ThemeIcon
} from './ui/icons'
import UpdateRow from './UpdateRow'

/**
 * Whether the app came from an app store, which then keeps it up to date.
 */
const IS_STORE_BUILD = process.mas === true || process.windowsStore === true

/**
 * Row of a group that is clicked as a whole, to go somewhere.
 */
const LinkRow = styled(Row).attrs({ as: 'button', type: 'button' })`
    width: 100%;
    margin: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: default;

    &:hover {
        background: ${ink(0.05, 0.04)};
    }

    &:focus {
        outline: none;
    }

    &:focus-visible {
        outline: 2px solid ${props => props.theme.skin.accent};
        outline-offset: -2px;
    }

    &:first-child {
        border-top-left-radius: inherit;
        border-top-right-radius: inherit;
    }

    &:last-child {
        border-bottom-left-radius: inherit;
        border-bottom-right-radius: inherit;
    }
`

/**
 * Color of what is shown at the end of a row to say it goes somewhere.
 */
const Faint = styled.span`
    display: inline-flex;
    flex: none;
    color: ${props => props.theme.skin.textTertiary};
`

/**
 * Row holding a control that takes up the whole width of the group.
 */
const ControlRow = styled(Row)`
    min-height: 0;
    padding-top: 10px;
    padding-bottom: 10px;
`

/**
 * The app's icon, shown beside its name.
 */
const AppIcon = styled.img`
    flex: none;
    width: 28px;
    height: 28px;
`

/**
 * Holds the button for quitting the app, at the end of the page.
 */
const QuitRow = styled.div`
    margin: 14px 16px 0;
`

/**
 * Choices that belong to the row above them (the Windows look).
 */
const Choices = styled.div`
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 6px 16px 14px 48px;
    border-top: 1px solid ${ink(0.08, 0.06)};
    background: ${byScheme({ dark: 'rgba(0, 0, 0, 0.12)', light: 'rgba(0, 0, 0, 0.025)' })};

    label {
        display: flex;
        align-items: center;
        gap: 10px;
    }

    input {
        flex: none;
        width: 18px;
        height: 18px;
        margin: 0;
        color-scheme: ${props => props.theme.skin.scheme};
        accent-color: ${props => props.theme.skin.accent};
    }

    small {
        color: ${props => props.theme.skin.textSecondary};
        font-size: 12px;
        line-height: 16px;
    }
`

/**
 * Choices that belong to another choice, set in from it.
 */
const NestedChoices = styled.div`
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-left: 28px;
`

interface ChoiceProps {
    /**
     * Identifies the choice on the page
     */
    id: string
    /**
     * Whether one of several can be chosen (`radio`), or any number
     */
    type: 'radio' | 'checkbox'
    isChecked: boolean
    onChange: (isChecked: boolean) => void
    children: React.ReactNode
}

/**
 * Something to choose, with a box or a dot to tick in front of it.
 *
 * @param props - What is chosen, and what choosing it does
 * @returns Choice with its label
 */
const Choice: React.FC<ChoiceProps> = props => (
    <label htmlFor={props.id}>
        <input
            id={props.id}
            type={props.type}
            checked={props.isChecked}
            onChange={event => props.onChange(event.target.checked)}
        />
        {props.children}
    </label>
)

/**
 * Get the name of a display.
 *
 * @param display - Display to name
 * @param index - Position of the display among the connected displays
 * @returns Name of the display
 */
function getDisplayName(display: DisplayChoice, index: number): string {
    return display.label !== '' ? display.label : t('Display {number}', { number: index + 1 })
}

/**
 * Get the size of a display in words, which tells displays of the same kind
 * apart.
 *
 * @param display - Display to describe
 * @returns Size of the display
 */
function getDisplaySize(display: DisplayChoice): string {
    return `${display.width} × ${display.height}`
}

/**
 * Check whether there is anything to choose about where the wallpaper is shown.
 *
 * With a single display and no desktops, there is not.
 *
 * @param settings - Displays there are, and where the wallpaper is shown
 * @returns Whether to offer the choice
 */
function hasTargetChoice(settings: DisplayTargetSettings): boolean {
    const { mode, displays, hasDesktops } = settings
    return hasDesktops || displays.length >= 2 || mode !== WallpaperTargetMode.all
}

interface WallpaperTargetsProps {
    settings: DisplayTargetSettings
    onChangeMode: (mode: WallpaperTargetMode) => void
    onChangeDisplay: (displayId: number, isEnabled: boolean) => void
    onShowOnCurrentDesktops: () => void
}

/**
 * Settings for which displays and desktops the wallpaper is set on, in the
 * macOS look.
 *
 * @param props - Props
 * @returns Choice between everywhere and chosen displays, with the displays to choose from
 */
const MacWallpaperTargets: React.FC<WallpaperTargetsProps> = props => {
    const { settings, onChangeMode, onChangeDisplay, onShowOnCurrentDesktops } = props
    const { mode, displays, hasDesktops } = settings
    const isChoosing = mode === WallpaperTargetMode.selected
    return (
        <>
            <SectionLabel>{t('Show on')}</SectionLabel>
            <Group>
                <ControlRow>
                    <RowText>
                        <Tabs
                            label={t('Where to show the wallpaper')}
                            options={[
                                {
                                    id: WallpaperTargetMode.all,
                                    label: hasDesktops
                                        ? t('All displays and desktops')
                                        : t('All displays')
                                },
                                {
                                    id: WallpaperTargetMode.selected,
                                    label: t('Only the ones I choose')
                                }
                            ]}
                            value={mode}
                            onChange={onChangeMode}
                        />
                    </RowText>
                </ControlRow>
                {isChoosing &&
                    displays.map((display, i) => (
                        <Row key={display.id}>
                            <DisplayIcon />
                            <RowText>
                                {getDisplayName(display, i)}
                                <small>{getDisplaySize(display)}</small>
                            </RowText>
                            <Switch
                                label={t('Show on {name}', { name: getDisplayName(display, i) })}
                                isChecked={display.isEnabled}
                                onChange={isEnabled => onChangeDisplay(display.id, isEnabled)}
                            />
                        </Row>
                    ))}
                {isChoosing && hasDesktops && (
                    <Row>
                        <RowText>
                            <small>{t('Add the desktop you are on now')}</small>
                        </RowText>
                        <Button
                            disabled={!displays.some(display => display.isEnabled)}
                            onClick={onShowOnCurrentDesktops}
                        >
                            {t('Show on this desktop')}
                        </Button>
                    </Row>
                )}
            </Group>
            {isChoosing && (
                <Footnote>
                    {hasDesktops
                        ? t(
                              'Only desktops (Spaces) already showing SpaceEye are kept up to date. To add the desktop you are on, pick a view or use the button above. To remove one, give it another wallpaper in System Settings.'
                          )
                        : t(
                              'A display that is turned off keeps the wallpaper it has until you choose another one for it.'
                          )}
                </Footnote>
            )}
        </>
    )
}

/**
 * Settings for which displays the wallpaper is set on, in the Windows look.
 *
 * @param props - Props
 * @returns Choice between everywhere and chosen displays, with the displays to choose from
 */
const WindowsWallpaperTargets: React.FC<WallpaperTargetsProps> = props => {
    const { settings, onChangeMode, onChangeDisplay, onShowOnCurrentDesktops } = props
    const { mode, displays, hasDesktops } = settings
    const isChoosing = mode === WallpaperTargetMode.selected
    const allLabel = hasDesktops ? t('All displays and desktops') : t('All displays')
    return (
        <Group>
            <Row>
                <DisplayIcon size={18} />
                <RowText>
                    {t('Show on')}
                    <small>{isChoosing ? t('Only the displays I choose') : allLabel}</small>
                </RowText>
            </Row>
            <Choices role="radiogroup" aria-label={t('Where to show the wallpaper')}>
                <Choice
                    id="wallpaper-targets-all"
                    type="radio"
                    isChecked={!isChoosing}
                    onChange={() => onChangeMode(WallpaperTargetMode.all)}
                >
                    {allLabel}
                </Choice>
                <Choice
                    id="wallpaper-targets-selected"
                    type="radio"
                    isChecked={isChoosing}
                    onChange={() => onChangeMode(WallpaperTargetMode.selected)}
                >
                    {t('Only the ones I choose')}
                </Choice>
                {isChoosing && (
                    <NestedChoices>
                        {displays.map((display, i) => (
                            <Choice
                                key={display.id}
                                id={`wallpaper-target-display-${display.id}`}
                                type="checkbox"
                                isChecked={display.isEnabled}
                                onChange={isEnabled => onChangeDisplay(display.id, isEnabled)}
                            >
                                {getDisplayName(display, i)} ({getDisplaySize(display)})
                            </Choice>
                        ))}
                        {hasDesktops ? (
                            <>
                                <small>
                                    {t(
                                        'Only desktops already showing SpaceEye are kept up to date. To add the desktop you are on, pick a view or use the button below.'
                                    )}
                                </small>
                                <div>
                                    <Button
                                        disabled={!displays.some(display => display.isEnabled)}
                                        onClick={onShowOnCurrentDesktops}
                                    >
                                        {t('Show on this desktop')}
                                    </Button>
                                </div>
                            </>
                        ) : (
                            <small>
                                {t(
                                    'A display that is turned off keeps the wallpaper it has until you choose another one for it.'
                                )}
                            </small>
                        )}
                    </NestedChoices>
                )}
            </Choices>
        </Group>
    )
}

/**
 * Open the list of the open source software the app is built with.
 */
function openAcknowledgements(): void {
    shell.openPath(path.join(process.resourcesPath, 'legal_notices.txt'))
}

/**
 * Get the credit that EUMETSAT asks for wherever its satellites' images are used: Article 6 of
 * https://www-cdn.eumetsat.int/files/2026-01/45173%20-%20Data_Policy.pdf.
 *
 * @returns Credit, with the year the images are from
 */
function getEumetsatCredit(): string {
    return t('Contains modified EUMETSAT Meteosat data {year}.', {
        year: new Date().getFullYear()
    })
}

/**
 * Open the page for reporting a bug.
 */
function openBugReports(): void {
    shell.openExternal(APP_BUGS_URL)
}

interface SettingsProps {
    onClickBack: () => void
    onClickQuit: () => void
    onClickStartOnLoginSwitch: (shouldStart: boolean) => void
    onClickAutoUpdateSwitch: (autoUpdate: boolean) => void
    onChangeFullDiskScale: (scale: number) => void
    onCommitFullDiskScale: (scale: number) => void
    onChangeTargetMode: (mode: WallpaperTargetMode) => void
    onChangeDisplayEnabled: (displayId: number, isEnabled: boolean) => void
    onShowOnCurrentDesktops: () => void
    shouldStartOnLogin: boolean
    autoUpdate: boolean
    fullDiskScale: number
    displayTargets: DisplayTargetSettings
}

/**
 * Slider for how large full disk views are drawn on the desktop.
 *
 * @param props - Size of full disk views, and what changing it does
 * @returns Slider
 */
const FullDiskSizeSlider: React.FC<Pick<
    SettingsProps,
    'fullDiskScale' | 'onChangeFullDiskScale' | 'onCommitFullDiskScale'
>> = props => (
    <Slider
        label={t('Size of full disk views')}
        min={MIN_FIT_SCALE * 100}
        max={MAX_FIT_SCALE * 100}
        step={5}
        value={Math.round(props.fullDiskScale * 100)}
        onChange={value => props.onChangeFullDiskScale(value / 100)}
        onChangeCommitted={value => props.onCommitFullDiskScale(value / 100)}
    />
)

/**
 * The settings, in the macOS look: groups of rows under headings.
 *
 * @param props - Settings, and what changing them does
 * @returns Contents of the settings page
 */
const MacSettings: React.FC<SettingsProps> = props => (
    <>
        <SectionLabel>{t('General')}</SectionLabel>
        <Group>
            <Row>
                <RowText>{t('Start at login')}</RowText>
                <Switch
                    label={t('Start at login')}
                    isChecked={props.shouldStartOnLogin}
                    onChange={props.onClickStartOnLoginSwitch}
                />
            </Row>
            {/* Not offered if downloaded from an app store, which does the updating */}
            {!IS_STORE_BUILD && (
                <Row>
                    <RowText>{t('Update automatically')}</RowText>
                    <Switch
                        label={t('Update automatically')}
                        isChecked={props.autoUpdate}
                        onChange={props.onClickAutoUpdateSwitch}
                    />
                </Row>
            )}
            <UpdateRow />
            <Row>
                <RowText>{t('Theme')}</RowText>
                <ThemePicker />
            </Row>
        </Group>

        <SectionLabel>{t('Full disk views')}</SectionLabel>
        <Group>
            <Row>
                <RowText>{t('Size on screen')}</RowText>
                <RowValue>{Math.round(props.fullDiskScale * 100)}%</RowValue>
            </Row>
            <ControlRow>
                <FullDiskSizeSlider {...props} />
            </ControlRow>
        </Group>
        <Footnote>
            {t(
                'How much of the screen a full disk view of the Earth takes up. It always stays clear of the menu bar and Dock.'
            )}
        </Footnote>

        {hasTargetChoice(props.displayTargets) && (
            <MacWallpaperTargets
                settings={props.displayTargets}
                onChangeMode={props.onChangeTargetMode}
                onChangeDisplay={props.onChangeDisplayEnabled}
                onShowOnCurrentDesktops={props.onShowOnCurrentDesktops}
            />
        )}

        <SectionLabel>{t('About')}</SectionLabel>
        <Group>
            <Row>
                <AppIcon src={infoIcon} alt="" />
                <RowText>SpaceEye</RowText>
                <RowValue style={{ userSelect: 'text' }}>
                    {t('Version {version}', { version: APP_VERSION })}
                </RowValue>
            </Row>
            <LinkRow onClick={openAcknowledgements}>
                <RowText>{t('Acknowledgements')}</RowText>
                <Faint>
                    <ChevronRightIcon size={14} />
                </Faint>
            </LinkRow>
            <LinkRow onClick={openBugReports}>
                <RowText>{t('Report a bug')}</RowText>
                <Faint>
                    <ChevronRightIcon size={14} />
                </Faint>
            </LinkRow>
        </Group>
        <Footnote>
            {t('Copyright © 2020 Michael Galliers. {license} License.', { license: APP_LICENSE })}
            <br />
            {getEumetsatCredit()}
        </Footnote>

        <QuitRow>
            <Button fullWidth large onClick={props.onClickQuit}>
                {t('Quit SpaceEye')}
            </Button>
        </QuitRow>
    </>
)

/**
 * The settings, in the Windows look: a card for each setting.
 *
 * @param props - Settings, and what changing them does
 * @returns Contents of the settings page
 */
const WindowsSettings: React.FC<SettingsProps> = props => (
    <>
        <Group>
            <Row>
                <PowerIcon size={18} />
                <RowText>
                    {t('Start with Windows')}
                    <small>{t('Open SpaceEye when you sign in')}</small>
                </RowText>
                <Switch
                    label={t('Start with Windows')}
                    isChecked={props.shouldStartOnLogin}
                    onChange={props.onClickStartOnLoginSwitch}
                />
            </Row>
        </Group>
        {/* Not offered if downloaded from an app store, which does the updating */}
        {!IS_STORE_BUILD && (
            <Group>
                <Row>
                    <RefreshIcon size={18} />
                    <RowText>
                        {t('Update automatically')}
                        <small>{t('Install new versions in the background')}</small>
                    </RowText>
                    <Switch
                        label={t('Update automatically')}
                        isChecked={props.autoUpdate}
                        onChange={props.onClickAutoUpdateSwitch}
                    />
                </Row>
                <UpdateRow />
            </Group>
        )}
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
        <Group>
            <Row>
                <GlobeIcon size={18} />
                <RowText>
                    {t('Full disk size')}
                    <small>{t('How much of the screen the Earth fills')}</small>
                </RowText>
                <RowValue>{Math.round(props.fullDiskScale * 100)}%</RowValue>
                <div style={{ display: 'flex', flex: 'none', width: 110 }}>
                    <FullDiskSizeSlider {...props} />
                </div>
            </Row>
        </Group>
        {hasTargetChoice(props.displayTargets) && (
            <WindowsWallpaperTargets
                settings={props.displayTargets}
                onChangeMode={props.onChangeTargetMode}
                onChangeDisplay={props.onChangeDisplayEnabled}
                onShowOnCurrentDesktops={props.onShowOnCurrentDesktops}
            />
        )}
        <Group>
            <Row>
                <InfoCircleIcon size={18} />
                <RowText>
                    {t('About SpaceEye')}
                    <small style={{ userSelect: 'text' }}>
                        {t('Version {version} · {license} License · © 2020 Michael Galliers', {
                            version: APP_VERSION,
                            license: APP_LICENSE
                        })}
                    </small>
                    <small>{getEumetsatCredit()}</small>
                </RowText>
            </Row>
            <Row style={{ minHeight: 0, gap: 8, justifyContent: 'flex-end' }}>
                <Button onClick={openAcknowledgements}>{t('Acknowledgements')}</Button>
                <Button onClick={openBugReports}>{t('Report a bug')}</Button>
            </Row>
        </Group>
        <QuitRow>
            <Button fullWidth onClick={props.onClickQuit}>
                {t('Quit SpaceEye')}
            </Button>
        </QuitRow>
    </>
)

/**
 * The settings page.
 *
 * @param props - Settings, and what changing them does
 * @returns Settings page
 */
const Settings: React.FC<SettingsProps> = props => (
    <Page>
        <PageHeader title={t('Settings')} onBack={props.onClickBack} />
        <PageBody>
            {SKIN_NAME === 'mac' ? <MacSettings {...props} /> : <WindowsSettings {...props} />}
        </PageBody>
    </Page>
)

interface SettingsManagerState {
    backCLicked: boolean
    startOnLogin: boolean
    autoUpdate: boolean
    fullDiskScale: number
    displayTargets: DisplayTargetSettings
    isLoaded: boolean
}

export default class SettingsManager extends React.Component<{}, SettingsManagerState> {
    private static onClickQuit() {
        ipc.callMain(QUIT_APPLICATION_CHANNEL)
    }

    constructor(props: {}) {
        super(props)

        this.state = {
            backCLicked: false,
            startOnLogin: false,
            autoUpdate: false,
            fullDiskScale: DEFAULT_FIT_SCALE,
            displayTargets: { mode: WallpaperTargetMode.all, displays: [], hasDesktops: false },
            isLoaded: false
        }

        this.onChangeStartOnLogin = this.onChangeStartOnLogin.bind(this)
        this.onChangeAutoUpdate = this.onChangeAutoUpdate.bind(this)
        this.onChangeTargetMode = this.onChangeTargetMode.bind(this)
        this.onChangeDisplayEnabled = this.onChangeDisplayEnabled.bind(this)
        this.onClickBack = this.onClickBack.bind(this)
    }

    async componentDidMount(): Promise<void> {
        const [startOnLogin, autoUpdate, fullDiskScale, displayTargets] = await Promise.all([
            ipc.callMain<void, boolean | undefined>(GET_START_ON_LOGIN),
            ipc.callMain<void, boolean>(GET_AUTO_UPDATE),
            ipc.callMain<void, number>(GET_FULL_DISK_SCALE),
            ipc.callMain<void, DisplayTargetSettings>(GET_DISPLAY_TARGETS)
        ])
        this.setState({
            startOnLogin: startOnLogin ?? false,
            autoUpdate,
            fullDiskScale,
            displayTargets,
            isLoaded: true
        })
    }

    private async onChangeStartOnLogin(shouldStart: boolean) {
        this.setState({ startOnLogin: shouldStart })
        await ipc.callMain<boolean>(SET_START_ON_LOGIN, shouldStart)
    }

    private async onChangeAutoUpdate(autoUpdate: boolean) {
        this.setState({ autoUpdate })
        await ipc.callMain<boolean>(SET_AUTO_UPDATE, autoUpdate)
    }

    /**
     * Save the full disk scale and redraw the wallpaper with it.
     *
     * Only done once the user lets go of the slider, as redrawing takes a moment.
     *
     * @param fullDiskScale - New full disk scale
     */
    private static async onCommitFullDiskScale(fullDiskScale: number) {
        await ipc.callMain<number>(SET_FULL_DISK_SCALE, fullDiskScale)
    }

    /**
     * Show SpaceEye on the desktops the user is on now, whatever wallpaper they have.
     */
    private static async onShowOnCurrentDesktops() {
        await ipc.callMain(SHOW_ON_CURRENT_DESKTOPS)
    }

    private async onChangeTargetMode(mode: WallpaperTargetMode) {
        const displayTargets = await ipc.callMain<WallpaperTargetMode, DisplayTargetSettings>(
            SET_WALLPAPER_TARGET_MODE,
            mode
        )
        this.setState({ displayTargets })
    }

    private async onChangeDisplayEnabled(displayId: number, isEnabled: boolean) {
        const displayTargets = await ipc.callMain<
            SetDisplayEnabledIpcRequest,
            DisplayTargetSettings
        >(SET_DISPLAY_ENABLED, { displayId, isEnabled })
        this.setState({ displayTargets })
    }

    private onClickBack() {
        this.setState({ backCLicked: true })
    }

    render(): React.ReactNode {
        if (this.state.backCLicked) {
            return <Redirect to="/" />
        }
        if (!this.state.isLoaded) {
            return <Page />
        }
        return (
            <Settings
                onClickBack={this.onClickBack}
                onClickStartOnLoginSwitch={this.onChangeStartOnLogin}
                onClickAutoUpdateSwitch={this.onChangeAutoUpdate}
                onChangeFullDiskScale={fullDiskScale => this.setState({ fullDiskScale })}
                onCommitFullDiskScale={SettingsManager.onCommitFullDiskScale}
                onChangeTargetMode={this.onChangeTargetMode}
                onChangeDisplayEnabled={this.onChangeDisplayEnabled}
                onShowOnCurrentDesktops={SettingsManager.onShowOnCurrentDesktops}
                shouldStartOnLogin={this.state.startOnLogin}
                autoUpdate={this.state.autoUpdate}
                fullDiskScale={this.state.fullDiskScale}
                displayTargets={this.state.displayTargets}
                onClickQuit={SettingsManager.onClickQuit}
            />
        )
    }
}
