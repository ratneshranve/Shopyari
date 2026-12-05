import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { assertModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import {
  realtimeRateLimiter,
  sensitiveActionRateLimiter,
  securityPublicReadLimiter,
  securityPublicWriteLimiter,
  securityDriverLookupLimiter,
} from '../../../middleware/rateLimit.js';
import * as c from '../controllers/security.controller.js';

const router = express.Router();

const requireModuleEnabled = asyncHandler(async (_req, _res, next) => {
  await assertModuleEnabled('security');
  next();
});

/**
 * Two tiers, same as Construction's kill-switch contract.
 *
 * `ownerCreate` gates NEW things: adding an asset, inviting a driver, starting
 * duty. Switching the module off stops growth.
 *
 * `ownerLive` has no module gate on purpose: with the module off an owner must
 * still be able to see alerts, pause or rotate a tag, and — most importantly —
 * revoke a driver and stop location sharing. Turning a module off must never
 * leave someone unable to switch tracking off.
 */
const ownerLive = [authMiddleware, requireRoles('USER')];
const ownerCreate = [...ownerLive, requireModuleEnabled];
const admin = (key, action) => [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE'), checkPermission(key, action)];

// ---------- Public: what a stranger's phone calls after scanning. No login. ----------
router.get('/public/t/:code', securityPublicReadLimiter, c.publicTag);
router.post('/public/t/:code/alerts', securityPublicWriteLimiter, c.publicAlert);
router.get('/public/d/:token', securityPublicReadLimiter, c.publicVerifyPass);

// ---------- Owner ----------
router.get('/me', ...ownerLive, c.overview);
router.get('/assets', ...ownerLive, c.listAssets);
router.post('/assets', ...ownerCreate, c.createAsset);
router.get('/assets/:id', ...ownerLive, c.getAsset);
router.patch('/assets/:id', ...ownerLive, c.updateAsset);
router.delete('/assets/:id', ...ownerLive, c.archiveAsset);
router.patch('/assets/:id/tag', ...ownerLive, c.setTagStatus);
router.post('/assets/:id/tag/rotate', ...ownerLive, c.rotateTag);
router.get('/assets/:id/sticker.pdf', ...ownerLive, c.downloadSticker);
router.get('/assets/:id/scans', ...ownerLive, c.listScans);

router.get('/alerts', ...ownerLive, c.listAlerts);
router.post('/alerts/seen-all', ...ownerLive, c.markAllSeen);
router.patch('/alerts/:id', ...ownerLive, c.updateAlert);

router.get('/drivers', ...ownerLive, c.listDrivers);
router.post('/drivers', ...ownerCreate, c.inviteDriver); // issues a one-time code (legacy flow)
router.post('/drivers/lookup', ...ownerLive, securityDriverLookupLimiter, c.lookupDriver);
router.post('/drivers/request', ...ownerCreate, securityDriverLookupLimiter, c.requestDriver);
router.delete('/drivers/invites/:id', ...ownerLive, c.cancelInvite);
router.patch('/drivers/:linkId', ...ownerLive, c.updateDriver);
router.delete('/drivers/:linkId', ...ownerLive, c.revokeDriver);
router.get('/drivers/:linkId/live', ...ownerLive, c.driverLive);
router.get('/drivers/:linkId/sessions', ...ownerLive, c.driverSessions);
router.get('/sessions/:id/route', ...ownerLive, c.sessionRoute);

// ---------- Driver (same user account, capability comes from an active link) ----------
router.get('/driver/links', ...ownerLive, c.myLinks);
// Driver enters the code from their employer. Rate-limited per account so codes can't be guessed.
router.post('/driver/invites/preview', ...ownerLive, sensitiveActionRateLimiter, c.previewInvite);
router.post('/driver/invites/redeem', ...ownerCreate, sensitiveActionRateLimiter, c.redeemInvite);
router.post('/driver/links/:id/accept', ...ownerCreate, c.acceptLink);
router.post('/driver/links/:id/exit', ...ownerLive, c.exitLink);
router.get('/driver/links/:id/pass', ...ownerLive, c.myPass);
router.post('/driver/duty/start', ...ownerCreate, c.startDuty);
router.post('/driver/duty/stop', ...ownerLive, c.stopDuty);
router.post('/driver/location/batch', ...ownerLive, realtimeRateLimiter, c.locationBatch);

// ---------- Admin ----------
router.get('/admin/stats', ...admin('security::dashboard', 'view'), c.adminStats);
router.get('/admin/tags', ...admin('security::tags', 'view'), c.adminTags);
router.patch('/admin/tags/:id', ...admin('security::tags', 'edit'), c.adminTagStatus);
router.patch('/admin/tags/:id/review', ...admin('security::tags', 'edit'), c.adminReviewTag);
router.get('/admin/alerts', ...admin('security::alerts', 'view'), c.adminAlerts);
router.get('/admin/abuse', ...admin('security::abuse', 'view'), c.adminAbuse);
router.get('/admin/reasons', ...admin('security::settings', 'view'), c.adminReasons);
router.post('/admin/reasons', ...admin('security::settings', 'create'), c.adminCreateReason);
router.patch('/admin/reasons/:id', ...admin('security::settings', 'edit'), c.adminUpdateReason);
router.delete('/admin/reasons/:id', ...admin('security::settings', 'delete'), c.adminDeleteReason);
router.get('/admin/settings', ...admin('security::settings', 'view'), c.adminGetSettings);
router.patch('/admin/settings', ...admin('security::settings', 'edit'), c.adminUpdateSettings);

export default router;
