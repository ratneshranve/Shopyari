import mongoose from 'mongoose'
import Hotel from '../../../models/Hotel.model.js'
import Booking, { LIVE_STATUSES } from '../../../models/Booking.model.js'
import Amenity from '../../../models/Amenity.model.js'
import Location from '../../../models/Location.model.js'
import PropertyType from '../../../models/PropertyType.model.js'
import GroupType from '../../../models/GroupType.model.js'
import AddOn from '../../../models/AddOn.model.js'
import Settings from '../../../models/Settings.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { notifyAdmins } from '../../../core/notifications/notify.service.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { cleanVilla, missingForSubmit } from '../validators/villa.validator.js'
import { approximateGeo } from '../../../utils/approxLocation.js'
import { startingPricePaise } from '../../user/services/pricing.service.js'
import { purgeVillaCalendar, recomputeVillaEvents } from '../../../core/calendarSync/sync.service.js'
import { proofsFingerprint, proofsOf, verificationView } from '../services/verification.service.js'

// Owner's own villas. Ownership always comes from the signed-in owner (req.owner), never from the request:
// every query below filters by ownerId, so another owner's villa simply "does not exist" for them.

export async function ownVilla(req, id = req.params.id) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Villa not found')
  const villa = await Hotel.findOne({ _id: id, ownerId: req.owner._id })
  if (!villa) throw notFound('Villa not found')
  return villa
}

export const villaView = (h) => ({
  id: String(h._id),
  refId: h.refId,
  name: h.name,
  description: h.description || '',
  propertyType: h.propertyType || 'Private Villa',
  address: h.address || '',
  locality: h.locality || '',
  city: h.city || '',
  state: h.state || '',
  country: h.country || 'India',
  pincode: h.pincode || '',
  mapUrl: h.mapUrl || '',
  videoUrl: h.videoUrl || '',
  hostVideo: h.hostVideo || '', // private: only the Zomzo Hotel team sees it
  verification: verificationView(h),
  highlights: (h.highlights || []).map((x) => ({ icon: x.icon, title: x.title || '', subtitle: x.subtitle || '' })),
  spaces: (h.spaces || []).map((x) => ({ name: x.name || '', details: x.details || '', image: x.image || '' })),
  propertyPapers: (h.propertyPapers || []).map((x) => ({ name: x.name || 'Property paper', url: x.url })),
  electricityBills: (h.electricityBills || []).map((x) => ({ name: x.name || 'Electricity bill', url: x.url })),
  geo: h.geo?.coordinates?.length ? { lat: h.geo.coordinates[1], lng: h.geo.coordinates[0] } : null,
  // what strangers see instead of the pin: a circle that contains it, so the owner can preview the public map
  approxGeo: approximateGeo(h._id, h.geo),
  landmarks: h.landmarks || [],
  checkInInstructions: h.checkInInstructions || '',
  parkingInfo: h.parkingInfo || '',
  coverImage: h.coverImage || '',
  gallery: (h.gallery || []).map((g) => ({ url: g.url, category: g.category })),
  bedrooms: h.bedrooms || 0,
  beds: h.beds || 0,
  bathrooms: h.bathrooms || 0,
  maxGuests: h.maxGuests || 0,
  amenities: (h.amenities || []).map(String),
  houseRules: h.houseRules || [],
  securityDepositNote: h.securityDepositNote || '',
  mealNote: h.mealNote || '',
  extras: (h.extras || []).map((x) => ({ key: x.key, name: x.name, description: x.description || '', pricePaise: x.pricePaise, per: x.per || 'booking', optional: x.optional !== false, childPricePaise: x.childPricePaise || 0, menu: x.menu || [], type: x.type || 'addon', diet: x.diet })),
  groupTypes: h.groupTypes || [],
  checkInTime: h.checkInTime || '12:00',
  checkOutTime: h.checkOutTime || '11:00',
  timezone: h.timezone || 'Asia/Kolkata',
  confirmationMode: h.confirmationMode || 'instant',
  allowSameDay: h.allowSameDay !== false,
  maxAdvanceDays: h.maxAdvanceDays || 365,
  pricing: {
    basePricePaise: h.pricing?.basePricePaise || 0,
    weekendPricePaise: h.pricing?.weekendPricePaise || 0,
    cleaningFeePaise: h.pricing?.cleaningFeePaise || 0,
    securityDepositPaise: h.pricing?.securityDepositPaise || 0,
  },
  bookingModes: {
    night: { enabled: Boolean(h.bookingModes?.night?.enabled), minNights: h.bookingModes?.night?.minNights || 1, maxNights: h.bookingModes?.night?.maxNights || 30 },
    weekly: { enabled: Boolean(h.bookingModes?.weekly?.enabled), minNights: h.bookingModes?.weekly?.minNights || 7, maxNights: h.bookingModes?.weekly?.maxNights || 365, pricePerNightPaise: h.bookingModes?.weekly?.pricePerNightPaise || 0 },
    monthly: { enabled: Boolean(h.bookingModes?.monthly?.enabled), minNights: h.bookingModes?.monthly?.minNights || 28, maxNights: h.bookingModes?.monthly?.maxNights || 365, pricePerNightPaise: h.bookingModes?.monthly?.pricePerNightPaise || 0 },
  },
  rating: h.rating || 0,
  listingStatus: h.listingStatus || 'Draft',
  rejectionReason: h.rejectionReason || '',
  submittedAt: h.submittedAt || null,
  approvedAt: h.approvedAt || null,
  isPublic: h.status === 'Active',
  createdAt: h.createdAt,
  updatedAt: h.updatedAt,
})

// Keeps the fields other parts of the app read (card price, room count, owner name) in step
function syncDerived(villa, owner) {
  villa.owner = owner.name
  villa.rooms = villa.bedrooms || 0
  const low = startingPricePaise(villa)
  villa.startingPrice = low ? Math.ceil(low / 100) : 0
}

export async function list(req, res) {
  const villas = await Hotel.find({ ownerId: req.owner._id }).sort({ createdAt: -1 })
  const open = await Booking.aggregate([
    { $match: { ownerId: req.owner._id } },
    { $group: { _id: '$hotel', pending: { $sum: { $cond: [{ $eq: ['$status', 'Requested'] }, 1, 0] } }, upcoming: { $sum: { $cond: [{ $and: [{ $in: ['$status', ['Confirmed']] }, { $gte: ['$checkIn', new Date()] }] }, 1, 0] } } } },
  ])
  const counts = new Map(open.map((o) => [String(o._id), o]))
  res.json({ success: true, data: villas.map((v) => ({ ...villaView(v), pendingRequests: counts.get(String(v._id))?.pending || 0, upcomingBookings: counts.get(String(v._id))?.upcoming || 0 })) })
}

export async function get(req, res) {
  res.json({ success: true, data: villaView(await ownVilla(req)) })
}

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The state must be one the admin added under Admin > Locations (and left Active). The owner writes the city
// inside it. Returns the state as the admin spelled it.
async function resolveState(state) {
  const loc = await Location.findOne({ state: new RegExp(`^${escapeRx(String(state).trim())}$`, 'i'), status: 'Active' }).lean()
  if (!loc) throw badRequest('Choose a state from the list. States are added by the Zomzo Hotel team.')
  return loc.state
}

// GET /hotel/locations   the states an owner can choose from
export async function locations(req, res) {
  const items = await Location.find({ status: 'Active' }).sort({ state: 1 }).lean()
  // each state once, even if the list still holds the old one-record-per-city entries
  res.json({ success: true, data: [...new Set(items.map((l) => l.state))].map((state) => ({ state })) })
}

// A villa's tag must be one the admin made and left Active (a villa keeps the tag it already has). Returns the tag as the admin spelled it.
async function resolvePropertyType(name, current) {
  const text = String(name).trim()
  if (current && text.toLowerCase() === String(current).toLowerCase()) return current
  const type = await PropertyType.findOne({ name: new RegExp(`^${escapeRx(text)}$`, 'i'), status: 'Active' }).lean()
  if (!type) throw badRequest('Choose a property type from the list. Types are added by the Zomzo Hotel team.')
  return type.name
}

// GET /hotel/property-types   the tags an owner can choose from
export async function propertyTypes(req, res) {
  await PropertyType.ensureDefaults()
  const items = await PropertyType.find({ status: 'Active' }).sort({ name: 1 }).lean()
  res.json({ success: true, data: items.map((t) => ({ name: t.name })) })
}

// Every group a villa welcomes must be one the admin made and left Active (a villa keeps a group it already had). Returns the admin's spelling.
async function resolveGroupTypes(names, current = []) {
  const active = await GroupType.find({ status: 'Active' }).lean()
  const kept = new Map(current.map((n) => [n.toLowerCase(), n]))
  const byName = new Map(active.map((g) => [g.name.toLowerCase(), g.name]))
  return names.map((n) => {
    const key = n.toLowerCase()
    const found = byName.get(key) || kept.get(key)
    if (!found) throw badRequest(`"${n}" is not a group type. Choose from the list.`)
    return found
  })
}

// GET /hotel/group-types   the groups an owner can say they welcome
export async function groupTypes(req, res) {
  await GroupType.ensureDefaults()
  const items = await GroupType.find({ status: 'Active' }).sort({ name: 1 }).lean()
  res.json({ success: true, data: items.map((g) => ({ name: g.name })) })
}

// Every add-on a villa offers must be one the admin made and left Active (a villa keeps one it already offers).
// The name comes from the admin's list, so the host cannot invent one; the price and how it is charged are the host's.
// Meal packages are the host's own.
async function resolveExtras(list, current = []) {
  const all = await AddOn.find().select('refId name description status').lean()
  const byKey = new Map(all.map((a) => [a.refId, a]))
  const kept = new Set(current.map((x) => x.key))
  return list.map((x) => {
    if (x.type === 'meal') {
      if (byKey.has(x.key)) throw badRequest('This meal package could not be saved. Please create it again.')
      return x
    }
    const addOn = byKey.get(x.key)
    if (!addOn || (addOn.status !== 'Active' && !kept.has(x.key))) throw badRequest('Choose the add-ons from the list. Add-ons are added by the Zomzo Hotel team.')
    if (!x.pricePaise) throw badRequest(`Set a price for ${addOn.name}`)
    return { ...x, name: addOn.name, description: x.description || addOn.description || '', childPricePaise: 0, menu: [] }
  })
}

// GET /hotel/add-ons   the add-ons an owner can offer on a villa
export async function addOns(req, res) {
  await AddOn.ensureDefaults()
  const items = await AddOn.find({ status: 'Active' }).sort({ name: 1 }).lean()
  res.json({ success: true, data: items.map((a) => ({ key: a.refId, name: a.name, description: a.description || '', per: a.per || 'booking' })) })
}

// GET /hotel/cities?state=   cities already used by villas in a state, so owners spell them the same way
export async function cities(req, res) {
  const state = String(req.query.state || '').trim()
  const rows = state ? await Hotel.distinct('city', { state }) : []
  res.json({ success: true, data: rows.filter(Boolean).sort() })
}

// POST /hotel/villas   (starts as a Draft; name, state and city are enough to begin)
export async function create(req, res) {
  const set = cleanVilla(req.body)
  if (set.state) set.state = await resolveState(set.state)
  if (set.propertyType) set.propertyType = await resolvePropertyType(set.propertyType)
  if (set.groupTypes) set.groupTypes = await resolveGroupTypes(set.groupTypes)
  if (set.extras) set.extras = await resolveExtras(set.extras)
  if (!set.name) throw badRequest('Villa name is required')
  if (!set.state) throw badRequest('State is required')
  if (!set.city) throw badRequest('City is required')
  const villa = new Hotel({ ...set, ownerId: req.owner._id, owner: req.owner.name, listingStatus: 'Draft' })
  syncDerived(villa, req.owner)
  await villa.save()
  audit({ actorType: 'owner', actorId: req.owner._id, action: 'villa.created', targetType: 'Hotel', targetId: villa._id })
  res.status(201).json({ success: true, message: 'Villa created as a draft', data: villaView(villa) })
}

// PATCH /hotel/villas/:id
export async function update(req, res) {
  const villa = await ownVilla(req)
  if (villa.listingStatus === 'Suspended') throw new HttpError(403, 'This villa is suspended. Please contact support.')
  const set = cleanVilla(req.body)
  // A state is checked when it is new or changed; a villa that already had a state keeps it even if the admin later hides it
  if (set.state && set.state !== villa.state) set.state = await resolveState(set.state)
  else delete set.state
  if (set.propertyType) set.propertyType = await resolvePropertyType(set.propertyType, villa.propertyType)
  if (set.groupTypes) set.groupTypes = await resolveGroupTypes(set.groupTypes, villa.groupTypes || [])
  if (set.extras) set.extras = await resolveExtras(set.extras, villa.extras || [])
  if (!Object.keys(set).length) throw badRequest('Nothing to update')

  const proofsBefore = proofsFingerprint(villa)
  for (const [key, value] of Object.entries(set)) {
    if (key === 'pricing') {
      for (const [k, v] of Object.entries(value)) villa.set(`pricing.${k}`, v)
    } else if (key === 'bookingModes') {
      for (const [mode, cfg] of Object.entries(value)) for (const [k, v] of Object.entries(cfg)) villa.set(`bookingModes.${mode}.${k}`, v)
    } else villa.set(key, value)
  }
  // Changing the video, the bill or the paper: a request that is waiting is pulled back, and the badge is taken away,
  // until the new proofs are checked (the host can ask again)
  const wasVerified = villa.verification?.status === 'Verified'
  if (['Pending', 'Verified'].includes(villa.verification?.status) && proofsFingerprint(villa) !== proofsBefore) {
    villa.verification = { status: 'None', rejectionReason: '' }
    if (wasVerified) audit({ actorType: 'owner', actorId: req.owner._id, action: 'villa.verification_lost', targetType: 'Hotel', targetId: villa._id, note: 'A proof was changed' })
  }
  syncDerived(villa, req.owner)
  const timesChanged = villa.isModified('timezone') || villa.isModified('checkInTime') || villa.isModified('checkOutTime')
  await villa.save()
  // Imported all-day events are placed on the calendar using these; move them with the villa's times
  if (timesChanged) await recomputeVillaEvents(villa._id).catch((err) => console.error('Calendar recompute failed:', err.message))
  res.json({ success: true, message: 'Villa saved', data: villaView(villa) })
}

// POST /hotel/villas/:id/submit   Draft or Rejected -> Pending Approval
export async function submit(req, res) {
  const villa = await ownVilla(req)
  if (!['Draft', 'Rejected'].includes(villa.listingStatus)) throw new HttpError(409, `A villa that is ${villa.listingStatus.toLowerCase()} cannot be submitted`)
  if (req.owner.kyc.status !== 'Verified') throw new HttpError(403, 'Complete your KYC and wait for verification before submitting a villa')
  const missing = missingForSubmit(villa)
  if (!req.owner.careTaker?.phone) missing.push('a caretaker name and number (add them in your profile)')
  if (missing.length) throw badRequest(`Please add: ${missing.join(', ')}`)
  villa.listingStatus = 'Pending Approval'
  villa.rejectionReason = ''
  villa.submittedAt = new Date()
  await villa.save()
  audit({ actorType: 'owner', actorId: req.owner._id, action: 'villa.submitted', targetType: 'Hotel', targetId: villa._id })
  notifyAdmins({ title: 'New villa to review', message: `${villa.name}${villa.city ? ` in ${villa.city}` : ''} was sent for approval.`, link: '/admin/hotels/approvals', category: 'listing', eventKey: `villa_submitted:${villa._id}:${villa.submittedAt.getTime()}` })
  res.json({ success: true, message: 'Sent for approval. We will review it shortly.', data: villaView(villa) })
}

// POST /hotel/villas/:id/verification   asks the Zomzo Hotel team for the "Verified" badge (needs the video, a bill and a paper)
export async function submitVerification(req, res) {
  const villa = await ownVilla(req)
  if (villa.listingStatus === 'Suspended') throw new HttpError(403, 'This villa is suspended. Please contact support.')
  const status = villa.verification?.status || 'None'
  if (status === 'Pending') throw new HttpError(409, 'Your verification is already with the Zomzo Hotel team')
  if (status === 'Verified') throw new HttpError(409, 'This villa is already verified')
  const proofs = proofsOf(villa)
  if (!proofs.ready) throw badRequest(`Please add ${proofs.missing.join(', ')} first`)
  villa.verification = { status: 'Pending', submittedAt: new Date(), rejectionReason: '' }
  await villa.save()
  audit({ actorType: 'owner', actorId: req.owner._id, action: 'villa.verification_submitted', targetType: 'Hotel', targetId: villa._id })
  notifyAdmins({ title: 'Verification to review', message: `${villa.name} asked for the Verified badge. Check the video, the bill and the property paper.`, link: '/admin/hotels/approvals', category: 'listing', eventKey: `verification_submitted:${villa._id}:${villa.verification.submittedAt.getTime()}` })
  res.json({ success: true, message: 'Sent for verification. We will check it shortly.', data: villaView(villa) })
}


// POST /hotel/villas/:id/active   { active: true | false }   switches a live listing off and on
export async function setActive(req, res) {
  const villa = await ownVilla(req)
  const active = req.body?.active
  if (typeof active !== 'boolean') throw badRequest('active must be true or false')
  if (active) {
    if (villa.listingStatus !== 'Inactive' || !villa.approvedAt) throw new HttpError(409, 'Only a villa you switched off can be switched back on')
    villa.listingStatus = 'Approved'
  } else {
    if (villa.listingStatus !== 'Approved') throw new HttpError(409, 'Only a live villa can be switched off')
    villa.listingStatus = 'Inactive'
  }
  await villa.save()
  const upcoming = active ? 0 : await Booking.countDocuments({ hotel: villa._id, status: { $in: LIVE_STATUSES }, checkOut: { $gte: new Date() } })
  audit({ actorType: 'owner', actorId: req.owner._id, action: active ? 'villa.activated' : 'villa.deactivated', targetType: 'Hotel', targetId: villa._id })
  res.json({
    success: true,
    message: active ? 'Villa is live again' : upcoming ? `Villa is hidden from search. ${upcoming} existing booking(s) stay valid.` : 'Villa is hidden from search',
    data: villaView(villa),
  })
}

// DELETE /hotel/villas/:id   only a draft that never had a booking
export async function remove(req, res) {
  const villa = await ownVilla(req)
  if (villa.listingStatus !== 'Draft') throw new HttpError(409, 'Only drafts can be deleted. Switch a live villa off instead.')
  if (await Booking.exists({ hotel: villa._id })) throw new HttpError(409, 'This villa has bookings and cannot be deleted')
  await villa.deleteOne()
  await purgeVillaCalendar(villa._id).catch((err) => console.error('Calendar cleanup failed:', err.message))
  res.json({ success: true })
}

// GET /hotel/amenities   the list to pick from
export async function amenities(req, res) {
  const items = await Amenity.find({ status: 'Active' }).sort({ category: 1, name: 1 }).lean()
  res.json({ success: true, data: items.map((a) => ({ id: String(a._id), name: a.name, category: a.category })) })
}
