import mongoose from 'mongoose';

/**
 * A one-time code an owner gives to their driver. The driver types it (or scans
 * its QR) in their own app, accepts location consent, and only then does a
 * SecurityDriverLink exist. Nothing about the driver is stored before that.
 *
 * Short-lived (24 h) and single-use; redeem attempts are rate-limited, so the
 * 40-bit code space cannot be brute-forced in its lifetime.
 */
export const INVITE_TTL_MS = 24 * 60 * 60 * 1000;

const securityDriverInviteSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    code: { type: String, required: true, unique: true },
    driverName: { type: String, required: true, trim: true, maxlength: 60 },
    photoUrl: { type: String, default: '' },
    vehicleAssetIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset' }],
    status: { type: String, enum: ['pending', 'used', 'cancelled'], default: 'pending', index: true },
    expiresAt: { type: Date, required: true },
    usedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null },
    linkId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityDriverLink', default: null },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Spent and expired invites are cleaned up a week after they lapse.
securityDriverInviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 24 * 60 * 60 });

export const SecurityDriverInvite = mongoose.model(
  'SecurityDriverInvite',
  securityDriverInviteSchema,
  'security_driver_invites',
);
