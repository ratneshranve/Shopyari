import mongoose from 'mongoose'
import Hotel from '../../../models/Hotel.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { notifyOwner } from '../../../core/notifications/notify.service.js'
import { proofsOf } from '../../hotel/services/verification.service.js'

// The "Verified" badge: a host sends a self-declaration video, an electricity bill and a property paper; the admin
// looks at all three and approves or rejects. Only a villa waiting for review can be approved or rejected.
const PAGE = 15
const STATUSES = ['Pending', 'Verified', 'Rejected']
const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const view = (h, owner) => ({
  id: String(h._id),
  code: h.refId,
  name: h.name,
  city: h.city || '',
  state: h.state || '',
  coverImage: h.coverImage || '',
  status: h.verification?.status || 'None',
  submittedAt: h.verification?.submittedAt || null,
  reviewedAt: h.verification?.reviewedAt || null,
  rejectionReason: h.verification?.rejectionReason || '',
  owner: owner ? { id: String(owner._id), name: owner.name, phone: owner.phone, code: owner.refId, kyc: owner.kyc?.status || '' } : null,
  proofs: {
    video: h.hostVideo || '',
    electricityBills: (h.electricityBills || []).map((x) => ({ name: x.name || 'Electricity bill', url: x.url })),
    propertyPapers: (h.propertyPapers || []).map((x) => ({ name: x.name || 'Property paper', url: x.url })),
  },
  complete: proofsOf(h).ready,
})

// GET /admin/verifications?status=Pending|Verified|Rejected&search=&page=
export async function list(req, res) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1)
  const status = STATUSES.includes(req.query.status) ? req.query.status : 'Pending'
  const filter = { 'verification.status': status }
  const search = String(req.query.search || '').trim()
  if (search) {
    const rx = new RegExp(escapeRx(search), 'i')
    filter.$or = [{ name: rx }, { refId: rx }, { city: rx }, { owner: rx }]
  }
  const sort = status === 'Pending' ? { 'verification.submittedAt': 1 } : { 'verification.reviewedAt': -1 }
  const [items, total, counts] = await Promise.all([
    Hotel.find(filter).sort(sort).skip((page - 1) * PAGE).limit(PAGE).lean(),
    Hotel.countDocuments(filter),
    Hotel.aggregate([{ $match: { 'verification.status': { $in: STATUSES } } }, { $group: { _id: '$verification.status', n: { $sum: 1 } } }]),
  ])
  const owners = await Owner.find({ _id: { $in: [...new Set(items.map((h) => String(h.ownerId)).filter(Boolean))] } }).select('name phone refId kyc.status').lean()
  const byId = new Map(owners.map((o) => [String(o._id), o]))
  res.json({
    success: true,
    data: {
      items: items.map((h) => view(h, byId.get(String(h.ownerId)))),
      total, page, pages: Math.max(1, Math.ceil(total / PAGE)), status,
      counts: Object.fromEntries(STATUSES.map((s) => [s, counts.find((c) => c._id === s)?.n || 0])),
    },
  })
}

// POST /admin/verifications/:id   { action: 'approve' | 'reject', reason? }
export async function review(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Villa not found')
  const villa = await Hotel.findById(req.params.id)
  if (!villa) throw notFound('Villa not found')
  const action = req.body?.action
  const reason = String(req.body?.reason || '').trim().slice(0, 300)
  if (!['approve', 'reject'].includes(action)) throw badRequest('Action must be approve or reject')
  if (villa.verification?.status !== 'Pending') throw new HttpError(409, 'This villa is not waiting for verification')
  if (action === 'approve' && !proofsOf(villa).ready) throw new HttpError(409, 'One of the three proofs is missing, so this cannot be approved')
  if (action === 'reject' && !reason) throw badRequest('Please write what the host should fix')

  villa.verification = {
    status: action === 'approve' ? 'Verified' : 'Rejected',
    submittedAt: villa.verification.submittedAt,
    reviewedAt: new Date(),
    reviewedBy: req.auth.id,
    rejectionReason: action === 'reject' ? reason : '',
  }
  await villa.save()
  audit({ actorType: 'admin', actorId: req.auth.id, action: `villa.verification_${action === 'approve' ? 'approved' : 'rejected'}`, targetType: 'Hotel', targetId: villa._id, note: reason })
  if (villa.ownerId) {
    notifyOwner(villa.ownerId, action === 'approve'
      ? { title: 'Your villa is verified', message: `${villa.name} now shows the Verified badge to guests.`, link: `/hotel/villas/${villa._id}`, category: 'listing' }
      : { title: 'Verification needs changes', message: `${villa.name} was not verified: ${reason}`, link: `/hotel/villas/${villa._id}`, category: 'listing' })
  }
  const owner = villa.ownerId ? await Owner.findById(villa.ownerId).select('name phone refId kyc.status').lean() : null
  res.json({ success: true, message: action === 'approve' ? 'Verified. The badge is live.' : 'Sent back to the host.', data: view(villa.toObject(), owner) })
}
