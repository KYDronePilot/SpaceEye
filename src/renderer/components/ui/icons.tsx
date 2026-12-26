/**
 * Icons drawn in outline, in the color of the text around them.
 */
import * as React from 'react'

interface IconProps {
    /**
     * Width and height in pixels
     */
    size?: number
    className?: string
}

interface IconBaseProps extends IconProps {
    /**
     * Width and height of the space the icon is drawn in
     */
    box?: number
    children: React.ReactNode
}

const IconBase: React.FC<IconBaseProps> = props => {
    const { size = 16, box = 16, className, children } = props
    return (
        <svg
            className={className}
            width={size}
            height={size}
            viewBox={`0 0 ${box} ${box}`}
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
            style={{ flex: 'none', display: 'block' }}
        >
            {children}
        </svg>
    )
}

/**
 * The eye of the app's menu bar icon.
 *
 * @param props - Size of the icon
 * @returns Icon
 */
export const EyeIcon: React.FC<IconProps> = props => (
    <IconBase box={18} {...props}>
        <path
            d="M1.6 9C3.7 5.5 6.2 4 9 4s5.3 1.5 7.4 5c-2.1 3.5-4.6 5-7.4 5S3.7 12.5 1.6 9z"
            strokeWidth="1.4"
        />
        <circle cx="9" cy="9" r="3" fill="currentColor" stroke="none" />
    </IconBase>
)

export const RefreshIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M13.3 8a5.3 5.3 0 1 1-1.55-3.75M13.4 2.4v3.1h-3.1" strokeWidth="1.5" />
    </IconBase>
)

export const GearIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <circle cx="8" cy="8" r="5.7" strokeWidth="2" strokeDasharray="2.24 2.24" />
        <circle cx="8" cy="8" r="4" strokeWidth="1.5" />
        <circle cx="8" cy="8" r="1.5" strokeWidth="1.3" />
    </IconBase>
)

export const PlusIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M8 3v10M3 8h10" strokeWidth="1.6" />
    </IconBase>
)

export const CheckIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M3.6 8.5l2.9 2.9 5.9-6.6" strokeWidth="1.9" />
    </IconBase>
)

export const InfoIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M8 7.2v4" strokeWidth="1.6" />
        <circle cx="8" cy="4.6" r="1" fill="currentColor" stroke="none" />
    </IconBase>
)

export const InfoCircleIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <circle cx="8" cy="8" r="5.8" strokeWidth="1.4" />
        <path d="M8 7.4v3.4" strokeWidth="1.5" />
        <circle cx="8" cy="5.2" r="0.9" fill="currentColor" stroke="none" />
    </IconBase>
)

export const PencilIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M10.6 3.2l2.2 2.2-7 7-2.7.5.5-2.7zM9.4 4.4l2.2 2.2" strokeWidth="1.4" />
    </IconBase>
)

export const CloseIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M4 4l8 8M12 4l-8 8" strokeWidth="1.5" />
    </IconBase>
)

/**
 * Arrow pointing back, with a shaft (the Windows way).
 *
 * @param props - Size of the icon
 * @returns Icon
 */
export const ArrowLeftIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M13 8H3.2M7.2 3.8L3 8l4.2 4.2" strokeWidth="1.5" />
    </IconBase>
)

export const ArrowUpIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M8 13V3.2M3.8 7.2L8 3l4.2 4.2" strokeWidth="1.7" />
    </IconBase>
)

export const ChevronLeftIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M10 3.5L5.5 8l4.5 4.5" strokeWidth="1.7" />
    </IconBase>
)

export const ChevronRightIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M6 3.5L10.5 8 6 12.5" strokeWidth="1.5" />
    </IconBase>
)

export const ChevronDownIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M4 6l4 4 4-4" strokeWidth="1.5" />
    </IconBase>
)

export const DisplayIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M2.2 3.2h11.6v7.6H2.2zM6 13.3h4M8 10.8v2.5" strokeWidth="1.4" />
    </IconBase>
)

export const PowerIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M8 2.4v5M11.3 4.2a5 5 0 1 1-6.6 0" strokeWidth="1.4" />
    </IconBase>
)

export const GlobeIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <circle cx="8" cy="8" r="5.6" strokeWidth="1.3" />
        <path
            d="M2.4 8h11.2M8 2.4c-3.2 3.4-3.2 7.8 0 11.2M8 2.4c3.2 3.4 3.2 7.8 0 11.2"
            strokeWidth="1.3"
        />
    </IconBase>
)

/**
 * Circle that is half light and half dark, for the theme.
 *
 * @param props - Size of the icon
 * @returns Icon
 */
export const ThemeIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <circle cx="8" cy="8" r="5.6" strokeWidth="1.3" />
        <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2z" fill="currentColor" stroke="none" />
    </IconBase>
)

export const PinIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path
            d="M9.4 2.4l4.2 4.2-2 .7-2.3 2.3.2 2.6-5.7-5.7 2.6.2 2.3-2.3zM6.6 9.4l-3.9 3.9"
            strokeWidth="1.3"
        />
    </IconBase>
)

export const WarningIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path d="M8 2.6l5.9 10.3H2.1zM8 6.6v3" strokeWidth="1.4" />
        <circle cx="8" cy="11.3" r="0.8" fill="currentColor" stroke="none" />
    </IconBase>
)

export const StarIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path
            d="M8 1.9l1.8 3.8 4.1.5-3 2.9.8 4.1L8 11.2l-3.7 2 .8-4.1-3-2.9 4.1-.5z"
            fill="currentColor"
            strokeWidth="1"
        />
    </IconBase>
)

export const TrashIcon: React.FC<IconProps> = props => (
    <IconBase {...props}>
        <path
            d="M3 4.4h10M6.3 4.4V3h3.4v1.4M4.4 4.4l.6 8.4h6l.6-8.4M6.8 6.8v3.8M9.2 6.8v3.8"
            strokeWidth="1.3"
        />
    </IconBase>
)
