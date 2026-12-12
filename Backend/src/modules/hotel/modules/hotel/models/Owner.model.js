import mongoose from 'mongoose'
import { codePlugin } from '../../../utils/codePlugin.js'
import { IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE } from '../../../utils/uploadPaths.js'
import { adminLive } from '../../../core/realtime/adminLive.plugin.js'

export const KYC_STATUSES = ['Not Submitted', 'Submitted', 'Verified', 'Rejected']
export const OWNER_STATUSES = ['Active', 'Inactive', 'Suspended']

// A villa owner (host). One owner can run many villas; every villa points back through ownerId.
const ownerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    phoneVerified: { type: Boolean, default: false },
    businessName: { type: String, trim: true, default: '', maxlength: 100 },
    photo: { type: String, trim: true, default: '', match: [new RegExp(IMAGE_PATH_PATTERN.source + '|^$'), IMAGE_PATH_MESSAGE] },
    // Where the owner lives or runs the business from (used on invoices and payouts)
    address: {
      line: { type: String, trim: true, default: '', maxlength: 200 },
      city: { type: String, trim: true, default: '', maxlength: 60 },
      state: { type: String, trim: true, default: '', maxlength: 60 },
      pincode: { type: String, trim: true, default: '', maxlength: 10 },
    },
    // Someone at the villa the guest can call when the owner does not pick up. Shown to guests with a confirmed booking.
    careTaker: {
      name: { type: String, trim: true, default: '', maxlength: 80 },
      phone: { type: String, trim: true, default: '' },
    },
    // The host's drawn signature (a small PNG as a data URL), printed on the invoices of their bookings
    signature: { type: String, default: '', maxlength: 120000 },
    status: { type: String, enum: OWNER_STATUSES, default: 'Active', index: true },
    fcmTokens: { type: [String], default: [], select: false }, // push devices signed in from the website (one Firebase token per browser)
    fcmTokenMobile: { type: [String], default: [], select: false }, // push devices signed in from the mobile app (one Firebase token per phone)
    kyc: {
      status: { type: String, enum: KYC_STATUSES, default: 'Not Submitted', index: true },
      panNumber: { type: String, trim: true, uppercase: true, default: '' },
      panName: { type: String, trim: true, default: '' },
      gstin: { type: String, trim: true, uppercase: true, default: '' },
      documents: { type: [{ type: { type: String, trim: true, maxlength: 40 }, url: { type: String, trim: true }, _id: false }], default: [] },
      rejectReason: { type: String, default: '' },
      submittedAt: Date,
      verifiedAt: Date,
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelAdmin' },
    },
    // Payout account. Only the last 4 digits are shown back; the full number is stored encrypted.
    bank: {
      holderName: { type: String, trim: true, default: '' },
      accountNumberEnc: { type: String, default: '', select: false },
      last4: { type: String, default: '' },
      ifsc: { type: String, trim: true, uppercase: true, default: '' },
      bankName: { type: String, trim: true, default: '' },
      upi: { type: String, trim: true, default: '' },
      upiQr: { type: String, trim: true, default: '' }, // an uploaded picture of the host's UPI QR code
      updatedAt: Date,
    },
    // Money the owner has earned from bookings. It only changes together with a WalletTransaction row.
    wallet: {
      availablePaise: { type: Number, default: 0 }, // can be withdrawn (can dip below zero if a booking is refunded after a withdrawal)
      reservedPaise: { type: Number, default: 0 }, // set aside for a withdrawal request waiting for the admin
      totalEarnedPaise: { type: Number, default: 0 },
      totalWithdrawnPaise: { type: Number, default: 0 },
    },
    // Cash taken from guests at check-in. The host keeps the cash, so the platform's commission on it becomes a due the host pays online.
    cashWallet: {
      collectedPaise: { type: Number, default: 0 }, // all cash the host has taken (a record; it cannot be withdrawn)
      ownerSharePaise: { type: Number, default: 0 }, // the host's own part of that cash (counts in total earnings)
      duePaise: { type: Number, default: 0 }, // the commission the host still owes the platform
      paidPaise: { type: Number, default: 0 }, // dues the host has paid so far
    },
    termsAcceptedAt: Date,
    lastLoginAt: Date,
    otp: { type: String, select: false },
    otpExpiresAt: { type: Date, select: false },
    otpSentAt: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
)

ownerSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $gt: '' } } })
ownerSchema.plugin(codePlugin, { prefix: 'OW' })

ownerSchema.plugin(adminLive, { scope: 'owners' })
export default mongoose.models.HotelOwner || mongoose.model('HotelOwner', ownerSchema, 'hotel_owner')
