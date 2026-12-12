import Booking from '../../models/Booking.model.js'
import CalendarFeed from '../../models/CalendarFeed.model.js'
import ExternalCalendarEvent from '../../models/ExternalCalendarEvent.model.js'
import Hotel from '../../models/Hotel.model.js'

// Conflicts as the owner dashboard and the admin panel show them. Staff and the owner may see the guest's name and
// booking code (it is their own booking); the exported iCal never carries it.
export async function conflictViews(conflicts) {
  if (!conflicts.length) return []
  const ids = (k) => [...new Set(conflicts.map((c) => String(c[k])))]
  const [bookings, feeds, events, villas] = await Promise.all([
    Booking.find({ _id: { $in: ids('internalBooking') } }).select('refId guestName guests status checkIn checkOut mode pricing.totalPaise timezone hotelName').lean(),
    CalendarFeed.find({ _id: { $in: ids('feed') } }).select('name platform').lean(),
    ExternalCalendarEvent.find({ _id: { $in: ids('externalEvent') } }).select('startAt endAt summary state allDay rawStart rawEnd').lean(),
    Hotel.find({ _id: { $in: ids('villa') } }).select('name timezone').lean(),
  ])
  const by = (list) => new Map(list.map((x) => [String(x._id), x]))
  const [bk, fd, ev, vl] = [by(bookings), by(feeds), by(events), by(villas)]
  return conflicts.map((c) => {
    const b = bk.get(String(c.internalBooking))
    const f = fd.get(String(c.feed))
    const e = ev.get(String(c.externalEvent))
    const v = vl.get(String(c.villa))
    return {
      id: String(c._id), kind: c.kind, status: c.status,
      villa: { id: String(c.villa), name: v?.name || '', timezone: v?.timezone || 'Asia/Kolkata' },
      overlapStart: c.overlapStart, overlapEnd: c.overlapEnd,
      booking: b ? { id: String(b._id), code: b.refId, guest: b.guestName, guests: b.guests, status: b.status, checkIn: b.checkIn, checkOut: b.checkOut, mode: b.mode, totalPaise: b.pricing?.totalPaise || 0 } : null,
      feed: f ? { id: String(f._id), name: f.name, platform: f.platform } : null,
      externalEvent: e ? { startAt: e.startAt, endAt: e.endAt, summary: e.summary, state: e.state } : null,
      resolution: c.resolution?.action ? { action: c.resolution.action, note: c.resolution.note || '', by: c.resolution.by, at: c.resolution.at } : null,
      history: (c.history || []).map((h) => ({ at: h.at, actorType: h.actorType, action: h.action, note: h.note })),
      createdAt: c.createdAt,
    }
  })
}
