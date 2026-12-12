import { logger } from '../../../utils/logger.js';
import { isModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityScanEvent } from '../models/securityScanEvent.model.js';
import { SecurityAlert } from '../models/securityAlert.model.js';
import { SecurityDriverLink } from '../models/securityDriverLink.model.js';
import { SecurityDutySession } from '../models/securityDutySession.model.js';
import { normalizeTagCode, isWellFormedTagCode, hashValue } from '../utils/code.util.js';
import { getSettings, reasonsForAssetType, listReasons, nextSequence } from './settings.service.js';
import { dispatchAlert } from './notify.service.js';
import { brandName } from '../../../core/brand/brand.service.js';

/**
 * The public, unauthenticated surface: what a stranger sees when they scan.
 *
 * Rule one: the response never contains anything that identifies the owner —
 * no name, phone, photo, plate or child detail. Only the asset type and the
 * label the owner chose to make public.
 */

const TYPE_TITLES = { self: 'Person', vehicle: 'Vehicle', person: 'Family member', item: 'Item' };
const DEDUPE_WINDOW_MS = 2 * 60 * 1000;
const IP_ALERTS_PER_HOUR = 5;

const fingerprint = (req) => ({
  ipHash: hashValue(req.ip),
  uaHash: hashValue(req.get('user-agent') || ''),
});

/** Inactive, unknown and malformed codes all look the same from outside. */
const INACTIVE = { state: 'inactive' };

/** A QR still waiting for admin approval behaves exactly like an unknown one. */
const resolveTag = async (rawCode) => {
  const code = normalizeTagCode(rawCode);
  if (!isWellFormedTagCode(code)) return null;
  const tag = await SecurityTag.findOne({ code }).lean();
  return tag && isTagApproved(tag) ? tag : null;
};

export const getPublicTag = async (rawCode, req) => {
  const settings = await getSettings();
  const brand = { brandName: settings.publicPage?.brandName || `${brandName()} QR Security`, supportText: settings.publicPage?.supportText };

  // A printed sticker must never land on a confusing error; a switched-off
  // module gets a calm "unavailable" page instead.
  if (!(await isModuleEnabled('security'))) return { state: 'unavailable', ...brand };

  const tag = await resolveTag(rawCode);
  if (!tag || tag.status === 'revoked') return { ...INACTIVE, ...brand };

  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).select('type label').lean();
  if (!asset) return { ...INACTIVE, ...brand };

  if (tag.status === 'paused') {
    return { state: 'paused', type: asset.type, typeTitle: TYPE_TITLES[asset.type], ...brand };
  }

  // Record the scan without making the stranger wait for it.
  const { ipHash, uaHash } = fingerprint(req);
  SecurityScanEvent.create({ tagId: tag._id, assetId: asset._id, ownerId: tag.ownerId, ipHash, uaHash })
    .then((scan) => SecurityTag.updateOne({ _id: tag._id }, { $inc: { scanCount: 1 }, $set: { lastScannedAt: scan.at } }))
    .catch((error) => logger.warn(`[security] scan record failed: ${error.message}`));

  const reasons = await reasonsForAssetType(asset.type);
  return {
    state: 'active',
    type: asset.type,
    typeTitle: TYPE_TITLES[asset.type],
    label: asset.label,
    reasons: reasons.map((r) => ({
      key: r.key,
      label: r.label,
      hint: r.hint,
      emoji: r.emoji,
      severity: r.severity,
      noteRequired: r.noteRequired,
    })),
    ...brand,
  };
};

export const createPublicAlert = async (rawCode, body, req) => {
  // Honeypot: a hidden field only bots fill in. Pretend it worked.
  if (body.website) return { sent: true };

  if (!(await isModuleEnabled('security'))) return { sent: false, state: 'unavailable' };

  const tag = await resolveTag(rawCode);
  if (!tag || tag.status !== 'active') return { sent: false, state: tag?.status === 'paused' ? 'paused' : 'inactive' };

  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).lean();
  if (!asset) return { sent: false, state: 'inactive' };

  const reason = (await listReasons()).find((r) => r.key === body.reasonKey && r.assetTypes.includes(asset.type));
  if (!reason) return { sent: false, error: 'Please choose a reason' };
  const note = String(body.note || '').trim();
  if (reason.noteRequired && note.length < 3) return { sent: false, error: 'Please add a short note' };

  const { ipHash } = fingerprint(req);
  const settings = await getSettings();

  // Idempotent retry: same key → same answer, no second alert.
  if (body.idemKey) {
    const existing = await SecurityAlert.findOne({ tagId: tag._id, idemKey: body.idemKey }).select('_id').lean();
    if (existing) return { sent: true };
  }

  // Same tag, same reason, same scanner within two minutes = one alert.
  const duplicate = await SecurityAlert.exists({
    tagId: tag._id,
    reasonKey: reason.key,
    ipHash,
    createdAt: { $gte: new Date(Date.now() - DEDUPE_WINDOW_MS) },
  });
  if (duplicate) return { sent: true };

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [tagAlertsLastHour, ipAlertsLastHour] = await Promise.all([
    SecurityAlert.countDocuments({ tagId: tag._id, createdAt: { $gte: hourAgo } }),
    SecurityAlert.countDocuments({ ipHash, createdAt: { $gte: hourAgo } }),
  ]);
  if (tagAlertsLastHour >= settings.limits.maxAlertsPerTagPerHour) {
    return { sent: false, error: 'The owner has already been alerted several times. Please try again later.' };
  }
  if (ipAlertsLastHour >= IP_ALERTS_PER_HOUR) {
    return { sent: false, error: 'Too many alerts from this device. Please try again later.' };
  }

  let alert;
  try {
    alert = await SecurityAlert.create({
      alertNo: await nextSequence('security_alert', 'ALT'),
      tagId: tag._id,
      assetId: asset._id,
      ownerId: tag.ownerId,
      reasonKey: reason.key,
      reasonLabel: reason.label,
      severity: reason.severity,
      note: note.slice(0, 280),
      ipHash,
      idemKey: body.idemKey || undefined,
    });
  } catch (error) {
    if (error?.code === 11000) return { sent: true }; // concurrent retry with the same key
    throw error;
  }

  SecurityTag.updateOne({ _id: tag._id }, { $inc: { alertCount: 1 } }).catch(() => {});
  SecurityScanEvent.findOneAndUpdate(
    { tagId: tag._id, ipHash, resultedInAlert: false },
    { $set: { resultedInAlert: true } },
    { sort: { at: -1 } },
  ).catch(() => {});

  // Vehicles: also tell whoever is driving it right now.
  let onDutyDriverIds = [];
  if (asset.type === 'vehicle' && asset.alertPrefs?.notifyOnDutyDriver !== false) {
    const sessions = await SecurityDutySession.find({ vehicleAssetId: asset._id, endedAt: null }).select('driverUserId linkId').lean();
    const activeLinks = await SecurityDriverLink.find({ _id: { $in: sessions.map((s) => s.linkId) }, status: 'active' }).select('_id').lean();
    const ok = new Set(activeLinks.map((l) => String(l._id)));
    onDutyDriverIds = sessions.filter((s) => ok.has(String(s.linkId))).map((s) => String(s.driverUserId));
  }

  // Fan-out runs after we answer, so a slow SMS gateway never delays the scanner.
  setImmediate(() => {
    dispatchAlert({ alert: alert.toObject(), asset, onDutyDriverIds }).catch((error) =>
      logger.error(`[security] alert dispatch failed for ${alert.alertNo}: ${error.message}`),
    );
  });

  return { sent: true, severity: reason.severity };
};
