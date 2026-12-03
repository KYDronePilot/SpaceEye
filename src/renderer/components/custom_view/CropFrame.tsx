import * as React from 'react'
import styled from 'styled-components'

import { CropDragTarget, CropRegion, dragCropRegion } from '../../../shared/custom_views'

/**
 * Container the image and crop rectangle are positioned in.
 */
const Frame = styled.div`
    position: relative;
    width: 100%;
    height: 100%;
    user-select: none;
`

/**
 * Layer holding the image, clipped to rounded corners.
 */
const ImageLayer = styled.div`
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: 10px;
    background-color: black;
    box-shadow: 0 3px 10px rgba(0, 0, 0, 0.3);
`

const Image = styled.img`
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
`

/**
 * Darkens everything in the image layer outside of the crop rectangle, using a
 * shadow big enough to cover the rest of the layer.
 */
const Shade = styled.div`
    position: absolute;
    box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.6);
    pointer-events: none;
`

/**
 * The crop rectangle itself, which can be dragged to move it.
 *
 * Its pseudo-elements draw guide lines dividing it into thirds.
 */
const CropRectangle = styled.div`
    position: absolute;
    box-sizing: border-box;
    border: 1px solid rgba(255, 255, 255, 0.9);
    cursor: move;
    &::before,
    &::after {
        content: '';
        position: absolute;
        border: 0 solid rgba(255, 255, 255, 0.25);
        pointer-events: none;
    }
    &::before {
        top: 0;
        bottom: 0;
        left: 33.33%;
        right: 33.33%;
        border-left-width: 1px;
        border-right-width: 1px;
    }
    &::after {
        left: 0;
        right: 0;
        top: 33.33%;
        bottom: 33.33%;
        border-top-width: 1px;
        border-bottom-width: 1px;
    }
`

/**
 * Handle on an edge or corner of the crop rectangle, which can be dragged to
 * resize it.
 *
 * The handle itself is an invisible area that's easy to grab, with a smaller
 * visible dot in its center.
 */
const Handle = styled.div`
    position: absolute;
    width: 24px;
    height: 24px;
    transform: translate(-50%, -50%);
    &::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        width: 10px;
        height: 10px;
        transform: translate(-50%, -50%);
        border-radius: 50%;
        background-color: white;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
    }
`

interface HandleInformation {
    target: CropDragTarget
    left: string
    top: string
    cursor: string
}

const HANDLES: HandleInformation[] = [
    { target: 'nw', left: '0%', top: '0%', cursor: 'nwse-resize' },
    { target: 'n', left: '50%', top: '0%', cursor: 'ns-resize' },
    { target: 'ne', left: '100%', top: '0%', cursor: 'nesw-resize' },
    { target: 'e', left: '100%', top: '50%', cursor: 'ew-resize' },
    { target: 'se', left: '100%', top: '100%', cursor: 'nwse-resize' },
    { target: 's', left: '50%', top: '100%', cursor: 'ns-resize' },
    { target: 'sw', left: '0%', top: '100%', cursor: 'nesw-resize' },
    { target: 'w', left: '0%', top: '50%', cursor: 'ew-resize' }
]

/**
 * Format a fraction as a CSS percentage.
 *
 * @param fraction - Fraction to format
 * @returns CSS percentage
 */
function toPercent(fraction: number): string {
    return `${fraction * 100}%`
}

interface CropFrameProps {
    /**
     * Image being cropped
     */
    src: string
    /**
     * Currently selected region of the image
     */
    crop: CropRegion
    onChange: (crop: CropRegion) => void
}

/**
 * An image with an adjustable crop rectangle overlaid on it.
 *
 * Fills its parent, which should have the same aspect ratio as the image.
 *
 * @param props - Component props
 * @returns Crop frame
 */
const CropFrame: React.FC<CropFrameProps> = props => {
    const { src, crop, onChange } = props
    const frameRef = React.useRef<HTMLDivElement>(null)
    const stopDragRef = React.useRef<() => void>()

    // If removed while dragging, stop listening for the rest of the drag
    React.useEffect(
        () => () => {
            if (stopDragRef.current !== undefined) {
                stopDragRef.current()
            }
        },
        []
    )

    /**
     * Start dragging part of the crop rectangle, following the mouse until its
     * button is released.
     *
     * @param event - Mouse down event starting the drag
     * @param target - Part of the crop rectangle being dragged
     * @param cursor - Cursor to show for the duration of the drag
     */
    const startDrag = (event: React.MouseEvent, target: CropDragTarget, cursor: string) => {
        if (event.button !== 0 || frameRef.current === null) {
            return
        }
        event.preventDefault()
        event.stopPropagation()
        if (stopDragRef.current !== undefined) {
            stopDragRef.current()
        }

        const { width, height } = frameRef.current.getBoundingClientRect()
        const startX = event.clientX
        const startY = event.clientY
        const onMouseMove = (moveEvent: MouseEvent) => {
            onChange(
                dragCropRegion(
                    crop,
                    target,
                    (moveEvent.clientX - startX) / width,
                    (moveEvent.clientY - startY) / height
                )
            )
        }
        const stopDrag = () => {
            window.removeEventListener('mousemove', onMouseMove)
            window.removeEventListener('mouseup', stopDrag)
            window.removeEventListener('blur', stopDrag)
            document.body.style.cursor = ''
            stopDragRef.current = undefined
        }
        window.addEventListener('mousemove', onMouseMove)
        window.addEventListener('mouseup', stopDrag)
        window.addEventListener('blur', stopDrag)
        // Keep the cursor consistent, even if the mouse gets ahead of the rectangle
        document.body.style.cursor = cursor
        stopDragRef.current = stopDrag
    }

    const rectangleStyle = {
        left: toPercent(crop.x),
        top: toPercent(crop.y),
        width: toPercent(crop.width),
        height: toPercent(crop.height)
    }

    return (
        <Frame ref={frameRef}>
            <ImageLayer>
                <Image src={src} alt="" draggable={false} />
                <Shade style={rectangleStyle} />
            </ImageLayer>
            <CropRectangle
                id="crop-rectangle"
                style={rectangleStyle}
                onMouseDown={event => startDrag(event, 'move', 'move')}
            >
                {HANDLES.map(handle => (
                    <Handle
                        id={`crop-handle-${handle.target}`}
                        key={handle.target}
                        style={{ left: handle.left, top: handle.top, cursor: handle.cursor }}
                        onMouseDown={event => startDrag(event, handle.target, handle.cursor)}
                    />
                ))}
            </CropRectangle>
        </Frame>
    )
}

export default CropFrame
