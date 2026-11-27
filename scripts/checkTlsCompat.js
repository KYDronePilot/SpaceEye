/**
 * Check that HTTPS endpoints the app depends on still present a certificate chain that released
 * versions of SpaceEye accept.
 *
 * Must be run by the Electron binary in Node mode, not by plain Node. On macOS:
 *
 *     ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron \
 *         scripts/checkTlsCompat.js <url>...
 *
 * Requests from the main process go through Electron's build of Node, which verifies certificates
 * with BoringSSL against the root list compiled into that Electron release. It rejects chains that
 * plain Node of the same version accepts (for example, one that includes a cross-sign leading to
 * an expired root), so only the real binary gives a meaningful answer.
 *
 * Only certificate verification is checked: any HTTP response counts as a pass.
 *
 * Exits non-zero if a URL fails verification, or if any certificate in a verified chain is within
 * MIN_DAYS_LEFT days (default 14) of expiring.
 */
const https = require('https')
const tls = require('tls')

const MIN_DAYS_LEFT = Number(process.env.MIN_DAYS_LEFT || 14)
const ATTEMPTS = 3
const RETRY_DELAY_MS = 10000
const TIMEOUT_MS = 20000
const DAY_MS = 24 * 60 * 60 * 1000

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Read the certificate chain from a connected TLS socket, leaf first.
 *
 * @param socket - Connected TLS socket
 * @returns Certificates in the chain
 */
function readChain(socket) {
    const chain = []
    const seen = new Set()
    let cert = socket.getPeerCertificate(true)
    while (cert && cert.subject && !seen.has(cert.fingerprint256)) {
        seen.add(cert.fingerprint256)
        chain.push({
            subject: cert.subject.CN || cert.subject.O,
            issuer: cert.issuer.CN || cert.issuer.O,
            validTo: new Date(cert.valid_to)
        })
        cert = cert.issuerCertificate
    }
    return chain
}

/**
 * Request a URL the same way the app does, with default certificate verification.
 *
 * @param url - URL to request
 * @returns HTTP status and the verified certificate chain
 */
function verify(url) {
    return new Promise((resolve, reject) => {
        const request = https.get(url, { agent: false, timeout: TIMEOUT_MS }, response => {
            const chain = readChain(response.socket)
            response.destroy()
            resolve({ status: response.statusCode, chain })
        })
        request.on('timeout', () => {
            reject(new Error(`timed out after ${TIMEOUT_MS / 1000}s`))
            request.abort()
        })
        request.on('error', reject)
    })
}

/**
 * Fetch the chain a host presents without verifying it, to show what was rejected.
 *
 * @param url - URL whose host to connect to
 * @returns Presented certificate chain, or an empty list if the connection failed
 */
function readPresentedChain(url) {
    return new Promise(resolve => {
        const { hostname, port } = new URL(url)
        const socket = tls.connect(
            {
                host: hostname,
                port: port || 443,
                servername: hostname,
                rejectUnauthorized: false,
                timeout: TIMEOUT_MS
            },
            () => {
                const chain = readChain(socket)
                socket.destroy()
                resolve(chain)
            }
        )
        socket.on('timeout', () => socket.destroy())
        socket.on('error', () => resolve([]))
        socket.on('close', () => resolve([]))
    })
}

const daysLeft = cert => Math.floor((cert.validTo.getTime() - Date.now()) / DAY_MS)

function printChain(chain) {
    chain.forEach(cert => {
        const expires = cert.validTo.toISOString().slice(0, 10)
        console.log(
            `    ${cert.subject} <- ${cert.issuer}, expires ${expires} (${daysLeft(cert)} days)`
        )
    })
}

function reportFailure(url, reason) {
    console.log(`FAIL ${url}: ${reason}`)
    if (process.env.GITHUB_ACTIONS) {
        console.log(`::error title=TLS check failed::${url}: ${reason}`)
    }
}

/**
 * Check one URL, retrying so a network blip doesn't raise a false alarm.
 *
 * @param url - URL to check
 * @returns Whether the URL passed
 */
async function check(url) {
    let result
    let lastError
    for (let attempt = 1; attempt <= ATTEMPTS && result === undefined; attempt += 1) {
        try {
            result = await verify(url)
        } catch (error) {
            lastError = error
            if (attempt < ATTEMPTS) {
                await sleep(RETRY_DELAY_MS)
            }
        }
    }
    if (result === undefined) {
        reportFailure(url, lastError.code || lastError.message)
        const presented = await readPresentedChain(url)
        if (presented.length > 0) {
            console.log('  Chain presented by the server (not verified):')
            printChain(presented)
        }
        return false
    }
    const expiring = result.chain.filter(cert => daysLeft(cert) < MIN_DAYS_LEFT)
    if (expiring.length > 0) {
        const names = expiring.map(cert => `"${cert.subject}" (${daysLeft(cert)} days)`).join(', ')
        reportFailure(url, `certificate expiring within ${MIN_DAYS_LEFT} days: ${names}`)
    } else {
        console.log(`PASS ${url} (HTTP ${result.status})`)
    }
    printChain(result.chain)
    return expiring.length === 0
}

async function main() {
    const urls = process.argv.slice(2)
    if (urls.length === 0) {
        console.error(
            'Usage: ELECTRON_RUN_AS_NODE=1 <Electron binary> scripts/checkTlsCompat.js <url>...'
        )
        process.exit(2)
    }
    if (!process.versions.electron) {
        console.error(
            'Not running under Electron. Run with ELECTRON_RUN_AS_NODE=1 and the Electron binary;' +
                ' plain Node verifies certificates differently and would give a false pass.'
        )
        process.exit(2)
    }
    console.log(`Electron ${process.versions.electron} (Node ${process.versions.node})`)
    let allPassed = true
    for (const url of urls) {
        if (!(await check(url))) {
            allPassed = false
        }
    }
    process.exit(allPassed ? 0 : 1)
}

main()
