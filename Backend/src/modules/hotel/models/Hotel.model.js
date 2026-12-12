import { forgetHome } from '../utils/homeCache.js'
import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import { IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE } from '../utils/uploadPaths.js'
import { adminLive } from '../core/realtime/adminLive.plugin.js'

export const HOTEL_STATUSES = ['Active', 'Pending', 'Suspended', 'Inactive']
// Where a villa is in its life. `status` is what the public sees (Active = bookable); listingStatus is the workflow.
export const LISTING_STATUSES = ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Inactive', 'Suspended']
export const CONFIRMATION_MODES = ['instant', 'request']
const LISTING_TO_STATUS = { Approved: 'Active', Suspended: 'Suspended', Inactive: 'Inactive', Draft: 'Pending', 'Pending Approval': 'Pending', Rejected: 'Pending' }
const STATUS_TO_LISTING = { Active: 'Approved', Suspended: 'Suspended', Inactive: 'Inactive', Pending: 'Pending Approval' }
const paise = { type: Number, default: 0, min: 0, validate: { validator: Number.isInteger, message: 'Amounts must be whole paise' } }
const hhmm = (def) => ({ type: String, default: def, match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must look like 14:30'] })
export const HIGHLIGHT_ICONS = ['bed', 'bath', 'guests', 'wifi', 'parking', 'pool', 'ac', 'kitchen']

const image = { type: String, trim: true, default: '', match: [new RegExp(IMAGE_PATH_PATTERN.source + '|^$'), IMAGE_PATH_MESSAGE] }
const maxItems = (n) => ({ validator: (v) => v.length <= n, message: 'At most ' + n + ' items allowed' })

const hotelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    owner: { type: String, required: true, trim: true },
    email: { type: String, trim: true, lowercase: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, required: true, trim: true, index: true },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    coverImage: { type: String, trim: true, default: '', match: [IMAGE_PATH_PATTERN, IMAGE_PATH_MESSAGE] },
    rooms: { type: Number, default: 0, min: 0 },
    startingPrice: { type: Number, default: 0, min: 0 },
    checkInTime: { type: String, default: '12:00' },
    checkOutTime: { type: String, default: '11:00' },
    rating: { type: Number, default: 0, min: 0, max: 5 },

    // Villa details page (edited in Admin > Hotels > Edit details)
    propertyType: { type: String, trim: true, default: 'Private Villa', maxlength: 40 },
    bedrooms: { type: Number, default: 0, min: 0, max: 50 },
    bathrooms: { type: Number, default: 0, min: 0, max: 50 },
    maxGuests: { type: Number, default: 0, min: 0, max: 200 },
    gallery: { type: [{ url: image, category: { type: String, trim: true, default: 'Exterior', maxlength: 30 }, _id: false }], validate: maxItems(60) },
    amenities: [{ type: mongoose.Schema.Types.ObjectId, ref: 'HotelAmenity' }],
    highlights: { type: [{ icon: { type: String, enum: HIGHLIGHT_ICONS, default: 'bed' }, title: { type: String, trim: true, maxlength: 30 }, subtitle: { type: String, trim: true, default: '', maxlength: 30 }, _id: false }], validate: maxItems(3) },
    spaces: { type: [{ name: { type: String, trim: true, maxlength: 40 }, details: { type: String, trim: true, default: '', maxlength: 120 }, image, _id: false }], validate: maxItems(20) },
    videoUrl: { type: String, trim: true, default: '' },
    // Verification badge. The host records a short video that confirms they own or manage the villa; with the property paper and
    // the electricity bill that makes three proofs. Only the Zomzo Hotel team sees them. When an admin approves, the villa shows a
    // "Verified" badge to guests. Changing any of the three proofs afterwards takes the badge away until it is checked again.
    hostVideo: { type: String, trim: true, default: '' },
    verification: {
      status: { type: String, enum: ['None', 'Pending', 'Verified', 'Rejected'], default: 'None' },
      submittedAt: Date,
      reviewedAt: Date,
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelAdmin' },
      rejectionReason: { type: String, default: '' },
    },
    // Ownership / property papers the owner uploads for the admin to check before approving the villa. Never shown to guests.
    propertyPapers: { type: [{ name: { type: String, trim: true, default: 'Property paper', maxlength: 60 }, url: { type: String, trim: true, required: true }, _id: false }], default: [], validate: maxItems(5) },
    // The villa's electricity bill, uploaded with the property papers for the admin to check. Never shown to guests.
    electricityBills: { type: [{ name: { type: String, trim: true, default: 'Electricity bill', maxlength: 60 }, url: { type: String, trim: true, required: true }, _id: false }], default: [], validate: maxItems(3) },
    cancellationPolicy: { type: String, trim: true, default: '', maxlength: 200 },
    paymentInfo: { type: String, trim: true, default: '', maxlength: 120 },
    mapUrl: { type: String, trim: true, default: '', match: [/^(https:\/\/\S+)?$/, 'Map link must be an https URL'] },
    houseRules: { type: [{ type: String, trim: true, maxlength: 150 }], default: [], validate: maxItems(20) },
    // Names of the groups the villa welcomes (admin makes them under Group Types). Empty on an older villa = everyone.
    groupTypes: { type: [{ type: String, trim: true, maxlength: 40 }], default: [], validate: maxItems(20) },

    // Ownership and approval
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', index: true },
    listingStatus: { type: String, enum: LISTING_STATUSES },
    rejectionReason: { type: String, default: '' },
    submittedAt: Date,
    approvedAt: Date,
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelAdmin' },

    // Location on the map (GeoJSON: [longitude, latitude])
    geo: { type: { type: String, enum: ['Point'] }, coordinates: { type: [Number] } },
    locality: { type: String, trim: true, default: '', maxlength: 80 },
    country: { type: String, trim: true, default: 'India', maxlength: 60 },
    beds: { type: Number, default: 0, min: 0, max: 100 },
    // Nearby places shown to everyone; the arrival notes are private and only a guest with a confirmed booking sees them
    landmarks: { type: [{ type: String, trim: true, maxlength: 60 }], default: [], validate: maxItems(8) },
    checkInInstructions: { type: String, trim: true, default: '', maxlength: 500 },
    parkingInfo: { type: String, trim: true, default: '', maxlength: 200 },

    // Booking set-up
    timezone: { type: String, default: 'Asia/Kolkata' },
    confirmationMode: { type: String, enum: CONFIRMATION_MODES, default: 'instant' },
    allowSameDay: { type: Boolean, default: true }, // tonight can still be booked after the usual check-in time has passed
    maxAdvanceDays: { type: Number, default: 365, min: 1, max: 730 },
    pricing: {
      basePricePaise: paise, // per night; 0 = fall back to startingPrice
      weekendPricePaise: paise, // Saturday and Sunday nights; 0 = same as base
      cleaningFeePaise: paise,
      // Refundable security deposit the guest hands to the host at check-in (never paid through Zomzo Hotel); 0 = none
      securityDepositPaise: paise,
    },
    securityDepositNote: { type: String, trim: true, default: '', maxlength: 200 }, // what the deposit covers
    mealNote: { type: String, default: '', maxlength: 500 }, // the host's own terms shown with the meal packages
    // Paid extras the host offers (bonfire, kitchen use, cook...). per: once per booking, or per night (shown to guests as per day).
    // Every one is the guest's choice and is paid to the host at the villa.
    extras: {
      type: [{
        key: { type: String, required: true, trim: true, maxlength: 40 },
        name: { type: String, required: true, trim: true, maxlength: 60 },
        description: { type: String, trim: true, default: '', maxlength: 200 },
        pricePaise: { type: Number, required: true, min: 0, max: 1_000_000_000 },
        per: { type: String, enum: ['booking', 'night'], default: 'booking' },
        optional: { type: Boolean, default: true },
        // 'meal': a food package the host made, shown to guests but never booked; pricePaise is the adult's price per day
        type: { type: String, enum: ['addon', 'meal'], default: 'addon' },
        diet: { type: String, enum: ['Veg', 'Non-veg', 'Both'] },
        childPricePaise: { type: Number, default: 0, min: 0, max: 1_000_000_000 },
        menu: { type: [String], default: undefined },
        _id: false,
      }],
      default: [],
      validate: maxItems(10),
    },
    bookingModes: {
      night: {
        enabled: { type: Boolean, default: true },
        minNights: { type: Number, default: 1, min: 1, max: 365 },
        maxNights: { type: Number, default: 30, min: 1, max: 365 },
      },
      // Weekly and monthly: any number of nights the guest picks on the calendar, at their own nightly rate
      weekly: {
        enabled: { type: Boolean, default: false },
        minNights: { type: Number, default: 7, min: 1, max: 365 },
        maxNights: { type: Number, default: 365, min: 1, max: 365 },
        pricePerNightPaise: paise,
      },
      monthly: {
        enabled: { type: Boolean, default: false },
        minNights: { type: Number, default: 28, min: 1, max: 365 },
        maxNights: { type: Number, default: 365, min: 1, max: 365 },
        pricePerNightPaise: paise,
      },
      // Older villas may still hold these two; guests can no longer book them
      dayUse: {
        enabled: { type: Boolean, default: false },
        packages: {
          type: [{ name: { type: String, required: true, trim: true, maxlength: 40 }, startTime: hhmm('10:00'), endTime: hhmm('18:00'), pricePaise: paise, maxGuests: { type: Number, default: 0, min: 0 } }],
          default: [],
          validate: maxItems(10),
        },
      },
      hourly: {
        enabled: { type: Boolean, default: false },
        openTime: hhmm('09:00'),
        closeTime: hhmm('21:00'),
        startStepMinutes: { type: Number, default: 60, min: 15, max: 240 },
        // Pay-per-hour: the guest picks any whole number of hours between minHours and maxHours
        pricePerHourPaise: paise,
        minHours: { type: Number, default: 1, min: 1, max: 24 },
        maxHours: { type: Number, default: 12, min: 1, max: 24 },
        durations: {
          type: [{ minutes: { type: Number, required: true, min: 30, max: 720 }, pricePaise: paise, _id: false }],
          default: [],
          validate: maxItems(8),
        },
      },
    },

    // Short lease that serialises bookings on one villa, so two guests can never take the same time
    calendarLockUntil: { type: Date, default: null },
    calendarLockToken: { type: String, default: '' },

    status: { type: String, enum: HOTEL_STATUSES, default: 'Pending', index: true },
  },
  { timestamps: true }
)

hotelSchema.plugin(codePlugin, { prefix: 'HT' })
hotelSchema.index({ geo: '2dsphere' }, { sparse: true })
hotelSchema.index({ 'verification.status': 1 })

// status (public visibility) and listingStatus (workflow) always move together: whichever one was
// changed decides the other, and a legacy villa with no listingStatus gets one.
hotelSchema.pre('validate', function () {
  if (!this.geo?.coordinates?.length) this.geo = undefined
  if (!this.listingStatus) {
    this.listingStatus = STATUS_TO_LISTING[this.status] || 'Pending Approval'
  } else if (this.isModified('status') && !this.isModified('listingStatus')) {
    this.listingStatus = STATUS_TO_LISTING[this.status] || this.listingStatus
  } else {
    this.status = LISTING_TO_STATUS[this.listingStatus] || 'Pending'
  }
})

hotelSchema.plugin(adminLive, { scope: 'hotels' })
// The Home page lists villas, so any change to one clears the kept Home answer
for (const hook of ['save', 'updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete']) hotelSchema.post(hook, () => forgetHome())
export default mongoose.models.HotelProperty || mongoose.model('HotelProperty', hotelSchema, 'hotel_properties')
