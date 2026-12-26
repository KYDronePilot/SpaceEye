/**
 * Makes the picture behind the icons in the window of the disk image (.dmg) the app is given out in
 * on macOS: `build/background.png`, and `build/background@2x.png` for screens with twice the
 * pixels. electron-builder puts the two together.
 *
 * Run it with Electron, which does the drawing: `yarn dmg-background`.
 *
 * The window is 660 x 400 points. The icon of the app is at (180, 200) and the Applications folder
 * at (480, 200), both 112 points across, standing on the horizon of the Earth. Where they are is
 * set under `dmg` in `electron-builder.yml`, which must agree with the picture.
 *
 * Finder writes the names under the icons in black when the system is light and in white when it
 * is dark. The Earth behind the names is a blue that both can be read on: keep it that way when
 * changing the colors.
 */
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

const W = 660
const H = 400
// The Earth: a circle far larger than the window, so that only a gentle curve of it shows
const R = 1800
const CX = W / 2
const LIMB_Y = 240
const CY = LIMB_Y + R

// Same stars every time
let seed = 20261225
function random() {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
}

function stars() {
    const out = []
    let made = 0
    while (made < 120) {
        const x = 6 + random() * (W - 12)
        const y = 6 + random() * 232
        const size = random()
        const brightness = random()
        // Keeps the words at the top clear
        if (x > 196 && x < 464 && y > 50 && y < 84) {
            continue
        }
        // Nothing in front of the Earth
        const limbAtX = CY - Math.sqrt(R * R - (x - CX) * (x - CX))
        if (y > limbAtX - 10) {
            continue
        }
        made += 1
        const radius = size > 0.93 ? 1.25 : size > 0.7 ? 0.85 : 0.55
        // Stars fade towards the glow of the horizon
        const fade = Math.min(1, (limbAtX - y) / 90)
        const opacity = (0.28 + brightness * 0.62) * (0.35 + 0.65 * fade)
        const tint = brightness > 0.8 ? '#cfe2ff' : brightness < 0.15 ? '#ffe9cf' : '#ffffff'
        out.push(
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(
                1
            )}" r="${radius}" fill="${tint}" opacity="${opacity.toFixed(2)}"/>`
        )
        if (size > 0.965) {
            out.push(
                `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(
                    1
                )}" r="3.4" fill="#bcd6ff" opacity="${(opacity * 0.16).toFixed(2)}"/>`
            )
        }
    }
    return out.join('\n        ')
}

// Offset of a gradient stop, for a distance in points below (inside) the horizon
const inside = points => `${(((R - points) / R) * 100).toFixed(3)}%`
// The glow is drawn on a circle a little larger than the Earth
const GLOW_R = R + 70
const glowAt = points => `${(((R + points) / GLOW_R) * 100).toFixed(3)}%`

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#03050c"/>
            <stop offset="0.34" stop-color="#060a1a"/>
            <stop offset="0.6" stop-color="#0a1433"/>
            <stop offset="1" stop-color="#0d1c46"/>
        </linearGradient>
        <radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${GLOW_R}">
            <stop offset="${glowAt(-2)}" stop-color="#a8d4ff" stop-opacity="0.9"/>
            <stop offset="${glowAt(3)}" stop-color="#5aa2ff" stop-opacity="0.5"/>
            <stop offset="${glowAt(14)}" stop-color="#3b7bf0" stop-opacity="0.24"/>
            <stop offset="${glowAt(38)}" stop-color="#2a55d8" stop-opacity="0.08"/>
            <stop offset="${glowAt(70)}" stop-color="#2a55d8" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="earth" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${R}">
            <stop offset="${inside(210)}" stop-color="#122a5c"/>
            <stop offset="${inside(120)}" stop-color="#22498e"/>
            <stop offset="${inside(58)}" stop-color="#356bb8"/>
            <stop offset="${inside(38)}" stop-color="#3b73c0"/>
            <stop offset="${inside(6)}" stop-color="#437dcb"/>
            <stop offset="${inside(2.6)}" stop-color="#5f9eea"/>
            <stop offset="${inside(0.7)}" stop-color="#b5dbff"/>
            <stop offset="100%" stop-color="#d9eeff"/>
        </radialGradient>
        <!-- Where the clouds show: not right under the horizon, where the names of the icons are -->
        <linearGradient id="cloudFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="${(286 / H).toFixed(3)}" stop-color="#ffffff" stop-opacity="0"/>
            <stop offset="${(330 / H).toFixed(3)}" stop-color="#ffffff" stop-opacity="1"/>
            <stop offset="1" stop-color="#ffffff" stop-opacity="0.75"/>
        </linearGradient>
        <mask id="cloudMask">
            <rect width="${W}" height="${H}" fill="url(#cloudFade)"/>
        </mask>
        <clipPath id="earthClip">
            <circle cx="${CX}" cy="${CY}" r="${R}"/>
        </clipPath>
        <filter id="clouds" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.0065 0.021" numOctaves="5" seed="11"/>
            <!-- Turns the noise into white, see-through where the noise is low -->
            <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  2.6 0 0 0 -1.1"/>
            <feGaussianBlur stdDeviation="0.6"/>
        </filter>
        <marker id="head" viewBox="0 0 12 12" refX="8.5" refY="6" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">
            <path d="M3 1.6 L8.6 6 L3 10.4" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        </marker>
    </defs>

    <!-- Space -->
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <g>
        ${stars()}
    </g>

    <!-- The path of a satellite, far behind -->
    <ellipse cx="${CX}" cy="330" rx="440" ry="218" fill="none" stroke="#9cc2ff" stroke-opacity="0.1" stroke-width="1"/>

    <!-- The Earth, with the glow of its air above the horizon -->
    <circle cx="${CX}" cy="${CY}" r="${GLOW_R}" fill="url(#glow)"/>
    <circle cx="${CX}" cy="${CY}" r="${R}" fill="url(#earth)"/>
    <g clip-path="url(#earthClip)">
        <g mask="url(#cloudMask)">
            <rect width="${W}" height="${H}" filter="url(#clouds)" opacity="0.2"/>
        </g>
    </g>

    <!-- From the app to the Applications folder, as a satellite would go -->
    <path d="M258 196 Q330 146 400 194" fill="none" stroke="#ffffff" stroke-opacity="0.85" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.1 8.6"/>
    <path d="M398.5 193 L402 195.4" fill="none" stroke="#ffffff" stroke-opacity="0" stroke-width="1" marker-end="url(#head)"/>

    <text x="${CX}" y="72" text-anchor="middle" fill="#ffffff" fill-opacity="0.94" font-family="system-ui, -apple-system, 'SF Pro Text', 'Helvetica Neue', Helvetica, sans-serif" font-size="15" font-weight="600" letter-spacing="0.1">Drag SpaceEye to Applications</text>
</svg>
`

const OUT_DIR = path.join(__dirname, '..', 'build')

/**
 * Save a picture of the page.
 *
 * @param {Electron.BrowserWindow} window - Window the picture is drawn in
 * @param {number} scale - Pixels to a point
 * @param {string} file - Where to save the picture
 */
async function capture(window, scale, file) {
    const { debugger: debug } = window.webContents
    await debug.sendCommand('Emulation.setDeviceMetricsOverride', {
        width: W,
        height: H,
        deviceScaleFactor: scale,
        mobile: false
    })
    // Gives the page time to be drawn again at the new size
    await new Promise(resolve => setTimeout(resolve, 250))
    const { data } = await debug.sendCommand('Page.captureScreenshot', {
        format: 'png',
        clip: { x: 0, y: 0, width: W, height: H, scale: 1 }
    })
    fs.writeFileSync(file, Buffer.from(data, 'base64'))
    console.log('Wrote', path.relative(process.cwd(), file))
}

if (app.dock !== undefined) {
    app.dock.hide()
}

app.whenReady()
    .then(async () => {
        const window = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
        window.webContents.debugger.attach('1.3')
        const page =
            '<!doctype html><meta charset="utf-8">' +
            '<style>html, body { margin: 0; overflow: hidden; background: #000 } svg { display: block }</style>' +
            svg
        await window.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`)
        await capture(window, 1, path.join(OUT_DIR, 'background.png'))
        await capture(window, 2, path.join(OUT_DIR, 'background@2x.png'))
        app.quit()
    })
    .catch(error => {
        console.error(error)
        app.exit(1)
    })
