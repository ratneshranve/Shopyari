import mongoose from 'mongoose'
import Owner from '../../hotel/models/Owner.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { isValidPhone, normalizePhone } from '../../user/services/otp.service.js'
import { readCareTaker } from '../../hotel/controllers/auth.controller.js'

// An admin adding a villa for an owner: first the owner account (found by mobile number, or created here), then the
// owner's KYC and villa through the same controllers the owner panel uses, so the rules are the same for both.

const view = (o) => ({ id: String(o._id), refId: o.refId, name: o.name, phone: o.phone, status: o.status, kycStatus: o.kyc?.status || 'Not Submitted' })

const readPhone = (value) => {
  const phone = normalizePhone(value)
  if (!isValidPhone(phone)) throw badRequest('Please enter a valid 10-digit mobile number')
  return phone
}

// GET /admin/owners/lookup?phone=   the registered owner with this number, or null
export async function lookupOwner(req, res) {
  const owner = await Owner.findOne({ phone: readPhone(req.query.phone) })
  res.json({ success: true, data: owner?.phoneVerified ? view(owner) : null })
}

// POST /admin/owners   { name, phone, careTakerName, careTakerPhone, email?, businessName?, address? }
// No OTP: the number is marked verified, so the owner logs in to the owner panel with an OTP and nobody can sign up
// again with it.
export async function createOwner(req, res) {
  const b = req.body || {}
  const name = String(b.name || '').trim()
  if (name.length < 2 || name.length > 80) throw badRequest('Name must be between 2 and 80 characters')
  const phone = readPhone(b.phone)
  const email = String(b.email || '').trim().toLowerCase()
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Please enter a valid email address')
  const careTaker = readCareTaker({ name: b.careTakerName, phone: b.careTakerPhone })
  const a = b.address || {}
  const pincode = String(a.pincode ?? '').trim()
  if (pincode && !/^\d{4,10}$/.test(pincode)) throw badRequest('Pincode must be 4 to 10 digits')

  const exists = () => new HttpError(409, 'An owner with this number already exists')
  let owner = await Owner.findOne({ phone })
  if (owner?.phoneVerified) throw exists()
  owner ||= new Owner({ phone, name }) // or finish a sign-up the owner started and never verified
  owner.name = name
  owner.email = email
  owner.businessName = String(b.businessName || '').trim().slice(0, 100)
  owner.careTaker = careTaker
  owner.address = { line: String(a.line ?? '').trim().slice(0, 200), city: String(a.city ?? '').trim().slice(0, 60), state: String(a.state ?? '').trim().slice(0, 60), pincode }
  owner.phoneVerified = true
  try {
    await owner.save()
  } catch (err) {
    if (err?.code === 11000 && err.keyPattern?.phone) throw exists()
    throw err
  }
  audit({ actorType: 'admin', actorId: req.auth.id, action: 'owner.created_by_admin', targetType: 'Owner', targetId: owner._id })
  res.status(201).json({ success: true, message: 'Owner added', data: view(owner) })
}

// Puts the owner named in the URL where the owner panel's controllers expect the signed-in owner, and records which
// admin made each change.
export async function actForOwner(req, res, next) {
  const id = req.params.ownerId
  const owner = mongoose.isValidObjectId(id) ? await Owner.findById(id) : null
  if (!owner || !owner.phoneVerified) throw notFound('Owner not found')
  if (owner.status !== 'Active') throw new HttpError(409, `This owner is ${owner.status.toLowerCase()}. Make them active first.`)
  req.owner = owner
  if (req.method !== 'GET') {
    const action = `admin.for_owner ${req.method} ${req.path}`
    res.on('finish', () => {
      if (res.statusCode < 400) audit({ actorType: 'admin', actorId: req.auth.id, action, targetType: 'Owner', targetId: owner._id })
    })
  }
  next()
}
