import crypto from 'crypto'
import ical from 'ical-generator'
import Booking from '../../models/Booking.model.js'
import AvailabilityBlock from '../../models/AvailabilityBlock.model.js'
import CalendarExport from '../../models/CalendarExport.model.js'
import Hotel from '../../models/Hotel.model.js'
import { env } from '../../config/env.js'
import { decrypt, encrypt, isEncryptionConfigured } from '../../utils/encryption.js'
import { HttpError } from '../../utils/httpError.js'
import { DAY, DEFAULT_TZ, addDays, utcToZoned } from '../../utils/time.js'

// The Zomzo Hotel calendar of one villa as an .ics feed that Airbnb, Booking.com and others can subscribe to.
// Exported: confirmed / checked-in / checked-out bookings and the owner's blocks. NOT exported: holds and requests
// (minutes long, and a platform would keep them for hours), imported external events (they would loop between
// platforms), and anything about the guest: every event is just "Reserved".

const EXPORT_FROM_DAYS = 1
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/
export const isTokenShape = (t) => TOKEN_RE.test(String(t || ''))

const hashToken = (t) => crypto.createHash('sha256').update(t).digest('hex')
const newToken = () => crypto.randomBytes(32).toString('base64url')

function requireEncryption() {
  if (!isEncryptionConfigured()) throw new HttpError(503, 'Calendar sync is not configured on this server yet (ENCRYPTION_KEY is missing).')
}

export function exportUrl(token) {
  const base = (env.publicApiUrl || '').replace(/\/+$/, '')
  return `${base}/api/v1/hotel/calendar-sync/export/${token}.ics` // Zomzo Hotel API path inside Shopyari
}

const view = (doc, token) => ({
  active: !doc.revokedAt,
  url: !doc.revokedAt && token ? exportUrl(token) : null,
  rotatedAt: doc.rotatedAt,
  revokedAt: doc.revokedAt,
  lastFetchedAt: doc.lastFetchedAt,
  fetchCount: doc.fetchCount,
})

/** The villa's export link, created on first use. */
export async function getExport(villa) {
  requireEncryption()
  let doc = await CalendarExport.findOne({ villa: villa._id }).select('+tokenEnc')
  if (!doc) {
    const token = newToken()
    try {
      doc = await CalendarExport.create({ villa: villa._id, ownerId: villa.ownerId, tokenHash: hashToken(token), tokenEnc: encrypt(token) })
    } catch (err) {
      if (err?.code !== 11000) throw err
      doc = await CalendarExport.findOne({ villa: villa._id }).select('+tokenEnc')
    }
  }
  return view(doc, doc.revokedAt ? null : decrypt(doc.tokenEnc))
}

/** A new link; the old one stops working at once. Also turns a revoked link back on. */
export async function regenerateExport(villa) {
  requireEncryption()
  const token = newToken()
  const doc = await CalendarExport.findOneAndUpdate(
    { villa: villa._id },
    { $set: { ownerId: villa.ownerId, tokenHash: hashToken(token), tokenEnc: encrypt(token), rotatedAt: new Date(), revokedAt: null, lastFetchedAt: null, fetchCount: 0 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  )
  return view(doc, token)
}

export async function revokeExport(villa) {
  await CalendarExport.updateOne({ villa: villa._id }, { $set: { revokedAt: new Date() } })
  const doc = await CalendarExport.findOne({ villa: villa._id })
  return doc ? view(doc, null) : { active: false, url: null }
}

/** Finds the villa for a token. Unknown, malformed and revoked tokens all look the same: null. */
export async function villaForToken(token) {
  if (!isTokenShape(token)) return null
  const doc = await CalendarExport.findOne({ tokenHash: hashToken(token), revokedAt: null })
  if (!doc) return null
  const villa = await Hotel.findById(doc.villa)
  return villa ? { villa, doc } : null
}

export async function touchFetched(doc, now = new Date()) {
  await CalendarExport.updateOne({ _id: doc._id }, { $set: { lastFetchedAt: now }, $inc: { fetchCount: 1 } })
}

// The local dates a stay covers, end exclusive. A stay inside one day still blocks that night for other platforms.
function localSpan(startAt, endAt, tz) {
  const start = utcToZoned(startAt, tz).date
  let end = utcToZoned(endAt, tz).date
  if (end <= start) end = addDays(start, 1)
  return { start, end }
}

const utcMidnight = (dateStr) => new Date(`${dateStr}T00:00:00Z`)

/** The ICS text for a villa, and a stable change marker for caching. */
export async function buildIcs(villa, { now = new Date() } = {}) {
  const tz = villa.timezone || DEFAULT_TZ
  const since = new Date(now.getTime() - EXPORT_FROM_DAYS * DAY)

  const [bookings, blocks] = await Promise.all([
    Booking.find({ hotel: villa._id, status: { $in: ['Confirmed', 'Checked In', 'Checked Out'] }, checkOut: { $gt: since } }).select('checkIn checkOut updatedAt').sort({ checkIn: 1 }).lean(),
    AvailabilityBlock.find({ villa: villa._id, type: 'owner_block', released: { $ne: true }, endAt: { $gt: since } }).select('startAt endAt updatedAt').sort({ startAt: 1 }).lean(),
  ])

  const cal = ical({ name: `Zomzo Hotel ${villa.refId || ''}`.trim(), prodId: { company: 'Zomzo Hotel', product: 'calendar-sync', language: 'EN' }, timezone: undefined })
  const add = (uid, startAt, endAt, updatedAt, summary) => {
    const { start, end } = localSpan(startAt, endAt, tz)
    cal.createEvent({
      id: uid, start: utcMidnight(start), end: utcMidnight(end), allDay: true, summary,
      stamp: updatedAt, lastModified: updatedAt, // fixed per record, so the file only changes when something changed
    })
  }
  for (const b of bookings) add(`ovistays-booking-${b._id}@ovistays.com`, b.checkIn, b.checkOut, b.updatedAt, 'Reserved')
  for (const b of blocks) add(`ovistays-block-${b._id}@ovistays.com`, b.startAt, b.endAt, b.updatedAt, 'Blocked')

  const body = cal.toString()
  return { body, etag: `"${crypto.createHash('sha1').update(body).digest('hex')}"`, events: bookings.length + blocks.length }
}
