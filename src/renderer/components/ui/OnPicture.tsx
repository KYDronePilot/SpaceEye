import * as React from 'react'
import { ThemeProvider } from 'styled-components'

import { getAppTheme } from '../../themes'

/**
 * Draws what is inside it in the dark scheme, whichever scheme the rest of the
 * app is in. For buttons and words on top of a picture of the Earth, which is
 * dark whatever the system is set to.
 *
 * @param props - What to draw
 * @param props.children - What to draw
 * @returns Its children, in the dark scheme
 */
const OnPicture: React.FC = ({ children }) => (
    <ThemeProvider theme={getAppTheme('dark')}>{children}</ThemeProvider>
)

export default OnPicture
