import mongoose from 'mongoose'

// One chat between a guest and the host of a villa. A guest has one chat per villa.
const conversationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true, index: true },
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true },
    lastText: { type: String, default: '' },
    lastAt: { type: Date, default: Date.now, index: true },
    lastFrom: { type: String, enum: ['USER', 'OWNER', ''], default: '' },
    unreadUser: { type: Number, default: 0 },
    unreadOwner: { type: Number, default: 0 },
    // contact-sharing guard: blocked messages per side, a mute after too many, and recent pieces of digits
    strikes: { USER: { type: Number, default: 0 }, OWNER: { type: Number, default: 0 } },
    mutedUntil: { USER: Date, OWNER: Date },
    trail: { USER: [{ _id: false, at: Date, d: String }], OWNER: [{ _id: false, at: Date, d: String }] },
    flagged: { type: Boolean, default: false },
  },
  { timestamps: true }
)
conversationSchema.index({ user: 1, villa: 1 }, { unique: true })

export default mongoose.models.HotelConversation || mongoose.model('HotelConversation', conversationSchema, 'hotel_conversation')
