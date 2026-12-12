import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import Settings from './Settings.model.js'
import { adminLive } from '../core/realtime/adminLive.plugin.js'

// Pending is the old status of bookings an admin keyed in by hand; the booking flow uses the others.
export const BOOKING_STATUSES = [
  'Pending', 'Requested', 'Awaiting Payment', 'Confirmed', 'Checked In', 'Checked Out',
  'Cancelled', 'Refunded', 'Rejected', 'Expired', 'Payment Failed', 'No Show',
]
// Statuses that count as earned revenue
export const REVENUE_STATUSES = ['Confirmed', 'Checked In', 'Checked Out', 'No Show']
// Statuses that keep the villa's calendar blocked
export const LIVE_STATUSES = ['Requested', 'Awaiting Payment', 'Confirmed', 'Checked In']
// day, night, fullDayNight, weekly and monthly are what guests can book now; dayUse and hourly are older bookings
export const BOOKING_MODES = ['day', 'night', 'fullDayNight', 'weekly', 'monthly', 'dayUse', 'hourly']
// Partially Paid: the guest paid the advance online and the balance is still due at check-in
export const PAYMENT_STATUSES = ['Unpaid', 'Paid', 'Partially Paid', 'Failed', 'Refund Pending', 'Partially Refunded', 'Refunded']

const paise = { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Amounts must be whole paise' } }
const opt = { type: Number, default: undefined, min: 0, validate: { validator: Number.isInteger, message: 'Amounts must be whole paise' } }

const bookingSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', index: true },
    guestName: { type: String, required: true, trim: true },
    guestPhone: { type: String, trim: true, default: '' },
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true, index: true },
    hotelName: { type: String, required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', index: true },
    city: { type: String, default: '', index: true },
    guests: { type: Number, default: 1, min: 1 },
    groupType: { type: String, trim: true, maxlength: 40, default: '' }, // who is staying (a Group Type name)
    // checkIn / checkOut are the real start and end instants of the stay or slot
    checkIn: { type: Date, required: true },
    checkOut: { type: Date, required: true },
    mode: { type: String, enum: BOOKING_MODES },
    slot: {
      packageId: { type: mongoose.Schema.Types.ObjectId },
      packageName: { type: String, default: '' },
      durationMinutes: { type: Number, default: 0 },
      date: { type: String, default: '' },
    },
    timezone: { type: String, default: 'Asia/Kolkata' },
    confirmationMode: { type: String, enum: ['instant', 'request'] },

    // Legacy rupee fields kept for reports; the paise values in `pricing` are the source of truth
    amount: { type: Number, required: true, min: 0 },
    commission: { type: Number, min: 0 },
    platformFee: { type: Number, min: 0 },
    gst: { type: Number, min: 0 },
    pricing: {
      lines: { type: [{ label: String, amountPaise: Number, _id: false }], default: undefined },
      nights: { type: Number, default: 0 },
      roomPaise: paise,
      discountPaise: paise,
      couponCode: { type: String, default: '' },
      couponPaise: paise,
      cleaningFeePaise: paise,
      // Paid extras the guest took (bonfire, kitchen...): a snapshot, so a later price change never alters this booking
      extrasPaise: paise,
      extras: { type: [{ key: String, name: String, per: String, qty: Number, dates: [String], unitPaise: Number, amountPaise: Number, gstRate: Number, gstPaise: Number, _id: false }], default: undefined },
      taxPaise: paise,
      totalPaise: paise,
      commissionPaise: paise,
      platformFeePaise: paise,
      commissionGstPaise: paise,
      ownerPayoutPaise: paise,
    },

    // Security deposit: the guest gives it to the host at check-in and gets it back at check-out, less any damage.
    // It never passes through Zomzo Hotel; this only records what was agreed and what happened.
    deposit: {
      amountPaise: paise,
      note: { type: String, default: '' },
      status: { type: String, enum: ['None', 'Due', 'Collected', 'Settled'], default: 'None' },
      collectedAt: Date,
      deductionPaise: paise,
      deductionReason: { type: String, default: '' },
      refundPaise: paise,
      settledAt: Date,
    },

    // How the guest pays: all at booking, or an advance online now and the balance at check-in (online or in cash)
    paymentPlan: {
      type: { type: String, enum: ['full', 'partial'], default: 'full' },
      advancePercent: { type: Number, default: 0 },
      advancePaise: paise,
      balancePaise: paise,
    },
    balance: {
      status: { type: String, enum: ['None', 'Due', 'Paid'], default: 'None' },
      method: { type: String, enum: ['', 'online', 'cash'], default: '' },
      paidAt: Date,
      paidPaise: paise,
    },
    // Who got what, worked out from the payments themselves. Online money: the host share is credited to the wallet and the
    // platform share is the admin's. Cash taken at check-in: the host keeps it, so the platform share is a due the host owes.
    // Missing on older bookings, which count as paid online in full.
    // (no default on purpose: a booking without these fields is an older one, and reports fall back to its pricing)
    settled: {
      paidOnlinePaise: opt,
      ownerOnlinePaise: opt,
      platformOnlinePaise: opt,
      cashCollectedPaise: opt,
      ownerCashPaise: opt,
      platformCashPaise: opt,
    },

    status: { type: String, enum: BOOKING_STATUSES, default: 'Pending', index: true },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'Unpaid' },
    requestedAt: Date,
    ownerResponseDueAt: Date, // request-to-book: the owner must answer before this
    payBy: Date, // the guest must pay before this
    holdExpiresAt: Date, // when the calendar hold lapses
    confirmedAt: Date,
    checkedInAt: Date,
    checkedOutAt: Date,
    // When each reminder was sent (a reminder is claimed with one atomic update, so it goes out once)
    reminders: { dayBefore: Date, soon: Date, late: Date },
    checkInCode: { type: String, select: false },
    checkInAttempts: { type: Number, default: 0, select: false },
    checkInLockedUntil: { type: Date, select: false },
    rejectReason: { type: String, default: '' },
    // The refund rules in force when the booking was made, so a later change never alters it (unset on older bookings)
    refundPolicy: { type: mongoose.Schema.Types.Mixed, default: undefined },
    cancellation: {
      by: { type: String, enum: ['guest', 'owner', 'admin', 'system'] },
      reason: { type: String, default: '' },
      at: Date,
      refundPercent: { type: Number, min: 0, max: 100 },
      refundTo: { type: String, enum: ['wallet'], default: undefined }, // cancellation refunds go to the guest's Zomzo Hotel wallet
      refundPending: { type: Boolean, default: undefined }, // true until the refund step has finished (a background job completes it if the server stopped midway)
      refundPaise: paise,
    },
    idempotencyKey: { type: String, default: undefined },
    history: {
      type: [{ at: { type: Date, default: Date.now }, status: String, by: String, note: { type: String, default: '' }, _id: false }],
      default: [],
    },
  },
  { timestamps: true }
)

bookingSchema.plugin(codePlugin, { prefix: 'BK' })
bookingSchema.index({ hotel: 1, status: 1, checkIn: 1 })
bookingSchema.index({ ownerId: 1, status: 1, checkIn: 1 })
bookingSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } })
bookingSchema.index({ status: 1, ownerResponseDueAt: 1 })
bookingSchema.index({ status: 1, holdExpiresAt: 1 })

bookingSchema.pre('validate', async function () {
  if (!this.isNew) return
  if (this.checkOut && this.checkIn && this.checkOut <= this.checkIn) {
    this.invalidate('checkOut', 'Check-out must be after check-in')
  }
  if (this.commission == null || this.platformFee == null || this.gst == null) {
    const s = await Settings.get()
    const commission = this.commission ?? Math.round((this.amount * s.commissionRate) / 100)
    const platformFee = this.platformFee ?? s.platformFee
    this.commission = commission
    this.platformFee = platformFee
    this.gst = this.gst ?? Math.round(((commission + platformFee) * s.gstRate) / 100)
  }
})

bookingSchema.plugin(adminLive, { scope: 'bookings' })
export default mongoose.models.HotelBooking || mongoose.model('HotelBooking', bookingSchema, 'hotel_booking')
