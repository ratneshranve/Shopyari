import UserWalletTransaction from '../../../models/UserWalletTransaction.model.js'
import Withdrawal from '../../../models/Withdrawal.model.js'
import Settings from '../../../models/Settings.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { HttpError, badRequest } from '../../../utils/httpError.js'
import { encrypt, isEncryptionConfigured } from '../../../utils/encryption.js'
import { cancelUserWithdrawal, requestUserWithdrawal, walletOf } from '../services/userWallet.service.js'

// The signed-in guest's own wallet. The guest always comes from the login token, never from the request.
const PAGE = 15

const withdrawalView = (w) => ({
  id: String(w._id), code: w.refId, amountPaise: w.amountPaise, status: w.status,
  requestedAt: w.requestedAt || w.createdAt, processedAt: w.processedAt || null, utr: w.utr || '', note: w.note || '',
  bank: { holderName: w.bank?.holderName || '', bankName: w.bank?.bankName || '', ifsc: w.bank?.ifsc || '', last4: w.bank?.last4 || '', upi: w.bank?.upi || '' },
})

// GET /user/wallet   the balance, and the withdrawal waiting for the admin (if any)
export async function getWallet(req, res) {
  const [w, open, settings] = await Promise.all([
    walletOf(req.auth.id),
    Withdrawal.findOne({ user: req.auth.id, kind: 'user', status: 'Requested' }).lean(),
    Settings.get(),
  ])
  res.json({
    success: true,
    data: {
      availablePaise: w.availablePaise || 0, reservedPaise: w.reservedPaise || 0,
      totalCreditedPaise: w.totalCreditedPaise || 0, totalWithdrawnPaise: w.totalWithdrawnPaise || 0,
      minWithdrawalPaise: Math.round((settings.minWithdrawal || 500) * 100),
      openWithdrawal: open ? withdrawalView(open) : null,
    },
  })
}

// GET /user/wallet/transactions?page=
export async function transactions(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const filter = { user: req.auth.id }
  const [items, total] = await Promise.all([
    UserWalletTransaction.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
    UserWalletTransaction.countDocuments(filter),
  ])
  res.json({
    success: true,
    data: {
      items: items.map((t) => ({ id: String(t._id), type: t.type, description: t.description, at: t.createdAt, bookingCode: t.bookingCode || '', amountPaise: t.amountPaise, availableDeltaPaise: t.availableDeltaPaise, reservedDeltaPaise: t.reservedDeltaPaise })),
      total, page, pages: Math.max(1, Math.ceil(total / PAGE)),
    },
  })
}

// GET /user/wallet/withdrawals?page=
export async function withdrawals(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const filter = { user: req.auth.id, kind: 'user' }
  const [items, total] = await Promise.all([
    Withdrawal.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
    Withdrawal.countDocuments(filter),
  ])
  res.json({ success: true, data: { items: items.map(withdrawalView), total, page, pages: Math.max(1, Math.ceil(total / PAGE)) } })
}

// POST /user/wallet/withdrawals   { amount (rupees), holderName, accountNumber, ifsc, bankName?, upi? }
export async function createWithdrawal(req, res) {
  const b = req.body || {}
  const rupees = Number(b.amount)
  if (!Number.isFinite(rupees)) throw badRequest('Enter the amount to withdraw')
  if (String(b.accountNumber || '').trim() && !isEncryptionConfigured()) throw new HttpError(503, 'Bank details cannot be saved right now. Please use a UPI ID or contact support.')
  const w = await requestUserWithdrawal(req.auth.id, Math.round(rupees * 100), b, encrypt)
  audit({ actorType: 'user', actorId: req.auth.id, action: 'wallet.withdrawal_requested', targetType: 'Withdrawal', targetId: w._id, meta: { amountPaise: w.amountPaise } })
  res.status(201).json({ success: true, message: 'Withdrawal requested. We will pay it to your account and let you know.', data: withdrawalView(w) })
}

// POST /user/wallet/withdrawals/:id/cancel
export async function cancelWithdrawal(req, res) {
  const w = await cancelUserWithdrawal(req.auth.id, req.params.id)
  res.json({ success: true, message: 'Withdrawal cancelled. The amount is back in your wallet.', data: withdrawalView(w) })
}
