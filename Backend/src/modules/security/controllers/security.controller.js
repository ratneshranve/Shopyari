import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import * as assets from '../services/asset.service.js';
import * as drivers from '../services/driver.service.js';
import * as publicScan from '../services/public.service.js';
import * as admin from '../services/admin.service.js';
import * as settings from '../services/settings.service.js';
import { renderSticker } from '../services/sticker.service.js';
import * as v from '../validators/security.validator.js';

/** Known, user-facing errors become 4xx responses; anything else goes to the global handler. */
const wrap = (fn) =>
  asyncHandler(async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (error) {
      const status = error?.statusCode;
      if (status && status >= 400 && status < 500) return sendError(res, status, error.message);
      if (error?.name === 'ValidationError' && error.errors) {
        const first = Object.values(error.errors)[0];
        return sendError(res, 400, first?.message || 'Invalid data');
      }
      return next(error);
    }
  });

const uid = (req) => req.user.userId;

// ==================== Owner ====================

export const overview = wrap(async (req, res) => sendResponse(res, 200, 'QR Security', await assets.getOverview(uid(req))));

export const listAssets = wrap(async (req, res) => {
  const type = ['vehicle', 'person', 'item'].includes(req.query.type) ? req.query.type : undefined;
  sendResponse(res, 200, 'Assets', { assets: await assets.listAssets(uid(req), { type }) });
});

export const createAsset = wrap(async (req, res) => {
  const asset = await assets.createAsset(uid(req), v.validateCreateAsset(req.body), req.user);
  sendResponse(res, 201, asset.tag?.review?.status === 'approved' ? 'Protected — your QR is ready' : 'Saved — your QR is under review', asset);
});

export const getAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Asset', await assets.getAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'))));

export const updateAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await assets.updateAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'), v.validateUpdateAsset(req.body), req.user)));

export const archiveAsset = wrap(async (req, res) =>
  sendResponse(res, 200, 'Removed and its QR switched off', await assets.archiveAsset(uid(req), v.validateObjectId(req.params.id, 'asset id'), req.user)));

export const setTagStatus = wrap(async (req, res) => {
  const status = v.validateTagStatus(req.body);
  const tag = await assets.setTagStatus(uid(req), v.validateObjectId(req.params.id, 'asset id'), status, req.user);
  sendResponse(res, 200, status === 'paused' ? 'QR paused' : 'QR active again', tag);
});

export const rotateTag = wrap(async (req, res) =>
  sendResponse(res, 200, 'New QR issued — the old sticker no longer works', await assets.rotateTag(uid(req), v.validateObjectId(req.params.id, 'asset id'), req.user)));

export const downloadSticker = wrap(async (req, res) => {
  const layout = v.validateStickerLayout(req.query.layout);
  const { asset, tag } = await assets.getTagForSticker(uid(req), v.validateObjectId(req.params.id, 'asset id'));
  const pdf = await renderSticker({ tag, asset, layout });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="qr-${asset.assetNo}-${layout}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.end(pdf);
});

export const listScans = wrap(async (req, res) =>
  sendResponse(res, 200, 'Scans', { scans: await assets.listScans(uid(req), v.validateObjectId(req.params.id, 'asset id')) }));

export const listAlerts = wrap(async (req, res) => sendResponse(res, 200, 'Alerts', await assets.listAlerts(uid(req), req.query)));

export const updateAlert = wrap(async (req, res) =>
  sendResponse(res, 200, 'Updated', await assets.updateAlertStatus(uid(req), v.validateObjectId(req.params.id, 'alert id'), v.validateAlertStatus(req.body))));

export const markAllSeen = wrap(async (req, res) => sendResponse(res, 200, 'All caught up', await assets.markAllAlertsSeen(uid(req))));

export const listDrivers = wrap(async (req, res) => sendResponse(res, 200, 'Drivers', await drivers.listDrivers(uid(req))));

export const inviteDriver = wrap(async (req, res) =>
  sendResponse(res, 201, 'Code ready — give it to your driver', await drivers.createInvite(uid(req), v.validateInviteDriver(req.body), req.user)));

export const lookupDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Driver', await drivers.lookupDriver(uid(req), v.validateDriverCode(req.body).code)));

export const requestDriver = wrap(async (req, res) =>
  sendResponse(res, 201, 'Request sent — the driver needs to accept', await drivers.requestDriver(uid(req), v.validateDriverRequest(req.body), req.user)));

export const cancelInvite = wrap(async (req, res) =>
  sendResponse(res, 200, 'Code cancelled', await drivers.cancelInvite(uid(req), v.validateObjectId(req.params.id, 'code'), req.user)));

export const updateDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Saved', await drivers.updateDriver(uid(req), v.validateObjectId(req.params.linkId, 'driver'), v.validateUpdateDriver(req.body), req.user)));

export const revokeDriver = wrap(async (req, res) =>
  sendResponse(res, 200, 'Driver removed — location sharing stopped', await drivers.revokeDriver(uid(req), v.validateObjectId(req.params.linkId, 'driver'), req.user)));

export const driverLive = wrap(async (req, res) =>
  sendResponse(res, 200, 'Live', await drivers.getDriverLive(uid(req), v.validateObjectId(req.params.linkId, 'driver'))));

export const driverSessions = wrap(async (req, res) =>
  sendResponse(res, 200, 'Trips', { sessions: await drivers.listSessions(uid(req), v.validateObjectId(req.params.linkId, 'driver')) }));

export const sessionRoute = wrap(async (req, res) =>
  sendResponse(res, 200, 'Route', await drivers.getSessionRoute(uid(req), v.validateObjectId(req.params.id, 'trip'))));

// ==================== Driver ====================

export const myLinks = wrap(async (req, res) => sendResponse(res, 200, 'Your employers', await drivers.listMyLinks(uid(req))));

export const acceptLink = wrap(async (req, res) => {
  const { consentVersion } = v.validateAccept(req.body);
  sendResponse(res, 200, 'You are now linked', await drivers.acceptLink(uid(req), v.validateObjectId(req.params.id, 'link'), consentVersion, req.user));
});

export const previewInvite = wrap(async (req, res) =>
  sendResponse(res, 200, 'Invite', await drivers.previewInvite(uid(req), v.validateInviteCode(req.body).code)));

export const redeemInvite = wrap(async (req, res) => {
  const { code, consentVersion } = v.validateInviteCode(req.body);
  sendResponse(res, 200, 'You are now linked', await drivers.redeemInvite(uid(req), code, consentVersion, req.user));
});

export const exitLink = wrap(async (req, res) =>
  sendResponse(res, 200, 'Done', await drivers.exitLink(uid(req), v.validateObjectId(req.params.id, 'link'), req.user)));

export const startDuty = wrap(async (req, res) =>
  sendResponse(res, 200, 'On duty — location sharing on', await drivers.startDuty(uid(req), v.validateStartDuty(req.body), req.user)));

export const stopDuty = wrap(async (req, res) =>
  sendResponse(res, 200, 'Off duty — location sharing off', await drivers.stopDuty(uid(req), req.user)));

export const locationBatch = wrap(async (req, res) =>
  sendResponse(res, 200, 'OK', await drivers.recordLocations(uid(req), v.validateLocationBatch(req.body))));

export const myPass = wrap(async (req, res) =>
  sendResponse(res, 200, 'Pass', await drivers.getPass(uid(req), v.validateObjectId(req.params.id, 'link'))));

// ==================== Public (no login) ====================

export const publicTag = wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendResponse(res, 200, 'Tag', await publicScan.getPublicTag(req.params.code, req));
});

export const publicAlert = wrap(async (req, res) => {
  const result = await publicScan.createPublicAlert(req.params.code, v.validatePublicAlert(req.body), req);
  if (result.error) return sendError(res, 422, result.error);
  return sendResponse(res, 200, result.sent ? 'The owner has been alerted' : 'This tag is not active', result);
});

export const publicVerifyPass = wrap(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  sendResponse(res, 200, 'Verification', await drivers.verifyPass(req.params.token));
});

// ==================== Admin ====================

export const adminStats = wrap(async (_req, res) => sendResponse(res, 200, 'Stats', await admin.getStats()));
export const adminTags = wrap(async (req, res) => sendResponse(res, 200, 'Tags', await admin.listTags(req.query)));
export const adminTagStatus = wrap(async (req, res) =>
  sendResponse(res, 200, 'Tag updated', await admin.adminSetTagStatus(v.validateObjectId(req.params.id, 'tag'), v.validateAdminTagStatus(req.body), req.user)));
export const adminReviewTag = wrap(async (req, res) =>
  sendResponse(res, 200, 'Review saved', await admin.adminReviewTag(v.validateObjectId(req.params.id, 'tag'), v.validateTagReview(req.body), req.user)));
export const adminAlerts = wrap(async (req, res) => sendResponse(res, 200, 'Alerts', await admin.listAllAlerts(req.query)));
export const adminAbuse = wrap(async (_req, res) => sendResponse(res, 200, 'Abuse', await admin.getAbuse()));
export const adminReasons = wrap(async (_req, res) =>
  sendResponse(res, 200, 'Reasons', { reasons: await settings.listReasons({ includeInactive: true }) }));
export const adminCreateReason = wrap(async (req, res) =>
  sendResponse(res, 201, 'Reason added', await settings.createReason(v.validateCreateReason(req.body))));
export const adminUpdateReason = wrap(async (req, res) =>
  sendResponse(res, 200, 'Reason saved', await settings.updateReason(v.validateObjectId(req.params.id, 'reason'), v.validateUpdateReason(req.body))));
export const adminDeleteReason = wrap(async (req, res) =>
  sendResponse(res, 200, 'Reason deleted', await settings.deleteReason(v.validateObjectId(req.params.id, 'reason'))));
export const adminGetSettings = wrap(async (_req, res) => sendResponse(res, 200, 'Settings', await settings.getSettings(true)));
export const adminUpdateSettings = wrap(async (req, res) =>
  sendResponse(res, 200, 'Settings saved', await settings.updateSettings(v.validateSettings(req.body))));
