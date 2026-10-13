import mongoose from 'mongoose';

/**
 * Owner ↔ hired driver. A link, not a role: one person can be an owner in their
 * own account and somebody else's driver at the same time.
 *
 * Deliberately unrelated to core/models/driver.model.js (the delivery fleet), so
 * a family chauffeur can never become eligible for food or taxi dispatch.
 */
export const LOCATION_CONSENT_VERSION = 1;

const securityDriverLinkSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    driverUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', default: null, index: true },
    invitePhone: { type: String, required: true, index: true }, // last 10 digits
    driverName: { type: String, required: true, trim: true, maxlength: 60 },
    photoUrl: { type: String, default: '' },
    vehicleAssetIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset' }],
    status: {
      type: String,
      enum: ['invited', 'active', 'suspended', 'revoked', 'declined', 'left'],
      default: 'invited',
      index: true,
    },
    consent: {
      version: { type: Number, default: null },
      acceptedAt: { type: Date, default: null },
    },
    passSecret: { type: String, required: true, select: false }, // encrypted
    onDuty: { type: Boolean, default: false },
    activeSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityDutySession', default: null },
    lastLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      accuracyM: { type: Number, default: null },
      heading: { type: Number, default: null },
      speed: { type: Number, default: null },
      at: { type: Date, default: null },
    },
    lastPassVerifiedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// One live relationship per owner + phone.
securityDriverLinkSchema.index(
  { ownerId: 1, invitePhone: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['invited', 'active', 'suspended'] } },
    name: 'one_open_link_per_owner_phone',
  },
);

export const SecurityDriverLink = mongoose.model(
  'SecurityDriverLink',
  securityDriverLinkSchema,
  'security_driver_links',
);
