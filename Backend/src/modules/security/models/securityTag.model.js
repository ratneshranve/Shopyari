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
    /**
     * Admin approval. A new QR stays 'pending' (no QR shown to the owner, scans
     * look inactive) until an admin approves it. No schema default on purpose:
     * tags issued before approval existed have no value and count as approved,
     * and a default would flip them to pending the first time one is saved.
     */
    review: {
      status: { type: String, enum: ['pending', 'approved', 'rejected'] },
      note: { type: String, default: undefined },
      at: { type: Date, default: undefined },
      by: { type: mongoose.Schema.Types.ObjectId, default: undefined },
    },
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

securityTagSchema.index({ 'review.status': 1, createdAt: -1 });

/** Missing review = issued before approval existed = approved. */
export const isTagApproved = (tag) => !tag?.review?.status || tag.review.status === 'approved';

export const SecurityTag =mongoose.model('SecurityTag', securityTagSchema, 'security_tags');
