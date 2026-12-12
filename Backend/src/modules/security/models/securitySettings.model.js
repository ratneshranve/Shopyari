import mongoose from 'mongoose';

/**
 * Admin-tunable limits and switches. The limits are also the hook for a future
 * paid plan: a subscription would just raise them per user.
 */
const securitySettingsSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: 'default', unique: true },
    limits: {
      maxAssetsPerUser: { type: Number, default: 20, min: 1, max: 500 },
      maxDriversPerOwner: { type: Number, default: 5, min: 0, max: 50 },
      maxAlertsPerTagPerHour: { type: Number, default: 6, min: 1, max: 100 },
      maxSmsPerOwnerPerDay: { type: Number, default: 10, min: 0, max: 200 },
    },
    channels: {
      sms: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
    },
    publicPage: {
      brandName: { type: String, default: '', maxlength: 60 }, // '' = "<app name> QR Security"
      supportText: {
        type: String,
        default: "The owner's phone number stays private. They are notified instantly.",
        maxlength: 200,
      },
    },
  },
  { timestamps: true },
);

export const SecuritySettings = mongoose.model('SecuritySettings', securitySettingsSchema, 'security_settings');
