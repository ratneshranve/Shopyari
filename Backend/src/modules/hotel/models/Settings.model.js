import mongoose from 'mongoose'
import { IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE } from '../utils/uploadPaths.js'

// A stored file: `url` is a relative /uploads path or an https URL; `publicId` is set for Cloudinary files.
const imageField = {
  url: { type: String, trim: true, default: '', match: [IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE] },
  publicId: { type: String, default: '' },
}
const FILE_PATH_PATTERN = /^(\/uploads\/[\w.-]+\.pdf|https:\/\/\S+)$/
const fileField = {
  url: { type: String, trim: true, default: '', match: [FILE_PATH_PATTERN, 'Document must be an uploaded PDF or an https URL'] },
  publicId: { type: String, default: '' },
}

// Single document holding platform-wide business settings (Admin > System Settings > Business Setup).
const settingsSchema = new mongoose.Schema(
  {
    // Company information
    companyName: { type: String, default: 'Zomzo Hotel', trim: true, minlength: 2, maxlength: 50 },
    email: { type: String, default: '', trim: true, lowercase: true, maxlength: 100 },
    phoneCountryCode: { type: String, default: '+91', trim: true },
    phoneNumber: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true, maxlength: 250 },
    state: { type: String, default: '', trim: true, maxlength: 50 },
    pincode: { type: String, default: '', trim: true },
    region: { type: String, default: 'India', trim: true },
    gstin: { type: String, default: '', trim: true, uppercase: true, maxlength: 15 },

    // Support information (shown on the public support page)
    supportEmail: { type: String, default: '', trim: true, lowercase: true },
    supportPhone: { type: String, default: '', trim: true },
    supportArattai: { type: String, default: '', trim: true, maxlength: 20 }, // the support number on Arattai (10 digits); the chat itself is connected later
    supportHours: { type: String, default: '24/7 Availability', trim: true, maxlength: 100 },

    // Branding
    logo: imageField, // main logo (admin panel and default everywhere)
    userLogo: imageField, // guest app
    hotelLogo: imageField, // hotel panel
    favicon: imageField,
    termsAndConditionsPdf: fileField, // shown to hotels during onboarding

    // Pricing and tax. Used when a booking is created to work out commission, fee and GST.
    currency: { type: String, enum: ['INR', 'USD'], default: 'INR' },
    commissionRate: { type: Number, default: 10, min: 0, max: 100 },
    platformFee: { type: Number, default: 0, min: 0 },
    gstRate: { type: Number, default: 12, min: 0, max: 100 },
    minWithdrawal: { type: Number, default: 500, min: 1, max: 1000000 }, // smallest amount (rupees) a host can ask to withdraw

    // Partial payment: a guest may pay part now and the rest at check-in
    partialPaymentEnabled: { type: Boolean, default: false },
    partialAdvancePercent: { type: Number, default: 50, min: 10, max: 90 }, // share paid online when booking
    cashDueLimit: { type: Number, default: 10000, min: 100, max: 100000000 }, // rupees of commission a host may owe before cash, new bookings and withdrawals stop

    // Booking rules (Admin > System Settings > Booking & Refund Rules)
    instantHoldMinutes: { type: Number, default: 15, min: 5, max: 120 }, // how long an instant booking waits for payment
    ownerResponseHours: { type: Number, default: 12, min: 1, max: 72 }, // how long an owner has to accept or reject a request
    payWindowMinutes: { type: Number, default: 120, min: 10, max: 1440 }, // time the guest gets to pay after the owner accepts
    noShowGraceHours: { type: Number, default: 12, min: 0, max: 72 }, // after the end, an unused booking becomes a no-show
    autoCheckoutGraceHours: { type: Number, default: 2, min: 0, max: 48 },
    // Share of the payment a guest gets back when they cancel before the stay starts: one rule for every villa
    guestRefundPercent: { type: Number, default: 50, min: 0, max: 100 },
    // Refund slabs, blackout dates and notes (Admin > Booking & Refund Rules). Unset: the single percentage above applies.
    refundPolicy: { type: mongoose.Schema.Types.Mixed, default: undefined },

    // Refer & earn: wallet credit (rupees) for the guest who invited and for the friend who joined, given as soon as the
    // friend completes sign-up (phone verified)
    referralEnabled: { type: Boolean, default: true },
    referrerReward: { type: Number, default: 100, min: 0, max: 100000 },
    refereeReward: { type: Number, default: 100, min: 0, max: 100000 },

    // Feature toggles (Admin > System Settings > Toggle Management)

    maintenanceMode: { type: Boolean, default: false }, // suspends new guest bookings
    userRegistration: { type: Boolean, default: true }, // new guests can sign up
    hotelRegistration: { type: Boolean, default: true }, // new hotels can apply to join
    authAssets: {
      welcomeTravelerImage: { type: String, default: '/assets/auth/traveler_hero.jpg' },
      welcomeCard1: { type: String, default: '/assets/auth/card_beach.jpg' },
      welcomeCard2: { type: String, default: '/assets/auth/card_pool.jpg' },
      welcomeCard3: { type: String, default: '/assets/auth/card_patio.jpg' },
      authHeroBanner: { type: String, default: '/assets/auth/hotel_hero.jpg' },
      tagText: { type: String, default: '#Luxury' },
      welcomeTitle: { type: String, default: 'Find your perfect stay anywhere in the world' },
      welcomeSubtitle: { type: String, default: 'Find and book exceptional private villas with a seamless and reliable booking experience.' },
      authTagline: { type: String, default: 'Your Dream Villa Awaits.' },
      authSubtagline: { type: String, default: 'Book private villas and enjoy comfortable stays with family & friends at great prices.' },
    },
  },
  { timestamps: true }
)

settingsSchema.statics.get = async function () {
  return (await this.findOne()) || (await this.create({}))
}

export default mongoose.models.HotelSettings || mongoose.model('HotelSettings', settingsSchema, 'hotel_settings')
