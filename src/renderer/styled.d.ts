import 'styled-components'

import { SkinTheme } from './skin'

declare module 'styled-components' {
    export interface DefaultTheme {
        /**
         * Look of the app on the platform it is running on
         */
        skin: SkinTheme
    }
}
