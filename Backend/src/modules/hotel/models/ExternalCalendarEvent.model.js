import mongoose from 'mongoose'

export const EVENT_STATES = ['active', 'cancelled', 'missing', 'removed', 'past']

// One VEVENT of an external feed. `missing` means a complete fetch did not contain it; it is only treated as
// deleted (`removed`) after it stays missing across several complete fetches. Only active and missing events block the villa.
const eventSchema = new mongoose.Schema(
  {
    feed: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelCalendarFeed', required: true },
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true },
    uid: { type: String, required: true },
    recurrenceId: { type: String, default: '' },
    // The dates as the feed wrote them, so the blocks can be recomputed if the villa's timezone or check-in time changes
    allDay: { type: Boolean, default: false },
    span: { type: String, enum: ['stay', 'days'], default: 'stay' }, // how an all-day event maps to times (see allDayToInstants)
    rawStart: { type: String, required: true },
    rawEnd: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    summary: { type: String, default: '', maxlength: 120 },
    state: { type: String, enum: EVENT_STATES, default: 'active' },
    missCount: { type: Number, default: 0 },
    contentHash: { type: String, default: '' },
    isEcho: { type: Boolean, default: false }, // a mirror of our own exported booking: no alerts, still blocks
    firstSeenAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
)

eventSchema.index({ feed: 1, uid: 1, recurrenceId: 1 }, { unique: true })
eventSchema.index({ villa: 1, state: 1, startAt: 1 })
// Old events disappear on their own a month after they end
eventSchema.index({ endAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 })

export default mongoose.models.HotelExternalCalendarEvent || mongoose.model('HotelExternalCalendarEvent', eventSchema, 'hotel_external_calendar_event')
