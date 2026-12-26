import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import styled from 'styled-components'

import { GET_THEME, SET_THEME } from '../../shared/IpcDefinitions'
import { DEFAULT_THEME, sanitizeTheme, ThemeChoice } from '../../shared/theme'
import { SKIN_NAME } from '../skin'
import { TabOption, Tabs } from './ui/controls'
import { Select } from './ui/form'

const IS_MAC = SKIN_NAME === 'mac'

const OPTIONS: TabOption<ThemeChoice>[] = [
    // Windows has its own words for following the system
    { id: 'system', label: IS_MAC ? 'System' : 'Use system setting' },
    { id: 'light', label: 'Light' },
    { id: 'dark', label: 'Dark' }
]

/**
 * Holds the three choices side by side, at the end of a row (the macOS look).
 */
const Segments = styled.div`
    flex: none;
    width: 186px;
`

/**
 * Control for choosing whether the app is light, dark, or as the system is.
 * The choice is saved, and the app changes, as soon as it is made.
 *
 * @returns Control for the theme
 */
const ThemePicker: React.FC = () => {
    const [theme, setTheme] = React.useState<ThemeChoice>(DEFAULT_THEME)

    React.useEffect(() => {
        let isCurrent = true
        ipc.callMain<void, ThemeChoice>(GET_THEME).then(storedTheme => {
            if (isCurrent) {
                setTheme(sanitizeTheme(storedTheme))
            }
        })
        return () => {
            isCurrent = false
        }
    }, [])

    const change = (newTheme: ThemeChoice) => {
        setTheme(newTheme)
        ipc.callMain<ThemeChoice>(SET_THEME, newTheme)
    }

    if (IS_MAC) {
        return (
            <Segments>
                <Tabs label="Theme" options={OPTIONS} value={theme} onChange={change} />
            </Segments>
        )
    }
    return (
        <Select
            aria-label="Theme"
            value={theme}
            onChange={event => change(sanitizeTheme(event.target.value))}
        >
            {OPTIONS.map(option => (
                <option value={option.id} key={option.id}>
                    {option.label}
                </option>
            ))}
        </Select>
    )
}

export default ThemePicker
