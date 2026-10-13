import mongoose from 'mongoose';

/**
 * Breadcrumbs for a duty session's route replay. Written at most every 15 s or
 * 50 m, and deleted automatically after 30 days — the driver was promised that
 * retention on the consent screen.
 */
export const LOCATION_RETENTION_DAYS = 30;

const securityLocationPointSchema = new mongoose.Schema(
  {
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityDutySession', required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    accuracyM: { type: Number, default: null },
    speed: { type: Number, default: null },
    at: { type: Date, required: true },
  },
  { versionKey: false },
);

securityLocationPointSchema.index({ sessionId: 1, at: 1 });
securityLocationPointSchema.index({ at: 1 }, { expireAfterSeconds: LOCATION_RETENTION_DAYS * 24 * 60 * 60 });

export const SecurityLocationPoint = mongoose.model(
  'SecurityLocationPoint',
  securityLocationPointSchema,
  'security_location_points',
);
