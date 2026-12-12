import InboxNotification from '../../models/InboxNotification.model.js'
import Admin from '../../modules/admin/models/Admin.model.js'
import { announceNotification, emitToAdmins } from '../realtime/emit.js'
import { pushNotification, pushToMany } from '../push/push.service.js'

// Puts a message in someone's inbox. A failed notification must never break the booking step that sent it.
// `event` and `booking` are only for the live push: once the inbox row is saved, an open app is told straight away.
// `eventKey` makes the message happen once per person: sending the same key again does nothing. A message about a
// booking gets one automatically (event + booking + title).
const keyOf = ({ eventKey, event, booking, title }) => eventKey || (booking ? `${event || 'note'}:${booking}:${title}` : undefined)

// News admins also see on screen (a cancelled booking, a failed payment): they get the same push on their devices
const ADMIN_PUSH = new Set(['booking_cancelled', 'payment_failed'])
async function pushAdmins({ title, message, link }, note) {
  const admins = await Admin.find({ status: 'Active' }).select('_id').lean()
  if (admins.length) await pushToMany('ADMIN', admins.map((a) => a._id), { title, body: message, link: link ? '/admin/bookings' : '', id: String(note._id) })
}

// Resolves to the saved notification, or null when it was a repeat or could not be saved
function send(ownerType, ownerId, payload) {
  const { title, message, link = '', category = 'booking', event = '', booking = null } = payload
  if (!ownerId) return Promise.resolve(null)
  return InboxNotification.create({ ownerType, ownerId, title, message, link, category, eventKey: keyOf(payload) })
    .then((note) => {
      announceNotification(ownerType, ownerId, note, { event, booking })
      pushNotification(ownerType, ownerId, { title, message, link }, note._id) // not waited for
      if (ownerType !== 'ADMIN' && ADMIN_PUSH.has(event)) pushAdmins({ title, message, link: '/admin/bookings' }, note).catch(() => {})
      return note
    })
    .catch((err) => {
      if (err?.code !== 11000) console.error(JSON.stringify({ at: 'notify', event: 'failed', ownerType, error: err.message }))
      return null
    })
}

export const notifyUser = (userId, payload) => send('USER', userId, payload)
export const notifyOwner = (ownerId, payload) => send('OWNER', ownerId, payload)

/** Tells every active admin (for example: a villa is waiting for approval). */
export async function notifyAdmins(payload) {
  const admins = await Admin.find({ status: 'Active' }).select('_id').lean().catch(() => [])
  const saved = await Promise.all(admins.map((a) => send('ADMIN', a._id, payload)))
  // once per message (not once per admin), and not for a repeat. Calendar-sync warnings are quiet: they get no sound.
  if (saved.some(Boolean) && payload.category !== 'calendar') {
    emitToAdmins('admin_alert', { id: keyOf(payload) || String(Date.now()), title: payload.title, message: payload.message, link: payload.link || '', category: payload.category || '', at: new Date() })
  }
  return saved
}
