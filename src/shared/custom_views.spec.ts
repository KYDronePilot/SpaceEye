import { ImageSource, SatelliteView } from './config_types'
import {
    cropRegionToPixels,
    CUSTOM_VIEW_ID_OFFSET,
    CustomView,
    dragCropRegion,
    getCenteredCropRegion,
    getImageSourceWithWidth,
    getLargestImageSource,
    getNewCustomViewName,
    getNextCustomViewId,
    isCustomViewId,
    isFullDiskView,
    MIN_CROP_SIZE,
    sanitizeCropRegion
} from './custom_views'
import { setLanguage } from './localization'

/**
 * Make a view with square image sources of the given widths.
 *
 * @param name - Name of the view
 * @param widths - Widths of the view's image sources
 * @returns View
 */
function makeView(name: string, widths: number[]): SatelliteView {
    return {
        id: 0,
        name,
        imageSources: widths.map(
            (width, id) => (({ id, dimensions: [width, width] } as unknown) as ImageSource)
        )
    }
}

describe('custom view helpers', () => {
    it('tells custom view IDs apart from satellite config view IDs', () => {
        expect(isCustomViewId(0)).toBe(false)
        expect(isCustomViewId(47)).toBe(false)
        expect(isCustomViewId(CUSTOM_VIEW_ID_OFFSET)).toBe(true)
        expect(isCustomViewId(CUSTOM_VIEW_ID_OFFSET + 12)).toBe(true)
    })

    it('only treats full disk views as full disk', () => {
        expect(isFullDiskView(makeView('Full Disk', [270]))).toBe(true)
        expect(isFullDiskView(makeView(' full disk ', [270]))).toBe(true)
        expect(isFullDiskView(makeView('Continental US', [270]))).toBe(false)
    })

    it('picks the highest resolution image source', () => {
        const view = makeView('Full Disk', [270, 4320, 1440, 2880])
        expect(getLargestImageSource(view).dimensions).toEqual([4320, 4320])
    })

    it('picks the smallest image source that is wide enough', () => {
        const view = makeView('Full Disk', [4320, 270, 2880, 1440])
        expect(getImageSourceWithWidth(view, 100).dimensions[0]).toBe(270)
        expect(getImageSourceWithWidth(view, 800).dimensions[0]).toBe(1440)
        expect(getImageSourceWithWidth(view, 1440).dimensions[0]).toBe(1440)
        expect(getImageSourceWithWidth(view, 9000).dimensions[0]).toBe(4320)
    })
})

describe('custom view IDs and names', () => {
    /**
     * Make a custom view.
     *
     * @param id - ID of the view
     * @param name - Name of the view
     * @returns Custom view
     */
    function makeCustomView(id: number, name: string): CustomView {
        return { id, name, sourceViewId: 0, crop: { x: 0, y: 0, width: 1, height: 1 } }
    }

    it('starts IDs at the custom view offset', () => {
        expect(getNextCustomViewId([])).toBe(CUSTOM_VIEW_ID_OFFSET)
        expect(getNextCustomViewId([], undefined)).toBe(CUSTOM_VIEW_ID_OFFSET)
    })

    it('gives out an ID above every existing view', () => {
        const views = [
            makeCustomView(CUSTOM_VIEW_ID_OFFSET + 4, 'Custom 1'),
            makeCustomView(CUSTOM_VIEW_ID_OFFSET + 2, 'Custom 2')
        ]
        expect(getNextCustomViewId(views)).toBe(CUSTOM_VIEW_ID_OFFSET + 5)
    })

    it('never reuses the ID of a view that was deleted or changed', () => {
        // Views 0 to 6 have existed, but only view 2 is left
        const views = [makeCustomView(CUSTOM_VIEW_ID_OFFSET + 2, 'Custom 1')]
        expect(getNextCustomViewId(views, CUSTOM_VIEW_ID_OFFSET + 7)).toBe(
            CUSTOM_VIEW_ID_OFFSET + 7
        )
        expect(getNextCustomViewId([], CUSTOM_VIEW_ID_OFFSET + 7)).toBe(CUSTOM_VIEW_ID_OFFSET + 7)
    })

    it('names the first view "Custom 1"', () => {
        expect(getNewCustomViewName([])).toBe('Custom 1')
    })

    it('names a view after the lowest number not taken', () => {
        const views = [
            makeCustomView(CUSTOM_VIEW_ID_OFFSET, 'Custom 1'),
            makeCustomView(CUSTOM_VIEW_ID_OFFSET + 1, 'Custom 2')
        ]
        expect(getNewCustomViewName(views)).toBe('Custom 3')
        // Once the first view is deleted, its name is free again
        expect(getNewCustomViewName(views.slice(1))).toBe('Custom 1')
    })

    it('goes by the names, not the IDs', () => {
        // A view keeps its name but gets a new ID when its region is changed
        const views = [makeCustomView(CUSTOM_VIEW_ID_OFFSET + 9, 'Custom 1')]
        expect(getNewCustomViewName(views)).toBe('Custom 2')
    })

    it('names a view in the language of the user', () => {
        setLanguage('zh-Hans')
        try {
            expect(getNewCustomViewName([])).toBe('自定义 1')
            // A view made while the app was in English keeps its name, and takes no number
            const views = [
                makeCustomView(CUSTOM_VIEW_ID_OFFSET, 'Custom 1'),
                makeCustomView(CUSTOM_VIEW_ID_OFFSET + 1, '自定义 1')
            ]
            expect(getNewCustomViewName(views)).toBe('自定义 2')
        } finally {
            setLanguage('en')
        }
    })
})

describe('crop regions', () => {
    it('leaves valid regions alone when sanitizing', () => {
        const crop = { x: 0.2, y: 0.3, width: 0.5, height: 0.25 }
        expect(sanitizeCropRegion(crop)).toEqual(crop)
    })

    it('forces invalid regions inside the image when sanitizing', () => {
        expect(sanitizeCropRegion({ x: 0.9, y: -1, width: 0.5, height: 3 })).toEqual({
            x: 0.5,
            y: 0,
            width: 0.5,
            height: 1
        })
        expect(sanitizeCropRegion({ x: NaN, y: 0.95, width: 0, height: 0.01 })).toEqual({
            x: 0,
            y: 1 - MIN_CROP_SIZE,
            width: MIN_CROP_SIZE,
            height: MIN_CROP_SIZE
        })
    })

    it('converts regions to pixels within the image', () => {
        expect(
            cropRegionToPixels({ x: 0.25, y: 0.5, width: 0.5, height: 0.25 }, 4320, 4320)
        ).toEqual({ x: 1080, y: 2160, width: 2160, height: 1080 })
        expect(cropRegionToPixels({ x: 0.5, y: 0.5, width: 0.9, height: 0.9 }, 100, 100)).toEqual({
            x: 50,
            y: 50,
            width: 50,
            height: 50
        })
    })

    it('centers the default region with the requested aspect ratio', () => {
        const wide = getCenteredCropRegion(2)
        expect(wide).toEqual({ x: 0.25, y: 0.375, width: 0.5, height: 0.25 })
        const tall = getCenteredCropRegion(0.5)
        expect(tall).toEqual({ x: 0.375, y: 0.25, width: 0.25, height: 0.5 })
    })

    it('moves without resizing or leaving the image', () => {
        const start = { x: 0.25, y: 0.25, width: 0.5, height: 0.25 }
        expect(dragCropRegion(start, 'move', 0.125, -0.125)).toEqual({
            x: 0.375,
            y: 0.125,
            width: 0.5,
            height: 0.25
        })
        expect(dragCropRegion(start, 'move', 5, 5)).toEqual({
            x: 0.5,
            y: 0.75,
            width: 0.5,
            height: 0.25
        })
        expect(dragCropRegion(start, 'move', -5, -5)).toEqual({
            x: 0,
            y: 0,
            width: 0.5,
            height: 0.25
        })
    })

    it('resizes only the dragged edges', () => {
        const start = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
        expect(dragCropRegion(start, 'e', 0.125, 0.5)).toEqual({ ...start, width: 0.625 })
        expect(dragCropRegion(start, 's', 0.5, 0.125)).toEqual({ ...start, height: 0.625 })
        expect(dragCropRegion(start, 'nw', 0.125, -0.125)).toEqual({
            x: 0.375,
            y: 0.125,
            width: 0.375,
            height: 0.625
        })
    })

    it('keeps resized regions inside the image and above the minimum size', () => {
        const start = { x: 0.25, y: 0.25, width: 0.5, height: 0.5 }
        expect(dragCropRegion(start, 'se', 5, 5)).toEqual({
            x: 0.25,
            y: 0.25,
            width: 0.75,
            height: 0.75
        })
        expect(dragCropRegion(start, 'nw', -5, -5)).toEqual({
            x: 0,
            y: 0,
            width: 0.75,
            height: 0.75
        })
        const collapsed = dragCropRegion(start, 'e', -5, 0)
        expect(collapsed.x).toBe(0.25)
        expect(collapsed.width).toBeCloseTo(MIN_CROP_SIZE)
        const collapsedUp = dragCropRegion(start, 'n', 0, 5)
        expect(collapsedUp.y + collapsedUp.height).toBeCloseTo(0.75)
        expect(collapsedUp.height).toBeCloseTo(MIN_CROP_SIZE)
    })
})
