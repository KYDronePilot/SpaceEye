import {
    describeImageAge,
    describeNextImage,
    describeViewStatus,
    matchesViewFilter,
    VIEW_FILTERS
} from './gallery'

const MINUTE = 60 * 1000
const NOW = Date.UTC(2026, 11, 25, 12, 0, 0)

describe('matchesViewFilter', () => {
    it('lists every kind of view under "all"', () => {
        expect(matchesViewFilter('all', 'full-disk')).toBe(true)
        expect(matchesViewFilter('all', 'region')).toBe(true)
        expect(matchesViewFilter('all', 'custom')).toBe(true)
    })

    it('lists only views of the kind that is chosen', () => {
        expect(matchesViewFilter('region', 'region')).toBe(true)
        expect(matchesViewFilter('region', 'full-disk')).toBe(false)
        expect(matchesViewFilter('custom', 'region')).toBe(false)
    })

    it('offers "all" first', () => {
        expect(VIEW_FILTERS.map(filter => filter.id)).toEqual([
            'all',
            'full-disk',
            'region',
            'custom'
        ])
    })
})

describe('describeNextImage', () => {
    it('rounds the time left up to whole minutes', () => {
        // Downloaded 4 minutes ago, updated every 10
        expect(describeNextImage(NOW, NOW - 4 * MINUTE, 600)).toBe('next image in about 6 min')
        expect(describeNextImage(NOW, NOW - 4 * MINUTE - 1000, 600)).toBe(
            'next image in about 6 min'
        )
        expect(describeNextImage(NOW, NOW - 9.5 * MINUTE, 600)).toBe('next image in about 1 min')
    })

    it('says the image is due once the interval has passed', () => {
        expect(describeNextImage(NOW, NOW - 10 * MINUTE, 600)).toBe('next image any moment')
        expect(describeNextImage(NOW, NOW - 45 * MINUTE, 600)).toBe('next image any moment')
    })

    it('uses hours for long waits', () => {
        expect(describeNextImage(NOW, NOW, 3 * 60 * 60)).toBe('next image in about 3 hr')
    })

    it('gives no number if the clock makes no sense', () => {
        expect(describeNextImage(NOW, NOW + 3 * 24 * 60 * MINUTE, 600)).toBe('next image later')
    })
})

describe('describeImageAge', () => {
    it('counts whole minutes', () => {
        expect(describeImageAge(NOW, NOW - 30 * 1000)).toBe('Updated just now')
        expect(describeImageAge(NOW, NOW - 4.9 * MINUTE)).toBe('Updated 4 min ago')
        expect(describeImageAge(NOW, NOW - 125 * MINUTE)).toBe('Updated 2 hr ago')
    })
})

describe('describeViewStatus', () => {
    it('asks for a view when none is chosen', () => {
        expect(describeViewStatus({ hasView: false, now: NOW })).toEqual({
            kind: 'none',
            text: 'Choose a view for your desktop'
        })
    })

    it('says when the next image is due', () => {
        expect(
            describeViewStatus({
                hasView: true,
                now: NOW,
                downloadedAt: NOW - 4 * MINUTE,
                updateInterval: 600
            })
        ).toEqual({ kind: 'live', text: 'Live · next image in about 6 min' })
    })

    it('says how old the image is where there is room', () => {
        expect(
            describeViewStatus({
                hasView: true,
                now: NOW,
                downloadedAt: NOW - 4 * MINUTE,
                updateInterval: 600,
                showAge: true
            })
        ).toEqual({ kind: 'live', text: 'Updated 4 min ago · next image in about 6 min' })
    })

    it('is just "Live" before the time of the download is known', () => {
        expect(describeViewStatus({ hasView: true, now: NOW, updateInterval: 600 })).toEqual({
            kind: 'live',
            text: 'Live'
        })
    })

    it('shows the progress of a download', () => {
        expect(
            describeViewStatus({
                hasView: true,
                now: NOW,
                downloadedAt: NOW - 11 * MINUTE,
                updateInterval: 600,
                downloadPercentage: 45
            })
        ).toEqual({ kind: 'working', text: 'Downloading the latest image… 45%' })
    })

    it('leaves the number out while the progress is not known', () => {
        expect(describeViewStatus({ hasView: true, now: NOW, downloadPercentage: -1 })).toEqual({
            kind: 'working',
            text: 'Downloading the latest image…'
        })
    })

    it('points out a backup image', () => {
        expect(
            describeViewStatus({
                hasView: true,
                now: NOW,
                downloadedAt: NOW - 4 * MINUTE,
                updateInterval: 600,
                isBackup: true,
                showAge: true
            })
        ).toEqual({ kind: 'backup', text: 'Backup image · next image in about 6 min' })
        expect(describeViewStatus({ hasView: true, now: NOW, isBackup: true })).toEqual({
            kind: 'backup',
            text: 'Backup image'
        })
    })
})
