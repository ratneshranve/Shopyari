import { notifyAdmins, notifyOwner } from '../notifications/notify.service.js'
import { emitToAdmins } from '../realtime/emit.js'
import { DEFAULT_TZ, utcToZoned } from '../../utils/time.js'

// Calendar sync talks to people through the existing inbox + Socket.io + push pipeline (notify.service.js).
// `key` makes each message happen once. Sending never throws: a notification problem must not fail a sync.

export const OWNER_LINK = '/hotel/calendar-sync'

export const PLATFORM_LABEL = { airbnb: 'Airbnb', booking_com: 'Booking.com', makemytrip: 'MakeMyTrip', google: 'Google Calendar', other: 'an external calendar' }
export const platformLabel = (p) => PLATFORM_LABEL[p] || PLATFORM_LABEL.other

// "15 Nov - 17 Nov" for an event or booking span, in the villa's timezone
export function datesLabel(startAt, endAt, tz = DEFAULT_TZ) {
  const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: tz, day: 'numeric', month: 'short' })
  const s = fmt(startAt)
  const e = fmt(endAt)
  return s === e ? s : `${s} - ${e}`
}

export const localDate = (d, tz = DEFAULT_TZ) => utcToZoned(new Date(d), tz).date

// Messages are sent without making a sync wait for them, but they are tracked so tests and shutdown can wait for them
const pending = new Set()
const track = (p) => {
  pending.add(p)
  p.finally(() => pending.delete(p))
  return p
}
export const flushNotifications = () => Promise.allSettled([...pending])

export function toOwner(ownerId, { title, message, event, key, link = OWNER_LINK }) {
  return track(notifyOwner(ownerId, { title, message, link, event, category: 'calendar', eventKey: key }).catch(() => null))
}

export function toAdmins({ title, message, event, key, link = '/admin' }) {
  try {
    emitToAdmins(event, { id: key, event, title, message, link, at: new Date() })
    return track(notifyAdmins({ title, message, link, category: 'calendar', event, eventKey: key }).catch(() => null))
  } catch {
    return Promise.resolve(null)
  }
}
