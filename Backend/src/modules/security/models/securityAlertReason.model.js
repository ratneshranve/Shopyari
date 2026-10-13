import mongoose from 'mongoose';

/**
 * The buttons a stranger sees on the scan page. Admin-managed, so wording and
 * severity can change without a deploy. Severity decides the channels:
 *   low → push, high → push + WhatsApp, critical → push + WhatsApp + SMS.
 */
const securityAlertReasonSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    hint: { type: String, default: '', trim: true, maxlength: 120 },
    emoji: { type: String, default: '', maxlength: 8 },
    assetTypes: { type: [String], default: ['self', 'vehicle', 'person', 'item'] },
    severity: { type: String, enum: ['low', 'high', 'critical'], default: 'low' },
    noteRequired: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const SecurityAlertReason = mongoose.model(
  'SecurityAlertReason',
  securityAlertReasonSchema,
  'security_alert_reasons',
);

export const DEFAULT_ALERT_REASONS = [
  { key: 'blocking', label: 'Vehicle is blocking / wrongly parked', hint: 'Ask the owner to move it', emoji: '🚧', assetTypes: ['vehicle'], severity: 'low', order: 10 },
  { key: 'lights_on', label: 'Lights on or window open', hint: 'Save their battery', emoji: '💡', assetTypes: ['vehicle'], severity: 'low', order: 20 },
  { key: 'towing', label: 'Vehicle is being towed', hint: 'Owner should come now', emoji: '🚨', assetTypes: ['vehicle'], severity: 'high', order: 30 },
  { key: 'accident', label: 'Damaged or in an accident', hint: 'Urgent', emoji: '💥', assetTypes: ['vehicle'], severity: 'critical', order: 40 },
  { key: 'found_person', label: 'I found this person — they need help', hint: 'Family will be alerted immediately', emoji: '🧒', assetTypes: ['person', 'self'], severity: 'critical', order: 10 },
  { key: 'medical', label: 'Medical emergency', hint: 'Also call 112', emoji: '🩺', assetTypes: ['person', 'self'], severity: 'critical', order: 20 },
  { key: 'found_item', label: 'I found this item / pet', hint: 'Help it get home', emoji: '📦', assetTypes: ['item'], severity: 'high', order: 10 },
  { key: 'other', label: 'Something else', hint: 'Write a short note', emoji: '💬', assetTypes: ['self', 'vehicle', 'person', 'item'], severity: 'low', noteRequired: true, order: 99 },
];
