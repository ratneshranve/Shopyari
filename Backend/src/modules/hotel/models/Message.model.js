import mongoose from 'mongoose'

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelConversation', required: true, index: true },
    from: { type: String, enum: ['USER', 'OWNER'], required: true },
    text: { type: String, required: true, trim: true, maxlength: 1000 },
    hidden: { type: Boolean, default: false }, // true when contact details were removed from the text
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)
messageSchema.index({ conversation: 1, createdAt: -1 })

export default mongoose.models.HotelMessage || mongoose.model('HotelMessage', messageSchema, 'hotel_message')
