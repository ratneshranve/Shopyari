import mongoose from 'mongoose'
import Payment from '../../models/Payment.model.js'
import Booking from '../../models/Booking.model.js'
import { gateway } from './gateway.js'
import { HttpError } from '../../utils/httpError.js'
import { notifyUser } from '../notifications/notify.service.js'
import { splitPayment } from '../../modules/user/services/payment.plan.js'
import { creditRefund, holdForPayment, releasePaymentHold } from '../../modules/user/services/userWallet.service.js'

// Everything that touches a Payment record: creating the gateway order, recording the result and
// sending refunds. Each step is safe to repeat: a second call finds the work already done.

const METHODS = { upi: 'UPI', card: 'Card', netbanking: 'Net Banking', wallet: 'Wallet' }
const MAX_REFUND_ATTEMPTS = 8
const note = (event, text = '') => ({ at: new Date(), event, note: text })

/** What the gateway is asked to charge for a payment: the whole amount minus the part paid from the guest's wallet. */
export const gatewayAmountOf = (payment) => (payment.amountPaise || 0) - (payment.walletPaise || 0)

// Gives the wallet money of one open payment back to the guest (once). The payment itself is left as it is.
export async function releaseWalletHold(payment, reason = 'Payment not completed') {
  if (!(payment.walletPaise > 0)) return false
  const claimed = await Payment.findOneAndUpdate({ _id: payment._id, walletState: 'held' }, { $set: { walletState: 'released' }, $push: { history: note('wallet_released', reason) } }, { returnDocument: 'after' })
  if (!claimed) return false
  const booking = await Booking.findById(payment.booking).select('user refId').lean()
  if (booking) await releasePaymentHold({ userId: booking.user, bookingId: payment.booking, bookingCode: booking.refId, paymentId: payment._id, amountPaise: payment.walletPaise })
  return true
}

/** A booking will not be paid (expired, cancelled before payment): every open payment gives its wallet money back. */
export async function releaseWalletHoldsForBooking(bookingId, reason) {
  const open = await Payment.find({ booking: bookingId, walletState: 'held', status: { $in: ['Created', 'Pending', 'Failed'] } })
  let n = 0
  for (const p of open) if (await releaseWalletHold(p, reason)) n++
  return n
}

/**
 * Called when a payment has been paid. Its wallet part must really be spent: normally it is already held; if it was given
 * back in the meantime (the booking expired while the guest was paying) it is taken again. False when it cannot be taken,
 * and then the caller must send the gateway part back.
 */
export async function settleWalletPart(payment) {
  if (!(payment.walletPaise > 0) || payment.walletState === 'used') return true
  if (payment.walletState === 'held') {
    await Payment.updateOne({ _id: payment._id, walletState: 'held' }, { $set: { walletState: 'used' } })
    return true
  }
  const booking = await Booking.findById(payment.booking).select('user refId').lean()
  const taken = booking && await holdForPayment({ userId: booking.user, bookingId: payment.booking, bookingCode: booking.refId, paymentId: payment._id, amountPaise: payment.walletPaise, again: true })
  if (!taken) return false
  await Payment.updateOne({ _id: payment._id }, { $set: { walletState: 'used' }, $push: { history: note('wallet_retaken', String(payment.walletPaise)) } })
  return true
}

// Order for what this payment is: the whole booking, the advance, or the balance (amounts snapshotted on the booking).
// A still-open order of the same kind for the same amount is reused. `walletPaise` is how much of it the guest pays from
// their Zomzo Hotel wallet: all of it means no gateway order at all.
export async function createOrderForBooking(booking, kind = 'full', { walletPaise = 0 } = {}) {
  const split = splitPayment(booking, kind)
  const amountPaise = split.amountPaise
  if (!amountPaise) throw new HttpError(409, 'This booking has nothing to pay')
  const wallet = Math.min(Math.max(0, Math.round(Number(walletPaise) || 0)), amountPaise)

  // an open payment for a different wallet amount is closed first, and its wallet money goes back
  const others = await Payment.find({ booking: booking._id, kind, status: 'Created', walletState: 'held', $or: [{ amountPaise: { $ne: amountPaise } }, { walletPaise: { $ne: wallet } }] })
  for (const p of others) {
    await Payment.updateOne({ _id: p._id, status: 'Created' }, { $set: { status: 'Failed' }, $push: { history: note('failed', 'Replaced by a new payment with a different wallet amount') } })
    await releaseWalletHold(p, 'Replaced by a new payment')
  }

  const gw = gateway()
  const open = await Payment.findOne({ booking: booking._id, status: 'Created', amountPaise, kind, walletPaise: wallet })
  if (open) {
    // A wallet-only payment has no gateway order. Otherwise an open order is only reused if Razorpay still knows it under the keys in use now.
    // An order made with other keys (a mock one from development, another account's test keys, or keys changed since) opens the checkout window as "Something went wrong".
    const usable = open.provider === 'wallet'
      ? wallet === amountPaise
      : open.provider === gw.mode && (!gw.fetchOrder || (await gw.fetchOrder(open.orderId).then((o) => o?.id === open.orderId && o.status === 'created', () => false)))
    if (usable) return { payment: open, gw }
    await Payment.updateOne({ _id: open._id, status: 'Created' }, { $set: { status: 'Failed' }, $push: { history: note('failed', 'Replaced: this order does not belong to the current payment keys') } })
    await releaseWalletHold(open, 'Order replaced')
  }

  const walletOnly = wallet === amountPaise
  const gatewayPaise = amountPaise - wallet
  const order = walletOnly ? { id: `wallet_${new mongoose.Types.ObjectId()}` } : await gw.createOrder({ amountPaise: gatewayPaise, receipt: String(booking.refId), notes: { booking: String(booking._id), code: booking.refId } })
  const payment = await Payment.create({
    booking: booking._id, bookingCode: booking.refId, guestName: booking.guestName,
    kind, ownerSharePaise: split.ownerSharePaise, platformSharePaise: split.platformSharePaise,
    amount: amountPaise / 100, amountPaise, status: 'Created', provider: walletOnly ? 'wallet' : gw.mode, orderId: order.id,
    walletPaise: wallet, walletState: 'none',
    history: [note('order_created', order.id)],
  })
  if (wallet > 0) {
    const taken = await holdForPayment({ userId: booking.user, bookingId: booking._id, bookingCode: booking.refId, paymentId: payment._id, amountPaise: wallet })
    if (!taken) {
      await Payment.updateOne({ _id: payment._id }, { $set: { status: 'Failed' }, $push: { history: note('failed', 'Wallet balance not enough') } })
      throw new HttpError(409, 'Your wallet balance is not enough for this amount. Please try again.')
    }
    payment.walletState = 'held'
    await Payment.updateOne({ _id: payment._id }, { $set: { walletState: 'held' }, $push: { history: note('wallet_held', String(wallet)) } })
  }
  return { payment, gw }
}

// Marks a payment as paid. Only the first caller gets the document back (the others see null),
// so a payment confirmed by the browser and by the webhook at once is processed one time.
export async function markPaid(paymentDocId, gp) {
  return Payment.findOneAndUpdate(
    { _id: paymentDocId, status: { $in: ['Created', 'Pending', 'Failed'] } },
    {
      $set: { status: 'Paid', gatewayPaymentId: gp.id, paidAt: new Date(), method: METHODS[gp.method] || 'UPI' },
      $push: { history: note('paid', gp.id) },
    },
    { returnDocument: 'after' }
  )
}

export async function markFailed(orderId, reason = '') {
  const payment = await Payment.findOneAndUpdate(
    { orderId, status: { $in: ['Created', 'Pending'] } },
    { $set: { status: 'Failed' }, $push: { history: note('failed', reason) } },
    { returnDocument: 'after' }
  )
  // only a booking's first payment can fail the booking; a failed balance or dues payment changes nothing about it
  if (payment?.booking && ['full', 'advance'].includes(payment.kind || 'full')) await Booking.updateOne({ _id: payment.booking, paymentStatus: 'Unpaid' }, { paymentStatus: 'Failed' })
  return payment
}

// Records a refund request (once per key) and returns the payment, or null when it was already requested
export async function requestRefund(payment, amountPaise, key, reason) {
  if (!amountPaise) return null
  return Payment.findOneAndUpdate(
    {
      _id: payment._id, status: { $in: ['Paid', 'Partially Refunded'] }, 'refunds.key': { $ne: key },
      refundedPaise: { $lte: payment.amountPaise - amountPaise },
    },
    {
      $inc: { refundedPaise: amountPaise },
      $push: { refunds: { key, amountPaise, reason, status: 'Pending', requestedAt: new Date() }, history: note('refund_requested', `${key}: ${amountPaise}`) },
    },
    { returnDocument: 'after' }
  )
}

// Sends one pending refund to the gateway. A failure leaves it Failed so the retry job picks it up.
export async function processRefund(paymentId, key) {
  const payment = await Payment.findById(paymentId)
  const refund = payment?.refunds.find((r) => r.key === key)
  if (!refund || refund.status === 'Processed' || refund.attempts >= MAX_REFUND_ATTEMPTS) return payment

  await Payment.updateOne({ _id: paymentId, 'refunds.key': key }, { $inc: { 'refunds.$.attempts': 1 } })
  try {
    // The part of the payment that came from the guest's wallet never went through the gateway: it goes back to the wallet
    // (only if it was really spent), and only the rest is sent back to the card / UPI.
    const walletPart = payment.walletPaise || 0
    const walletBack = payment.walletState === 'used' ? Math.min(walletPart, refund.amountPaise) : 0
    const gatewayPart = Math.max(0, refund.amountPaise - walletPart)
    if (walletBack > 0) {
      const booking = await Booking.findById(payment.booking).select('user refId').lean()
      if (booking) await creditRefund({ userId: booking.user, bookingId: payment.booking, bookingCode: booking.refId, amountPaise: walletBack, key: `refund-wallet:${paymentId}:${key}`, description: `Wallet money for booking ${booking.refId} returned` })
    }
    if (gatewayPart <= 0) return await finishRefund(paymentId, key, 'wallet')

    const gw = gateway()
    // After an unclear failure the refund may already exist at the gateway; look before sending another
    let done = refund.attempts > 0 ? (await gw.listRefunds(payment.gatewayPaymentId)).find((r) => r.notes?.key === key) : null
    done ||= await gw.createRefund(payment.gatewayPaymentId, { amountPaise: gatewayPart, receipt: key.slice(0, 40), notes: { key } })
    return await finishRefund(paymentId, key, done.id)
  } catch (err) {
    await Payment.updateOne({ _id: paymentId, 'refunds.key': key }, { $set: { 'refunds.$.status': 'Failed', 'refunds.$.lastError': String(err.message).slice(0, 200) }, $push: { history: note('refund_failed', err.message) } })
    return null
  }
}

/**
 * A cancelled booking's refund: this much of one payment is recorded as refunded, and the money is credited to the guest's
 * wallet by the caller (once for the whole booking). No gateway call is made. Safe to call twice with the same key.
 */
export async function refundToWallet(payment, amountPaise, key, reason) {
  const updated = await requestRefund(payment, amountPaise, key, reason)
  if (!updated) return false
  await Payment.updateOne({ _id: payment._id, 'refunds.key': key }, {
    $set: { 'refunds.$.status': 'Processed', 'refunds.$.gatewayRefundId': 'wallet', 'refunds.$.processedAt': new Date() },
    $push: { history: note('refund_to_wallet', `${key}: ${amountPaise}`) },
  })
  const fresh = await Payment.findById(payment._id)
  const processed = fresh.refunds.filter((r) => r.status === 'Processed').reduce((s, r) => s + r.amountPaise, 0)
  fresh.status = processed >= fresh.amountPaise ? 'Refunded' : 'Partially Refunded'
  await fresh.save()
  return true
}

export async function finishRefund(paymentId, key, gatewayRefundId) {
  const payment = await Payment.findOneAndUpdate(
    { _id: paymentId, 'refunds.key': key, 'refunds.status': { $ne: 'Processed' } },
    { $set: { 'refunds.$.status': 'Processed', 'refunds.$.gatewayRefundId': gatewayRefundId, 'refunds.$.processedAt': new Date() }, $push: { history: note('refund_processed', gatewayRefundId) } },
    { returnDocument: 'after' }
  )
  if (!payment) return Payment.findById(paymentId)
  const processed = payment.refunds.filter((r) => r.status === 'Processed').reduce((s, r) => s + r.amountPaise, 0)
  const full = processed >= payment.amountPaise
  payment.status = full ? 'Refunded' : 'Partially Refunded'
  await payment.save()
  // The booking shows Refunded only when everything that was due has gone back
  const pending = payment.refunds.some((r) => r.status !== 'Processed')
  // a refunded balance payment (it was a duplicate) does not change how the booking itself is marked
  if (payment.booking && payment.kind !== 'balance') await Booking.updateOne({ _id: payment.booking }, { paymentStatus: pending ? 'Refund Pending' : full ? 'Refunded' : 'Partially Refunded' })
  // Only the first caller gets here (see above), so the guest hears about each refund once
  const booking = await Booking.findById(payment.booking).select('user hotelName refId').lean()
  const sent = payment.refunds.find((r) => r.key === key)
  if (booking && sent) {
    notifyUser(booking.user, {
      title: 'Refund processed',
      message: gatewayRefundId === 'wallet' ? `₹${(sent.amountPaise / 100).toLocaleString('en-IN')} for ${booking.hotelName} was added back to your Zomzo Hotel wallet.` : `₹${(sent.amountPaise / 100).toLocaleString('en-IN')} for ${booking.hotelName} was sent back to your original payment method. It can take a few days to show up.`,
      link: `/bookings/${payment.booking}`,
      event: 'booking_status_updated',
      booking: payment.booking,
      eventKey: `refund_processed:${payment._id}:${key}`,
    })
  }
  return payment
}

// Refunds that failed or never got sent; run by the background job
export async function retryRefunds(limit = 20) {
  const payments = await Payment.find({ refunds: { $elemMatch: { status: { $in: ['Pending', 'Failed'] }, attempts: { $lt: MAX_REFUND_ATTEMPTS } } } }).limit(limit)
  for (const p of payments) {
    for (const r of p.refunds) {
      if (r.status !== 'Processed' && r.attempts < MAX_REFUND_ATTEMPTS) await processRefund(p._id, r.key)
    }
  }
  return payments.length
}

/**
 * Wallet money set aside for a payment the guest never finished (they closed the payment window) goes back after a while.
 * If that payment still arrives later, confirmAfterPayment takes the wallet part again (settleWalletPart).
 */
export async function releaseStaleWalletHolds(olderThanMs = 30 * 60 * 1000, now = new Date()) {
  const stale = await Payment.find({ status: 'Created', walletState: 'held', createdAt: { $lt: new Date(now.getTime() - olderThanMs) } }).limit(50)
  let n = 0
  for (const p of stale) if (await releaseWalletHold(p, 'Payment window was not completed')) n++
  return n
}
