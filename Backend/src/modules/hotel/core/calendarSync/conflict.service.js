import AvailabilityBlock from '../../models/AvailabilityBlock.model.js'
import Booking from '../../models/Booking.model.js'
import CalendarConflict, { OPEN_CONFLICT } from '../../models/CalendarConflict.model.js'
import CalendarExport from '../../models/CalendarExport.model.js'
import ExternalCalendarEvent from '../../models/ExternalCalendarEvent.model.js'
import { audit } from '../../models/AuditLog.model.js'
import { HttpError, notFound } from '../../utils/httpError.js'
import { HOUR, DEFAULT_TZ, addDays, utcToZoned } from '../../utils/time.js'
import { cancelBooking, setStatus } from '../../modules/user/services/booking.service.js'
import { releaseBlock } from '../../modules/user/services/availability.service.js'
import { announceBookingChanged } from '../realtime/emit.js'
import { notifyUser } from '../notifications/notify.service.js'
import { datesLabel, platformLabel, toAdmins, toOwner } from './notify.js'

// An external booking arrived for dates Zomzo Hotel already sold or is holding. We never cancel or overwrite a
// confirmed booking by ourselves: we open a conflict, tell the owner and the admin, and wait for a person.
// A hold (an unpaid, minutes-long reservation) is different: it is released at once, because nobody paid for it yet.

const CONFIRMED = ['Confirmed', 'Checked In']
const HELD = ['Requested', 'Awaiting Payment']
const ECHO_STATUSES = ['Confirmed', 'Checked In', 'Checked Out']

const append = (actorType, actorId, action, note = '') => ({ at: new Date(), actorType, actorId, action, note: String(note).slice(0, 300) })

// The local dates of a booking, end exclusive (same rule the export uses)
function bookingDates(b, tz) {
  const start = utcToZoned(b.checkIn, tz).date
  let end = utcToZoned(b.checkOut, tz).date
  if (end <= start) end = addDays(start, 1)
  return { start, end }
}

/**
 * Our own booking can come back through the other platform's feed ("echo") when the owner linked our export there.
 * It is an echo only if every one of these holds: the owner said the link is set up, the event is an all-day event
 * with exactly the booking's dates, the platform fetched our calendar after the booking was confirmed, and the event
 * did not exist before the booking did. Anything else is treated as a real second booking.
 */
export function looksLikeEcho({ feed, event, booking, exportDoc, tz }) {
  if (!feed.exportLinked || !event.allDay || !exportDoc || exportDoc.revokedAt || !exportDoc.lastFetchedAt) return false
  if (!ECHO_STATUSES.includes(booking.status) || !booking.confirmedAt) return false
  const d = bookingDates(booking, tz)
  if (d.start !== event.rawStart || d.end !== event.rawEnd) return false
  return exportDoc.lastFetchedAt >= booking.confirmedAt && new Date(event.firstSeenAt) >= booking.confirmedAt
}

async function overlappingBookings(event, now) {
  const blocks = await AvailabilityBlock.find({
    villa: event.villa, type: { $in: ['booking', 'hold'] }, released: { $ne: true }, booking: { $ne: null },
    startAt: { $lt: event.endAt }, blockedUntil: { $gt: event.startAt },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).select('booking startAt endAt').lean()
  if (!blocks.length) return []
  const bookings = await Booking.find({ _id: { $in: blocks.map((b) => b.booking) } })
  const byId = new Map(bookings.map((b) => [String(b._id), b]))
  return blocks.map((bl) => ({ block: bl, booking: byId.get(String(bl.booking)) })).filter((x) => x.booking)
}

// Creates the conflict, or returns null when this pair is already known (open, dismissed, or resolved for the same overlap)
async function openConflict({ villa, feed, event, booking, kind, overlapStart, overlapEnd, status = 'open', note = '' }) {
  const prev = await CalendarConflict.findOne({ internalBooking: booking._id, externalEvent: event._id }).sort({ createdAt: -1 })
  if (prev) {
    if (OPEN_CONFLICT.includes(prev.status)) {
      if (+prev.overlapStart !== +overlapStart || +prev.overlapEnd !== +overlapEnd) await CalendarConflict.updateOne({ _id: prev._id }, { overlapStart, overlapEnd })
      return null
    }
    if (prev.status === 'dismissed') return null
    if (+prev.overlapStart === +overlapStart && +prev.overlapEnd === +overlapEnd) return null
  }
  try {
    return await CalendarConflict.create({
      villa: villa._id, ownerId: villa.ownerId, feed: feed._id, externalEvent: event._id, internalBooking: booking._id, kind, overlapStart, overlapEnd, status,
      history: [append('system', undefined, status === 'open' ? 'detected' : 'auto_resolved', note || `Found on ${platformLabel(feed.platform)} (${feed.name})`)],
    })
  } catch (err) {
    if (err?.code === 11000) return null
    throw err
  }
}

/** A guest's unpaid hold lost the dates to an external booking: release it now and tell the guest they were not charged. */
async function releaseHold(booking, event, feed) {
  const done = await setStatus({ _id: booking._id }, HELD, 'Expired', {}, 'system', `Dates were booked on ${platformLabel(feed.platform)}`)
  if (!done) return null
  await releaseBlock(booking._id)
  announceBookingChanged(done, { to: ['owner', 'user'] })
  notifyUser(done.user, {
    title: 'Those dates were just taken', message: `${done.hotelName} is no longer available for your dates. You have not been charged. Please choose other dates.`,
    link: `/bookings/${done._id}`, event: 'booking_status_updated', booking: done._id,
  })
  return done
}

/**
 * Looks at one external event that is new or changed. Returns what it found.
 * `exportDoc` is the villa's export record (for echo detection).
 */
export async function detectConflicts({ villa, feed, event, now = new Date(), exportDoc }) {
  const tz = villa.timezone || DEFAULT_TZ
  const found = { conflicts: [], holdsReleased: 0, echo: false }
  const overlaps = await overlappingBookings(event, now)

  for (const { block, booking } of overlaps) {
    const overlapStart = new Date(Math.max(+event.startAt, +block.startAt))
    const overlapEnd = new Date(Math.min(+event.endAt, +block.endAt))
    let live = booking

    if (HELD.includes(live.status)) {
      const released = await releaseHold(live, event, feed)
      if (released) {
        found.holdsReleased++
        const c = await openConflict({ villa, feed, event, booking: live, kind: 'active_hold', overlapStart, overlapEnd, status: 'auto_resolved', note: 'The unpaid hold was released and the guest was not charged' })
        if (c) found.conflicts.push(c)
        continue
      }
      live = (await Booking.findById(live._id)) || live // it was confirmed or ended at the same moment: look again
    }
    if (!CONFIRMED.includes(live.status)) continue

    if (looksLikeEcho({ feed, event, booking: live, exportDoc, tz })) { found.echo = true; continue }

    const c = await openConflict({ villa, feed, event, booking: live, kind: 'confirmed_booking', overlapStart, overlapEnd })
    if (c) found.conflicts.push(c)
  }

  if (found.echo && !found.conflicts.length) await ExternalCalendarEvent.updateOne({ _id: event._id }, { isEcho: true })
  await notifyConflicts({ villa, feed, event, found })
  return found
}

async function notifyConflicts({ villa, feed, event, found }) {
  const tz = villa.timezone || DEFAULT_TZ
  const label = datesLabel(event.startAt, event.endAt, tz)
  const where = platformLabel(feed.platform)
  for (const c of found.conflicts) {
    if (c.kind === 'confirmed_booking') {
      const b = await Booking.findById(c.internalBooking).select('guestName refId')
      const message = `A ${where} booking (${label}) overlaps ${b?.guestName || 'a guest'}'s Zomzo Hotel booking ${b?.refId || ''} at ${villa.name}. Please review it now.`
      toOwner(villa.ownerId, { title: 'Double booking found', message, event: 'calendar_conflict', key: `conflict:${c._id}` })
      toAdmins({ title: 'Calendar conflict', message: `${villa.name}: ${message}`, event: 'calendar_conflict', key: `conflict:${c._id}` })
    } else {
      const message = `A ${where} booking (${label}) took dates a guest was holding at ${villa.name}. The hold was released and the guest was not charged.`
      toOwner(villa.ownerId, { title: 'Guest hold released', message, event: 'calendar_conflict', key: `conflict:${c._id}` })
      toAdmins({ title: 'Hold released by external booking', message: `${villa.name}: ${message}`, event: 'calendar_conflict', key: `conflict:${c._id}` })
    }
  }
}

/** Closes open conflicts that are no longer true (the external booking went away, or ours was cancelled, or the dates moved). */
export async function refreshConflicts(filter = {}, { now = new Date() } = {}) {
  const open = await CalendarConflict.find({ ...filter, status: { $in: OPEN_CONFLICT } }).limit(500)
  if (!open.length) return 0
  const [events, bookings] = await Promise.all([
    ExternalCalendarEvent.find({ _id: { $in: open.map((c) => c.externalEvent) } }).lean(),
    Booking.find({ _id: { $in: open.map((c) => c.internalBooking) } }).select('status checkIn checkOut').lean(),
  ])
  const ev = new Map(events.map((e) => [String(e._id), e]))
  const bk = new Map(bookings.map((b) => [String(b._id), b]))
  let n = 0
  for (const c of open) {
    const e = ev.get(String(c.externalEvent))
    const b = bk.get(String(c.internalBooking))
    let why = ''
    if (!e || !['active', 'missing'].includes(e.state)) why = 'The external booking was cancelled or removed'
    else if (!b || !CONFIRMED.includes(b.status)) why = 'The Zomzo Hotel booking is no longer active'
    else if (!(e.startAt < b.checkOut && e.endAt > b.checkIn)) why = 'The dates no longer overlap'
    if (!why) continue
    const res = await CalendarConflict.updateOne({ _id: c._id, status: { $in: OPEN_CONFLICT } }, { $set: { status: 'auto_resolved' }, $push: { history: append('system', undefined, 'auto_resolved', why) } })
    if (res.modifiedCount) n++
  }
  return n
}

/** Owner or admin decides. Every decision is written to the conflict's history. */
export async function resolveConflict({ conflictId, ownerId, actor, action, note = '', now = new Date() }) {
  if (!['keep_internal', 'cancel_internal', 'false_positive'].includes(action)) throw new HttpError(400, 'Choose how to resolve this conflict')
  const filter = { _id: conflictId, status: { $in: OPEN_CONFLICT }, ...(ownerId ? { ownerId } : {}) }
  const claimed = await CalendarConflict.findOneAndUpdate(
    filter,
    { $set: { status: action === 'false_positive' ? 'dismissed' : 'resolved', resolution: { action, note: String(note).slice(0, 300), by: actor.type, at: now } }, $push: { history: append(actor.type, actor.id, action, note) } },
    { returnDocument: 'after' }
  )
  if (!claimed) {
    const exists = await CalendarConflict.exists({ _id: conflictId, ...(ownerId ? { ownerId } : {}) })
    if (!exists) throw notFound('Conflict not found')
    throw new HttpError(409, 'This conflict was already resolved')
  }

  if (action === 'cancel_internal') {
    try {
      await cancelBooking({
        bookingId: claimed.internalBooking, by: actor.type === 'admin' ? 'admin' : 'owner', byId: actor.id, now,
        reason: 'The dates were booked on another platform',
      })
    } catch (err) {
      // Nothing was cancelled: put the conflict back so it can be handled again
      await CalendarConflict.updateOne({ _id: claimed._id }, { $set: { status: 'open' }, $unset: { resolution: '' }, $push: { history: append('system', undefined, 'reopened', 'Cancelling the booking failed') } })
      throw err
    }
  }
  audit({ actorType: actor.type, actorId: actor.id, action: `calendar_conflict.${action}`, targetType: 'CalendarConflict', targetId: claimed._id, note })
  if (actor.type === 'admin') toOwner(claimed.ownerId, { title: 'Calendar conflict resolved', message: 'An admin resolved a calendar conflict on your villa.', event: 'calendar_conflict', key: `conflict_resolved:${claimed._id}` })
  return claimed
}

/** Reminders for conflicts that are still open close to check-in: the owner at 48h, the admin at 24h. */
export async function escalateConflicts({ now = new Date() } = {}) {
  let n = 0
  const open = await CalendarConflict.find({ status: { $in: OPEN_CONFLICT }, kind: 'confirmed_booking' }).limit(200)
  for (const c of open) {
    const b = await Booking.findById(c.internalBooking).select('checkIn guestName hotelName')
    if (!b) continue
    const hoursLeft = (b.checkIn - now) / HOUR
    if (hoursLeft < -1) continue
    if (hoursLeft <= 48 && !c.reminderAt) {
      const claimed = await CalendarConflict.updateOne({ _id: c._id, reminderAt: { $exists: false } }, { reminderAt: now })
      if (claimed.modifiedCount) { n++; toOwner(c.ownerId, { title: 'Double booking still open', message: `${b.guestName} arrives at ${b.hotelName} soon and a booking on another platform still overlaps. Please resolve it.`, event: 'calendar_conflict', key: `conflict_reminder:${c._id}` }) }
    }
    if (hoursLeft <= 24 && !c.escalatedAt) {
      const claimed = await CalendarConflict.updateOne({ _id: c._id, escalatedAt: { $exists: false } }, { escalatedAt: now })
      if (claimed.modifiedCount) { n++; toAdmins({ title: 'Urgent: unresolved double booking', message: `${b.hotelName}: a guest arrives within 24 hours and the calendar conflict is still open.`, event: 'calendar_conflict', key: `conflict_urgent:${c._id}` }) }
    }
  }
  return n
}

export const exportDocFor = (villaId) => CalendarExport.findOne({ villa: villaId }).lean()
