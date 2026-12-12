import dns from 'dns/promises'
import net from 'net'
import http from 'http'
import https from 'https'
import zlib from 'zlib'

// Fetches a URL an owner typed in, without letting it reach our own network (SSRF).
//  - only http/https on ports 80/443, no credentials in the URL
//  - the host is resolved HERE, every address is checked, and the connection is pinned to the checked address,
//    so the name cannot resolve to something else a moment later (DNS rebinding)
//  - every redirect is checked again, the body is capped while streaming (also after decompression), and time is limited
// Errors carry a short code, never raw network text, so the API cannot be used to probe the internal network.

export class FeedFetchError extends Error {
  constructor(code, { status, retryAfterMs, retryable = false } = {}) {
    super(code)
    this.code = code
    this.status = status
    this.retryAfterMs = retryAfterMs
    this.retryable = retryable
  }
}

export const MAX_URL_LENGTH = 2048
export const DEFAULTS = { timeoutMs: 10_000, maxBytes: 2 * 1024 * 1024, maxRedirects: 3 }

// Only the test suite may reach a local fake feed server, and only the exact hosts it lists (CALENDAR_ALLOW_PRIVATE=127.0.0.1).
// Every other private address stays blocked even in tests. This has no effect outside NODE_ENV=test.
const testAllowed = (host) => process.env.NODE_ENV === 'test' && String(process.env.CALENDAR_ALLOW_PRIVATE || '').split(',').map((h) => h.trim()).filter(Boolean).includes(host)

const blocked = new net.BlockList()
for (const [net4, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) blocked.addSubnet(net4, bits, 'ipv4')
for (const [net6, bits] of [
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001::', 32], ['2001:db8::', 32], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
]) blocked.addSubnet(net6, bits, 'ipv6')

// ::ffff:10.0.0.1 and ::ffff:a00:1 are IPv4 addresses in disguise
function unmap(ip) {
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (m) return m[1]
  const h = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(ip)
  if (h) {
    const hi = parseInt(h[1], 16)
    const lo = parseInt(h[2], 16)
    return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
  }
  return ip
}

export function isBlockedIp(ip) {
  const addr = unmap(String(ip))
  const family = net.isIP(addr)
  if (!family) return true
  return blocked.check(addr, family === 4 ? 'ipv4' : 'ipv6')
}

const BLOCKED_HOST = /(^|\.)(localhost|local|internal|localdomain|intranet|corp|home|lan)$/i

/** Normalises and checks the shape of a URL (no network). Returns a URL object or throws FeedFetchError. */
export function parseFeedUrl(input) {
  let raw = String(input || '').trim()
  if (!raw || raw.length > MAX_URL_LENGTH) throw new FeedFetchError('INVALID_URL')
  raw = raw.replace(/^webcals?:\/\//i, 'https://') // webcal:// is just https for calendars
  let url
  try { url = new URL(raw) } catch { throw new FeedFetchError('INVALID_URL') }
  if (!['http:', 'https:'].includes(url.protocol)) throw new FeedFetchError('INVALID_URL')
  if (url.username || url.password) throw new FeedFetchError('INVALID_URL')
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (!host) throw new FeedFetchError('INVALID_URL')
  if (!testAllowed(host)) {
    if (port !== 80 && port !== 443) throw new FeedFetchError('BLOCKED_URL')
    if (BLOCKED_HOST.test(host)) throw new FeedFetchError('BLOCKED_URL')
    if (net.isIP(host) && isBlockedIp(host)) throw new FeedFetchError('BLOCKED_URL')
  }
  url.hash = ''
  return url
}

/** Resolves the host and returns the one address the connection must use. Every address must be public. */
export async function resolvePublic(url, resolver = dns.lookup) {
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (net.isIP(host)) return { address: unmap(host), family: net.isIP(unmap(host)) } // already checked by parseFeedUrl
  let list
  try { list = await resolver(host, { all: true, verbatim: true }) } catch { throw new FeedFetchError('DNS_FAILED', { retryable: true }) }
  if (!list?.length) throw new FeedFetchError('DNS_FAILED', { retryable: true })
  if (!testAllowed(host) && list.some((a) => isBlockedIp(a.address))) throw new FeedFetchError('BLOCKED_URL')
  return { address: unmap(list[0].address), family: net.isIP(unmap(list[0].address)) }
}

function once(url, pin, { timeoutMs, maxBytes, signal }) {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === 'https:' ? https : http
    // The socket may only ever connect to the address that was checked
    const lookup = (hostname, opts, cb) => (opts?.all ? cb(null, [{ address: pin.address, family: pin.family }]) : cb(null, pin.address, pin.family))
    const req = mod.request(url, {
      method: 'GET', lookup, timeout: timeoutMs, agent: false,
      headers: { 'user-agent': 'ZomzoHotel-CalendarSync/1.0', accept: 'text/calendar, text/plain;q=0.8, */*;q=0.5', 'accept-encoding': 'gzip, identity' },
    }, (res) => {
      const status = res.statusCode
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume()
        return resolve({ redirect: new URL(res.headers.location, url).toString() })
      }
      if (status !== 200) {
        res.resume()
        const retryAfter = Number(res.headers['retry-after'])
        return reject(new FeedFetchError(`HTTP_${status}`, { status, retryable: status >= 500 || status === 429, retryAfterMs: Number.isFinite(retryAfter) ? retryAfter * 1000 : undefined }))
      }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase()
      let stream = res
      if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(zlib.createGunzip())
      else if (enc && enc !== 'identity') { res.resume(); return reject(new FeedFetchError('NOT_ICAL')) }
      const chunks = []
      let size = 0
      stream.on('data', (c) => {
        size += c.length
        if (size > maxBytes) { req.destroy(); stream.destroy(); reject(new FeedFetchError('TOO_LARGE')); return }
        chunks.push(c)
      })
      stream.on('end', () => resolve({ text: Buffer.concat(chunks).toString('utf8'), headers: res.headers }))
      stream.on('error', () => reject(new FeedFetchError('NETWORK', { retryable: true })))
    })
    req.on('timeout', () => { req.destroy(); reject(new FeedFetchError('TIMEOUT', { retryable: true })) })
    req.on('error', (err) => reject(err instanceof FeedFetchError ? err : new FeedFetchError('NETWORK', { retryable: true })))
    signal?.addEventListener('abort', () => req.destroy())
    req.end()
  })
}

/** Downloads a calendar as text. Throws FeedFetchError; the message is only ever a short code. */
export async function fetchText(input, opts = {}) {
  const { timeoutMs, maxBytes, maxRedirects } = { ...DEFAULTS, ...opts }
  const deadline = new AbortController()
  const total = setTimeout(() => deadline.abort(), timeoutMs * 2)
  try {
    let url = parseFeedUrl(input)
    for (let hop = 0; hop <= maxRedirects; hop++) {
      const pin = await resolvePublic(url, opts.resolver)
      let out
      try {
        out = await once(url, pin, { timeoutMs, maxBytes, signal: deadline.signal })
      } catch (err) {
        if (deadline.signal.aborted) throw new FeedFetchError('TIMEOUT', { retryable: true })
        throw err
      }
      if (out.redirect) { url = parseFeedUrl(out.redirect); continue } // the next hop is validated like the first
      return out
    }
    throw new FeedFetchError('TOO_MANY_REDIRECTS')
  } finally {
    clearTimeout(total)
  }
}
