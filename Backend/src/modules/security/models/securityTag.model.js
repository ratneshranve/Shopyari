import mongoose from 'mongoose';

/**
 * The QR itself. An asset has exactly one `active` or `paused` tag at a time;
 * rotating revokes the old code so a lost or copied sticker goes inert at once.
 */
const securityTagSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    status: { type: String, enum: ['active', 'paused', 'revoked'], default: 'active', index: true },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', default: null },
    revokedReason: { type: String, default: '' },
    printedAt: { type: Date, default: null },
    lastScannedAt: { type: Date, default: null },
    scanCount: { type: Number, default: 0 },
    alertCount: { type: Number, default: 0 },
    spamCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const SecurityTag = mongoose.model('SecurityTag', securityTagSchema, 'security_tags');
