import mongoose from 'mongoose'

// The secret link an external platform uses to read a villa's Zomzo Hotel calendar. Lookup is by hash;
// the token itself is kept encrypted only so the owner can copy the link again.
const exportSchema = new mongoose.Schema(
  {
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true, unique: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true, index: true },
    tokenHash: { type: String, required: true, index: true },
    tokenEnc: { type: String, required: true, select: false },
    rotatedAt: { type: Date, default: Date.now },
    revokedAt: { type: Date, default: null },
    lastFetchedAt: { type: Date, default: null },
    fetchCount: { type: Number, default: 0 },
  },
  { timestamps: true }
)

export default mongoose.models.HotelCalendarExport || mongoose.model('HotelCalendarExport', exportSchema, 'hotel_calendar_export')
