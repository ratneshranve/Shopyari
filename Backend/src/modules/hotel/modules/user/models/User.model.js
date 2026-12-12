import mongoose from 'mongoose'
import { codePlugin } from '../../../utils/codePlugin.js'
import { IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE } from '../../../utils/uploadPaths.js'
import { adminLive } from '../../../core/realtime/adminLive.plugin.js'

export const GENDERS = ['', 'Male', 'Female', 'Other']
export const MAX_GUESTS = 20
export const ID_TYPES = ['', 'Aadhaar', 'Passport', 'Driving License', 'Voter ID', 'PAN']

// Guest / customer account.
const userSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: 'Guest Traveler' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    phoneVerified: { type: Boolean, default: false },
    photo: { type: String, trim: true, default: '', match: [new RegExp(IMAGE_PATH_PATTERN.source + '|^$'), IMAGE_PATH_MESSAGE] },
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty' }], // favourite villas, oldest first
    dob: { type: Date },
    gender: { type: String, enum: GENDERS, default: '' },
    // People the guest books for often; the booking form can fill from here
    guests: [{ name: { type: String, required: true, trim: true, maxlength: 50 }, phone: { type: String, required: true, trim: true, maxlength: 20 }, email: { type: String, trim: true, lowercase: true, default: '', maxlength: 100 } }],
    passwordHash: { type: String, select: false },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    fcmTokens: { type: [String], default: [], select: false }, // push devices signed in from the website (one Firebase token per browser)
    fcmTokenMobile: { type: [String], default: [], select: false }, // push devices signed in from the mobile app (one Firebase token per phone)
    emailVerified: { type: Boolean, default: false },
    emailOtp: { type: String, select: false },
    emailOtpExpiresAt: { type: Date, select: false },
    emailOtpAttempts: { type: Number, default: 0, select: false },
    // Billing details for GST invoices
    business: {
      companyName: { type: String, trim: true, default: '', maxlength: 100 },
      gstin: { type: String, trim: true, uppercase: true, default: '', maxlength: 15 },
      address: { type: String, trim: true, default: '', maxlength: 250 },
    },
    // Only the type and last 4 digits are kept; the full number and any scan are not stored
    idProof: {
      type: { type: String, enum: ID_TYPES, default: '' },
      last4: { type: String, trim: true, default: '', maxlength: 4 },
      holderName: { type: String, trim: true, default: '', maxlength: 50 },
    },
    preferences: {
      bookingUpdates: { type: Boolean, default: true },
      offers: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      push: { type: Boolean, default: true },
    },
    // Money the guest holds with Zomzo Hotel (refunds of cancelled bookings). Spend it on a booking or withdraw it; every change is a ledger row.
    wallet: {
      availablePaise: { type: Number, default: 0, min: 0 },
      reservedPaise: { type: Number, default: 0, min: 0 }, // set aside for a withdrawal waiting for the admin
      totalCreditedPaise: { type: Number, default: 0 },
      totalWithdrawnPaise: { type: Number, default: 0 },
    },
    // Refer & earn: the guest's own code (made the first time they open the page), who invited them, and when the
    // invite was rewarded (as soon as they verified their phone at sign-up). Rewarded once only.
    referralCode: { type: String, trim: true, uppercase: true },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', index: true },
    referralRewardedAt: { type: Date },
    termsAcceptedAt: { type: Date },
    termsVersion: { type: String, default: '' },
    lastLoginAt: { type: Date },
    otp: { type: String, select: false },
    otpExpiresAt: { type: Date, select: false },
    otpSentAt: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
)

// One account per phone number (users without a phone are left out)
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $gt: '' } } })

userSchema.index({ referralCode: 1 }, { unique: true, partialFilterExpression: { referralCode: { $type: 'string' } } })

userSchema.plugin(codePlugin, { prefix: 'CU' })

userSchema.plugin(adminLive, { scope: 'customers' })
export default mongoose.models.HotelUser || mongoose.model('HotelUser', userSchema, 'hotel_user')
