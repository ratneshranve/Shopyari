import mongoose from 'mongoose'

export const CONFLICT_KINDS = ['confirmed_booking', 'active_hold']
export const OPEN_CONFLICT = ['open', 'acknowledged']
export const CONFLICT_STATUSES = [...OPEN_CONFLICT, 'resolved', 'auto_resolved', 'dismissed']
export const CONFLICT_ACTIONS = ['keep_internal', 'cancel_internal', 'false_positive']

// An imported external booking that overlaps an Zomzo Hotel booking or a live hold. Nothing is overwritten or cancelled
// automatically: the owner or an admin decides, and every step is kept in `history`.
const conflictSchema = new mongoose.Schema(
  {
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true },
    feed: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelCalendarFeed', required: true },
    externalEvent: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelExternalCalendarEvent', required: true },
    internalBooking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBooking', required: true },
    kind: { type: String, enum: CONFLICT_KINDS, required: true },
    overlapStart: { type: Date, required: true },
    overlapEnd: { type: Date, required: true },
    status: { type: String, enum: CONFLICT_STATUSES, default: 'open' },
    resolution: { action: String, note: { type: String, default: '' }, by: String, at: Date },
    escalatedAt: Date, // an admin was told it is still open close to check-in
    reminderAt: Date,
    history: {
      type: [{ at: { type: Date, default: Date.now }, actorType: String, actorId: mongoose.Schema.Types.ObjectId, action: String, note: { type: String, default: '' }, _id: false }],
      default: [],
    },
  },
  { timestamps: true }
)

conflictSchema.index({ ownerId: 1, status: 1, createdAt: -1 })
conflictSchema.index({ villa: 1, status: 1 })
conflictSchema.index({ internalBooking: 1, externalEvent: 1 }, { unique: true, partialFilterExpression: { status: { $in: OPEN_CONFLICT } } })

export default mongoose.models.HotelCalendarConflict || mongoose.model('HotelCalendarConflict', conflictSchema, 'hotel_calendar_conflict')
