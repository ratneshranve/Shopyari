import Owner from '../models/Owner.model.js'
import WalletTransaction from '../../../models/WalletTransaction.model.js'
import Withdrawal from '../../../models/Withdrawal.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { HttpError, badRequest } from '../../../utils/httpError.js'
import { encrypt, isEncryptionConfigured } from '../../../utils/encryption.js'
import { IMAGE_PATH_PATTERN } from '../../../utils/uploadPaths.js'
import CashTransaction from '../../../models/CashTransaction.model.js'
import { gateway } from '../../../core/payments/gateway.js'
import { cashState, mockDuesPayment, startDuesPayment, verifyDuesPayment } from '../services/cash.service.js'
import { cancelWithdrawal, earningsSummary, heldBookings, lockedPaise, minWithdrawalPaise, requestWithdrawal } from '../services/wallet.service.js'

const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/
const UPI = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/
const PAGE = 15

export const withdrawalView = (w) => ({
  id: String(w._id), code: w.refId, amountPaise: w.amountPaise, status: w.status,
  requestedAt: w.requestedAt || w.createdAt, processedAt: w.processedAt || null, utr: w.utr || '', note: w.note || '',
  bank: { holderName: w.bank?.holderName || '', bankName: w.bank?.bankName || '', ifsc: w.bank?.ifsc || '', last4: w.bank?.last4 || '', upi: w.bank?.upi || '', upiQr: w.bank?.upiQr || '' },
})

// hasBank: a full bank account is saved. complete: the host can be paid somehow (bank, UPI ID or UPI QR).
const bankView = (o) => {
  const hasBank = Boolean(o.bank?.holderName && o.bank?.ifsc && o.bank?.last4)
  return {
    holderName: o.bank?.holderName || '', bankName: o.bank?.bankName || '', ifsc: o.bank?.ifsc || '', last4: o.bank?.last4 || '', upi: o.bank?.upi || '', upiQr: o.bank?.upiQr || '',
    hasBank, complete: hasBank || Boolean(o.bank?.upi || o.bank?.upiQr),
  }
}

// GET /hotel/wallet   balances, the bank account and the withdrawal waiting for the admin (if any)
export async function getWallet(req, res) {
  const [owner, open, min, locked, held, earned, cash] = await Promise.all([
    Owner.findById(req.owner._id).select('wallet bank').lean(),
    Withdrawal.findOne({ owner: req.owner._id, status: 'Requested' }).lean(),
    minWithdrawalPaise(),
    lockedPaise(req.owner._id),
    heldBookings(req.owner._id),
    earningsSummary(req.owner._id),
    cashState(req.owner._id),
  ])
  const w = owner.wallet || {}
  res.json({
    success: true,
    data: {
      availablePaise: w.availablePaise || 0, lockedPaise: locked, held, totalEarningsPaise: earned.totalPaise, todayEarningsPaise: earned.todayPaise, withdrawablePaise: Math.max(0, (w.availablePaise || 0) - locked), reservedPaise: w.reservedPaise || 0,
      totalEarnedPaise: w.totalEarnedPaise || 0, totalWithdrawnPaise: w.totalWithdrawnPaise || 0,
      // cash taken at check-in: collected is a record only, due is the commission owed to the platform
      cash,
      minWithdrawalPaise: min, bank: bankView(owner), openWithdrawal: open ? withdrawalView(open) : null,
    },
  })
}

// GET /hotel/wallet/transactions?page=
export async function transactions(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const filter = { owner: req.owner._id, ...(req.query.simple ? { type: { $nin: ['withdrawal_hold', 'withdrawal_release'] } } : {}) }
  // wallet movements and the cash book (cash commission due, dues paid) in one list, newest first
  const take = page * PAGE
  const [wallet, wTotal, cash, cTotal] = await Promise.all([
    WalletTransaction.find(filter).sort({ createdAt: -1, _id: -1 }).limit(take).lean(),
    WalletTransaction.countDocuments(filter),
    CashTransaction.find({ owner: req.owner._id }).sort({ createdAt: -1, _id: -1 }).limit(take).lean(),
    CashTransaction.countDocuments({ owner: req.owner._id }),
  ])
  const rows = [
    ...wallet.map((t) => ({
      id: String(t._id), type: t.type, description: t.description, at: t.createdAt, bookingCode: t.bookingCode || '',
      availableDeltaPaise: t.availableDeltaPaise, reservedDeltaPaise: t.reservedDeltaPaise, amountPaise: t.amountPaise, dueDeltaPaise: 0,
    })),
    ...cash.map((t) => ({
      id: String(t._id), type: t.type === 'cash_collected' ? 'cash_commission_due' : 'dues_paid', description: t.description, at: t.createdAt, bookingCode: t.bookingCode || '',
      availableDeltaPaise: 0, reservedDeltaPaise: 0, amountPaise: t.commissionPaise, dueDeltaPaise: t.dueDeltaPaise, cashPaise: t.cashPaise || 0,
    })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice((page - 1) * PAGE, page * PAGE)
  const total = wTotal + cTotal
  res.json({ success: true, data: { items: rows, total, page, pages: Math.max(1, Math.ceil(total / PAGE)) } })
}

// GET /hotel/wallet/withdrawals?page=
export async function withdrawals(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const filter = { owner: req.owner._id }
  const [items, total] = await Promise.all([
    Withdrawal.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
    Withdrawal.countDocuments(filter),
  ])
  res.json({ success: true, data: { items: items.map(withdrawalView), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) } })
}

// POST /hotel/wallet/withdrawals   { amount }   (rupees)
export async function createWithdrawal(req, res) {
  const rupees = Number(req.body?.amount)
  if (!Number.isFinite(rupees)) throw badRequest('Enter the amount to withdraw')
  const w = await requestWithdrawal(req.owner._id, Math.round(rupees * 100))
  audit({ actorType: 'owner', actorId: req.owner._id, action: 'wallet.withdrawal_requested', targetType: 'Withdrawal', targetId: w._id, meta: { amountPaise: w.amountPaise } })
  res.status(201).json({ success: true, message: 'Withdrawal requested. We will pay it to your bank account and let you know.', data: withdrawalView(w) })
}

// POST /hotel/wallet/withdrawals/:id/cancel
export async function cancel(req, res) {
  const w = await cancelWithdrawal(req.owner._id, req.params.id)
  res.json({ success: true, message: 'Withdrawal cancelled. The amount is back in your wallet.', data: withdrawalView(w) })
}

// PUT /hotel/wallet/bank   { holderName, accountNumber, ifsc, bankName?, upi?, upiQr? }
// The host is paid by bank transfer, by UPI, or both. Either a full bank account (holder, number, IFSC) or a UPI ID / QR
// image is enough. Leaving the account number empty keeps the one already saved, so a UPI change needs no retyping.
export async function saveBank(req, res) {
  if (await Withdrawal.exists({ owner: req.owner._id, status: 'Requested' })) {
    throw new HttpError(409, 'A withdrawal is waiting for payment. You can change your payout details once it is done.')
  }
  const b = req.body || {}
  const current = (await Owner.findById(req.owner._id).select('bank').lean()).bank || {}
  const holderName = String(b.holderName || '').trim()
  const accountNumber = String(b.accountNumber || '').replace(/\s/g, '')
  const ifsc = String(b.ifsc || '').trim().toUpperCase()
  const upi = String(b.upi || '').trim().slice(0, 60)
  const upiQr = String(b.upiQr || '').trim()

  const set = { 'bank.updatedAt': new Date(), 'bank.upi': upi, 'bank.upiQr': upiQr, 'bank.bankName': String(b.bankName || '').trim().slice(0, 60) }
  const wantsBank = Boolean(holderName || accountNumber || ifsc)
  if (wantsBank) {
    if (holderName.length < 2) throw badRequest('Enter the bank account holder name')
    if (!IFSC.test(ifsc)) throw badRequest('Enter a valid IFSC code (for example HDFC0001234)')
    if (accountNumber) {
      if (!/^\d{9,18}$/.test(accountNumber)) throw badRequest('Enter a valid bank account number (9 to 18 digits)')
      if (!isEncryptionConfigured()) throw new HttpError(503, 'Bank details cannot be saved right now. Please contact support.')
      set['bank.last4'] = accountNumber.slice(-4)
      set['bank.accountNumberEnc'] = encrypt(accountNumber)
    } else if (!current.last4) throw badRequest('Enter the bank account number')
    set['bank.holderName'] = holderName
    set['bank.ifsc'] = ifsc
  }
  if (upi && !UPI.test(upi)) throw badRequest('Enter a valid UPI ID (for example name@bank)')
  if (upiQr && !IMAGE_PATH_PATTERN.test(upiQr)) throw badRequest('The UPI QR code must be an uploaded image')
  const hasBank = wantsBank || Boolean(current.holderName && current.ifsc && current.last4)
  if (!hasBank && !upi && !upiQr) throw badRequest('Add a bank account, or a UPI ID or QR code')

  const owner = await Owner.findByIdAndUpdate(req.owner._id, { $set: set }, { new: true }).select('bank').lean()
  audit({ actorType: 'owner', actorId: req.owner._id, action: 'wallet.bank_changed', targetType: 'Owner', targetId: req.owner._id })
  res.json({ success: true, message: 'Payout details saved', data: bankView(owner) })
}

// POST /hotel/wallet/dues/pay   -> what the checkout needs to pay all commission dues in one payment
export async function payDues(req, res) {
  res.json({ success: true, data: await startDuesPayment(req.owner._id) })
}

// POST /hotel/wallet/dues/verify   { orderId, paymentId, signature }   (what Razorpay checkout returns)
export async function verifyDues(req, res) {
  const { orderId, paymentId, signature } = req.body || {}
  const done = await verifyDuesPayment({ ownerId: req.owner._id, orderId, paymentId, signature })
  if (done.pending) return res.status(202).json({ success: true, message: 'Your payment is still being processed. Your dues will update shortly.', data: null })
  res.json({ success: true, message: 'Dues paid. Thank you!', data: await cashState(req.owner._id) })
}

// POST /hotel/wallet/dues/mock   development only, when no Razorpay keys are set
export async function mockDues(req, res) {
  if (gateway().mode !== 'mock') throw new HttpError(404, 'Not found')
  await mockDuesPayment(req.owner._id)
  res.json({ success: true, message: 'Dues paid. Thank you!', data: await cashState(req.owner._id) })
}
