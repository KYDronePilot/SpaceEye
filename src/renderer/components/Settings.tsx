/* eslint-disable jsx-a11y/anchor-is-valid */
import {
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    Divider,
    FormControl,
    FormControlLabel,
    Grid,
    Link,
    Radio,
    RadioGroup,
    Slider,
    Switch,
    Typography
} from '@material-ui/core'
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
import { DEFAULT_FIT_SCALE, MAX_FIT_SCALE, MIN_FIT_SCALE } from '../../shared/wallpaper_layout'

const SectionsContainer = styled.div`
    display: flex;
    flex-direction: row;
    flex-grow: 1;
    flex-basis: var(--sections-column-width);
    align-items: flex-start;
    justify-content: flex-end;
    background-color: rgb(48, 48, 48);
`

const SectionsColumn = styled.div`
    display: flex;
    flex-direction: column;
    width: var(--sections-column-width);
    height: 100%;
`

const SettingsColumn = styled.div`
    flex-grow: 1;
    flex-basis: 400px;
    overflow-y: auto;
`

const Row = styled.div`
    display: flex;
    flex-direction: row;
`

const ProductTitle = styled.h1`
    font-family: Roboto, sans-serif;
    font-size: 25px;
    font-weight: normal;
    letter-spacing: 0.15px;
    color: white;
`

const SettingsHeader = styled.h2`
    font-family: Roboto, sans-serif;
    font-size: 20px;
    font-weight: normal;
    letter-spacing: 0.15px;
    color: white;
`

const Spacer = styled.div`
    flex-grow: 1;
`

const SettingsContainer = styled.div`
    --top-padding: 75px;
    --sections-column-width: 200px;
    --settings-column-width: 400px;
    display: flex;
    flex-direction: row;
    height: 100%;
    top: 0;
    left: 0;
    bottom: 0;
    right: 0;
    position: absolute;
`

const QuitButton = styled.button`
    text-decoration: none;
    appearance: none;
    outline: none;
    cursor: pointer;
    margin: 20px 0;
    background: transparent;
    border: 1px solid red;
    border-radius: 5px;
    color: red;
    padding: 8px 17px;
    font-family: Roboto, sans-serif;
    font-size: 16px;
    font-weight: normal;
    letter-spacing: 0.15px;
`

const BackButton = styled.button`
    --button-color: #0075ff;
    text-decoration: none;
    appearance: none;
    outline: none;
    cursor: pointer;
    margin: 20px 0;
    background: transparent;
    border-width: 1px;
    border-style: solid;
    border-radius: 5px;
    border-color: var(--button-color);
    color: var(--button-color);
    padding: 8px 17px;
    font-family: Roboto, sans-serif;
    font-size: 16px;
    font-weight: normal;
    letter-spacing: 0.15px;
`

interface SettingsSwitchProps {
    label: string
    isChecked: boolean
    onChange: (isChecked: boolean) => void
}

const SettingsSwitch: React.FC<SettingsSwitchProps> = props => {
    const { label, isChecked, onChange } = props
    return (
        <FormControl component="fieldset">
            <FormControlLabel
                control={
                    <Switch
                        checked={isChecked}
                        onChange={(_, checked) => onChange(checked)}
                        name={label}
                        color="primary"
                    />
                }
                label={label}
                labelPlacement="top"
            />
        </FormControl>
    )
}

const SliderContainer = styled.div`
    width: 250px;
    margin: 12px 16px 0;
`

interface FullDiskSizeSliderProps {
    /**
     * Size of full disk views, as a fraction of the space available to them
     */
    scale: number
    onChange: (scale: number) => void
    onChangeCommitted: (scale: number) => void
}

/**
 * Slider for how large full disk views are drawn on the desktop.
 *
 * @param props - Props
 * @returns Slider with a label and description
 */
const FullDiskSizeSlider: React.FC<FullDiskSizeSliderProps> = props => {
    const { scale, onChange, onChangeCommitted } = props
    return (
        <SliderContainer>
            <Typography id="full-disk-size-label" variant="body1">
                Full disk size: {Math.round(scale * 100)}%
            </Typography>
            <Slider
                aria-labelledby="full-disk-size-label"
                color="primary"
                min={MIN_FIT_SCALE * 100}
                max={MAX_FIT_SCALE * 100}
                step={5}
                value={Math.round(scale * 100)}
                onChange={(_, value) => onChange((value as number) / 100)}
                onChangeCommitted={(_, value) => onChangeCommitted((value as number) / 100)}
            />
            <Typography variant="caption" color="textSecondary">
                How much of the screen a full disk view of the Earth takes up. It is always kept
                clear of the {process.platform === 'darwin' ? 'menu bar and Dock' : 'taskbar'}.
            </Typography>
        </SliderContainer>
    )
}

const WallpaperTargetsContainer = styled.div`
    width: 300px;
    margin: 24px 16px 16px;
`

const DisplayChoicesContainer = styled.div`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin-left: 28px;
`

/**
 * Get the name to show for a display.
 *
 * @param display - Display to name
 * @param index - Position of the display among the connected displays
 * @returns Name of the display, with its size to tell displays of the same kind apart
 */
function getDisplayName(display: DisplayChoice, index: number): string {
    const name = display.label !== '' ? display.label : `Display ${index + 1}`
    return `${name} (${display.width} × ${display.height})`
}

interface WallpaperTargetsProps {
    settings: DisplayTargetSettings
    onChangeMode: (mode: WallpaperTargetMode) => void
    onChangeDisplay: (displayId: number, isEnabled: boolean) => void
    onShowOnCurrentDesktops: () => void
}

/**
 * Settings for which displays and desktops the wallpaper is set on.
 *
 * @param props - Props
 * @returns Choice between everywhere and chosen displays, with the displays to choose from
 */
const WallpaperTargets: React.FC<WallpaperTargetsProps> = props => {
    const { settings, onChangeMode, onChangeDisplay, onShowOnCurrentDesktops } = props
    const { mode, displays, hasDesktops } = settings
    // With a single display and no desktops, there is nothing to choose between
    if (!hasDesktops && displays.length < 2 && mode === WallpaperTargetMode.all) {
        return null
    }
    return (
        <WallpaperTargetsContainer>
            <Typography id="wallpaper-targets-label" variant="body1">
                Show on
            </Typography>
            <RadioGroup
                aria-labelledby="wallpaper-targets-label"
                value={mode}
                onChange={(_, value) => onChangeMode(value as WallpaperTargetMode)}
            >
                <FormControlLabel
                    value={WallpaperTargetMode.all}
                    control={<Radio color="primary" size="small" />}
                    label={
                        <Typography variant="body2">
                            {hasDesktops ? 'All displays and desktops' : 'All displays'}
                        </Typography>
                    }
                />
                <FormControlLabel
                    value={WallpaperTargetMode.selected}
                    control={<Radio color="primary" size="small" />}
                    label={<Typography variant="body2">Only the ones I choose</Typography>}
                />
            </RadioGroup>
            {mode === WallpaperTargetMode.selected && (
                <DisplayChoicesContainer>
                    {displays.map((display, i) => (
                        <FormControlLabel
                            key={display.id}
                            control={
                                <Checkbox
                                    color="primary"
                                    size="small"
                                    checked={display.isEnabled}
                                    onChange={(_, checked) => onChangeDisplay(display.id, checked)}
                                />
                            }
                            label={
                                <Typography variant="body2">
                                    {getDisplayName(display, i)}
                                </Typography>
                            }
                        />
                    ))}
                    <Box my={0.5} />
                    {hasDesktops ? (
                        <>
                            <Typography variant="caption" color="textSecondary">
                                Only desktops (Spaces) already showing SpaceEye are kept up to date.
                                To add the desktop you are on, pick a view or click below. To remove
                                one, give it another wallpaper in System Settings.
                            </Typography>
                            <Box my={0.5} />
                            <Button
                                variant="outlined"
                                color="primary"
                                size="small"
                                disabled={!displays.some(display => display.isEnabled)}
                                onClick={onShowOnCurrentDesktops}
                            >
                                Show on this desktop
                            </Button>
                        </>
                    ) : (
                        <Typography variant="caption" color="textSecondary">
                            A display that is turned off keeps the wallpaper it has until you choose
                            another one for it.
                        </Typography>
                    )}
                </DisplayChoicesContainer>
            )}
        </WallpaperTargetsContainer>
    )
}

const AppIcon = styled.img`
    width: 70px;
    height: 70px;
    margin-left: auto;
    margin-right: auto;
`

interface AboutThisAppProps {
    onClickDone: () => void
    visible: boolean
}

const AboutThisApp: React.FC<AboutThisAppProps> = props => {
    return (
        <Dialog open={props.visible} style={{ userSelect: 'none', textAlign: 'center' }}>
            <DialogContent>
                <AppIcon src={infoIcon} alt="SpaceEye icon" />
                <Typography variant="h6">SpaceEye</Typography>
                <Typography variant="body2" style={{ userSelect: 'text' }}>
                    Version {APP_VERSION}
                </Typography>
                <Typography variant="body2">Copyright &copy; 2020 Michael Galliers</Typography>
                <Typography variant="body2">License: {APP_LICENSE}</Typography>
                <Link
                    component="button"
                    variant="body2"
                    onClick={() => shell.openExternal(APP_BUGS_URL)}
                >
                    Report bugs
                </Link>
                <DialogActions>
                    <Button
                        onClick={() =>
                            shell.openPath(path.join(process.resourcesPath, 'legal_notices.txt'))
                        }
                    >
                        Acknowledgements
                    </Button>
                    <Button onClick={props.onClickDone}>Done</Button>
                </DialogActions>
            </DialogContent>
        </Dialog>
    )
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
    openAboutApp: () => void
    closeAboutApp: () => void
    shouldStartOnLogin: boolean
    autoUpdate: boolean
    fullDiskScale: number
    displayTargets: DisplayTargetSettings
    aboutAppVisible: boolean
}

const Settings: React.FC<SettingsProps> = props => {
    const {
        onClickBack,
        onClickQuit,
        onClickStartOnLoginSwitch,
        onClickAutoUpdateSwitch,
        onChangeFullDiskScale,
        onCommitFullDiskScale,
        onChangeTargetMode,
        onChangeDisplayEnabled,
        onShowOnCurrentDesktops,
        openAboutApp,
        closeAboutApp,
        shouldStartOnLogin,
        autoUpdate,
        fullDiskScale,
        displayTargets,
        aboutAppVisible
    } = props

    return (
        <SettingsContainer>
            <SectionsContainer>
                <SectionsColumn>
                    <Box my={1} />
                    <Grid container direction="row" justify="center">
                        <Typography variant="h5">SpaceEye</Typography>
                    </Grid>
                    <Box my={1} />
                    <Grid container direction="row" justify="center">
                        <Button variant="outlined" color="primary" onClick={onClickBack}>
                            Back
                        </Button>
                    </Grid>
                    <Spacer />
                    <Grid container direction="column" justify="center" alignItems="center">
                        <Link
                            component="button"
                            variant="body2"
                            color="textSecondary"
                            onClick={openAboutApp}
                        >
                            About
                        </Link>
                        <Box my={0.5} />
                        <Button variant="outlined" color="secondary" onClick={onClickQuit}>
                            Quit
                        </Button>
                    </Grid>
                    <Box my={1} />
                </SectionsColumn>
            </SectionsContainer>
            <SettingsColumn>
                <Box my={2} />
                <Grid container direction="row" justify="center">
                    <Typography variant="h6">Settings</Typography>
                </Grid>
                <Box my={2} mx={1}>
                    <Divider variant="fullWidth" />
                </Box>
                <Grid container direction="column" justify="flex-start" alignContent="flex-start">
                    <SettingsSwitch
                        isChecked={shouldStartOnLogin}
                        onChange={onClickStartOnLoginSwitch}
                        label="Start on Login"
                    />
                    {/* Don't show auto-update option if downloaded from an app store */}
                    {!process.mas && !process.windowsStore && (
                        <SettingsSwitch
                            isChecked={autoUpdate}
                            onChange={onClickAutoUpdateSwitch}
                            label="Auto update"
                        />
                    )}
                    <FullDiskSizeSlider
                        scale={fullDiskScale}
                        onChange={onChangeFullDiskScale}
                        onChangeCommitted={onCommitFullDiskScale}
                    />
                    <WallpaperTargets
                        settings={displayTargets}
                        onChangeMode={onChangeTargetMode}
                        onChangeDisplay={onChangeDisplayEnabled}
                        onShowOnCurrentDesktops={onShowOnCurrentDesktops}
                    />
                </Grid>
            </SettingsColumn>
            <AboutThisApp onClickDone={closeAboutApp} visible={aboutAppVisible} />
        </SettingsContainer>
    )
}

interface SettingsManagerState {
    backCLicked: boolean
    startOnLogin: boolean
    autoUpdate: boolean
    fullDiskScale: number
    displayTargets: DisplayTargetSettings
    isLoaded: boolean
    aboutAppVisible: boolean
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
            isLoaded: false,
            aboutAppVisible: false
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
            return <div />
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
                openAboutApp={() => this.setState({ aboutAppVisible: true })}
                closeAboutApp={() => this.setState({ aboutAppVisible: false })}
                shouldStartOnLogin={this.state.startOnLogin}
                autoUpdate={this.state.autoUpdate}
                fullDiskScale={this.state.fullDiskScale}
                displayTargets={this.state.displayTargets}
                onClickQuit={SettingsManager.onClickQuit}
                aboutAppVisible={this.state.aboutAppVisible}
            />
        )
    }
}
