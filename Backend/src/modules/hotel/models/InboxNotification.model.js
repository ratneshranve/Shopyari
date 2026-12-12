import mongoose from 'mongoose'

const INBOX_DAYS = 90

// A notification in one person's inbox (a guest or a hotel). The guest and hotel apps read these.
const inboxSchema = new mongoose.Schema(
  {
    ownerType: { type: String, enum: ['USER', 'HOTEL', 'OWNER', 'ADMIN'], required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    link: { type: String, default: '', trim: true },
    category: { type: String, default: 'broadcast' },
    broadcast: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBroadcastNotification', index: true },
    readAt: { type: Date, default: null },
    // The same event can only reach the same person once (a retry, a repeated job or a double click makes no second one)
    eventKey: { type: String, default: undefined },
    // What happened to the push for this message: sent, no-device (nobody had notifications on), failed or off
    push: {
      status: { type: String, enum: ['sent', 'no-device', 'failed', 'off'] },
      devices: Number,
      sent: Number,
      failed: Number,
      attempts: Number,
      error: String,
      at: Date,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

inboxSchema.index({ ownerType: 1, ownerId: 1, createdAt: -1 })
inboxSchema.index({ ownerType: 1, ownerId: 1, eventKey: 1 }, { unique: true, partialFilterExpression: { eventKey: { $type: 'string' } } })
inboxSchema.index({ createdAt: 1 }, { expireAfterSeconds: INBOX_DAYS * 24 * 60 * 60 })

export default mongoose.models.HotelInboxNotification || mongoose.model('HotelInboxNotification', inboxSchema, 'hotel_inbox_notification')
