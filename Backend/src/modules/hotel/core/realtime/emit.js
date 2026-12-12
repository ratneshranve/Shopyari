import { getIo, roomFor } from './socket.js'

// Sending is always best effort and runs after the database change is saved: a missing or broken socket server
// must never fail, slow down or undo a booking step. When sockets are not running (tests, scripts) nothing happens.

const safely = (fn) => {
  try { fn() } catch (err) { console.error('Realtime emit failed:', err.message) }
}

const emitTo = (room, event, payload) => safely(() => getIo()?.to(room).emit(event, payload))

export const emitToUser = (id, event, payload) => id && emitTo(roomFor('user', String(id)), event, payload)
export const emitToOwner = (id, event, payload) => id && emitTo(roomFor('owner', String(id)), event, payload)
export const emitToAdmins = (event, payload) => emitTo('admins', event, payload)

// Events staff also see, so an admin screen can react to them
const ADMIN_SEES = new Set(['booking_cancelled', 'payment_failed'])

/** A saved notification, pushed to the person it was written for. `event` names what happened. */
export function announceNotification(ownerType, ownerId, note, { event, booking }) {
  if (!event) return
  const payload = {
    id: String(note._id),
    event,
    bookingId: booking ? String(booking) : '',
    title: note.title,
    message: note.message,
    link: note.link || '',
    at: note.createdAt,
  }
  if (ownerType === 'USER') emitToUser(ownerId, event, payload)
  else if (ownerType === 'OWNER') emitToOwner(ownerId, event, payload)
  if (ADMIN_SEES.has(event)) emitToAdmins(event, payload)
}

/** A state change that needs no toast (the screen simply reloads its data). */
export function announceBookingChanged(booking, { to = ['owner'] } = {}) {
  const payload = { id: `${booking._id}:${booking.status}`, event: 'booking_status_updated', bookingId: String(booking._id), silent: true, at: new Date() }
  if (to.includes('user')) emitToUser(booking.user, 'booking_status_updated', payload)
  if (to.includes('owner')) emitToOwner(booking.ownerId, 'booking_status_updated', payload)
}

/**
 * The calendar of a villa changed. `spans` are { villa, owner, startAt, blockedUntil } rows (or a single one).
 * Guests watching that villa and its host reload the dates in [from, to).
 */
export function announceAvailability(spans) {
  const list = (Array.isArray(spans) ? spans : [spans]).filter((s) => s?.villa)
  const byVilla = new Map()
  for (const s of list) {
    const key = String(s.villa)
    const cur = byVilla.get(key)
    const from = new Date(s.startAt)
    const to = new Date(s.blockedUntil || s.endAt)
    if (!cur) byVilla.set(key, { villaId: key, owner: s.owner, from, to })
    else { if (from < cur.from) cur.from = from; if (to > cur.to) cur.to = to }
  }
  for (const v of byVilla.values()) {
    const payload = { event: 'availability_updated', villaId: v.villaId, from: v.from.toISOString(), to: v.to.toISOString(), at: new Date() }
    emitTo(roomFor('villa', v.villaId), 'availability_updated', payload)
    if (v.owner) emitToOwner(v.owner, 'availability_updated', payload)
  }
}
