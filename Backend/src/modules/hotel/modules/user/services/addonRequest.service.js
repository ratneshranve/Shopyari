import mongoose from 'mongoose'
import AddOnRequest from '../../../models/AddOnRequest.model.js'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { formatInr } from '../../../utils/money.js'
import { eachDate, utcToZoned } from '../../../utils/time.js'
import { notifyOwner, notifyUser } from '../../../core/notifications/notify.service.js'
import { announceBookingChanged } from '../../../core/realtime/emit.js'
import { priceExtras } from './pricing.service.js'
import { liveExtras } from './extras.service.js'
import { withVillaLock } from './availability.service.js'

// Add-ons asked for between check-in and check-out. Paid to the host in cash, with no commission.

const OPEN = ['Requested', 'Accepted', 'Collected'] // these use up their days
const ANSWERABLE = ['Requested', 'Confirmed', 'Checked In'] // booking statuses in which the host can accept

// What the guest chose while booking: each waits for the host, and is paid at the villa
export const addAtBooking = (booking, items = []) => AddOnRequest.insertMany(items.map((line) => ({
  ...line, atBooking: true, booking: booking._id, user: booking.user, ownerId: booking.ownerId, totalPaise: line.amountPaise + line.gstPaise,
})))

export const waitingCount = (bookingId) => AddOnRequest.countDocuments({ booking: bookingId, status: 'Requested' })

export const requestView = (r) => ({
  id: String(r._id), name: r.name, per: r.per, qty: r.qty, dates: r.dates || [], amountPaise: r.amountPaise,
  gstRate: r.gstRate, gstPaise: r.gstPaise, totalPaise: r.totalPaise, status: r.status, createdAt: r.createdAt, collectedAt: r.collectedAt || null,
})

// The villa's add-ons that can be bought now, each with the days still open to a "per day" one
async function offeredFor(booking, now) {
  const [villa, requests] = await Promise.all([
    Hotel.findById(booking.hotel).select('extras').lean(),
    AddOnRequest.find({ booking: booking._id, status: { $in: OPEN } }).lean(),
  ])
  const live = await liveExtras(villa?.extras || [])
  const day = (d) => utcToZoned(new Date(d), booking.timezone || 'Asia/Kolkata').date
  const [first, last, today] = [day(booking.checkIn), day(booking.checkOut), day(now)]
  const stay = first < last ? eachDate(first, last) : [first]
  const taken = [...(booking.pricing?.extras || []), ...requests]
  return live.map((x) => {
    const per = x.per || 'booking'
    const used = new Set(taken.filter((t) => t.key === x.key).flatMap((t) => t.dates || []))
    const { name, description, gstRate } = x
    return {
      key: x.key, name, description, pricePaise: x.pricePaise, per, gstRate, optional: true,
      days: per === 'night' ? stay.filter((d) => d >= today && !used.has(d)) : [],
    }
  }).filter((x) => x.per !== 'night' || x.days.length)
}

export async function listFor(booking, { now = new Date() } = {}) {
  const requests = await AddOnRequest.find({ booking: booking._id }).sort({ createdAt: -1 }).lean()
  const canRequest = booking.status === 'Checked In'
  const canAnswer = ANSWERABLE.includes(booking.status)
  const canCollect = ['Checked In', 'Checked Out'].includes(booking.status)
  return { canRequest, canAnswer, canCollect, offered: canRequest ? await offeredFor(booking, now) : [], requests: requests.map(requestView) }
}

const changed = (booking) => announceBookingChanged(booking, { to: ['user', 'owner'] })

export async function requestAddOn({ booking, key, dates, now = new Date() }) {
  if (booking.status !== 'Checked In') throw new HttpError(409, 'Add-ons can be added after check-in, until check-out')
  return withVillaLock(booking.hotel, async () => {
    const x = (await offeredFor(booking, now)).find((o) => o.key === String(key))
    if (!x) throw badRequest('This add-on is not available for your stay')
    if (x.per === 'night' && (!Array.isArray(dates) || !dates.length)) throw badRequest(`Choose at least one day for ${x.name}`)
    const { chosen } = priceExtras([x], [{ key: x.key, dates }], { days: x.days })
    const [line] = chosen
    const request = await AddOnRequest.create({ ...line, booking: booking._id, user: booking.user, ownerId: booking.ownerId, totalPaise: line.amountPaise + line.gstPaise })
    notifyOwner(booking.ownerId, { title: 'Add-on requested', message: `${booking.guestName} asked for ${line.name} (${formatInr(request.totalPaise)} in cash) at ${booking.hotelName}.`, link: `/hotel/bookings/${booking._id}`, event: 'booking_status_updated', booking: booking._id, eventKey: `addon:${request._id}:requested` })
    changed(booking)
    return request
  })
}

// One step of a request. It only moves from the status expected, so two actions at once cannot both win.
async function move(booking, id, from, to, patch = {}) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Add-on request not found')
  const done = await AddOnRequest.findOneAndUpdate({ _id: id, booking: booking._id, status: from }, { $set: { status: to, ...patch } }, { returnDocument: 'after' })
  if (!done) throw new HttpError(409, 'This add-on request has already changed. Refresh and try again.')
  changed(booking)
  return done
}

export const cancelRequest = ({ booking, id }) => move(booking, id, 'Requested', 'Cancelled')

export async function respondRequest({ booking, id, accept, now = new Date() }) {
  if (accept && !ANSWERABLE.includes(booking.status)) throw new HttpError(409, 'This add-on can no longer be accepted')
  const done = await move(booking, id, 'Requested', accept ? 'Accepted' : 'Rejected', { respondedAt: now })
  notifyUser(booking.user, { title: accept ? 'Add-on accepted' : 'Add-on declined', message: accept ? `${done.name}: pay ${formatInr(done.totalPaise)} in cash to the host.` : `The host cannot provide ${done.name}.`, link: `/bookings/${booking._id}`, event: 'booking_status_updated', booking: booking._id, eventKey: `addon:${done._id}:${done.status}` })
  return done
}

export async function collectRequest({ booking, id, now = new Date() }) {
  if (!['Checked In', 'Checked Out'].includes(booking.status)) throw new HttpError(409, 'Cash can be recorded after the guest checks in')
  return move(booking, id, 'Accepted', 'Collected', { collectedAt: now })
}

// Every add-on asked for during a stay, for the host's page (their own) and the admin's (all of them).
// The totals cover everything in scope, whatever tab or page is open.
export async function addOnOrders({ ownerId, status, page } = {}) {
  const scope = ownerId ? { ownerId: new mongoose.Types.ObjectId(ownerId) } : {}
  // choices on a booking that is not paid for yet are not orders so far
  const unpaid = await Booking.find({ _id: { $in: await AddOnRequest.distinct('booking', scope) }, status: { $in: ['Awaiting Payment', 'Payment Failed'] } }).distinct('_id')
  const seen = { ...scope, booking: { $nin: unpaid } }
  const filter = { ...seen, ...(AddOnRequest.schema.path('status').enumValues.includes(status) ? { status } : {}) }
  const current = Math.max(1, parseInt(page, 10) || 1)
  const limit = 20
  const [rows, total, sums] = await Promise.all([
    AddOnRequest.find(filter).sort({ createdAt: -1 }).skip((current - 1) * limit).limit(limit)
      .populate('booking', 'refId guestName hotelName').populate('ownerId', 'name phone').lean(),
    AddOnRequest.countDocuments(filter),
    AddOnRequest.aggregate([{ $match: seen }, { $group: { _id: '$status', count: { $sum: 1 }, totalPaise: { $sum: '$totalPaise' } } }]),
  ])
  const of = (s) => sums.find((x) => x._id === s) || { count: 0, totalPaise: 0 }
  const summary = Object.fromEntries([['collected', 'Collected'], ['pending', 'Accepted'], ['waiting', 'Requested']].map(([key, s]) => [key, { count: of(s).count, totalPaise: of(s).totalPaise }]))
  const items = rows.map((r) => ({
    ...requestView(r),
    bookingId: r.booking ? String(r.booking._id) : '', bookingCode: r.booking?.refId || '', guestName: r.booking?.guestName || '', villaName: r.booking?.hotelName || '',
    ...(ownerId ? {} : { hostName: r.ownerId?.name || '', hostPhone: r.ownerId?.phone || '' }),
  }))
  return { items, total, page: current, pages: Math.max(1, Math.ceil(total / limit)), summary }
}

// At check-out, a request nobody answered is closed
export const closeOpenRequests = (bookingId) => AddOnRequest.updateMany({ booking: bookingId, status: 'Requested' }, { $set: { status: 'Cancelled' } })

// The booking ended without a stay (cancelled, declined, expired, no show): nothing will be paid
export const closeAllRequests = (bookingId) => AddOnRequest.updateMany({ booking: bookingId, status: { $in: ['Requested', 'Accepted'] } }, { $set: { status: 'Cancelled' } })
