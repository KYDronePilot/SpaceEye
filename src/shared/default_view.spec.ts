import { ImageSource, RootSatelliteConfig, Satellite } from './config_types'
import {
    chooseDefaultView,
    estimateLongitude,
    getStandardUtcOffsetMinutes,
    longitudeDistance
} from './default_view'

/**
 * Make a satellite with a regional view followed by a full disk view.
 *
 * @param id - ID of the satellite
 * @param name - Name of the satellite
 * @returns Satellite, whose full disk view has the ID `id * 10`
 */
function makeSatellite(id: number, name: string): Satellite {
    const imageSources = [({ id: 0, dimensions: [100, 100] } as unknown) as ImageSource]
    return {
        id,
        name,
        views: [
            { id: id * 10 + 1, name: 'Somewhere', imageSources },
            { id: id * 10, name: 'Full Disk', imageSources }
        ]
    }
}

const CONFIG = ({
    satellites: [
        makeSatellite(0, 'GOES-East'),
        makeSatellite(1, 'GOES-West'),
        makeSatellite(2, 'Himawari-8'),
        makeSatellite(3, 'Meteosat-8'),
        makeSatellite(4, 'Meteosat-11'),
        makeSatellite(5, 'Meteosat-9')
    ]
} as unknown) as RootSatelliteConfig

/**
 * Get the ID of the satellite whose view is chosen for a UTC offset.
 *
 * @param utcOffsetHours - Offset from UTC in hours
 * @returns ID of the satellite the chosen view belongs to
 */
function chosenSatellite(utcOffsetHours: number): number | undefined {
    const view = chooseDefaultView(CONFIG, utcOffsetHours * 60)
    return view === undefined ? undefined : view.id / 10
}

describe('estimateLongitude', () => {
    it('is 15 degrees per hour from UTC', () => {
        expect(estimateLongitude(0)).toBe(0)
        expect(estimateLongitude(-5 * 60)).toBe(-75)
        expect(estimateLongitude(5.5 * 60)).toBe(82.5)
    })

    it('stays within -180 to 180 degrees', () => {
        expect(estimateLongitude(14 * 60)).toBe(180)
        expect(estimateLongitude(-13 * 60)).toBe(-180)
    })

    it('treats an unknown offset as UTC', () => {
        expect(estimateLongitude(NaN)).toBe(0)
    })
})

describe('longitudeDistance', () => {
    it('is the difference between nearby longitudes', () => {
        expect(longitudeDistance(-75, -90)).toBe(15)
        expect(longitudeDistance(10, -20)).toBe(30)
    })

    it('goes the short way around the Earth', () => {
        expect(longitudeDistance(170, -170)).toBe(20)
        expect(longitudeDistance(-137.2, 180)).toBeCloseTo(42.8)
    })
})

describe('getStandardUtcOffsetMinutes', () => {
    it('is a whole number of minutes within the range of real time zones', () => {
        const offset = getStandardUtcOffsetMinutes(2026)
        expect(Number.isInteger(offset)).toBe(true)
        expect(offset).toBeGreaterThanOrEqual(-12 * 60)
        expect(offset).toBeLessThanOrEqual(14 * 60)
    })

    it('is never ahead of the offset at any time of the year', () => {
        // Daylight saving time only ever moves clocks ahead of standard time
        const offset = getStandardUtcOffsetMinutes(2026)
        for (let month = 0; month < 12; month += 1) {
            expect(offset).toBeLessThanOrEqual(-new Date(2026, month, 15).getTimezoneOffset())
        }
    })
})

describe('chooseDefaultView', () => {
    it('chooses GOES-East for the eastern and central Americas', () => {
        // New York, Chicago, Denver, Sao Paulo
        expect(chosenSatellite(-5)).toBe(0)
        expect(chosenSatellite(-6)).toBe(0)
        expect(chosenSatellite(-7)).toBe(0)
        expect(chosenSatellite(-3)).toBe(0)
    })

    it('chooses GOES-West for the Pacific coast, Alaska and Hawaii', () => {
        expect(chosenSatellite(-8)).toBe(1)
        expect(chosenSatellite(-9)).toBe(1)
        expect(chosenSatellite(-10)).toBe(1)
    })

    it('chooses the Meteosat over 0 degrees for western Europe and west Africa', () => {
        expect(chosenSatellite(0)).toBe(4)
        expect(chosenSatellite(1)).toBe(4)
        expect(chosenSatellite(-1)).toBe(4)
    })

    it('chooses the Meteosat over the Indian Ocean from eastern Europe to India', () => {
        expect(chosenSatellite(2)).toBe(5)
        expect(chosenSatellite(3)).toBe(5)
        expect(chosenSatellite(5.5)).toBe(5)
    })

    it('chooses Himawari for east Asia and Oceania', () => {
        // Bangkok, Beijing, Tokyo, Sydney, Auckland
        expect(chosenSatellite(7)).toBe(2)
        expect(chosenSatellite(8)).toBe(2)
        expect(chosenSatellite(9)).toBe(2)
        expect(chosenSatellite(10)).toBe(2)
        expect(chosenSatellite(12)).toBe(2)
    })

    it('never chooses a satellite without a known position', () => {
        // Meteosat-8 is closer to UTC+3 than any satellite with a position, but has none itself
        for (let hours = -12; hours <= 14; hours += 1) {
            expect(chosenSatellite(hours)).not.toBe(3)
        }
    })

    it('chooses the full disk view of the satellite', () => {
        const view = chooseDefaultView(CONFIG, -5 * 60)
        expect(view?.name).toBe('Full Disk')
    })

    it('skips satellites that have no full disk view', () => {
        const config = ({
            satellites: [
                { ...makeSatellite(0, 'GOES-East'), views: [] },
                makeSatellite(1, 'GOES-West')
            ]
        } as unknown) as RootSatelliteConfig
        expect(chooseDefaultView(config, -5 * 60)?.id).toBe(10)
    })

    it('chooses nothing if no satellite in the config has a known position', () => {
        const config = ({
            satellites: [makeSatellite(3, 'Meteosat-8'), makeSatellite(99, 'Unknown')]
        } as unknown) as RootSatelliteConfig
        expect(chooseDefaultView(config, 0)).toBeUndefined()
    })
})
