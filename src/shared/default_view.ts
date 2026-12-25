/**
 * Choosing the view a new user starts with, so their desktop changes as soon as
 * SpaceEye is first opened rather than only after they find and pick a view.
 *
 * The view is the full disk of the satellite closest to the user, with the
 * user's position estimated from their time zone.
 */
import { RootSatelliteConfig, SatelliteView } from './config_types'
import { isFullDiskView } from './custom_views'

/**
 * Longitude (in degrees east) each satellite in the config is stationed over,
 * by satellite ID.
 *
 * Satellites not listed here are never chosen as the default. Meteosat-8 (ID 3)
 * is left out on purpose, as it no longer provides live imagery.
 */
export const SATELLITE_LONGITUDES: { [satelliteId: number]: number } = {
    // GOES-East
    0: -75.2,
    // GOES-West
    1: -137.2,
    // Himawari
    2: 140.7,
    // Meteosat over 0 degrees (Europe and Africa)
    4: 0,
    // Meteosat over the Indian Ocean
    5: 45.5
}

/**
 * Get the offset from UTC of the computer's time zone when daylight saving time
 * is not in effect.
 *
 * @param year - Year to get the offset in
 * @returns Offset in minutes, positive when ahead of (east of) UTC
 */
export function getStandardUtcOffsetMinutes(year = new Date().getFullYear()): number {
    // `getTimezoneOffset` is positive behind UTC and gets smaller during daylight saving time,
    // so standard time is whichever of midwinter and midsummer has the larger value
    const january = new Date(year, 0, 1).getTimezoneOffset()
    const july = new Date(year, 6, 1).getTimezoneOffset()
    return -Math.max(january, july)
}

/**
 * Estimate the longitude of somewhere from its time zone.
 *
 * @param utcOffsetMinutes - Offset from UTC in minutes, positive when ahead of UTC
 * @returns Approximate longitude in degrees east (-180 to 180)
 */
export function estimateLongitude(utcOffsetMinutes: number): number {
    if (!Number.isFinite(utcOffsetMinutes)) {
        return 0
    }
    // The Earth turns 15 degrees per hour
    const longitude = (utcOffsetMinutes / 60) * 15
    return Math.min(Math.max(longitude, -180), 180)
}

/**
 * Get the angle between two longitudes, going the short way around the Earth.
 *
 * @param a - First longitude in degrees
 * @param b - Second longitude in degrees
 * @returns Angle in degrees (0 to 180)
 */
export function longitudeDistance(a: number, b: number): number {
    const difference = Math.abs(a - b) % 360
    return difference > 180 ? 360 - difference : difference
}

/**
 * Choose the view a new user should start with.
 *
 * @param config - Satellite config to choose a view from
 * @param utcOffsetMinutes - Offset from UTC of the user's time zone in minutes,
 * positive when ahead of UTC
 * @returns Full disk view of the satellite nearest the user, or `undefined` if
 * no suitable view is in the config
 */
export function chooseDefaultView(
    config: RootSatelliteConfig,
    utcOffsetMinutes: number
): SatelliteView | undefined {
    const userLongitude = estimateLongitude(utcOffsetMinutes)
    let closestView: SatelliteView | undefined
    let closestDistance = Infinity
    for (const satellite of config.satellites) {
        const satelliteLongitude = SATELLITE_LONGITUDES[satellite.id]
        const fullDiskView = satellite.views.find(view => isFullDiskView(view))
        if (satelliteLongitude !== undefined && fullDiskView !== undefined) {
            const distance = longitudeDistance(userLongitude, satelliteLongitude)
            if (distance < closestDistance) {
                closestView = fullDiskView
                closestDistance = distance
            }
        }
    }
    return closestView
}
