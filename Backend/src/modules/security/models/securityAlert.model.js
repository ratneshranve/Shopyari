import mongoose from 'mongoose';

const channelSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ['pending', 'sent', 'failed', 'skipped'], default: 'pending' },
    reason: { type: String, default: '' },
    at: { type: Date, default: null },
  },
  { _id: false },
);

/** A scan where the stranger picked a reason and pressed Send. */
const securityAlertSchema = new mongoose.Schema(
  {
    alertNo: { type: String, required: true, unique: true },
    tagId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    scanEventId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityScanEvent', default: null },
    reasonKey: { type: String, required: true },
    reasonLabel: { type: String, required: true },
    severity: { type: String, enum: ['low', 'high', 'critical'], default: 'low' },
    note: { type: String, default: '', maxlength: 280 },
    ipHash: { type: String, default: '' },
    // Client-generated key so a double-tap or network retry creates one alert.
    idemKey: { type: String, default: undefined },
    status: { type: String, enum: ['new', 'seen', 'resolved', 'spam'], default: 'new', index: true },
    channels: {
      push: { type: channelSchema, default: () => ({}) },
      sms: { type: channelSchema, default: () => ({}) },
      whatsapp: { type: channelSchema, default: () => ({}) },
    },
    seenAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

securityAlertSchema.index({ ownerId: 1, createdAt: -1 });
securityAlertSchema.index({ tagId: 1, createdAt: -1 });
securityAlertSchema.index(
  { tagId: 1, idemKey: 1 },
  { unique: true, partialFilterExpression: { idemKey: { $type: 'string' } } },
);

export const SecurityAlert = mongoose.model('SecurityAlert', securityAlertSchema, 'security_alerts');
