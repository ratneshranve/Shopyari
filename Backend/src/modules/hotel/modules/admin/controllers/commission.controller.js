import mongoose from 'mongoose'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import CashTransaction from '../../../models/CashTransaction.model.js'
import Settings from '../../../models/Settings.model.js'

// The admin's commission picture. "Commission" is the platform's whole part of a payment (commission, fee and GST).
//   Received                   commission on online payments whose stay has started or ended, plus cash commission hosts have paid
//   Online pending settlement  commission on online payments of stays that have not started (a cancellation could still send it back)
//   Cash outstanding           commission on cash the hosts took at check-in and have not paid yet
//   Total commission           the three together
// Older bookings have no 'settled' block: they were paid online in full, so their whole platform part is online commission.

const COUNTED = ['Confirmed', 'Checked In', 'Checked Out', 'No Show', 'Cancelled', 'Refunded']
const PAID = ['Paid', 'Partially Paid', 'Refund Pending', 'Partially Refunded', 'Refunded']
const ROWS = 50

const platformOnline = { $ifNull: ['$settled.platformOnlinePaise', { $max: [0, { $subtract: ['$pricing.totalPaise', '$pricing.ownerPayoutPaise'] }] }] }
const paidOnline = { $ifNull: ['$settled.paidOnlinePaise', '$pricing.totalPaise'] }

// GET /admin/commission?villa=<villa id>
// With a villa, every number is for that villa only. Commission dues are paid per host, not per villa, so a host's payments are
// applied to their oldest cash bookings first, and the villa shows what is still unpaid on its own cash bookings.
export async function overview(req, res) {
  const villaId = mongoose.isValidObjectId(req.query?.villa) ? String(req.query.villa) : ''
  const villa = villaId ? await Hotel.findById(villaId).select('name ownerId').lean() : null
  const onVilla = villa ? { hotel: villa._id } : {}

  const [online, owners, settings] = await Promise.all([
    Booking.aggregate([
      { $match: { ...onVilla, status: { $in: COUNTED }, paymentStatus: { $in: PAID } } },
      { $addFields: { _platform: platformOnline, _paid: paidOnline, _refund: { $min: [{ $ifNull: ['$cancellation.refundPaise', 0] }, paidOnline] } } },
      { $addFields: { _kept: { $cond: [{ $gt: ['$_paid', 0] }, { $round: [{ $multiply: ['$_platform', { $divide: [{ $subtract: ['$_paid', '$_refund'] }, '$_paid'] }] }, 0] }, 0] } } },
      { $group: { _id: { $cond: [{ $eq: ['$status', 'Confirmed'] }, 'pending', 'received'] }, commission: { $sum: '$_kept' }, collected: { $sum: '$_paid' } } },
    ]),
    Owner.find({ ...(villa ? { _id: villa.ownerId } : { $or: [{ 'cashWallet.collectedPaise': { $gt: 0 } }, { 'cashWallet.duePaise': { $gt: 0 } }] }) }).select('name phone refId cashWallet').lean(),
    Settings.get(),
  ])
  const bucket = Object.fromEntries(online.map((r) => [r._id, r]))
  const limitPaise = Math.round((settings.cashDueLimit || 0) * 100)

  // Cash bookings of these hosts, oldest first, with what is still unpaid on each (a host's payments cover the oldest first)
  const cashRows = []
  for (const o of owners) {
    const rows = await Booking.find({ ownerId: o._id, 'settled.platformCashPaise': { $gt: 0 } }).sort({ 'balance.paidAt': 1 }).select('hotel refId hotelName guestName balance settled').lean()
    let covered = o.cashWallet?.paidPaise || 0
    for (const b of rows) {
      const part = b.settled.platformCashPaise
      const paid = Math.min(covered, part)
      covered -= paid
      cashRows.push({ hotel: String(b.hotel), bookingId: String(b._id), code: b.refId, villa: b.hotelName, guest: b.guestName, owner: o.name, ownerId: String(o._id), cashPaise: b.settled.cashCollectedPaise || 0, commissionPaise: part, paidPaise: paid, pendingPaise: part - paid, at: b.balance?.paidAt || null })
    }
  }
  const scoped = villa ? cashRows.filter((r) => r.hotel === String(villa._id)) : cashRows
  const sumOf = (rows, key) => rows.reduce((t, r) => t + r[key], 0)
  const walletSum = (key) => owners.reduce((t, o) => t + (o.cashWallet?.[key] || 0), 0)
  const cashDue = villa ? sumOf(scoped, 'pendingPaise') : walletSum('duePaise')
  const cashPaid = villa ? sumOf(scoped, 'paidPaise') : walletSum('paidPaise')
  const cashCollected = villa ? sumOf(scoped, 'cashPaise') : walletSum('collectedPaise')

  const pendingBookings = scoped.filter((r) => r.pendingPaise > 0).sort((a, b) => new Date(b.at || 0) - new Date(a.at || 0))
  const settlements = await CashTransaction.find({ type: 'dues_paid', ...(villa ? { owner: villa.ownerId } : {}) }).sort({ createdAt: -1 }).limit(ROWS).lean()
  const names = new Map(owners.map((o) => [String(o._id), o]))
  if (!villa) {
    const missing = settlements.map((t) => String(t.owner)).filter((id) => !names.has(id))
    if (missing.length) for (const o of await Owner.find({ _id: { $in: missing } }).select('name').lean()) names.set(String(o._id), o)
  }

  res.json({
    success: true,
    data: {
      villa: villa ? { id: String(villa._id), name: villa.name } : null,
      villas: (await Hotel.find({ ownerId: { $ne: null } }).select('name city').sort({ name: 1 }).lean()).map((v) => ({ id: String(v._id), name: v.name, city: v.city })),
      summary: {
        totalCommissionPaise: (bucket.received?.commission || 0) + (bucket.pending?.commission || 0) + cashPaid + cashDue,
        commissionReceivedPaise: (bucket.received?.commission || 0) + cashPaid,
        onlinePendingSettlementPaise: bucket.pending?.commission || 0,
        cashOutstandingPaise: cashDue,
      },
      collections: { onlinePaise: (bucket.received?.collected || 0) + (bucket.pending?.collected || 0), cashPaise: cashCollected },
      limitPaise,
      owners: owners
        .map((o) => {
          const mine = scoped.filter((r) => r.ownerId === String(o._id))
          const due = villa ? sumOf(mine, 'pendingPaise') : o.cashWallet?.duePaise || 0
          return {
            id: String(o._id), code: o.refId, name: o.name, phone: o.phone,
            cashCollectedPaise: villa ? sumOf(mine, 'cashPaise') : o.cashWallet?.collectedPaise || 0,
            duePaise: due, paidPaise: villa ? sumOf(mine, 'paidPaise') : o.cashWallet?.paidPaise || 0,
            limitReached: limitPaise > 0 && (o.cashWallet?.duePaise || 0) >= limitPaise, // the limit is on the host's total dues
          }
        })
        .filter((o) => villa || o.cashCollectedPaise || o.duePaise)
        .sort((a, b) => b.duePaise - a.duePaise)
        .slice(0, ROWS),
      pendingBookings: pendingBookings.slice(0, ROWS),
      settlements: settlements.map((t) => ({ id: String(t._id), owner: names.get(String(t.owner))?.name || '', ownerId: String(t.owner), amountPaise: t.commissionPaise, at: t.createdAt })),
    },
  })
}
