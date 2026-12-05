import QRCode from 'qrcode';
import { ValidationError, NotFoundError, ForbiddenError } from '../../../core/auth/errors.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { getIO, rooms } from '../../../config/socket.js';
import { logger } from '../../../utils/logger.js';
import { securityConfig } from '../security.config.js';
import { SecurityDriverLink, LOCATION_CONSENT_VERSION } from '../models/securityDriverLink.model.js';
import { SecurityDutySession } from '../models/securityDutySession.model.js';
import { SecurityLocationPoint } from '../models/securityLocationPoint.model.js';
import { SecurityAsset } from '../models/securityAsset.model.js';
import { SecurityTag, isTagApproved } from '../models/securityTag.model.js';
import { SecurityDriverInvite, INVITE_TTL_MS } from '../models/securityDriverInvite.model.js';
import {
  normalizePhone,
  normalizeTagCode,
  isWellFormedTagCode,
  formatTagCode,
  generateInviteCode,
  isWellFormedInviteCode,
  generatePassSecret,
  encryptSecret,
  decryptSecret,
  buildPassToken,
  parsePassToken,
  verifyPassSignature,
  currentPassStep,
  PASS_STEP_MS,
} from '../utils/code.util.js';
import { getSettings } from './settings.service.js';
import { notifyUser } from './notify.service.js';

export const watchRoom = (linkId) => rooms.securityWatch(linkId);

const OPEN_STATUSES = ['invited', 'active', 'suspended'];
const PERSIST_EVERY_MS = 15_000;
const PERSIST_EVERY_M = 50;
const LINK_LOCATION_EVERY_MS = 10_000;
const MAX_ACCURACY_M = 100;
const MAX_SPEED_MPS = 56; // ≈ 200 km/h — anything faster between two fixes is a GPS jump

const haversineM = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const emit = (room, event, payload) => {
  try {
    getIO()?.to(room).emit(event, payload);
  } catch (error) {
    logger.warn(`[security] emit ${event} failed: ${error.message}`);
  }
};

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

const serializeLink = (link, { vehicles = [], owner = null, forDriver = false } = {}) => ({
  id: String(link._id),
  driverName: link.driverName,
  phone: forDriver ? undefined : link.invitePhone,
  photoUrl: link.photoUrl || '',
  status: link.status,
  onDuty: Boolean(link.onDuty),
  activeSessionId: link.activeSessionId ? String(link.activeSessionId) : null,
  lastLocation: link.lastLocation?.at ? link.lastLocation : null,
  consentAcceptedAt: link.consent?.acceptedAt || null,
  lastPassVerifiedAt: link.lastPassVerifiedAt || null,
  vehicles: vehicles.map((v) => ({ id: String(v._id), label: v.label, plateNo: v.vehicle?.plateNo, kind: v.vehicle?.kind })),
  owner: owner ? { name: owner.name ? firstName(owner.name) : 'Your employer' } : undefined,
  createdAt: link.createdAt,
});

const vehiclesFor = async (links) => {
  const ids = [...new Set(links.flatMap((l) => (l.vehicleAssetIds || []).map(String)))];
  if (!ids.length) return new Map();
  const rows = await SecurityAsset.find({ _id: { $in: ids }, status: 'active' }).select('label vehicle').lean();
  return new Map(rows.map((r) => [String(r._id), r]));
};

const pickVehicles = (link, map) => (link.vehicleAssetIds || []).map((id) => map.get(String(id))).filter(Boolean);

const assertOwnedVehicles = async (ownerId, ids = []) => {
  if (!ids.length) return [];
  const count = await SecurityAsset.countDocuments({ _id: { $in: ids }, ownerId, type: 'vehicle', status: 'active' });
  if (count !== new Set(ids.map(String)).size) throw new ValidationError('Pick vehicles from your own list');
  return ids;
};

// =====================================================================
// Owner side
// =====================================================================

// ---------- Invite codes: the owner gives a code, the driver enters it ----------

const serializeInvite = async (invite, vehicles = []) => {
  const url = `${securityConfig.scanBaseUrl}/security/driver?code=${invite.code}`;
  return {
    id: String(invite._id),
    code: invite.code,
    displayCode: formatTagCode(invite.code),
    url,
    qrSvg: await QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#1C1A17', light: '#FFFFFF' } }),
    driverName: invite.driverName,
    photoUrl: invite.photoUrl || '',
    vehicles: vehicles.map((v) => ({ id: String(v._id), label: v.label, plateNo: v.vehicle?.plateNo, kind: v.vehicle?.kind })),
    expiresAt: invite.expiresAt,
    createdAt: invite.createdAt,
  };
};

const pendingInviteFilter = (ownerId) => ({ ownerId, status: 'pending', expiresAt: { $gt: new Date() } });

/** Issues a one-time code (valid 24 h) for the owner to hand to their driver. */
export const createInvite = async (ownerId, data, reqUser) => {
  const settings = await getSettings();
  const [openLinks, openInvites] = await Promise.all([
    SecurityDriverLink.countDocuments({ ownerId, status: { $in: OPEN_STATUSES } }),
    SecurityDriverInvite.countDocuments(pendingInviteFilter(ownerId)),
  ]);
  if (openLinks + openInvites >= settings.limits.maxDriversPerOwner) {
    throw new ValidationError(`You can add up to ${settings.limits.maxDriversPerOwner} drivers. Remove one or cancel an unused code first.`);
  }
  const vehicleAssetIds = await assertOwnedVehicles(ownerId, data.vehicleAssetIds);

  let invite = null;
  for (let attempt = 0; attempt < 5 && !invite; attempt += 1) {
    try {
      invite = await SecurityDriverInvite.create({
        ownerId,
        code: generateInviteCode(),
        driverName: data.driverName,
        photoUrl: data.photoUrl || '',
        vehicleAssetIds,
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }
  }
  if (!invite) throw new Error('Could not issue a unique invite code');

  recordAudit({ module: 'security', entityType: 'SecurityDriverInvite', entityId: invite._id, action: 'create', reqUser });
  const vmap = await vehiclesFor([invite]);
  return serializeInvite(invite.toObject(), pickVehicles(invite, vmap));
};

export const cancelInvite = async (ownerId, inviteId, reqUser) => {
  const invite = await SecurityDriverInvite.findOneAndUpdate(
    { _id: inviteId, ownerId, status: 'pending' },
    { $set: { status: 'cancelled' } },
    { new: true },
  );
  if (!invite) throw new NotFoundError('Code not found or already used');
  recordAudit({ module: 'security', entityType: 'SecurityDriverInvite', entityId: invite._id, action: 'cancel', reqUser });
  return { cancelled: true };
};

export const listDrivers = async (ownerId) => {
  const [links, invites] = await Promise.all([
    SecurityDriverLink.find({ ownerId, status: { $in: OPEN_STATUSES } }).sort({ onDuty: -1, createdAt: -1 }).lean(),
    SecurityDriverInvite.find(pendingInviteFilter(ownerId)).sort({ createdAt: -1 }).lean(),
  ]);
  const vmap = await vehiclesFor([...links, ...invites]);
  return {
    drivers: links.map((l) => serializeLink(l, { vehicles: pickVehicles(l, vmap) })),
    invites: await Promise.all(invites.map((i) => serializeInvite(i, pickVehicles(i, vmap)))),
  };
};

/** Same answer for unknown, used, cancelled and expired codes — nothing to probe. */
const loadRedeemableInvite = async (rawCode) => {
  const code = normalizeTagCode(rawCode);
  if (!isWellFormedInviteCode(code)) throw new ValidationError('That code is not valid. Check it with your employer.');
  const invite = await SecurityDriverInvite.findOne({ code, status: 'pending', expiresAt: { $gt: new Date() } });
  if (!invite) throw new ValidationError('That code is not valid or has expired. Ask your employer for a new one.');
  return invite;
};

/** Driver typed a code: show who they'd be working for before they consent. */
export const previewInvite = async (userId, rawCode) => {
  const invite = await loadRedeemableInvite(rawCode);
  if (String(invite.ownerId) === String(userId)) throw new ValidationError('This is your own code — give it to your driver.');
  const [owner, vmap] = await Promise.all([FoodUser.findById(invite.ownerId).select('name').lean(), vehiclesFor([invite])]);
  return {
    code: invite.code,
    employer: firstName(owner?.name) || 'Your employer',
    driverName: invite.driverName,
    vehicles: pickVehicles(invite, vmap).map((v) => ({ id: String(v._id), label: v.label, kind: v.vehicle?.kind })),
    expiresAt: invite.expiresAt,
    consentVersion: LOCATION_CONSENT_VERSION,
  };
};

/** Driver accepted with consent: the code is spent and the link is live. */
export const redeemInvite = async (userId, rawCode, consentVersion, reqUser) => {
  if (Number(consentVersion) !== LOCATION_CONSENT_VERSION) throw new ValidationError('Please review the latest consent and accept again');
  const invite = await loadRedeemableInvite(rawCode);
  if (String(invite.ownerId) === String(userId)) throw new ValidationError('This is your own code — give it to your driver.');

  const user = await FoodUser.findById(userId).select('phone').lean();
  const phoneKey = normalizePhone(user?.phone) || `user:${userId}`;
  if (await SecurityDriverLink.exists({ ownerId: invite.ownerId, driverUserId: userId, status: { $in: OPEN_STATUSES } })) {
    throw new ValidationError('You are already linked to this employer');
  }

  // Claim the code atomically so two phones can't both redeem it.
  const claimed = await SecurityDriverInvite.findOneAndUpdate(
    { _id: invite._id, status: 'pending' },
    { $set: { status: 'used', usedBy: userId, usedAt: new Date() } },
    { new: true },
  );
  if (!claimed) throw new ValidationError('That code has just been used.');

  let link;
  try {
    link = await SecurityDriverLink.create({
      ownerId: invite.ownerId,
      driverUserId: userId,
      invitePhone: phoneKey,
      driverName: invite.driverName,
      photoUrl: invite.photoUrl,
      vehicleAssetIds: invite.vehicleAssetIds,
      status: 'active',
      consent: { version: LOCATION_CONSENT_VERSION, acceptedAt: new Date() },
      passSecret: encryptSecret(generatePassSecret()),
    });
  } catch (error) {
    // Put the code back so the driver can retry.
    await SecurityDriverInvite.updateOne({ _id: invite._id }, { $set: { status: 'pending', usedBy: null, usedAt: null } });
    if (error?.code === 11000) throw new ValidationError('You are already linked to this employer');
    throw error;
  }
  await SecurityDriverInvite.updateOne({ _id: invite._id }, { $set: { linkId: link._id } });

  notifyUser({
    userId: invite.ownerId,
    source: 'SECURITY_DRIVER',
    title: 'Driver joined',
    message: `${invite.driverName} entered your code and is now linked.`,
    link: `/security/drivers/${link._id}`,
    event: 'security:driver-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'redeem_code', meta: { consentVersion }, reqUser });
  return { linkId: String(link._id) };
};

// ---------- Driver requests: the owner enters or scans the driver's personal QR ----------

const phoneLast4 = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
};

/**
 * The person behind a personal QR code. Only an approved, active personal QR
 * counts; a vehicle or item QR, or an unknown code, gets the same answer.
 */
const resolveDriverByCode = async (ownerId, rawCode) => {
  const code = normalizeTagCode(rawCode);
  const notFound = new ValidationError("No driver found for this QR. Enter or scan the driver's personal QR.");
  if (!isWellFormedTagCode(code)) throw notFound;
  const tag = await SecurityTag.findOne({ code, status: 'active' }).lean();
  if (!tag || !isTagApproved(tag)) throw notFound;
  const asset = await SecurityAsset.findOne({ _id: tag.assetId, status: 'active' }).select('type').lean();
  if (!asset) throw notFound;
  if (asset.type !== 'self') throw new ValidationError("This QR belongs to a vehicle or item. Scan the driver's personal QR.");
  if (String(tag.ownerId) === String(ownerId)) throw new ValidationError('This is your own QR. Scan your driver’s QR.');
  const user = await FoodUser.findOne({ _id: tag.ownerId, isActive: { $ne: false } }).select('name phone profileImage').lean();
  if (!user) throw notFound;
  return { code, user };
};

/** Owner entered or scanned a QR: show who it is before sending the request. */
export const lookupDriver = async (ownerId, rawCode) => {
  const { code, user } = await resolveDriverByCode(ownerId, rawCode);
  const existing = await SecurityDriverLink.findOne({ ownerId, driverUserId: user._id, status: { $in: OPEN_STATUSES } }).select('status').lean();
  return {
    code,
    displayCode: formatTagCode(code),
    name: user.name || 'QR Security user',
    phoneLast4: phoneLast4(user.phone),
    photoUrl: user.profileImage || '',
    linkStatus: existing?.status || null,
  };
};

/** Sends a driver request. Nothing is shared until the driver accepts with consent. */
export const requestDriver = async (ownerId, { code: rawCode, vehicleAssetIds = [] }, reqUser) => {
  const { user } = await resolveDriverByCode(ownerId, rawCode);
  const settings = await getSettings();
  const [openLinks, openInvites] = await Promise.all([
    SecurityDriverLink.countDocuments({ ownerId, status: { $in: OPEN_STATUSES } }),
    SecurityDriverInvite.countDocuments(pendingInviteFilter(ownerId)),
  ]);
  if (openLinks + openInvites >= settings.limits.maxDriversPerOwner) {
    throw new ValidationError(`You can add up to ${settings.limits.maxDriversPerOwner} drivers. Remove one first.`);
  }
  const existing = await SecurityDriverLink.findOne({ ownerId, driverUserId: user._id, status: { $in: OPEN_STATUSES } }).select('status').lean();
  if (existing) {
    throw new ValidationError(existing.status === 'invited' ? 'Request already sent. Waiting for the driver to accept.' : 'This person is already your driver.');
  }
  const ids = await assertOwnedVehicles(ownerId, vehicleAssetIds);

  let link;
  try {
    link = await SecurityDriverLink.create({
      ownerId,
      driverUserId: user._id,
      invitePhone: normalizePhone(user.phone) || `user:${user._id}`,
      driverName: String(user.name || 'Driver').trim().slice(0, 60) || 'Driver',
      photoUrl: user.profileImage || '',
      vehicleAssetIds: ids,
      status: 'invited',
      passSecret: encryptSecret(generatePassSecret()),
    });
  } catch (error) {
    if (error?.code === 11000) throw new ValidationError('Request already sent. Waiting for the driver to accept.');
    throw error;
  }

  const owner = await FoodUser.findById(ownerId).select('name').lean();
  notifyUser({
    userId: user._id,
    source: 'SECURITY_DRIVER',
    title: 'Driver request',
    message: `${firstName(owner?.name) || 'Someone'} wants to add you as their driver. Tap to accept or decline.`,
    link: '/security/driver',
    event: 'security:driver-invite',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'request', reqUser });
  const vmap = await vehiclesFor([link]);
  return serializeLink(link.toObject(), { vehicles: pickVehicles(link, vmap) });
};

const loadOwnerLink = async (ownerId, linkId) => {
  const link = await SecurityDriverLink.findOne({ _id: linkId, ownerId });
  if (!link) throw new NotFoundError('Driver not found');
  return link;
};

export const updateDriver = async (ownerId, linkId, data, reqUser) => {
  const link = await loadOwnerLink(ownerId, linkId);
  if (!OPEN_STATUSES.includes(link.status)) throw new ValidationError('This driver is no longer linked');
  if (data.driverName !== undefined) link.driverName = data.driverName;
  if (data.photoUrl !== undefined) link.photoUrl = data.photoUrl;
  if (data.vehicleAssetIds) link.vehicleAssetIds = await assertOwnedVehicles(ownerId, data.vehicleAssetIds);
  if (data.status === 'suspended' && link.status === 'active') {
    link.status = 'suspended';
    if (link.onDuty) await endSession(link, 'revoked');
  } else if (data.status === 'active' && link.status === 'suspended') {
    link.status = 'active';
  }
  await link.save();
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'update', after: data, reqUser });
  const vmap = await vehiclesFor([link]);
  return serializeLink(link.toObject(), { vehicles: pickVehicles(link, vmap) });
};

/** Revoking stops tracking immediately — the session ends and the watch room is emptied. */
export const revokeDriver = async (ownerId, linkId, reqUser) => {
  const link = await loadOwnerLink(ownerId, linkId);
  if (link.onDuty) await endSession(link, 'revoked');
  link.status = 'revoked';
  link.endedAt = new Date();
  await link.save();
  if (link.driverUserId) {
    emit(rooms.user(link.driverUserId), 'security:link-ended', { linkId: String(link._id), by: 'owner' });
  }
  try {
    getIO()?.in(watchRoom(link._id)).socketsLeave(watchRoom(link._id));
  } catch { /* in-memory adapter without the room */ }
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'revoke', reqUser });
  return { revoked: true };
};

export const getDriverLive = async (ownerId, linkId) => {
  const link = await loadOwnerLink(ownerId, linkId);
  const vmap = await vehiclesFor([link]);
  let session = null;
  let trail = [];
  if (link.activeSessionId) {
    session = await SecurityDutySession.findById(link.activeSessionId).lean();
    if (session) {
      trail = await SecurityLocationPoint.find({ sessionId: session._id }).sort({ at: 1 }).select('lat lng at -_id').limit(2000).lean();
    }
  }
  return {
    driver: serializeLink(link.toObject(), { vehicles: pickVehicles(link, vmap) }),
    session: session ? serializeSession(session, vmap) : null,
    trail,
  };
};

const serializeSession = (s, vmap = new Map()) => ({
  id: String(s._id),
  startedAt: s.startedAt,
  endedAt: s.endedAt,
  endReason: s.endReason,
  distanceM: Math.round(s.distanceM || 0),
  pointCount: s.pointCount || 0,
  vehicle: s.vehicleAssetId && vmap.get(String(s.vehicleAssetId)) ? { id: String(s.vehicleAssetId), label: vmap.get(String(s.vehicleAssetId)).label } : null,
});

export const listSessions = async (ownerId, linkId) => {
  await loadOwnerLink(ownerId, linkId);
  const sessions = await SecurityDutySession.find({ linkId, ownerId }).sort({ startedAt: -1 }).limit(60).lean();
  const ids = [...new Set(sessions.map((s) => s.vehicleAssetId).filter(Boolean).map(String))];
  const vehicles = ids.length ? await SecurityAsset.find({ _id: { $in: ids } }).select('label').lean() : [];
  const vmap = new Map(vehicles.map((v) => [String(v._id), v]));
  return sessions.map((s) => serializeSession(s, vmap));
};

export const getSessionRoute = async (ownerId, sessionId) => {
  const session = await SecurityDutySession.findOne({ _id: sessionId, ownerId }).lean();
  if (!session) throw new NotFoundError('Trip not found');
  const points = await SecurityLocationPoint.find({ sessionId }).sort({ at: 1 }).select('lat lng at -_id').limit(5000).lean();
  return { session: serializeSession(session), points };
};

/** Socket guard: may this user watch this link's live location? */
export const canWatch = async (userId, linkId) => {
  if (!/^[a-f0-9]{24}$/i.test(String(linkId || ''))) return false;
  return Boolean(await SecurityDriverLink.exists({ _id: linkId, ownerId: userId, status: { $in: OPEN_STATUSES } }));
};

// =====================================================================
// Driver side
// =====================================================================

/** Links invited by phone before the driver had an account get attached on first visit. */
const attachPendingInvites = async (userId) => {
  const user = await FoodUser.findById(userId).select('phone').lean();
  const phone = normalizePhone(user?.phone);
  if (!phone) return;
  await SecurityDriverLink.updateMany(
    { invitePhone: phone, driverUserId: null, status: 'invited' },
    { $set: { driverUserId: userId } },
  );
};

export const listMyLinks = async (userId) => {
  await attachPendingInvites(userId);
  const links = await SecurityDriverLink.find({ driverUserId: userId, status: { $in: OPEN_STATUSES } }).sort({ status: 1, createdAt: -1 }).lean();
  const vmap = await vehiclesFor(links);
  const owners = await FoodUser.find({ _id: { $in: links.map((l) => l.ownerId) } }).select('name').lean();
  const omap = new Map(owners.map((o) => [String(o._id), o]));
  return {
    consentVersion: LOCATION_CONSENT_VERSION,
    links: links.map((l) => serializeLink(l, { vehicles: pickVehicles(l, vmap), owner: omap.get(String(l.ownerId)) || {}, forDriver: true })),
  };
};

const loadDriverLink = async (userId, linkId, { select = '' } = {}) => {
  const link = await SecurityDriverLink.findOne({ _id: linkId, driverUserId: userId }).select(select);
  if (!link) throw new NotFoundError('Link not found');
  return link;
};

export const acceptLink = async (userId, linkId, consentVersion, reqUser) => {
  const link = await loadDriverLink(userId, linkId);
  if (link.status !== 'invited') throw new ValidationError('This invite is no longer pending');
  if (Number(consentVersion) !== LOCATION_CONSENT_VERSION) throw new ValidationError('Please review the latest consent and accept again');
  link.status = 'active';
  link.consent = { version: LOCATION_CONSENT_VERSION, acceptedAt: new Date() };
  await link.save();
  notifyUser({
    userId: link.ownerId,
    source: 'SECURITY_DRIVER',
    title: 'Driver joined',
    message: `${link.driverName} accepted your invite.`,
    link: `/security/drivers/${link._id}`,
    event: 'security:driver-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'accept', meta: { consentVersion }, reqUser });
  return { accepted: true };
};

/** Declining an invite or leaving later — both withdraw location consent at once. */
export const exitLink = async (userId, linkId, reqUser) => {
  const link = await loadDriverLink(userId, linkId);
  if (!OPEN_STATUSES.includes(link.status)) return { left: true };
  if (link.onDuty) await endSession(link, 'left');
  link.status = link.status === 'invited' ? 'declined' : 'left';
  link.endedAt = new Date();
  await link.save();
  notifyUser({
    userId: link.ownerId,
    source: 'SECURITY_DRIVER',
    title: link.status === 'declined' ? 'Driver declined' : 'Driver left',
    message: `${link.driverName} ${link.status === 'declined' ? 'declined your invite' : 'is no longer linked to you'}.`,
    link: '/security/drivers',
    event: 'security:driver-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: link.status, reqUser });
  return { left: true };
};

// ---------- Duty sessions ----------

const lastPersisted = new Map(); // sessionId → { at, lat, lng }
const lastLinkWrite = new Map(); // linkId → ms

async function endSession(link, reason) {
  const sessionId = link.activeSessionId;
  if (sessionId) {
    await SecurityDutySession.updateOne({ _id: sessionId, endedAt: null }, { $set: { endedAt: new Date(), endReason: reason } });
    lastPersisted.delete(String(sessionId));
  }
  link.onDuty = false;
  link.activeSessionId = null;
  await link.save();
  const payload = { linkId: String(link._id), onDuty: false, reason };
  emit(watchRoom(link._id), 'security:duty-changed', payload);
  emit(rooms.user(link.ownerId), 'security:duty-changed', payload);
  if (link.driverUserId) emit(rooms.user(link.driverUserId), 'security:duty-changed', payload);
}

export const startDuty = async (userId, { linkId, vehicleAssetId }, reqUser) => {
  const link = await loadDriverLink(userId, linkId);
  if (link.status !== 'active') throw new ForbiddenError('This link is not active');
  if (!link.consent?.acceptedAt) throw new ForbiddenError('Location consent is required');
  if (vehicleAssetId && !link.vehicleAssetIds.map(String).includes(String(vehicleAssetId))) {
    throw new ValidationError('You are not authorised for this vehicle');
  }

  // A driver drives for one family at a time.
  const others = await SecurityDriverLink.find({ driverUserId: userId, onDuty: true, _id: { $ne: link._id } });
  for (const other of others) await endSession(other, 'manual');
  if (link.onDuty) await endSession(link, 'manual');

  const session = await SecurityDutySession.create({
    linkId: link._id,
    ownerId: link.ownerId,
    driverUserId: userId,
    vehicleAssetId: vehicleAssetId || null,
  });
  link.onDuty = true;
  link.activeSessionId = session._id;
  await link.save();

  const payload = { linkId: String(link._id), onDuty: true, sessionId: String(session._id), startedAt: session.startedAt };
  emit(watchRoom(link._id), 'security:duty-changed', payload);
  emit(rooms.user(link.ownerId), 'security:duty-changed', payload);
  notifyUser({
    userId: link.ownerId,
    source: 'SECURITY_DRIVER',
    title: `${link.driverName} is on duty`,
    message: 'Tap to see their live location.',
    link: `/security/drivers/${link._id}`,
    event: 'security:driver-update',
    payload: { linkId: String(link._id) },
  }).catch(() => {});
  recordAudit({ module: 'security', entityType: 'SecurityDutySession', entityId: session._id, action: 'start', reqUser });
  return { sessionId: String(session._id), startedAt: session.startedAt };
};

export const stopDuty = async (userId, reqUser) => {
  const links = await SecurityDriverLink.find({ driverUserId: userId, onDuty: true });
  for (const link of links) {
    await endSession(link, 'manual');
    recordAudit({ module: 'security', entityType: 'SecurityDriverLink', entityId: link._id, action: 'duty_stop', reqUser });
  }
  return { stopped: links.length };
};

/**
 * Takes one or many fixes from the driver's phone. Rejects anything not tied to
 * an open session on an active link, drops junk fixes, persists breadcrumbs at
 * most every 15 s / 50 m, and relays every good fix to the owner's watch room.
 */
export const recordLocations = async (userId, rawPoints = []) => {
  const link = await SecurityDriverLink.findOne({ driverUserId: userId, onDuty: true, status: 'active' });
  if (!link || !link.activeSessionId) return { accepted: 0, onDuty: false };

  const points = rawPoints
    .map((p) => ({
      lat: Number(p.lat),
      lng: Number(p.lng),
      accuracyM: p.accuracy == null ? null : Number(p.accuracy),
      speed: p.speed == null ? null : Number(p.speed),
      heading: p.heading == null ? null : Number(p.heading),
      at: p.at ? new Date(p.at) : new Date(),
    }))
    .filter((p) =>
      Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
      Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180 &&
      (p.accuracyM == null || p.accuracyM <= MAX_ACCURACY_M) &&
      !Number.isNaN(p.at.getTime()) && p.at.getTime() <= Date.now() + 60_000,
    )
    .sort((a, b) => a.at - b.at);

  const sessionKey = String(link.activeSessionId);
  let prev = lastPersisted.get(sessionKey) || null;
  const toInsert = [];
  let addedDistance = 0;
  let latest = null;

  for (const p of points) {
    if (prev) {
      const dt = (p.at - prev.at) / 1000;
      const dist = haversineM(prev, p);
      if (dt > 0 && dist / dt > MAX_SPEED_MPS) continue; // GPS jump
      if (dt < PERSIST_EVERY_MS / 1000 && dist < PERSIST_EVERY_M) {
        latest = p; // relay live, but do not store
        continue;
      }
      addedDistance += dist;
    }
    toInsert.push({ sessionId: link.activeSessionId, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM, speed: p.speed, at: p.at });
    prev = { at: p.at, lat: p.lat, lng: p.lng };
    latest = p;
  }

  if (!latest) return { accepted: 0, onDuty: true };
  if (prev) lastPersisted.set(sessionKey, prev);

  if (toInsert.length) {
    await SecurityLocationPoint.insertMany(toInsert, { ordered: false });
    await SecurityDutySession.updateOne(
      { _id: link.activeSessionId },
      { $inc: { distanceM: addedDistance, pointCount: toInsert.length }, $set: { lastPointAt: latest.at } },
    );
  } else {
    await SecurityDutySession.updateOne({ _id: link.activeSessionId }, { $set: { lastPointAt: latest.at } });
  }

  const now = Date.now();
  if (now - (lastLinkWrite.get(String(link._id)) || 0) >= LINK_LOCATION_EVERY_MS) {
    lastLinkWrite.set(String(link._id), now);
    await SecurityDriverLink.updateOne(
      { _id: link._id },
      { $set: { lastLocation: { lat: latest.lat, lng: latest.lng, accuracyM: latest.accuracyM, heading: latest.heading, speed: latest.speed, at: latest.at } } },
    );
  }

  emit(watchRoom(link._id), 'security:driver-position', {
    linkId: String(link._id),
    lat: latest.lat,
    lng: latest.lng,
    accuracyM: latest.accuracyM,
    heading: latest.heading,
    speed: latest.speed,
    at: latest.at,
    stored: toInsert.length > 0,
  });
  return { accepted: points.length, onDuty: true };
};

/** Cron: end sessions whose phone went silent (screen locked, app closed, no signal). */
export const endStaleSessions = async (staleMinutes = 30) => {
  const cutoff = new Date(Date.now() - staleMinutes * 60 * 1000);
  const stale = await SecurityDutySession.find({
    endedAt: null,
    $or: [{ lastPointAt: { $lt: cutoff } }, { lastPointAt: null, startedAt: { $lt: cutoff } }],
  }).select('linkId').lean();
  let ended = 0;
  for (const s of stale) {
    const link = await SecurityDriverLink.findById(s.linkId);
    if (link && String(link.activeSessionId) === String(s._id)) {
      await endSession(link, 'stale');
      notifyUser({
        userId: link.ownerId,
        source: 'SECURITY_DRIVER',
        title: `${link.driverName} went offline`,
        message: 'No location for 30 minutes, so their duty was ended.',
        link: `/security/drivers/${link._id}`,
        event: 'security:driver-update',
        payload: { linkId: String(link._id) },
      }).catch(() => {});
    } else {
      await SecurityDutySession.updateOne({ _id: s._id }, { $set: { endedAt: new Date(), endReason: 'stale' } });
    }
    ended += 1;
  }
  return { ended };
};

// ---------- Rotating pass ----------

const passQr = (token) =>
  QRCode.toString(`${securityConfig.scanBaseUrl}/s/d/${token}`, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    color: { dark: '#1C1A17', light: '#FFFFFF' },
  });

/**
 * The current pass plus the next few, so a brief signal drop does not blank the
 * screen. Each token is only valid for its own 30-second window (± one).
 */
export const getPass = async (userId, linkId) => {
  const link = await loadDriverLink(userId, linkId, { select: '+passSecret' });
  if (link.status !== 'active') throw new ForbiddenError('This link is not active');
  const secret = decryptSecret(link.passSecret);
  const step = currentPassStep();
  const tokens = await Promise.all(
    [0, 1, 2, 3].map(async (offset) => {
      const s = step + offset;
      const token = buildPassToken(secret, String(link._id), s);
      return { token, validFrom: new Date(s * PASS_STEP_MS), validTo: new Date((s + 1) * PASS_STEP_MS), qrSvg: await passQr(token) };
    }),
  );
  return { stepMs: PASS_STEP_MS, serverTime: new Date(), tokens, driverName: link.driverName, onDuty: link.onDuty };
};

/** Public: someone scanned a driver's phone. */
export const verifyPass = async (token) => {
  const parsed = parsePassToken(token);
  if (!parsed) return { valid: false, reason: 'malformed' };
  const link = await SecurityDriverLink.findById(parsed.linkId).select('+passSecret').lean();
  if (!link || link.status !== 'active') return { valid: false, reason: 'not_active' };

  let ok = false;
  try {
    ok = verifyPassSignature(decryptSecret(link.passSecret), parsed);
  } catch {
    ok = false;
  }
  if (!ok) return { valid: false, reason: 'expired' };

  const [owner, vehicles] = await Promise.all([
    FoodUser.findById(link.ownerId).select('name').lean(),
    SecurityAsset.find({ _id: { $in: link.vehicleAssetIds }, status: 'active' }).select('label vehicle.kind').lean(),
  ]);

  // Rate-limit the owner ping to once per 10 minutes.
  const quiet = link.lastPassVerifiedAt && Date.now() - new Date(link.lastPassVerifiedAt).getTime() < 10 * 60 * 1000;
  await SecurityDriverLink.updateOne({ _id: link._id }, { $set: { lastPassVerifiedAt: new Date() } });
  if (!quiet) {
    notifyUser({
      userId: link.ownerId,
      source: 'SECURITY_DRIVER',
      title: 'Driver pass verified',
      message: `${link.driverName}'s pass was just scanned and verified.`,
      link: `/security/drivers/${link._id}`,
      event: 'security:driver-update',
      payload: { linkId: String(link._id) },
    }).catch(() => {});
  }

  return {
    valid: true,
    driver: { name: firstName(link.driverName), photoUrl: link.photoUrl || '' },
    employer: firstName(owner?.name) || 'Verified employer',
    vehicles: vehicles.map((v) => ({ label: v.label, kind: v.vehicle?.kind || 'car' })),
    onDuty: Boolean(link.onDuty),
    verifiedAt: new Date(),
  };
};
