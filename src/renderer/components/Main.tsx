import { ThemeProvider as MuiThemeProvider } from '@material-ui/core/styles'
import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import { HashRouter, Route, RouteComponentProps } from 'react-router-dom'
import { ThemeProvider } from 'styled-components'

import { GET_CURRENT_VIEW_CHANNEL, GET_FIRST_RUN, SET_FIRST_RUN } from '../../shared/IpcDefinitions'
import { getAppMuiTheme, getAppTheme, useSystemScheme } from '../themes'
import CustomViewPage from './custom_view/CustomViewPage'
import FeedbackPrompt from './FeedbackPrompt'
import Gallery from './gallery/Gallery'
import FirstRun from './onboarding'
import Settings from './Settings'
import { GlobalStyle, Page, WindowSurface } from './ui/controls'
import UpdateNotice from './UpdateNotice'

export interface ImagePickerPageState {
    /**
     * Whether the user is new to the app and still on its first page. Not
     * known until the main process has been asked.
     */
    isOnboarding?: boolean
    /**
     * Whether a view was set when the onboarding started
     */
    hasViewSet: boolean
}

class ImagePickerPage extends React.Component<RouteComponentProps, ImagePickerPageState> {
    constructor(props: RouteComponentProps) {
        super(props)

        this.state = {
            isOnboarding: undefined,
            hasViewSet: false
        }

        this.finishOnboarding = this.finishOnboarding.bind(this)
    }

    async componentDidMount() {
        // Check if we need to onboard the user
        const firstRun = await ipc.callMain<void, boolean>(GET_FIRST_RUN)
        if (!firstRun) {
            this.setState({ isOnboarding: false })
            return
        }
        // A view is chosen for new users, which the onboarding lets them know about
        const currentViewId = await ipc.callMain<void, number | undefined>(GET_CURRENT_VIEW_CHANNEL)
        this.setState({ isOnboarding: true, hasViewSet: currentViewId !== undefined })
    }

    finishOnboarding() {
        this.setState({ isOnboarding: false })
        // No longer a first run once the user is done with the first page
        ipc.callMain<boolean>(SET_FIRST_RUN, false)
    }

    public render() {
        if (this.state.isOnboarding === undefined) {
            return <Page />
        }
        if (this.state.isOnboarding) {
            return (
                <FirstRun hasViewSet={this.state.hasViewSet} onComplete={this.finishOnboarding} />
            )
        }
        // After a custom view is created, its ID is passed along so it can be scrolled to
        const newViewId = new URLSearchParams(this.props.location.search).get('newView')
        return (
            <Page>
                <Gallery
                    scrollToViewId={newViewId !== null ? Number(newViewId) : undefined}
                    onEditCustomView={viewId =>
                        this.props.history.push(`/custom-view?edit=${viewId}`)
                    }
                    onNewCustomView={() => this.props.history.push('/custom-view')}
                    onOpenSettings={() => this.props.history.push('/settings')}
                />
                <FeedbackPrompt />
                <UpdateNotice />
            </Page>
        )
    }
}

/**
 * The app's pages, drawn in the look of the platform, light or dark as the
 * system is.
 *
 * @returns Whichever page is open
 */
function Main() {
    const scheme = useSystemScheme()
    return (
        <HashRouter>
            <ThemeProvider theme={getAppTheme(scheme)}>
                <MuiThemeProvider theme={getAppMuiTheme(scheme)}>
                    <GlobalStyle />
                    <WindowSurface>
                        <Route exact path="/" component={ImagePickerPage} />
                        <Route path="/settings" component={Settings} />
                        <Route path="/custom-view" component={CustomViewPage} />
                    </WindowSurface>
                </MuiThemeProvider>
            </ThemeProvider>
        </HashRouter>
    )
}

export default Main
