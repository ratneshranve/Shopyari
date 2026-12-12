import User from '../models/User.model.js'
import UserWalletTransaction from '../../../models/UserWalletTransaction.model.js'
import Withdrawal from '../../../models/Withdrawal.model.js'
import Settings from '../../../models/Settings.model.js'
import { HttpError, badRequest } from '../../../utils/httpError.js'
import { notifyAdmins } from '../../../core/notifications/notify.service.js'

// The guest wallet. Refunds of cancelled bookings land here; the guest can spend the balance on a booking or ask to
// withdraw it (the admin pays the bank transfer by hand, like a host withdrawal). Every movement is one ledger row with a
// unique key, and each step first claims its row (or an atomic balance update) so a retry can never credit or spend twice.

const inc = (userId, fields) => User.updateOne({ _id: userId }, { $inc: fields })

async function record(entry) {
  try {
    await UserWalletTransaction.create(entry)
    return true
  } catch (err) {
    if (err.code === 11000) return false
    throw err
  }
}

const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** Money back to the guest from a cancelled booking (or a payment that could not be used). Safe to call twice with the same key. */
export async function creditRefund({ userId, bookingId, bookingCode = '', amountPaise, key, description }) {
  if (!userId || !Number.isInteger(amountPaise) || amountPaise <= 0) return false
  const fresh = await record({
    user: userId, type: 'refund_credit', amountPaise, availableDeltaPaise: amountPaise,
    booking: bookingId, bookingCode, key, description: description || `Refund for booking ${bookingCode}`,
  })
  if (fresh) await inc(userId, { 'wallet.availablePaise': amountPaise, 'wallet.totalCreditedPaise': amountPaise })
  return fresh
}

/** A refer & earn reward. Safe to call twice with the same key. */
export async function creditReferral({ userId, amountPaise, key, description }) {
  if (!userId || !Number.isInteger(amountPaise) || amountPaise <= 0) return false
  const fresh = await record({ user: userId, type: 'referral_credit', amountPaise, availableDeltaPaise: amountPaise, key, description })
  if (fresh) await inc(userId, { 'wallet.availablePaise': amountPaise, 'wallet.totalCreditedPaise': amountPaise })
  return fresh
}

/** Takes money out of the balance for a booking payment. False when the balance is not enough (nothing changes then). */
export async function holdForPayment({ userId, bookingId, bookingCode = '', paymentId, amountPaise, again = false }) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return false
  const taken = await User.updateOne({ _id: userId, 'wallet.availablePaise': { $gte: amountPaise } }, { $inc: { 'wallet.availablePaise': -amountPaise } })
  if (!taken.modifiedCount) return false
  const fresh = await record({
    user: userId, type: 'booking_payment', amountPaise, availableDeltaPaise: -amountPaise,
    booking: bookingId, bookingCode, key: `wallet-pay:${paymentId}${again ? ':again' : ''}`, description: `Paid for booking ${bookingCode} from your wallet`,
  })
  if (!fresh) await inc(userId, { 'wallet.availablePaise': amountPaise }) // this payment was already charged once: put it back
  return fresh
}

/** The money taken for a payment that never completed goes back to the balance. Safe to call twice. */
export async function releasePaymentHold({ userId, bookingId, bookingCode = '', paymentId, amountPaise }) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return false
  const fresh = await record({
    user: userId, type: 'payment_release', amountPaise, availableDeltaPaise: amountPaise,
    booking: bookingId, bookingCode, key: `wallet-release:${paymentId}`, description: `Wallet money for booking ${bookingCode} returned (payment not completed)`,
  })
  if (fresh) await inc(userId, { 'wallet.availablePaise': amountPaise })
  return fresh
}

export const walletOf = async (userId) => (await User.findById(userId).select('wallet').lean())?.wallet || {}

const ACCOUNT = /^\d{9,18}$/
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/
const UPI = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/

/**
 * The guest asks to withdraw. The amount is taken out of the balance at once and set aside, so it cannot be asked for
 * twice; it leaves the wallet for good when the admin marks the request Paid. The bank details come with the request.
 */
export async function requestUserWithdrawal(userId, amountPaise, bankInput = {}, encryptNumber) {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw badRequest('Enter the amount to withdraw')
  const settings = await Settings.get()
  const min = Math.round((settings.minWithdrawal || 500) * 100)
  if (amountPaise < min) throw badRequest(`The smallest withdrawal is ${rupees(min)}`)

  const user = await User.findById(userId).select('name phone')
  if (!user) throw new HttpError(404, 'Account not found')
  const holderName = String(bankInput.holderName || '').trim()
  const accountNumber = String(bankInput.accountNumber || '').replace(/\s/g, '')
  const ifsc = String(bankInput.ifsc || '').trim().toUpperCase()
  const upi = String(bankInput.upi || '').trim().slice(0, 60)
  const wantsBank = Boolean(holderName || accountNumber || ifsc)
  if (wantsBank) {
    if (holderName.length < 2) throw badRequest('Enter the bank account holder name')
    if (!ACCOUNT.test(accountNumber)) throw badRequest('Enter a valid bank account number (9 to 18 digits)')
    if (!IFSC.test(ifsc)) throw badRequest('Enter a valid IFSC code (for example HDFC0001234)')
  }
  if (upi && !UPI.test(upi)) throw badRequest('Enter a valid UPI ID (for example name@bank)')
  if (!wantsBank && !upi) throw badRequest('Add your bank account or a UPI ID to receive the money')
  if (await Withdrawal.exists({ user: userId, kind: 'user', status: 'Requested' })) throw new HttpError(409, 'You already have a withdrawal waiting for payment')

  const reserved = await User.updateOne({ _id: userId, 'wallet.availablePaise': { $gte: amountPaise } }, { $inc: { 'wallet.availablePaise': -amountPaise, 'wallet.reservedPaise': amountPaise } })
  if (!reserved.modifiedCount) throw badRequest('That is more than your wallet balance')

  let withdrawal
  try {
    withdrawal = await Withdrawal.create({
      kind: 'user', user: userId, ownerName: user.name || '', amountPaise,
      bank: {
        holderName: wantsBank ? holderName : '', bankName: String(bankInput.bankName || '').trim().slice(0, 60), ifsc: wantsBank ? ifsc : '',
        last4: wantsBank ? accountNumber.slice(-4) : '', upi, accountNumberEnc: wantsBank && encryptNumber ? encryptNumber(accountNumber) : '',
      },
    })
    await record({
      user: userId, type: 'withdrawal_hold', amountPaise, availableDeltaPaise: -amountPaise, reservedDeltaPaise: amountPaise,
      withdrawal: withdrawal._id, key: `uwd-hold:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} requested`,
    })
  } catch (err) {
    await inc(userId, { 'wallet.availablePaise': amountPaise, 'wallet.reservedPaise': -amountPaise }) // put it back
    if (withdrawal) await Withdrawal.deleteOne({ _id: withdrawal._id })
    throw err
  }
  notifyAdmins({ title: 'New withdrawal request', message: `${user.name || 'A guest'} (guest) asked to withdraw ${rupees(amountPaise)} from their wallet.`, link: '/admin/withdrawals', category: 'payment', eventKey: `withdrawal_requested:${withdrawal._id}` })
  return withdrawal
}

// Closing a request without paying (the guest cancelled it, or the admin rejected it): the amount goes back to the balance
async function release(filter, status, extra) {
  const withdrawal = await Withdrawal.findOneAndUpdate({ ...filter, kind: 'user', status: 'Requested' }, { status, processedAt: new Date(), ...extra }, { new: true })
  if (!withdrawal) throw new HttpError(409, 'This withdrawal was already handled')
  const fresh = await record({
    user: withdrawal.user, type: 'withdrawal_release', amountPaise: withdrawal.amountPaise,
    availableDeltaPaise: withdrawal.amountPaise, reservedDeltaPaise: -withdrawal.amountPaise,
    withdrawal: withdrawal._id, key: `uwd-release:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} ${status.toLowerCase()}`,
  })
  if (fresh) await inc(withdrawal.user, { 'wallet.availablePaise': withdrawal.amountPaise, 'wallet.reservedPaise': -withdrawal.amountPaise })
  return withdrawal
}

export const cancelUserWithdrawal = (userId, id) => release({ _id: id, user: userId }, 'Cancelled', {})
export const rejectUserWithdrawal = (id, adminId, reason) => release({ _id: id }, 'Rejected', { processedBy: adminId, note: reason })

/** The admin has sent the money: the set-aside amount now leaves the wallet for good. */
export async function markUserWithdrawalPaid(id, adminId, { utr, note = '' }) {
  const withdrawal = await Withdrawal.findOneAndUpdate({ _id: id, kind: 'user', status: 'Requested' }, { status: 'Paid', processedAt: new Date(), processedBy: adminId, utr, note }, { new: true })
  if (!withdrawal) throw new HttpError(409, 'This withdrawal was already handled')
  const fresh = await record({
    user: withdrawal.user, type: 'withdrawal_paid', amountPaise: withdrawal.amountPaise, reservedDeltaPaise: -withdrawal.amountPaise,
    withdrawal: withdrawal._id, key: `uwd-paid:${withdrawal._id}`, description: `Withdrawal ${withdrawal.refId} paid (ref ${utr})`,
  })
  if (fresh) await inc(withdrawal.user, { 'wallet.reservedPaise': -withdrawal.amountPaise, 'wallet.totalWithdrawnPaise': withdrawal.amountPaise })
  return withdrawal
}
