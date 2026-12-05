import mongoose from 'mongoose';
import { NotFoundError, ValidationError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityAlert } from '../models/securityAlert.model.js';
import { SecurityScanEvent } from '../models/securityScanEvent.model.js';
import { SecurityDriverLink } from '../models/securityDriverLink.model.js';
import { normalizeTagCode, formatTagCode, normalizePhone, phoneVariants } from '../utils/code.util.js';
import { isSmsConfigured, isWhatsAppConfigured } from '../security.config.js';
import { notifyUser } from './notify.service.js';

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const page = (q) => {
  const limit = Math.min(Math.max(Number(q.limit) || 25, 1), 100);
  const p = Math.max(Number(q.page) || 1, 1);
  return { limit, skip: (p - 1) * limit, page: p };
};

// Days are bucketed in India time, so "today" on the chart matches the admin's clock
// (a UTC bucket would put everything after 18:30 IST into tomorrow).
const STATS_TZ = process.env.SECURITY_STATS_TZ || 'Asia/Kolkata';
const tzDayKey = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: STATS_TZ }); // YYYY-MM-DD

export const getStats = async () => {
  const dayKeys = Array.from({ length: 14 }, (_, i) => tzDayKey(Date.now() - (13 - i) * 864e5));
  // Start a day early and let the key filter trim it — avoids offset arithmetic.
  const since = new Date(new Date(`${dayKeys[0]}T00:00:00Z`).getTime() - 864e5);
  const dayKey = { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: STATS_TZ } };

  const [assetsByType, owners, activeTags, alertsBySeverity, openAlerts, drivers, onDuty, scansDaily, alertsDaily, channelFailures, pendingReview] =
    await Promise.all([
      SecurityAsset.aggregate([{ $match: { status: 'active' } }, { $group: { _id: '$type', n: { $sum: 1 } } }]),
      SecurityAsset.distinct('ownerId', { status: 'active' }).then((r) => r.length),
      SecurityTag.countDocuments({ status: 'active' }),
      SecurityAlert.aggregate([{ $group: { _id: '$severity', n: { $sum: 1 } } }]),
      SecurityAlert.countDocuments({ status: 'new' }),
      SecurityDriverLink.countDocuments({ status: 'active' }),
      SecurityDriverLink.countDocuments({ status: 'active', onDuty: true }),
      SecurityScanEvent.aggregate([{ $match: { at: { $gte: since } } }, { $group: { _id: dayKey, n: { $sum: 1 } } }]),
      SecurityAlert.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: STATS_TZ } }, n: { $sum: 1 } } },
      ]),
      SecurityAlert.countDocuments({ $or: [{ 'channels.sms.status': 'failed' }, { 'channels.whatsapp.status': 'failed' }] }),
      SecurityTag.countDocuments({ 'review.status': 'pending', status: { $ne: 'revoked' } }),
    ]);

  const scanMap = new Map(scansDaily.map((d) => [d._id, d.n]));
  const alertMap = new Map(alertsDaily.map((d) => [d._id, d.n]));
  const days = dayKeys.map((key) => ({ day: key, scans: scanMap.get(key) || 0, alerts: alertMap.get(key) || 0 }));

  const byType = Object.fromEntries(assetsByType.map((a) => [a._id, a.n]));
  return {
    owners,
    activeTags,
    assets: { self: byType.self || 0, vehicle: byType.vehicle || 0, person: byType.person || 0, item: byType.item || 0 },
    alerts: Object.fromEntries(alertsBySeverity.map((a) => [a._id, a.n])),
    openAlerts,
    drivers,
    onDuty,
    channelFailures,
    pendingReview,
    daily: days,
    providers: { sms: isSmsConfigured(), whatsapp: isWhatsAppConfigured() },
  };
};

/** Search by tag code, asset number, plate, label, or owner phone. */
export const listTags = async (q = {}) => {
  const { limit, skip, page: p } = page(q);
  const term = String(q.search || '').trim();
  const assetFilter = {};
  if (q.type) assetFilter.type = q.type;

  let tagFilter = {};
  if (q.status) tagFilter.status = q.status;
  if (q.review === 'pending' || q.review === 'rejected') tagFilter['review.status'] = q.review;
  else if (q.review === 'approved') tagFilter.$or = [{ 'review.status': 'approved' }, { 'review.status': { $exists: false } }];

  if (term) {
    const code = normalizeTagCode(term);
    const phone = normalizePhone(term);
    const ors = [
      { assetNo: new RegExp(`^${escapeRegex(term)}`, 'i') },
      { label: new RegExp(escapeRegex(term), 'i') },
      { 'vehicle.plateNo': new RegExp(escapeRegex(term.replace(/\s/g, '')), 'i') },
    ];
    if (phone) {
      const users = await FoodUser.find({ phone: { $in: phoneVariants(phone) } }).select('_id').lean();
      if (users.length) ors.push({ ownerId: { $in: users.map((u) => u._id) } });
    }
    const byCode = code.length >= 4 ? await SecurityTag.find({ code: new RegExp(`^${escapeRegex(code)}`) }).select('assetId').limit(50).lean() : [];
    if (byCode.length) ors.push({ _id: { $in: byCode.map((t) => t.assetId) } });
    assetFilter.$or = ors;
  }

  const assets = await SecurityAsset.find(assetFilter).select('_id').limit(2000).lean();
  tagFilter = { ...tagFilter, assetId: { $in: assets.map((a) => a._id) } };

  const [rows, total] = await Promise.all([
    SecurityTag.find(tagFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('assetId', 'type label assetNo vehicle.plateNo status')
      .populate('ownerId', 'name phone')
      .lean(),
    SecurityTag.countDocuments(tagFilter),
  ]);

  return {
    total,
    page: p,
    tags: rows.map((t) => ({
      id: String(t._id),
      code: t.code,
      displayCode: formatTagCode(t.code),
      status: t.status,
      review: isTagApproved(t) ? 'approved' : t.review.status,
      reviewNote: t.review?.note || '',
      revokedReason: t.revokedReason,
      scanCount: t.scanCount,
      alertCount: t.alertCount,
      spamCount: t.spamCount,
      lastScannedAt: t.lastScannedAt,
      createdAt: t.createdAt,
      asset: t.assetId ? { id: String(t.assetId._id), type: t.assetId.type, label: t.assetId.label, assetNo: t.assetId.assetNo, plateNo: t.assetId.vehicle?.plateNo, status: t.assetId.status } : null,
      owner: t.ownerId ? { id: String(t.ownerId._id), name: t.ownerId.name || '', phone: t.ownerId.phone || '' } : null,
    })),
  };
};

export const adminSetTagStatus = async (tagId, status, reqUser) => {
  const tag = await SecurityTag.findById(tagId);
  if (!tag) throw new NotFoundError('Tag not found');
  const before = tag.status;
  tag.status = status;
  if (status === 'revoked') tag.revokedReason = 'admin';
  await tag.save();
  recordAudit({ module: 'security', entityType: 'SecurityTag', entityId: tag._id, action: `admin_${status}`, before: { status: before }, after: { status }, reqUser });
  return { id: String(tag._id), status: tag.status };
};

const REVIEW_TEXT = {
  approved: { title: 'Your QR is approved', message: 'It is live now. Download and print your sticker.' },
  rejected: { title: 'Your QR was not approved', message: 'Open QR Security to see why.' },
};

/** Approve or reject a QR waiting for review; the owner is told either way. */
export const adminReviewTag = async (tagId, { decision, note }, reqUser) => {
  const tag = await SecurityTag.findById(tagId);
  if (!tag) throw new NotFoundError('Tag not found');
  if (tag.status === 'revoked') throw new ValidationError('This tag is revoked');
  const status = decision === 'approve' ? 'approved' : 'rejected';
  const before = isTagApproved(tag) ? 'approved' : tag.review.status;
  tag.review = { status, note: status === 'rejected' ? note || '' : '', at: new Date(), by: reqUser?.userId || undefined };
  await tag.save();
  recordAudit({ module: 'security', entityType: 'SecurityTag', entityId: tag._id, action: `admin_review_${status}`, before: { review: before }, after: { review: status, note }, reqUser });

  if (before !== status) {
    const text = REVIEW_TEXT[status];
    notifyUser({
      userId: tag.ownerId,
      source: 'SECURITY_TAG_REVIEW',
      title: text.title,
      message: status === 'rejected' && note ? `${note}` : text.message,
      link: `/security/tags/${tag.assetId}`,
      event: 'security:tag-review',
      payload: { assetId: String(tag.assetId), review: status },
    }).catch(() => {});
  }
  return { id: String(tag._id), review: status };
};

export const listAllAlerts = async (q = {}) => {
  const { limit, skip, page: p } = page(q);
  const filter = {};
  if (q.severity) filter.severity = q.severity;
  if (q.status) filter.status = q.status;
  if (q.failed === 'true') filter.$or = [{ 'channels.sms.status': 'failed' }, { 'channels.whatsapp.status': 'failed' }];
  const [rows, total] = await Promise.all([
    SecurityAlert.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('assetId', 'type label assetNo')
      .populate('ownerId', 'name phone')
      .lean(),
    SecurityAlert.countDocuments(filter),
  ]);
  return {
    total,
    page: p,
    alerts: rows.map((a) => ({
      id: String(a._id),
      alertNo: a.alertNo,
      reasonLabel: a.reasonLabel,
      severity: a.severity,
      note: a.note,
      status: a.status,
      channels: a.channels,
      createdAt: a.createdAt,
      asset: a.assetId ? { type: a.assetId.type, label: a.assetId.label, assetNo: a.assetId.assetNo } : null,
      owner: a.ownerId ? { name: a.ownerId.name || '', phone: a.ownerId.phone || '' } : null,
    })),
  };
};

/** Tags owners keep marking as spam, and scanner fingerprints sending the most alerts. */
export const getAbuse = async () => {
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [spammedTags, noisyIps] = await Promise.all([
    SecurityTag.find({ spamCount: { $gt: 0 } })
      .sort({ spamCount: -1 })
      .limit(25)
      .populate('assetId', 'type label assetNo')
      .populate('ownerId', 'name phone')
      .lean(),
    SecurityAlert.aggregate([
      { $match: { createdAt: { $gte: weekAgo }, ipHash: { $ne: '' } } },
      { $group: { _id: '$ipHash', alerts: { $sum: 1 }, spam: { $sum: { $cond: [{ $eq: ['$status', 'spam'] }, 1, 0] } }, tags: { $addToSet: '$tagId' }, last: { $max: '$createdAt' } } },
      { $match: { $or: [{ alerts: { $gte: 5 } }, { spam: { $gte: 1 } }] } },
      { $sort: { spam: -1, alerts: -1 } },
      { $limit: 25 },
    ]),
  ]);
  return {
    spammedTags: spammedTags.map((t) => ({
      id: String(t._id),
      displayCode: formatTagCode(t.code),
      status: t.status,
      spamCount: t.spamCount,
      alertCount: t.alertCount,
      asset: t.assetId ? { type: t.assetId.type, label: t.assetId.label, assetNo: t.assetId.assetNo } : null,
      owner: t.ownerId ? { name: t.ownerId.name || '', phone: t.ownerId.phone || '' } : null,
    })),
    noisyScanners: noisyIps.map((r) => ({
      fingerprint: `${r._id.slice(0, 8)}…`,
      alerts: r.alerts,
      spam: r.spam,
      tags: r.tags.length,
      last: r.last,
    })),
  };
};

export const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ''));
