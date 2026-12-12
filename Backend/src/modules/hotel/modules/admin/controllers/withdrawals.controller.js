import mongoose from 'mongoose'
import Withdrawal, { WITHDRAWAL_STATUSES } from '../../../models/Withdrawal.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import User from '../../user/models/User.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { badRequest, notFound } from '../../../utils/httpError.js'
import { decrypt } from '../../../utils/encryption.js'
import { notifyOwner, notifyUser } from '../../../core/notifications/notify.service.js'
import { markWithdrawalPaid, rejectWithdrawal } from '../../hotel/services/wallet.service.js'
import { markUserWithdrawalPaid, rejectUserWithdrawal } from '../../user/services/userWallet.service.js'

// Withdrawals of hosts (from their wallet) and of guests (from the refund wallet). The admin pays both by hand.
const PAGE = 15
const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const money = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const isGuest = (w) => w.kind === 'user'

const view = (w, party) => ({
  id: String(w._id), code: w.refId, status: w.status, amountPaise: w.amountPaise, kind: isGuest(w) ? 'guest' : 'host',
  // `owner` keeps its name for the screen: it is the person who asked, host or guest
  owner: { id: String(isGuest(w) ? w.user : w.owner), name: w.ownerName || party?.name || '', phone: party?.phone || '', code: party?.refId || '' },
  bank: { holderName: w.bank?.holderName || '', bankName: w.bank?.bankName || '', ifsc: w.bank?.ifsc || '', last4: w.bank?.last4 || '', upi: w.bank?.upi || '', upiQr: w.bank?.upiQr || '' },
  requestedAt: w.requestedAt || w.createdAt, processedAt: w.processedAt || null, utr: w.utr || '', note: w.note || '',
})

// GET /admin/withdrawals?status=&search=&kind=host|guest&page=
export async function list(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const filter = {}
  const status = String(req.query.status || '')
  if (WITHDRAWAL_STATUSES.includes(status)) filter.status = status
  if (req.query.kind === 'guest') filter.kind = 'user'
  else if (req.query.kind === 'host') filter.kind = { $ne: 'user' }
  const search = String(req.query.search || '').trim()
  if (search) {
    const rx = new RegExp(escapeRx(search), 'i')
    filter.$or = [{ refId: rx }, { ownerName: rx }, { utr: rx }]
  }
  const [items, total, waiting] = await Promise.all([
    Withdrawal.find(filter).sort({ status: 1, createdAt: -1 }).skip((page - 1) * PAGE).limit(PAGE).lean(),
    Withdrawal.countDocuments(filter),
    Withdrawal.aggregate([{ $match: { status: 'Requested' } }, { $group: { _id: null, n: { $sum: 1 }, paise: { $sum: '$amountPaise' } } }]),
  ])
  const ids = (guest) => [...new Set(items.filter((w) => isGuest(w) === guest).map((w) => String(guest ? w.user : w.owner)))]
  const [owners, users] = await Promise.all([
    Owner.find({ _id: { $in: ids(false) } }).select('name phone refId').lean(),
    User.find({ _id: { $in: ids(true) } }).select('name phone refId').lean(),
  ])
  const ownerById = new Map(owners.map((o) => [String(o._id), o]))
  const userById = new Map(users.map((u) => [String(u._id), u]))
  res.json({
    success: true,
    data: {
      items: items.map((w) => view(w, isGuest(w) ? userById.get(String(w.user)) : ownerById.get(String(w.owner)))),
      total, page, pages: Math.max(1, Math.ceil(total / PAGE)),
      waiting: { count: waiting[0]?.n || 0, amountPaise: waiting[0]?.paise || 0 },
    },
  })
}

async function findOne(id) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Withdrawal not found')
  const w = await Withdrawal.findById(id).select('+bank.accountNumberEnc')
  if (!w) throw notFound('Withdrawal not found')
  return w
}

// GET /admin/withdrawals/:id/bank   the full account number, so the admin can make the transfer. Every look is logged.
export async function revealBank(req, res) {
  const w = await findOne(req.params.id)
  let accountNumber = ''
  try { accountNumber = w.bank.accountNumberEnc ? decrypt(w.bank.accountNumberEnc) : '' } catch { /* the key changed: show the last digits only */ }
  audit({ actorType: 'admin', actorId: req.auth.id, action: 'withdrawal.bank_viewed', targetType: 'Withdrawal', targetId: w._id })
  res.json({ success: true, data: { holderName: w.bank.holderName, bankName: w.bank.bankName, ifsc: w.bank.ifsc, upi: w.bank.upi, upiQr: w.bank.upiQr || '', accountNumber: accountNumber || (w.bank.last4 ? `•••• ${w.bank.last4}` : ''), fullNumberSaved: Boolean(accountNumber) } })
}

// POST /admin/withdrawals/:id/paid   { utr, note }   the transfer was made; the amount leaves the wallet for good
export async function markPaid(req, res) {
  const utr = String(req.body?.utr || '').trim()
  if (utr.length < 4 || utr.length > 40) throw badRequest('Enter the bank reference (UTR) number of the transfer')
  const note = String(req.body?.note || '').trim().slice(0, 300)
  const found = await findOne(req.params.id)
  const w = isGuest(found) ? await markUserWithdrawalPaid(found._id, req.auth.id, { utr, note }) : await markWithdrawalPaid(found._id, req.auth.id, { utr, note })
  audit({ actorType: 'admin', actorId: req.auth.id, action: 'withdrawal.paid', targetType: 'Withdrawal', targetId: w._id, meta: { amountPaise: w.amountPaise, utr } })
  if (isGuest(w)) notifyUser(w.user, { title: 'Withdrawal paid', message: `${money(w.amountPaise)} was sent to your account (ref ${utr}).`, link: '/wallet', event: 'booking_status_updated' })
  else notifyOwner(w.owner, { title: 'Withdrawal paid', message: `${money(w.amountPaise)} was sent to your bank account (ref ${utr}).`, link: '/hotel/wallet', category: 'payment' })
  res.json({ success: true, message: 'Marked as paid', data: view(w) })
}

// POST /admin/withdrawals/:id/reject   { reason }   the amount goes back to the person's wallet
export async function reject(req, res) {
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  if (reason.length < 3) throw badRequest('Write the reason, so they know what to fix')
  const found = await findOne(req.params.id)
  const w = isGuest(found) ? await rejectUserWithdrawal(found._id, req.auth.id, reason) : await rejectWithdrawal(found._id, req.auth.id, reason)
  audit({ actorType: 'admin', actorId: req.auth.id, action: 'withdrawal.rejected', targetType: 'Withdrawal', targetId: w._id, note: reason })
  if (isGuest(w)) notifyUser(w.user, { title: 'Withdrawal not processed', message: `Your withdrawal of ${money(w.amountPaise)} was not processed: ${reason}. The amount is back in your wallet.`, link: '/wallet', event: 'booking_status_updated' })
  else notifyOwner(w.owner, { title: 'Withdrawal not processed', message: `Your withdrawal of ${money(w.amountPaise)} was not processed: ${reason}. The amount is back in your wallet.`, link: '/hotel/wallet', category: 'payment' })
  res.json({ success: true, message: 'Rejected. The amount is back in the wallet.', data: view(w) })
}
