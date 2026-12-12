import Owner from '../models/Owner.model.js'
import Booking from '../../../models/Booking.model.js'
import Payment from '../../../models/Payment.model.js'
import CashTransaction from '../../../models/CashTransaction.model.js'
import Settings from '../../../models/Settings.model.js'
import { gateway, mockSignature } from '../../../core/payments/gateway.js'
import { markPaid } from '../../../core/payments/payment.service.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { formatInr } from '../../../utils/money.js'
import { notifyAdmins, notifyOwner, notifyUser } from '../../../core/notifications/notify.service.js'
import { checkInOpensAt, splitPayment } from '../../user/services/payment.plan.js'

// Cash taken at check-in. When a guest pays the balance in cash the host keeps the money, so the platform's part (its commission,
// fee and GST on that balance) becomes a DUE the host owes. Dues are paid online in one go. The admin sets a limit: once the dues
// reach it, the host cannot take more cash, receive new bookings or withdraw until they pay.
//   Owner.cashWallet.collectedPaise   all cash taken (a record only, it is not money in the wallet)
//   Owner.cashWallet.ownerSharePaise  the host's own part of that cash (counts in total earnings, never withdrawable)
//   Owner.cashWallet.duePaise         what the host owes the platform now
//   Owner.cashWallet.paidPaise        dues paid so far

const note = (event, text = '') => ({ at: new Date(), event, note: text })

// Writes one cash-book row; returns false when this exact event was already recorded
async function record(entry) {
  try {
    await CashTransaction.create(entry)
    return true
  } catch (err) {
    if (err.code === 11000) return false
    throw err
  }
}

export const limitPaiseOf = (settings) => Math.round((settings?.cashDueLimit || 0) * 100)

/** What the host owes, the admin's limit, and whether the limit has been reached. */
export async function cashState(ownerId, settings) {
  const [owner, s] = await Promise.all([Owner.findById(ownerId).select('cashWallet').lean(), settings || Settings.get()])
  const w = owner?.cashWallet || {}
  const limitPaise = limitPaiseOf(s)
  const duePaise = w.duePaise || 0
  return {
    collectedPaise: w.collectedPaise || 0, ownerSharePaise: w.ownerSharePaise || 0, duePaise, paidPaise: w.paidPaise || 0,
    limitPaise, limitReached: limitPaise > 0 && duePaise >= limitPaise,
  }
}

export const duesLimitReached = async (ownerId, settings) => (await cashState(ownerId, settings)).limitReached

export const limitMessage = (state) => `Your commission dues of ${formatInr(state.duePaise)} have reached the limit of ${formatInr(state.limitPaise)}. Pay your dues first.`

/** The host says they took the balance in cash at check-in. */
export async function markCashCollected({ bookingId, ownerId, now = new Date() }) {
  const booking = await Booking.findOne({ _id: bookingId, ownerId })
  if (!booking) throw notFound('Booking not found')
  if (booking.paymentPlan?.type !== 'partial' || booking.balance?.status !== 'Due') throw new HttpError(409, 'There is no balance to collect on this booking')
  if (booking.status !== 'Confirmed') throw new HttpError(409, `This booking is ${booking.status.toLowerCase()}, so a balance cannot be collected`)
  if (now < checkInOpensAt(booking.checkIn)) throw new HttpError(409, 'The balance can be collected from 1 hour before the stay starts')
  if (now > booking.checkOut) throw new HttpError(409, 'This booking has already ended')

  const state = await cashState(ownerId)
  if (state.limitReached) throw new HttpError(409, `${limitMessage(state)} Or ask the guest to pay the balance online.`)

  const split = splitPayment(booking, 'balance')
  const claimed = await Booking.findOneAndUpdate(
    { _id: bookingId, ownerId, status: 'Confirmed', 'balance.status': 'Due' },
    {
      $set: {
        'balance.status': 'Paid', 'balance.method': 'cash', 'balance.paidAt': now, 'balance.paidPaise': split.amountPaise, paymentStatus: 'Paid',
        'settled.cashCollectedPaise': split.amountPaise, 'settled.ownerCashPaise': split.ownerSharePaise, 'settled.platformCashPaise': split.platformSharePaise,
      },
      $push: { history: { at: now, status: 'Confirmed', by: 'owner', note: `Balance ${formatInr(split.amountPaise)} collected in cash` } },
    },
    { returnDocument: 'after' }
  )
  if (!claimed) throw new HttpError(409, 'The balance for this booking was just paid')

  const fresh = await record({
    owner: ownerId, type: 'cash_collected', booking: claimed._id, bookingCode: claimed.refId,
    cashPaise: split.amountPaise, ownerSharePaise: split.ownerSharePaise, commissionPaise: split.platformSharePaise, dueDeltaPaise: split.platformSharePaise,
    key: `cash:${claimed._id}`, description: `Cash commission due, booking ${claimed.refId}`,
  })
  if (fresh) {
    await Owner.updateOne({ _id: ownerId }, { $inc: { 'cashWallet.collectedPaise': split.amountPaise, 'cashWallet.ownerSharePaise': split.ownerSharePaise, 'cashWallet.duePaise': split.platformSharePaise } })
  }
  notifyUser(claimed.user, { title: 'Balance received', message: `${claimed.hotelName}: the host collected the balance of ${formatInr(split.amountPaise)} in cash.`, link: `/bookings/${claimed._id}`, event: 'booking_status_updated', booking: claimed._id })
  return claimed
}

/** The host starts paying all their dues. A still-open order for the same amount is reused. */
export async function startDuesPayment(ownerId) {
  const owner = await Owner.findById(ownerId).select('name refId cashWallet')
  if (!owner) throw notFound('Account not found')
  const amountPaise = owner.cashWallet?.duePaise || 0
  if (amountPaise <= 0) throw new HttpError(409, 'You have no commission dues to pay')
  const gw = gateway()
  let payment = await Payment.findOne({ kind: 'dues', owner: ownerId, status: 'Created', amountPaise })
  if (!payment) {
    const order = await gw.createOrder({ amountPaise, receipt: `dues-${owner.refId}-${Date.now().toString(36)}`.slice(0, 40), notes: { owner: String(ownerId), kind: 'dues' } })
    payment = await Payment.create({
      kind: 'dues', owner: ownerId, bookingCode: 'DUES', guestName: owner.name || '', amount: amountPaise / 100, amountPaise,
      platformSharePaise: amountPaise, status: 'Created', provider: gw.mode, orderId: order.id, history: [note('order_created', order.id)],
    })
  }
  return { mode: gw.mode, keyId: gw.keyId(), orderId: payment.orderId, amountPaise, currency: 'INR', code: 'DUES', villaName: 'Zomzo Hotel commission dues' }
}

/** A dues payment arrived (from the browser or the webhook): the amount comes off what the host owes. Safe to call twice. */
export async function settleDuesPayment(payment) {
  const amount = payment.amountPaise
  const fresh = await record({
    owner: payment.owner, type: 'dues_paid', payment: payment._id, bookingCode: 'DUES', commissionPaise: amount, dueDeltaPaise: -amount,
    key: `dues:${payment._id}`, description: 'Commission dues paid online',
  })
  if (fresh) {
    await Owner.updateOne({ _id: payment.owner }, { $inc: { 'cashWallet.duePaise': -amount, 'cashWallet.paidPaise': amount } })
    notifyOwner(payment.owner, { title: 'Dues paid', message: `Thank you. Your commission dues of ${formatInr(amount)} are paid.`, link: '/hotel/wallet', category: 'wallet', eventKey: `dues_paid:${payment._id}` })
    notifyAdmins({ title: 'Commission dues received', message: `A host paid ${formatInr(amount)} of commission dues.`, link: '/admin/commission', category: 'payment', eventKey: `dues_paid:${payment._id}` })
  }
  return { dues: true, duplicate: !fresh }
}

/** What Razorpay checkout returns after the host pays dues. Checked against the gateway before anything is credited. */
export async function verifyDuesPayment({ ownerId, orderId, paymentId, signature }) {
  const payment = await Payment.findOne({ kind: 'dues', owner: ownerId, orderId: String(orderId || '') })
  if (!payment) throw notFound('Payment not found')
  const gw = gateway()
  if (!gw.verifyCheckoutSignature({ orderId, paymentId, signature })) throw badRequest('Payment could not be verified')
  let gp = await gw.fetchPayment(paymentId)
  if (gp.order_id !== payment.orderId || gp.amount !== payment.amountPaise) throw badRequest('Payment does not match these dues')
  if (gp.status === 'authorized') gp = await gw.capturePayment(paymentId, payment.amountPaise)
  if (gp.status !== 'captured') return { pending: true }
  const paid = await markPaid(payment._id, gp)
  if (paid) await settleDuesPayment(paid)
  return { dues: true }
}

/** Development only (no Razorpay keys): completes the open dues order. */
export async function mockDuesPayment(ownerId) {
  const payment = await Payment.findOne({ kind: 'dues', owner: ownerId, status: 'Created' }).sort({ createdAt: -1 })
  if (!payment) throw badRequest('Start the payment first')
  const gp = { id: `pay_mock_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, order_id: payment.orderId, amount: payment.amountPaise, status: 'captured', method: 'upi' }
  gp.signature = mockSignature(payment.orderId, gp.id)
  const paid = await markPaid(payment._id, gp)
  if (paid) await settleDuesPayment(paid)
  return { dues: true }
}

/** Rebuilds a host's cash totals from the cash book. Used to check that nothing drifted. */
export async function rebuildCashWallet(ownerId) {
  const rows = await CashTransaction.aggregate([
    { $match: { owner: ownerId } },
    { $group: {
      _id: null,
      collected: { $sum: { $cond: [{ $eq: ['$type', 'cash_collected'] }, '$cashPaise', 0] } },
      ownerShare: { $sum: { $cond: [{ $eq: ['$type', 'cash_collected'] }, '$ownerSharePaise', 0] } },
      due: { $sum: '$dueDeltaPaise' },
      paid: { $sum: { $cond: [{ $eq: ['$type', 'dues_paid'] }, '$commissionPaise', 0] } },
    } },
  ])
  const t = rows[0] || { collected: 0, ownerShare: 0, due: 0, paid: 0 }
  const cashWallet = { collectedPaise: t.collected, ownerSharePaise: t.ownerShare, duePaise: t.due, paidPaise: t.paid }
  await Owner.updateOne({ _id: ownerId }, { $set: { cashWallet } })
  return cashWallet
}
