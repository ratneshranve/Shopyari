import Payment from '../../../models/Payment.model.js'
import AddOnRequest from '../../../models/AddOnRequest.model.js'
import { requestView } from './addonRequest.service.js'
import Settings from '../../../models/Settings.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import User from '../models/User.model.js'

// One invoice per booking, worked out from the booking and its payments every time it is asked for. Nothing is stored,
// so it can never go out of date: when the balance of a partial booking is paid, the same invoice simply shows it as Paid.

const PAID_STATES = ['Paid', 'Partially Refunded', 'Refunded']
const METHOD = { UPI: 'UPI', Card: 'Card', 'Net Banking': 'Net banking', Wallet: 'Wallet' }
const KIND = { full: 'Full payment', advance: 'Advance', balance: 'Balance' }

export const invoiceNumber = (booking) => `INV-${booking.refId || String(booking._id).slice(-8).toUpperCase()}`

// The lines of the bill. Older bookings have no stored lines, so they get a single line for the whole amount.
function linesOf(b) {
  const p = b.pricing || {}
  if (p.lines?.length) return p.lines.map((l) => ({ label: l.label, amountPaise: l.amountPaise }))
  return [{ label: `Stay at ${b.hotelName}`, amountPaise: p.totalPaise ?? Math.round((b.amount || 0) * 100) }]
}

export function buildInvoice({ booking: b, payments = [], settings = {}, owner = null, user = null }) {
  const totalPaise = b.pricing?.totalPaise ?? Math.round((b.amount || 0) * 100)

  // Every payment that actually went through, oldest first
  const received = payments
    .filter((p) => p.kind !== 'dues' && PAID_STATES.includes(p.status))
    .sort((x, y) => new Date(x.paidAt || x.createdAt) - new Date(y.paidAt || y.createdAt))
    .map((p) => ({ ref: p.refId || '', kind: KIND[p.kind] || 'Payment', method: METHOD[p.method] || 'Online', at: p.paidAt || p.createdAt, amountPaise: p.amountPaise }))
  // The balance the host took in cash at check-in has no online payment, so it comes from the booking itself
  if (b.balance?.status === 'Paid' && b.balance.method === 'cash' && b.balance.paidPaise > 0) {
    received.push({ ref: '', kind: 'Balance', method: 'Cash at check-in', at: b.balance.paidAt, amountPaise: b.balance.paidPaise })
  }
  // A booking from before payments were recorded, and marked paid, counts as paid in full
  const recorded = received.reduce((a, r) => a + r.amountPaise, 0)
  const paidPaise = Math.min(totalPaise, recorded || (b.paymentStatus === 'Paid' ? totalPaise : 0))
  const refundedPaise = payments.reduce((a, p) => a + (p.refundedPaise || 0), 0)
  const duePaise = ['Cancelled', 'Refunded', 'Rejected', 'Expired', 'Payment Failed'].includes(b.status) ? 0 : Math.max(0, totalPaise - paidPaise)

  const partial = b.paymentPlan?.type === 'partial'
  let status = 'Unpaid'
  if (refundedPaise >= paidPaise && paidPaise > 0) status = 'Refunded'
  else if (refundedPaise > 0) status = 'Partially refunded'
  else if (paidPaise >= totalPaise && totalPaise > 0) status = 'Paid'
  else if (paidPaise > 0) status = 'Partially paid'

  const business = user?.business || {}
  return {
    number: invoiceNumber(b),
    bookingCode: b.refId,
    issuedAt: b.createdAt,
    updatedAt: received.length ? received[received.length - 1].at : b.updatedAt,
    status,
    // paid: the bill is settled. partial: an advance has been paid and the balance is still due.
    isFinal: status === 'Paid',
    isPartial: partial,
    title: status === 'Paid' ? 'Tax invoice' : status === 'Partially paid' ? 'Invoice (balance due)' : 'Invoice',
    seller: { name: settings.companyName || 'Zomzo Hotel', address: [settings.address, settings.state, settings.pincode].filter(Boolean).join(', '), gstin: settings.gstin || '', email: settings.email || '', phone: settings.phoneNumber ? `${settings.phoneCountryCode || ''} ${settings.phoneNumber}`.trim() : '' },
    host: owner ? { name: owner.businessName || owner.name || '', address: [owner.address?.line, owner.address?.city, owner.address?.state, owner.address?.pincode].filter(Boolean).join(', '), signature: owner.signature || '' } : null,
    billTo: { name: business.companyName || b.guestName, phone: b.guestPhone || '', gstin: business.gstin || '', address: business.address || '' },
    stay: { villa: b.hotelName, city: b.city || '', mode: b.mode || 'night', checkIn: b.checkIn, checkOut: b.checkOut, guests: b.guests, nights: b.pricing?.nights || 0, timezone: b.timezone || 'Asia/Kolkata' },
    lines: linesOf(b),
    totalPaise,
    taxPaise: Math.min(b.pricing?.taxPaise || 0, totalPaise),
    paidPaise,
    duePaise,
    refundedPaise,
    payments: received,
    paymentPlan: partial ? { advancePaise: b.paymentPlan.advancePaise || 0, balancePaise: b.paymentPlan.balancePaise || 0, advancePercent: b.paymentPlan.advancePercent || 0 } : null,
    // The security deposit is held by the host and is not part of the bill
    deposit: b.deposit?.amountPaise > 0 ? { amountPaise: b.deposit.amountPaise, status: b.deposit.status } : null,
  }
}

// Loads everything an invoice needs for one booking
export async function invoiceFor(booking) {
  const [payments, settings, owner, user, addOns] = await Promise.all([
    Payment.find({ booking: booking._id }).lean(),
    Settings.get(),
    booking.ownerId ? Owner.findById(booking.ownerId).select('name businessName address signature').lean() : null,
    booking.user ? User.findById(booking.user).select('business').lean() : null,
    AddOnRequest.find({ booking: booking._id, status: { $in: ['Requested', 'Accepted', 'Collected'] } }).sort({ createdAt: 1 }).lean(),
  ])
  // add-ons and meals are paid to the host at the villa: listed on the invoice, never part of its total
  return { ...buildInvoice({ booking, payments, settings, owner, user }), addOns: addOns.map(requestView) }
}
