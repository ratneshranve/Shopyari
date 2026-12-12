import mongoose from 'mongoose'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import Payment from '../../../models/Payment.model.js'
import { badRequest, notFound } from '../../../utils/httpError.js'
import { cancelBooking, checkInWithCode, checkOut, respondToRequest, settleDeposit } from '../../user/services/booking.service.js'
import { cashState, markCashCollected } from '../services/cash.service.js'
import { ownerView } from '../../user/services/booking.view.js'
import { addOnOrders, collectRequest, listFor, respondRequest } from '../../user/services/addonRequest.service.js'
import { invoiceFor } from '../../user/services/invoice.service.js'
import { isDateStr, utcToZoned, zonedToUtc } from '../../../utils/time.js'

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const startOfDay = (offset = 0) => zonedToUtc(utcToZoned(new Date()).date, '00:00').getTime() + offset * 86400000

// Filters behind the owner's booking tabs. `now` is passed in so the rules read plainly.
function tabFilter(tab, now) {
  switch (tab) {
    case 'pending': return { status: 'Requested', ownerResponseDueAt: { $gt: now } }
    case 'awaiting': return { status: 'Awaiting Payment' }
    case 'confirmed': return { status: 'Confirmed' }
    case 'upcoming': return { status: 'Confirmed', checkIn: { $gte: now } }
    case 'arrivals': return { status: 'Confirmed', checkIn: { $lt: new Date(startOfDay(2)) }, checkOut: { $gte: now } }
    case 'inhouse': return { status: 'Checked In' }
    case 'past': return { status: { $in: ['Checked Out', 'No Show'] } }
    case 'cancelled': return { status: { $in: ['Cancelled', 'Rejected', 'Expired', 'Payment Failed', 'Refunded'] } }
    default: return {}
  }
}

export async function ownBooking(req, id = req.params.id) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Booking not found')
  const booking = await Booking.findOne({ _id: id, ownerId: req.owner._id })
  if (!booking) throw notFound('Booking not found')
  return booking
}

// GET /hotel/bookings?tab=&villa=&from=&to=&search=&page=&limit=
export async function list(req, res) {
  const q = req.query
  const now = new Date()
  const filter = { ownerId: req.owner._id, ...tabFilter(q.tab, now) }
  if (q.villa) {
    if (!mongoose.isValidObjectId(q.villa)) throw badRequest('Choose a valid villa')
    filter.hotel = q.villa
  }
  if (isDateStr(q.from)) filter.checkOut = { ...(filter.checkOut || {}), $gte: zonedToUtc(q.from, '00:00') }
  if (isDateStr(q.to)) filter.checkIn = { ...(filter.checkIn || {}), $lt: zonedToUtc(q.to, '23:59') }
  const search = String(q.search || '').trim()
  if (search) {
    const rx = new RegExp(escapeRx(search), 'i')
    filter.$or = [{ refId: rx }, { guestName: rx }, { hotelName: rx }]
  }
  const page = Math.max(1, parseInt(q.page, 10) || 1)
  const limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 20))
  const sort = ['pending', 'upcoming', 'confirmed', 'arrivals', 'awaiting'].includes(q.tab) ? { checkIn: 1 } : { createdAt: -1 }

  const [items, total, pending] = await Promise.all([
    Booking.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Booking.countDocuments(filter),
    Booking.countDocuments({ ownerId: req.owner._id, status: 'Requested', ownerResponseDueAt: { $gt: now } }),
  ])
  res.json({ success: true, data: { items: items.map((b) => ownerView(b, { now })), total, page, pages: Math.max(1, Math.ceil(total / limit)), pendingRequests: pending } })
}

// GET /hotel/bookings/:id
// GET /hotel/bookings/:id/invoice  -> the same bill the guest sees
export async function invoice(req, res) {
  const booking = await ownBooking(req)
  if (!['Paid', 'Partially Paid'].includes(booking.paymentStatus) && !(booking.paymentStatus || '').includes('Refund')) throw badRequest('An invoice is available once the booking is paid')
  res.json({ success: true, data: await invoiceFor(booking) })
}

export async function get(req, res) {
  const booking = await ownBooking(req)
  const [villa, payment] = await Promise.all([
    Hotel.findById(booking.hotel).select('name coverImage city address checkInTime checkOutTime').lean(),
    Payment.findOne({ booking: booking._id }).sort({ createdAt: -1 }).select('status method amountPaise paidAt refundedPaise refunds').lean(),
  ])
  res.json({
    success: true,
    data: {
      ...ownerView(booking),
      villa: villa ? { id: String(villa._id), name: villa.name, image: villa.coverImage, city: villa.city, address: villa.address } : null,
      // the host's commission dues, so the page can say why cash is not possible when the admin's limit is reached
      cash: await cashState(req.owner._id),
      payment: payment ? { status: payment.status, method: payment.method, amountPaise: payment.amountPaise, paidAt: payment.paidAt, refundedPaise: payment.refundedPaise } : null,
    },
  })
}

// GET /hotel/addon-orders?status=&page=   every add-on asked for during this host's stays
export async function addOnList(req, res) {
  res.json({ success: true, data: await addOnOrders({ ownerId: req.owner._id, status: req.query.status, page: req.query.page }) })
}

// Add-ons and meals the guest chose, paid to the host at the villa
export async function addOns(req, res) {
  res.json({ success: true, data: await listFor(await ownBooking(req)) })
}

export const answerAddOn = (action) => async (req, res) => {
  const booking = await ownBooking(req)
  const id = req.params.addOnId
  if (action === 'collected') await collectRequest({ booking, id })
  else await respondRequest({ booking, id, accept: action === 'accept' })
  res.json({ success: true, data: await listFor(booking) })
}

const reasonOf = (req) => String(req.body?.reason || '').trim().slice(0, 300)

export async function accept(req, res) {
  const booking = await ownBooking(req)
  const done = await respondToRequest({ bookingId: booking._id, ownerId: req.owner._id, accept: true })
  res.json({ success: true, message: 'Accepted. The guest can now pay to confirm.', data: ownerView(done) })
}

export async function reject(req, res) {
  const booking = await ownBooking(req)
  const done = await respondToRequest({ bookingId: booking._id, ownerId: req.owner._id, accept: false, reason: reasonOf(req) })
  res.json({ success: true, message: 'Request declined.', data: ownerView(done) })
}

// A confirmed booking cancelled by the host: the guest gets everything back
export async function cancel(req, res) {
  const booking = await ownBooking(req)
  if (!reasonOf(req)) throw badRequest('Please tell the guest why you are cancelling')
  const done = await cancelBooking({ bookingId: booking._id, by: 'owner', byId: req.owner._id, reason: reasonOf(req) })
  res.json({ success: true, message: 'Booking cancelled. The guest is being refunded in full.', data: ownerView(done) })
}

export async function checkIn(req, res) {
  const booking = await ownBooking(req)
  const done = await checkInWithCode({ bookingId: booking._id, ownerId: req.owner._id, code: req.body?.code, depositCollected: req.body?.depositCollected === true })
  res.json({ success: true, message: 'Guest checked in.', data: ownerView(done) })
}

// Check out; if the owner also says what to keep from the deposit (even 0), the deposit is settled in the same step
export async function checkOutGuest(req, res) {
  const booking = await ownBooking(req)
  const b = req.body || {}
  const settle = booking.deposit?.status === 'Collected' && b.deductionPaise !== undefined
  // Check the deposit details first, so a bad amount does not leave the guest checked out
  if (settle) {
    const cut = Number(b.deductionPaise)
    if (!Number.isInteger(cut) || cut < 0 || cut > booking.deposit.amountPaise) throw badRequest('The amount to keep must be between 0 and the deposit')
    if (cut > 0 && !String(b.reason || '').trim()) throw badRequest('Tell the guest what was damaged or broken')
  }
  let done = await checkOut({ bookingId: booking._id, ownerId: req.owner._id })
  if (settle) done = await settleDeposit({ bookingId: booking._id, ownerId: req.owner._id, deductionPaise: b.deductionPaise, reason: b.reason })
  res.json({ success: true, message: 'Guest checked out.', data: ownerView(done) })
}

// POST /hotel/bookings/:id/cash   the guest paid the balance in cash at check-in; the platform's part becomes a due the host owes
export async function collectCash(req, res) {
  const booking = await ownBooking(req)
  const done = await markCashCollected({ bookingId: booking._id, ownerId: req.owner._id })
  res.json({ success: true, message: 'Cash recorded. You can check the guest in now.', data: ownerView(done) })
}

// POST /hotel/bookings/:id/deposit   { deductionPaise, reason }   settle the deposit later (guest still in, or after checkout)
export async function settleBookingDeposit(req, res) {
  const booking = await ownBooking(req)
  const done = await settleDeposit({ bookingId: booking._id, ownerId: req.owner._id, deductionPaise: req.body?.deductionPaise, reason: req.body?.reason })
  res.json({ success: true, message: 'Deposit settled. The guest has been told.', data: ownerView(done) })
}

