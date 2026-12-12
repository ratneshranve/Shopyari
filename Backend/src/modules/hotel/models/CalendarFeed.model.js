import mongoose from 'mongoose'

export const FEED_PLATFORMS = ['airbnb', 'booking_com', 'makemytrip', 'google', 'other']
export const FEED_STATUSES = ['pending', 'active', 'error', 'disabled']

// One external iCal calendar connected to one villa. The URL is a credential for some providers (Google's secret
// address), so it is stored encrypted and never returned by the API; urlHash only detects duplicates.
const feedSchema = new mongoose.Schema(
  {
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    platform: { type: String, enum: FEED_PLATFORMS, default: 'other' },
    urlEncrypted: { type: String, required: true, select: false },
    urlHash: { type: String, required: true },
    urlHost: { type: String, default: '' }, // shown to the owner instead of the secret URL
    status: { type: String, enum: FEED_STATUSES, default: 'pending' },
    // The owner also added the Zomzo Hotel export link on that platform, so our own bookings may come back as "echoes"
    exportLinked: { type: Boolean, default: false },

    lastAttemptAt: Date,
    lastSyncedAt: Date, // last COMPLETE, successful sync
    nextSyncAt: { type: Date, default: Date.now },
    lastManualSyncAt: Date,
    consecutiveFailures: { type: Number, default: 0 },
    lastError: { type: String, default: '' }, // a short code (TIMEOUT, HTTP_404...), never raw network text
    lastErrorAt: Date,
    eventCount: { type: Number, default: 0 },
    invalidEvents: { type: Number, default: 0 },
    unusualChange: { type: Boolean, default: false },
    silentNext: { type: Boolean, default: false }, // the next successful sync is an import: no per-event alerts

    errorNotifiedAt: Date,
    staleNotifiedAt: Date,

    // One sync of a feed at a time, across every server
    syncLockUntil: { type: Date, default: null },
    syncLockToken: { type: String, default: '', select: false },
  },
  { timestamps: true }
)

feedSchema.index({ villa: 1, urlHash: 1 }, { unique: true })
feedSchema.index({ status: 1, nextSyncAt: 1 })

export default mongoose.models.HotelCalendarFeed || mongoose.model('HotelCalendarFeed', feedSchema, 'hotel_calendar_feed')
