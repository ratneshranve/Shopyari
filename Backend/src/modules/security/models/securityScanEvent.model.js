import mongoose from 'mongoose';

/**
 * Someone opened a tag's public page. IP and user agent are stored only as
 * salted hashes — enough to spot abuse, not enough to identify the scanner.
 *
 * Location of the scan is deliberately not captured yet: how to locate a scan
 * (coarse IP area vs opt-in GPS on child tags) is an open product decision.
 */
const SCAN_RETENTION_DAYS = 180;

const securityScanEventSchema = new mongoose.Schema(
  {
    tagId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityTag', required: true, index: true },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'SecurityAsset', required: true, index: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true },
    ipHash: { type: String, default: '' },
    uaHash: { type: String, default: '' },
    resultedInAlert: { type: Boolean, default: false },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

securityScanEventSchema.index({ at: 1 }, { expireAfterSeconds: SCAN_RETENTION_DAYS * 24 * 60 * 60 });
securityScanEventSchema.index({ assetId: 1, at: -1 });

export const SecurityScanEvent = mongoose.model('SecurityScanEvent', securityScanEventSchema, 'security_scan_events');
