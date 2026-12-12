import { disconnectAccount } from '../../../core/realtime/socket.js'
import { bookingPaymentLabel } from '../../../utils/paymentLabel.js'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import Amenity from '../../../models/Amenity.model.js'
import Location from '../../../models/Location.model.js'
import PropertyType from '../../../models/PropertyType.model.js'
import GroupType from '../../../models/GroupType.model.js'
import AddOn from '../../../models/AddOn.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import AddOnRequest from '../../../models/AddOnRequest.model.js'
import { formatInr } from '../../../utils/money.js'
import Review from '../../../models/Review.model.js'
import Coupon from '../../../models/Coupon.model.js'
import Banner from '../../../models/Banner.model.js'
import Payment from '../../../models/Payment.model.js'
import SupportTicket from '../../../models/SupportTicket.model.js'
import ChatViolation from '../../../models/ChatViolation.model.js'
import User from '../../user/models/User.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import Admin from '../models/Admin.model.js'
import { badRequest, HttpError } from '../../../utils/httpError.js'
import { recalcHotelRating } from '../../../utils/hotelRating.js'
import { activeStates, forgetActiveStates } from '../../../utils/activeStates.js'

const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
const strip = (d) => {
  const { __v, ...rest } = d.toObject()
  return rest
}

// Resolves the hotel a record belongs to and copies its name onto the record.
async function attachHotel(data) {
  const hotel = await Hotel.findById(data.hotel)
  if (!hotel) throw badRequest('Villa not found')
  data.hotelName = hotel.name
}

// A hotel's state must be one the admin added under Locations (and left Active)
async function assertKnownState(state) {
  if (!state || !(await activeStates()).includes(state)) throw badRequest('Choose a state from the list. States are added under Locations.')
}

// A state is added once, however it is typed ("assam", "Assam ", "ASSAM")
async function assertNewState(data) {
  const state = String(data.state || '').trim().replace(/\s+/g, ' ')
  if (!state) return // the model says the state is required
  const same = new RegExp(`^\\s*${state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}\\s*$`, 'i')
  if (await Location.exists({ state: same })) throw new HttpError(409, 'State already exists')
  data.state = state
}

// A tag name is one word or phrase, and no two tags may read the same
async function assertNewTypeName(name, exceptId) {
  const text = String(name || '').trim()
  if (text.length < 2 || text.length > 40) throw badRequest('Write a tag name of 2 to 40 characters')
  const clash = await PropertyType.findOne({ name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).lean()
  if (clash) throw badRequest(`There is already a tag called "${clash.name}"`)
}

async function assertNewGroupName(name, exceptId) {
  const text = String(name || '').trim()
  if (text.length < 2 || text.length > 40) throw badRequest('Write a group name of 2 to 40 characters')
  const clash = await GroupType.findOne({ name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).lean()
  if (clash) throw badRequest(`There is already a group called "${clash.name}"`)
}

async function assertNewAddOnName(name, exceptId) {
  const text = String(name || '').trim()
  if (text.length < 2 || text.length > 60) throw badRequest('Write an add-on name of 2 to 60 characters')
  const clash = await AddOn.findOne({ name: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).lean()
  if (clash) throw badRequest(`There is already an add-on called "${clash.name}"`)
}

const shortDate = (d) => new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' })
const addOnStatus = { Requested: 'waiting for host', Accepted: 'cash pending', Rejected: 'declined', Cancelled: 'cancelled' }
const addOnText = (r) => `${r.name}${r.dates?.length ? ` (${r.dates.map(shortDate).join(', ')})` : ''} ${formatInr(r.totalPaise)}: ${r.status === 'Collected' ? `cash collected ${shortDate(r.collectedAt)}` : addOnStatus[r.status]}`

// { city -> count } for a list of docs, using one aggregate instead of a query per row
async function countBy(model, field, values) {
  const rows = await model.aggregate([{ $match: { [field]: { $in: values } } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]))
}

// URL segment -> router config. Mounted under /api/admin/<segment>.
export const resources = {
  bookings: {
    model: Booking,
    searchFields: ['refId', 'guestName', 'hotelName', 'city'],
    actions: ['list', 'get', 'update', 'delete'],
    updateFields: ['status'],
    toRow: (d) => ({
      _id: d._id, refId: d.refId, guestName: d.guestName, hotelName: d.hotelName, city: d.city,
      checkIn: ymd(d.checkIn), checkOut: ymd(d.checkOut), guests: d.guests, amount: d.amount,
      commission: d.commission, status: d.status, createdAt: d.createdAt,
      mode: d.mode, paymentStatus: d.paymentStatus, payment: bookingPaymentLabel(d),
    }),
    // the toRow fields, plus the add-ons and meals paid at the villa (a record only, no commission)
    decorate: async (docs) => {
      const rows = await AddOnRequest.find({ booking: { $in: docs.map((d) => d._id) } }).sort({ createdAt: 1 }).lean()
      return docs.map((d) => ({ ...resources.bookings.toRow(d), cashAddOns: rows.filter((r) => String(r.booking) === String(d._id)).map(addOnText).join('; ') }))
    },
  },

  hotels: {
    model: Hotel,
    searchFields: ['refId', 'name', 'owner', 'city'],
    actions: ['list', 'get', 'update', 'delete'],
    updateFields: ['status', 'name', 'owner', 'coverImage', 'videoUrl', 'email', 'phone', 'description', 'address', 'city', 'state', 'pincode', 'rooms', 'startingPrice', 'checkInTime', 'checkOutTime'],
    beforeUpdate: async (doc, data, req) => {
      if (data.state && data.state !== doc.state) await assertKnownState(data.state)
      if (!data.status || data.status === doc.status) return
      // A villa made live here counts as approved, so its host can later switch it off and on again
      if (data.status === 'Active' && !doc.approvedAt) {
        doc.approvedAt = new Date()
        doc.approvedBy = req.auth.id
      }
      audit({ actorType: 'admin', actorId: req.auth.id, action: 'villa.status_changed', targetType: 'Hotel', targetId: doc._id, meta: { from: doc.status, to: data.status } })
    },
    optionLabel: (d) => `${d.name} (${d.city})`,
    toRow: strip,
  },

  amenities: {
    model: Amenity,
    searchFields: ['refId', 'name', 'category'],
    createFields: ['name', 'category'],
    updateFields: ['name', 'category', 'status'],
    optionLabel: (d) => d.name,
    toRow: strip,
  },

  locations: {
    model: Location,
    searchFields: ['refId', 'state'],
    createFields: ['state', 'image'],
    // The state name stays fixed: villas point to their state by name
    updateFields: ['image', 'status'],
    beforeCreate: assertNewState,
    afterChange: () => forgetActiveStates(),
    beforeDelete: async (doc) => {
      const n = await Hotel.countDocuments({ state: doc.state })
      if (n) throw badRequest(`${n} villa${n > 1 ? 's are' : ' is'} in ${doc.state}. Set it to Inactive instead of deleting it.`)
    },
    optionLabel: (d) => d.state,
    optionValue: (d) => d.state,
    decorate: async (docs) => {
      const counts = await countBy(Hotel, 'state', docs.map((d) => d.state))
      return docs.map((d) => ({ ...strip(d), hotels: counts[d.state] || 0 }))
    },
  },

  'property-types': {
    model: PropertyType,
    searchFields: ['refId', 'name'],
    createFields: ['name'],
    updateFields: ['name', 'status'],
    beforeCreate: async (data) => { await assertNewTypeName(data.name) },
    // A renamed tag follows its villas, so none of them is left pointing at a name that no longer exists
    beforeUpdate: async (doc, data) => {
      if (data.name === undefined || data.name.trim() === doc.name) return
      data.name = data.name.trim()
      await assertNewTypeName(data.name, doc._id)
      await Hotel.updateMany({ propertyType: doc.name }, { propertyType: data.name })
    },
    beforeDelete: async (doc) => {
      const n = await Hotel.countDocuments({ propertyType: doc.name })
      if (n) throw badRequest(`${n} villa${n > 1 ? 's use' : ' uses'} the tag "${doc.name}". Set it to Inactive instead of deleting it.`)
    },
    optionLabel: (d) => d.name,
    optionValue: (d) => d.name,
    decorate: async (docs) => {
      const counts = await countBy(Hotel, 'propertyType', docs.map((d) => d.name))
      return docs.map((d) => ({ ...strip(d), villas: counts[d.name] || 0 }))
    },
  },

  // Groups a villa can welcome (Family, Friends group, Couples...). Villas and bookings point to a group by name.
  'group-types': {
    model: GroupType,
    searchFields: ['refId', 'name'],
    createFields: ['name'],
    updateFields: ['name', 'status'],
    beforeCreate: async (data) => { await assertNewGroupName(data.name) },
    // A renamed group follows its villas and bookings, so none is left pointing at a name that no longer exists
    beforeUpdate: async (doc, data) => {
      if (data.name === undefined || data.name.trim() === doc.name) return
      data.name = data.name.trim()
      await assertNewGroupName(data.name, doc._id)
      await Hotel.updateMany({ groupTypes: doc.name }, { $set: { 'groupTypes.$[e]': data.name } }, { arrayFilters: [{ e: doc.name }] })
      await Booking.updateMany({ groupType: doc.name }, { groupType: data.name })
    },
    beforeDelete: async (doc) => {
      const n = await Hotel.countDocuments({ groupTypes: doc.name })
      if (n) throw badRequest(`${n} villa${n > 1 ? 's use' : ' uses'} the group "${doc.name}". Set it to Inactive instead of deleting it.`)
    },
    optionLabel: (d) => d.name,
    optionValue: (d) => d.name,
    decorate: async (docs) => {
      const rows = await Hotel.aggregate([{ $unwind: '$groupTypes' }, { $match: { groupTypes: { $in: docs.map((d) => d.name) } } }, { $group: { _id: '$groupTypes', n: { $sum: 1 } } }])
      const counts = Object.fromEntries(rows.map((r) => [r._id, r.n]))
      return docs.map((d) => ({ ...strip(d), villas: counts[d.name] || 0 }))
    },
  },

  // Paid add-ons a villa can offer (Bonfire, Kitchen use, Cook...). Hosts pick from this list and set their own price.
  'add-ons': {
    model: AddOn,
    searchFields: ['refId', 'name'],
    createFields: ['name', 'description', 'gstRate'],
    updateFields: ['name', 'description', 'gstRate', 'status'],
    beforeCreate: async (data) => { await assertNewAddOnName(data.name) },
    // A renamed add-on follows the villas that offer it
    beforeUpdate: async (doc, data) => {
      if (data.name === undefined || data.name.trim() === doc.name) return
      data.name = data.name.trim()
      await assertNewAddOnName(data.name, doc._id)
      await Hotel.updateMany({ 'extras.key': doc.refId }, { $set: { 'extras.$[e].name': data.name } }, { arrayFilters: [{ 'e.key': doc.refId }] })
    },
    beforeDelete: async (doc) => {
      const n = await Hotel.countDocuments({ 'extras.key': doc.refId })
      if (n) throw badRequest(`${n} villa${n > 1 ? 's offer' : ' offers'} "${doc.name}". Set it to Inactive instead of deleting it.`)
    },
    optionLabel: (d) => d.name,
    optionValue: (d) => d.refId,
    decorate: async (docs) => {
      const rows = await Hotel.aggregate([{ $unwind: '$extras' }, { $match: { 'extras.key': { $in: docs.map((d) => d.refId) } } }, { $group: { _id: '$extras.key', n: { $sum: 1 } } }])
      const counts = Object.fromEntries(rows.map((r) => [r._id, r.n]))
      return docs.map((d) => ({ ...strip(d), villas: counts[d.refId] || 0 }))
    },
  },

  customers: {
    model: User,
    searchFields: ['refId', 'name', 'email', 'phone'],
    actions: ['list', 'get', 'update', 'delete'],
    updateFields: ['status'],
    decorate: async (docs) => {
      const counts = await countBy(Booking, 'user', docs.map((d) => d._id))
      return docs.map((d) => ({ ...strip(d), bookings: counts[String(d._id)] || 0 }))
    },
  },

  reviews: {
    model: Review,
    searchFields: ['refId', 'guestName', 'hotelName', 'comment'],
    actions: ['list', 'get', 'create', 'update', 'delete'],
    // Reviews written by guests arrive through the app; an admin can also add one by hand
    createFields: ['hotel', 'guestName', 'rating', 'comment', 'status'],
    updateFields: ['status'],
    beforeCreate: async (data) => {
      await attachHotel(data)
      if (!data.status) data.status = 'Published'
    },
    afterChange: (doc) => recalcHotelRating(doc.hotel),
    toRow: strip,
  },

  coupons: {
    model: Coupon,
    searchFields: ['refId', 'couponCode'],
    createFields: ['couponCode', 'discountType', 'discountValue', 'validTill'],
    updateFields: ['discountType', 'discountValue', 'validTill', 'status'],
    optionLabel: (d) => `${d.couponCode} (${d.discountType === 'percent' ? d.discountValue + '%' : '₹' + d.discountValue} off, ${d.status})`,
    toRow: (d) => ({
      ...strip(d),
      discount: d.discountType === 'percent' ? `${d.discountValue}%` : `₹${d.discountValue}`,
      validTill: ymd(d.validTill),
    }),
  },

  banners: {
    model: Banner,
    searchFields: ['refId', 'title', 'position'],
    createFields: ['title', 'position', 'imageUrl', 'validTill'],
    updateFields: ['title', 'position', 'imageUrl', 'validTill', 'status'],
    optionLabel: (d) => `${d.title} (${d.position}, ${d.status})`,
    toRow: (d) => ({ ...strip(d), validTill: ymd(d.validTill) }),
  },


  payments: {
    model: Payment,
    searchFields: ['refId', 'bookingCode', 'guestName', 'method'],
    // Read only: a payment changes only through the payment gateway
    actions: ['list', 'get'],
    // The booking behind each payment adds the full picture: its total, what came in online, what the host took in cash, and what is still due
    decorate: async (docs) => {
      const ids = [...new Set(docs.map((d) => d.booking).filter(Boolean).map(String))]
      const bookings = ids.length ? await Booking.find({ _id: { $in: ids } }).select('pricing settled balance paymentPlan paymentStatus').lean() : []
      const byId = new Map(bookings.map((b) => [String(b._id), b]))
      const rs = (p) => Math.round(Number(p || 0)) / 100
      return docs.map((d) => {
        const b = d.booking ? byId.get(String(d.booking)) : null
        const total = b?.pricing?.totalPaise ?? 0
        const online = b?.settled?.paidOnlinePaise ?? (b && b.paymentStatus === 'Paid' && b.balance?.method !== 'cash' ? total : 0)
        const cash = b?.settled?.cashCollectedPaise ?? 0
        return {
          ...strip(d),
          kindLabel: { full: 'Full payment', advance: 'Advance', balance: 'Balance', dues: 'Host commission dues' }[d.kind] || d.kind,
          bookingTotal: b ? rs(total) : undefined,
          paidOnline: b ? rs(online) : undefined,
          cashCollected: b ? rs(cash) : undefined,
          balanceDue: b ? rs(Math.max(0, total - online - cash)) : undefined,
          walletUsed: rs(d.walletPaise),
          refunded: rs(d.refundedPaise),
          hostShare: rs(d.ownerSharePaise),
          platformShare: rs(d.platformSharePaise),
          provider: d.provider,
          gatewayPaymentId: d.gatewayPaymentId || '',
          paidAt: d.paidAt,
        }
      })
    },
  },

  'support-tickets': {
    model: SupportTicket,
    searchFields: ['refId', 'subject', 'raisedBy', 'description'],
    actions: ['list', 'get', 'update', 'delete'],
    updateFields: ['status', 'priority'],
    // ?role=user (guests) or ?role=partner (villa owners)
    queryFilters: { role: (v) => ({ raisedByType: v.toLowerCase() === 'partner' ? 'Hotel' : 'User' }) },
    // Each ticket shows who raised it: guest or partner, with their phone and e-mail
    decorate: async (docs) => {
      const [users, owners] = await Promise.all([
        User.find({ _id: { $in: docs.map((d) => d.user).filter(Boolean) } }).select('name phone email').lean(),
        Owner.find({ _id: { $in: docs.map((d) => d.owner).filter(Boolean) } }).select('name phone email').lean(),
      ])
      const byUser = new Map(users.map((u) => [String(u._id), u]))
      const byOwner = new Map(owners.map((o) => [String(o._id), o]))
      return docs.map((d) => {
        const partner = d.raisedByType === 'Hotel'
        const who = (partner ? byOwner.get(String(d.owner)) : byUser.get(String(d.user))) || {}
        return { ...strip(d), role: partner ? 'Partner' : 'User', phone: who.phone || '', email: who.email || '' }
      })
    },
  },


  // Chat messages that were blocked for sharing contact details (read only)
  'chat-flags': {
    model: ChatViolation,
    searchFields: ['text', 'rule'],
    actions: ['list', 'get'],
    decorate: async (docs) => {
      const [users, owners, villas] = await Promise.all([
        User.find({ _id: { $in: docs.map((d) => d.user) } }).select('name phone').lean(),
        Owner.find({ _id: { $in: docs.map((d) => d.owner) } }).select('name phone').lean(),
        Hotel.find({ _id: { $in: docs.map((d) => d.villa).filter(Boolean) } }).select('name refId').lean(),
      ])
      const by = (list) => new Map(list.map((x) => [String(x._id), x]))
      const u = by(users); const o = by(owners); const v = by(villas)
      return docs.map((d) => ({
        ...strip(d),
        sender: d.side === 'OWNER' ? 'Host' : 'Guest',
        guest: u.get(String(d.user))?.name || '',
        host: o.get(String(d.owner))?.name || '',
        villaName: v.get(String(d.villa))?.name || '',
        muteLabel: d.muted ? 'Muted' : 'Warned',
      }))
    },
  },

  'sub-admins': {
    model: Admin,
    baseFilter: { role: 'SUB_ADMIN' },
    searchFields: ['refId', 'name', 'email'],
    createFields: ['name', 'email', 'phone', 'designation', 'permissions'],
    updateFields: ['name', 'phone', 'designation', 'status', 'permissions'],
    beforeCreate: async (data, req) => {
      const password = String(req.body.password || '')
      if (password.length < 8) throw badRequest('Password must be at least 8 characters')
      data.passwordHash = await Admin.hashPassword(password)
      data.role = 'SUB_ADMIN'
    },
    // Permission or status change: end the sub admin's sessions so the new access applies at once
    beforeUpdate: async (doc, data) => {
      const permsChanged = data.permissions !== undefined &&
        JSON.stringify([...(doc.permissions || [])].sort()) !== JSON.stringify([...data.permissions].sort())
      const statusChanged = data.status !== undefined && data.status !== doc.status
      if (permsChanged || statusChanged) {
        doc.sessionVersion = (doc.sessionVersion || 0) + 1
        await disconnectAccount('admin', doc._id)
      }
    },
    toRow: (d) => ({ ...strip(d), role: d.designation, permissions: d.permissions || [] }),
  },
}
