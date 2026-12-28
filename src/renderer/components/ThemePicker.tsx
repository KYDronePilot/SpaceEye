import { ipcRenderer as ipc } from 'electron-better-ipc'
import * as React from 'react'
import styled from 'styled-components'

import { GET_THEME, SET_THEME } from '../../shared/IpcDefinitions'
import { t } from '../../shared/localization'
import { DEFAULT_THEME, sanitizeTheme, ThemeChoice } from '../../shared/theme'
import { SKIN_NAME } from '../skin'
import { TabOption, Tabs } from './ui/controls'
import { Select } from './ui/form'

const IS_MAC = SKIN_NAME === 'mac'

/**
 * Get the themes to choose from, with their names in the user's language.
 *
 * @returns Themes in the order they are offered
 */
function getOptions(): TabOption<ThemeChoice>[] {
    return [
        // Windows has its own words for following the system
        { id: 'system', label: IS_MAC ? t('System') : t('Use system setting') },
        { id: 'light', label: t('Light') },
        { id: 'dark', label: t('Dark') }
    ]
}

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

    const options = getOptions()
    if (IS_MAC) {
        return (
            <Segments>
                <Tabs label={t('Theme')} options={options} value={theme} onChange={change} />
            </Segments>
        )
    }
    return (
        <Select
            aria-label={t('Theme')}
            value={theme}
            onChange={event => change(sanitizeTheme(event.target.value))}
        >
            {options.map(option => (
                <option value={option.id} key={option.id}>
                    {option.label}
                </option>
            ))}
        </Select>
    )
}

export default ThemePicker
