import Admin from '../models/Admin.model.js'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import Withdrawal from '../../../models/Withdrawal.model.js'
import SupportTicket from '../../../models/SupportTicket.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import { badRequest } from '../../../utils/httpError.js'

// The numbers on the admin sidebar: how many NEW things are waiting that this admin has not looked at yet.
// Opening a page clears its number (for that admin only); a new request raises it again. Each number is keyed by its sidebar
// link (Villa Approvals is the exception: it shows everything still waiting, until it is approved or rejected), and an admin only gets the ones they have permission for (a sub-admin without "Withdrawal Requests" never sees that count).
const newer = (field, seen) => (seen ? { [field]: { $gt: seen } } : {})
const COUNTS = [
  { path: '/admin/bookings/pending', key: 'bookings', perm: ['bookings'], count: (seen) => Booking.countDocuments({ status: { $in: ['Requested', 'Awaiting Payment'] }, ...newer('createdAt', seen) }) },
  { path: '/admin/hotels/approvals', key: 'approvals', pending: true, perm: ['villas.approvals'], count: async (seen) => (await Hotel.countDocuments({ listingStatus: 'Pending Approval', ...newer('submittedAt', seen) })) + (await Hotel.countDocuments({ 'verification.status': 'Pending', ...newer('verification.submittedAt', seen) })) }, // new villas and new Verified-badge requests
  { path: '/admin/owners', key: 'kyc', perm: ['villas.owners'], count: (seen) => Owner.countDocuments({ 'kyc.status': 'Submitted', ...newer('kyc.submittedAt', seen) }) },
  { path: '/admin/support-tickets', key: 'tickets', perm: ['support.tickets'], count: (seen) => SupportTicket.countDocuments({ status: 'Open', ...newer('createdAt', seen) }) },
  { path: '/admin/withdrawals', key: 'withdrawals', perm: ['transactions.withdrawals'], count: (seen) => Withdrawal.countDocuments({ status: 'Requested', ...newer('createdAt', seen) }) },
]

const allowed = (admin, c) => admin?.role === 'ADMIN' || (admin?.permissions || []).includes('*') || c.perm.some((p) => (admin?.permissions || []).includes(p))

// GET /admin/badges   -> { '/admin/withdrawals': 2, ... }
export async function badges(req, res) {
  const admin = await Admin.findById(req.auth.id).select('role permissions badgeSeen').lean()
  const mine = COUNTS.filter((c) => allowed(admin, c))
  const seenOf = (c) => (c.pending ? null : admin?.badgeSeen?.[c.key] || null)
  const values = await Promise.all(mine.map((c) => c.count(seenOf(c))))
  res.json({ success: true, data: Object.fromEntries(mine.map((c, i) => [c.path, values[i]])) })
}

// POST /admin/badges/seen   { path }   this admin has opened that page: its number starts again from zero
export async function markSeen(req, res) {
  const c = COUNTS.find((x) => x.path === String(req.body?.path || ''))
  if (!c) throw badRequest('Unknown page')
  await Admin.updateOne({ _id: req.auth.id }, { $set: { [`badgeSeen.${c.key}`]: new Date() } })
  res.json({ success: true })
}
