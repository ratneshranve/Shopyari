import mongoose from 'mongoose';

/** A stretch of time when a driver chose to share their location with an owner. */
const securityDutySessionSchema = new mongoose.Schema(
  {
    linkId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityDriverLink', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    driverUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    vehicleAssetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', default: null },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null, index: true },
    endReason: { type: String, enum: ['manual', 'stale', 'revoked', 'left', null], default: null },
    lastPointAt: { type: Date, default: null },
    distanceM: { type: Number, default: 0 },
    pointCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

securityDutySessionSchema.index({ linkId: 1, startedAt: -1 });

export const SecurityDutySession = mongoose.model(
  'SecurityDutySession',
  securityDutySessionSchema,
  'security_duty_sessions',
);
