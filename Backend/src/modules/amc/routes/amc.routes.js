import express from 'express';
import { authMiddleware, checkPermission } from '../../../core/auth/auth.middleware.js';
import { requireRoles } from '../../../core/roles/role.middleware.js';
import { assertModuleEnabled } from '../../../core/modules/moduleEnabled.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';

import {
  listServicesController,
  createServiceController,
  updateServiceController,
  updateServiceStatusController,
  deleteServiceController,
  listPackagesController,
  createPackageController,
  updatePackageController,
  updatePackageStatusController,
  deletePackageController,
  getCustomerPackagesController,
  createAmcRequestController,
  listMyAmcRequestsController,
  requireAmcRequestParam,
} from '../controllers/amc.controller.js';

// The booking engine is Construction's. These routes are the AMC-scoped front door to it:
// the same controllers, but every per-booking route first proves the booking is an AMC one,
// so neither side can reach the other's requests by guessing an id.
import {
  getPackageRequestPaymentController,
  verifyPackageRequestPaymentController,
  getMyPackageRequestController,
  regenerateVisitOtpController,
  acceptContractController,
  declineContractController,
  listPackageRequestsController,
  updatePackageRequestStatusController,
  redispatchPackageRequestController,
  listAssignableContractorsController,
  assignPackageRequestController,
  sendPackageContractController,
  refundPackageRequestController,
} from '../../construction/controllers/packageRequest.controller.js';

const router = express.Router();

/**
 * Module kill-switch. Like Construction's, it gates NEW demand only: browsing and
 * booking. Everything an open booking or running project still needs (paying a
 * project's stages, approving work) goes through the project routes, which have no
 * module gate on purpose — switching AMC off must never strand customer money.
 */
const requireAmcEnabled = asyncHandler(async (_req, _res, next) => {
  await assertModuleEnabled('amc');
  next();
});

const customerAuth = [authMiddleware, requireRoles('USER'), requireAmcEnabled];
const adminAuth = [authMiddleware, requireRoles('ADMIN', 'EMPLOYEE')];

/** The office's request queue is AMC-only here, whatever the caller asks for. */
const onlyAmcSegment = (req, _res, next) => {
  req.query.segment = 'amc';
  next();
};

// ---------- Customer ----------

router.get('/packages', ...customerAuth, getCustomerPackagesController);
router.post('/package-requests', ...customerAuth, createAmcRequestController);
router.get('/package-requests', ...customerAuth, listMyAmcRequestsController);
router.get('/package-requests/:id', ...customerAuth, requireAmcRequestParam, getMyPackageRequestController);
router.post('/package-requests/:id/payment', ...customerAuth, requireAmcRequestParam, getPackageRequestPaymentController);
router.post('/package-requests/:id/verify-payment', ...customerAuth, requireAmcRequestParam, verifyPackageRequestPaymentController);
router.post('/package-requests/:id/visit-otp', ...customerAuth, requireAmcRequestParam, regenerateVisitOtpController);
router.post('/package-requests/:id/contract/accept', ...customerAuth, requireAmcRequestParam, acceptContractController);
router.post('/package-requests/:id/contract/decline', ...customerAuth, requireAmcRequestParam, declineContractController);

// ---------- Admin: service catalogue ----------

router.get('/admin/services', ...adminAuth, checkPermission('amc::catalog', 'view'), listServicesController);
router.post('/admin/services', ...adminAuth, checkPermission('amc::catalog', 'create'), createServiceController);
router.patch('/admin/services/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateServiceController);
router.patch('/admin/services/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updateServiceStatusController);
router.delete('/admin/services/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deleteServiceController);

// ---------- Admin: packages ----------

router.get('/admin/packages', ...adminAuth, checkPermission('amc::catalog', 'view'), listPackagesController);
router.post('/admin/packages', ...adminAuth, checkPermission('amc::catalog', 'create'), createPackageController);
router.patch('/admin/packages/:id', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePackageController);
router.patch('/admin/packages/:id/status', ...adminAuth, checkPermission('amc::catalog', 'edit'), updatePackageStatusController);
router.delete('/admin/packages/:id', ...adminAuth, checkPermission('amc::catalog', 'delete'), deletePackageController);

// ---------- Admin: requests and quotations ----------
// Site visits are assigned, and the yearly amount quoted, by the office.

router.get('/admin/requests', ...adminAuth, checkPermission('amc::requests', 'view'), onlyAmcSegment, listPackageRequestsController);
router.patch('/admin/requests/:id/status', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, updatePackageRequestStatusController);
router.post('/admin/requests/:id/redispatch', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, redispatchPackageRequestController);
router.get('/admin/requests/:id/contractors', ...adminAuth, checkPermission('amc::requests', 'view'), requireAmcRequestParam, listAssignableContractorsController);
router.post('/admin/requests/:id/assign', ...adminAuth, checkPermission('amc::requests', 'edit'), requireAmcRequestParam, assignPackageRequestController);
router.post('/admin/requests/:id/contract', ...adminAuth, checkPermission('amc::quotations', 'edit'), requireAmcRequestParam, sendPackageContractController);
// Giving money back sits behind the payments permission, like every other money action.
router.post('/admin/requests/:id/refund', ...adminAuth, checkPermission('construction::payments', 'edit'), requireAmcRequestParam, refundPackageRequestController);

export default router;
