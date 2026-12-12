import mongoose from 'mongoose'

// A chat message that was blocked because it tried to share contact details. Admin reviews these.
const chatViolationSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelConversation', required: true, index: true },
    side: { type: String, enum: ['USER', 'OWNER'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', required: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true },
    villa: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty' },
    text: { type: String, default: '' },
    rule: { type: String, default: '' },
    strike: { type: Number, default: 1 },
    muted: { type: Boolean, default: false },
  },
  { timestamps: true }
)

export default mongoose.models.HotelChatViolation || mongoose.model('HotelChatViolation', chatViolationSchema, 'hotel_chat_violation')
