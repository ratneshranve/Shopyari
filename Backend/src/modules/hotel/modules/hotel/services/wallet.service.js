import Owner from '../models/Owner.model.js'
import WalletTransaction from '../../../models/WalletTransaction.model.js'
import Withdrawal from '../../../models/Withdrawal.model.js'
import Settings from '../../../models/Settings.model.js'
import Booking, { REVENUE_STATUSES } from '../../../models/Booking.model.js'
import { addDays, utcToZoned, zonedToUtc } from '../../../utils/time.js'
import mongoose from 'mongoose'
import { HttpError, badRequest } from '../../../utils/httpError.js'
import { cashState, limitMessage } from './cash.service.js'
import { notifyAdmins } from '../../../core/notifications/notify.service.js'

// What a booking has paid into the host wallet, and what the host earned in all (the wallet part plus any cash taken at check-in).
// Older bookings have no 'settled' block: they were paid online in full, so the whole payout counts.
const ONLINE_SHARE = { $ifNull: ['$settled.ownerOnlinePaise', '$pricing.ownerPayoutPaise'] }
const EARNED = { $add: [ONLINE_SHARE, { $ifNull: ['$settled.ownerCashPaise', 0] }] }

// The host wallet. When a guest pays, the host's share (the booking's ownerPayoutPaise, already after commission, fee and
// GST) goes into the wallet at once. The host can then ask to withdraw; the admin pays the bank transfer by hand and marks
// the request Paid. Every movement is a WalletTransaction row; Owner.wallet holds the running totals.
// Each step first claims its row (a unique key, or a status change that only one caller can win) and only then moves the
// totals, so a retry or a double click can never pay or credit twice.

const inc = (ownerId, fields) => Owner.updateOne({ _id: ownerId }, { $inc: fields })

// Writes one ledger row. Returns false when this exact event was already recorded.
async function record(entry) {
  try {
    await WalletTransaction.create(entry)
    return true
  } catch (err) {
    if (err.code === 11000) return false
    throw err
  }
}

/**
 * The host's share of a paid booking goes into the wallet. Safe to call twice.
 * A partial booking credits twice (the advance, then the balance if it is paid online), each with its own share and key.
 */
export async function creditBooking(booking, { amountPaise: given, key: givenKey } = {}) {
  const amountPaise = given ?? booking?.pricing?.ownerPayoutPaise ?? 0
  if (!booking?.ownerId || amountPaise <= 0) return false
  const fresh = await record({
    owner: booking.ownerId, type: 'booking_credit', amountPaise, availableDeltaPaise: amountPaise,
    booking: booking._id, bookingCode: booking.refId, key: givenKey || `credit:${booking._id}`,
    description: `Booking ${booking.refId} at ${booking.hotelName}`,
  })
  if (fresh) await inc(booking.ownerId, { 'wallet.availablePaise': amountPaise, 'wallet.totalEarnedPaise': amountPaise })
  return fresh
}

/** A guest was refunded, so the host's matching share leaves the wallet. Only bookings that were credited are touched. */
export async function debitRefund(booking, refundPaise, paidPaise) {
  // only what was actually credited to the wallet can be taken back (an advance credits part of the payout)
  const payout = booking?.settled?.ownerOnlinePaise ?? booking?.pricing?.ownerPayoutPaise ?? 0
  if (!booking?.ownerId || !payout || !refundPaise || !paidPaise) return 0
  if (!(await WalletTransaction.exists({ key: { $in: [`credit:${booking._id}`, `credit:${booking._id}:advance`] } }))) return 0 // paid before the wallet existed
  const amountPaise = Math.min(payout, Math.round((payout * refundPaise) / paidPaise))
  if (amountPaise <= 0) return 0
  const fresh = await record({
    owner: booking.ownerId, type: 'refund_debit', amountPaise, availableDeltaPaise: -amountPaise,
    booking: booking._id, bookingCode: booking.refId, key: `refund:${booking._id}`,
    description: `Refund to the guest for booking ${booking.refId}`,
  })
  if (fresh) await inc(booking.ownerId, { 'wallet.availablePaise': -amountPaise, 'wallet.totalEarnedPaise': -amountPaise })
  return fresh ? amountPaise : 0
}

export const minWithdrawalPaise = async () => Math.round(((await Settings.get()).minWithdrawal || 500) * 100)

/**
 * The host's share of paid bookings whose stay has not started. It is in the wallet, but a cancellation would take it
 * back, so it cannot be withdrawn until the host has marked the guest as checked in (or the stay is over). This is what keeps the balance from going below zero.
 */
const heldFilter = (ownerId) => ({ ownerId: new mongoose.Types.ObjectId(String(ownerId)), status: 'Confirmed', paymentStatus: { $in: ['Paid', 'Partially Paid'] }, checkOut: { $gt: new Date() } })

export async function lockedPaise(ownerId) {
  const rows = await Booking.aggregate([
    { $match: heldFilter(ownerId) },
    { $group: { _id: null, total: { $sum: ONLINE_SHARE } } },
  ])
  return rows[0]?.total || 0
}

/**
 * The host's share of every paid booking so far, and of those paid today (India time). Read from the bookings
 * themselves, so it is right even for bookings paid before the wallet existed.
 */
export async function earningsSummary(ownerId) {
  const today = utcToZoned(new Date()).date
  const start = zonedToUtc(today, '00:00')
  const end = zonedToUtc(addDays(today, 1), '00:00')
  const paidAt = { $ifNull: ['$confirmedAt', '$createdAt'] }
  const [row] = await Booking.aggregate([
    { $match: { ownerId: new mongoose.Types.ObjectId(String(ownerId)), status: { $in: REVENUE_STATUSES } } },
    { $group: {
      _id: null,
      total: { $sum: EARNED },
      today: { $sum: { $cond: [{ $and: [{ $gte: [paidAt, start] }, { $lt: [paidAt, end] }] }, EARNED, 0] } },
    } },
  ])
  return { totalPaise: row?.total || 0, todayPaise: row?.today || 0 }
}

/** The bookings behind the held money, soonest first, so the host can see what is released when. */
export async function heldBookings(ownerId, limit = 20) {
  const rows = await Booking.find(heldFilter(ownerId)).sort({ checkIn: 1 }).limit(limit).select('refId hotelName checkIn pricing.ownerPayoutPaise settled.ownerOnlinePaise').lean()
  return rows.map((b) => ({ id: String(b._id), code: b.refId, villa: b.hotelName, checkIn: b.checkIn, payoutPaise: b.settled?.ownerOnlinePaise ?? b.pricing?.ownerPayoutPaise ?? 0 }))
}

/**
 * The host asks to withdraw. The amount is taken out of the available balance at once and set aside, so it cannot be
 * asked for twice; it only leaves the wallet for good when the admin marks the request Paid.
 */
export async function requestWithdrawal(ownerId, amountPaise) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw badRequest('Enter the amount to withdraw')
  const min = await minWithdrawalPaise()
  if (amountPaise < min) throw badRequest(`The smallest withdrawal is ₹${min / 100}`)

  const owner = await Owner.findById(ownerId).select('+bank.accountNumberEnc')
  if (!owner) throw new HttpError(404, 'Account not found')
  // a host who owes the platform too much commission pays that first
  const cash = await cashState(ownerId)
  if (cash.limitReached) throw new HttpError(409, `${limitMessage(cash)} Then you can withdraw.`)
  const hasBank = Boolean(owner.bank?.holderName && owner.bank?.ifsc && owner.bank?.last4)
  if (!hasBank && !owner.bank?.upi && !owner.bank?.upiQr) throw badRequest('Add your bank account or UPI details before you withdraw')
  // a bank account saved before the server could keep the full number has only its last 4 digits: it cannot be paid, so ask again
  if (hasBank && !owner.bank?.accountNumberEnc && !owner.bank?.upi && !owner.bank?.upiQr) throw badRequest('Please enter your full bank account number again in Payout account (Change), then request the withdrawal.')
  if (await Withdrawal.exists({ owner: ownerId, status: 'Requested' })) throw new HttpError(409, 'You already have a withdrawal waiting for payment')

  // Only succeeds while the balance is still enough after setting aside the money of stays that have not started,
  // even if two requests arrive together
  const locked = await lockedPaise(ownerId)
  const reserved = await Owner.updateOne(
    { _id: ownerId, 'wallet.availablePaise': { $gte: amountPaise + locked } },
    { $inc: { 'wallet.availablePaise': -amountPaise, 'wallet.reservedPaise': amountPaise } }
  )
  if (!reserved.modifiedCount) {
    const have = (await Owner.findById(ownerId).select('wallet').lean())?.wallet?.availablePaise || 0
    throw badRequest(locked && have >= amountPaise
      ? `₹${(locked / 100).toLocaleString('en-IN')} of your balance is from stays that have not started yet. It can be withdrawn after the guest checks in.`
      : 'That is more than your available balance')
  }

  let withdrawal
  try {
    withdrawal = await Withdrawal.create({
      owner: ownerId, ownerName: owner.name || '', amountPaise,
      bank: { holderName: owner.bank.holderName, bankName: owner.bank.bankName, ifsc: owner.bank.ifsc, last4: owner.bank.last4, upi: owner.bank.upi, upiQr: owner.bank.upiQr, accountNumberEnc: owner.bank.accountNumberEnc || '' },
    })
    await record({
      owner: ownerId, type: 'withdrawal_hold', amountPaise, availableDeltaPaise: -amountPaise, reservedDeltaPaise: amountPaise,
      withdrawal: withdrawal._id, key: `wd-hold:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} requested`,
    })
  } catch (err) {
    await inc(ownerId, { 'wallet.availablePaise': amountPaise, 'wallet.reservedPaise': -amountPaise }) // put it back
    if (withdrawal) await Withdrawal.deleteOne({ _id: withdrawal._id })
    throw err
  }
  // The admin has to pay this by hand: sound and pop-up on every open admin screen, and a message in the bell
  const rupees = `₹${(amountPaise / 100).toLocaleString('en-IN')}`
  notifyAdmins({ title: 'New withdrawal request', message: `${owner.name || 'A host'} asked to withdraw ${rupees}.`, link: '/admin/withdrawals', category: 'payment', eventKey: `withdrawal_requested:${withdrawal._id}` })
  return withdrawal
}

// Closing a request without paying (the host cancelled it, or the admin rejected it): the amount goes back to available
async function release(filter, status, extra) {
  const withdrawal = await Withdrawal.findOneAndUpdate({ ...filter, kind: { $ne: 'user' }, status: 'Requested' }, { status, processedAt: new Date(), ...extra }, { new: true })
  if (!withdrawal) throw new HttpError(409, 'This withdrawal was already handled')
  await record({
    owner: withdrawal.owner, type: 'withdrawal_release', amountPaise: withdrawal.amountPaise,
    availableDeltaPaise: withdrawal.amountPaise, reservedDeltaPaise: -withdrawal.amountPaise,
    withdrawal: withdrawal._id, key: `wd-release:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} ${status.toLowerCase()}`,
  }).then((fresh) => fresh && inc(withdrawal.owner, { 'wallet.availablePaise': withdrawal.amountPaise, 'wallet.reservedPaise': -withdrawal.amountPaise }))
  return withdrawal
}

export const cancelWithdrawal = (ownerId, id) => release({ _id: id, owner: ownerId }, 'Cancelled', {})
export const rejectWithdrawal = (id, adminId, reason) => release({ _id: id }, 'Rejected', { processedBy: adminId, note: reason })

/** The admin has sent the money: the set-aside amount now leaves the wallet for good. */
export async function markWithdrawalPaid(id, adminId, { utr, note = '' }) {
  const withdrawal = await Withdrawal.findOneAndUpdate({ _id: id, kind: { $ne: 'user' }, status: 'Requested' }, { status: 'Paid', processedAt: new Date(), processedBy: adminId, utr, note }, { new: true })
  if (!withdrawal) throw new HttpError(409, 'This withdrawal was already handled')
  const fresh = await record({
    owner: withdrawal.owner, type: 'withdrawal_paid', amountPaise: withdrawal.amountPaise, reservedDeltaPaise: -withdrawal.amountPaise,
    withdrawal: withdrawal._id, key: `wd-paid:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} paid (ref ${utr})`,
  })
  if (fresh) await inc(withdrawal.owner, { 'wallet.reservedPaise': -withdrawal.amountPaise, 'wallet.totalWithdrawnPaise': withdrawal.amountPaise })
  return withdrawal
}

/** Rebuilds an owner's totals from the ledger. Used after a backfill, or to check that nothing drifted. */
export async function rebuildWallet(ownerId) {
  const rows = await WalletTransaction.aggregate([
    { $match: { owner: ownerId } },
    { $group: {
      _id: null,
      available: { $sum: '$availableDeltaPaise' },
      reserved: { $sum: '$reservedDeltaPaise' },
      earned: { $sum: { $cond: [{ $in: ['$type', ['booking_credit', 'refund_debit']] }, '$availableDeltaPaise', 0] } },
      withdrawn: { $sum: { $cond: [{ $eq: ['$type', 'withdrawal_paid'] }, '$amountPaise', 0] } },
    } },
  ])
  const t = rows[0] || { available: 0, reserved: 0, earned: 0, withdrawn: 0 }
  const wallet = { availablePaise: t.available, reservedPaise: t.reserved, totalEarnedPaise: t.earned, totalWithdrawnPaise: t.withdrawn }
  await Owner.updateOne({ _id: ownerId }, { $set: { wallet } })
  return wallet
}
