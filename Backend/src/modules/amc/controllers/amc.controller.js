import { sendResponse, sendError } from '../../../utils/response.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import { ValidationError } from '../../../core/auth/errors.js';
import * as amc from '../services/amc.service.js';
import * as packageRequests from '../../construction/services/packageRequest.service.js';
import * as visits from '../../construction/services/packageVisit.service.js';
import { PackageRequest } from '../../construction/models/packageRequest.model.js';
import { validatePackageRequestDto } from '../../construction/validators/packageRequest.validator.js';
import {
  validateCreateServiceDto,
  validateUpdateServiceDto,
  validateCreatePackageDto,
  validateUpdatePackageDto,
} from '../validators/amc.validator.js';
import { validateObjectId, validateStatusDto } from '../../construction/validators/catalog.validator.js';

const handle = (error, res, next) => {
  if (error instanceof ValidationError) {
    return sendError(res, error.statusCode || 400, error.message);
  }
  if (error?.name === 'ValidationError') {
    const first = error.errors ? Object.values(error.errors)[0] : null;
    return sendError(res, 400, first?.message || error.message || 'Invalid data');
  }
  return next(error);
};

export const wrap = (fn) => asyncHandler(async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    handle(error, res, next);
  }
});

// ---------- Admin: services ----------

export const listServicesController = wrap(async (req, res) => {
  const services = await amc.listServices({ status: req.query.status });
  return sendResponse(res, 200, 'AMC services', { services });
});

export const createServiceController = wrap(async (req, res) => {
  const service = await amc.createService(validateCreateServiceDto(req.body), req.user);
  return sendResponse(res, 201, 'Service created', { service });
});

export const updateServiceController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const service = await amc.updateService(id, validateUpdateServiceDto(req.body), req.user);
  return sendResponse(res, 200, 'Service updated', { service });
});

export const updateServiceStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  const { status } = validateStatusDto(req.body);
  const service = await amc.updateService(id, { status }, req.user);
  return sendResponse(res, 200, `Service ${status}`, { service });
});

export const deleteServiceController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'service id');
  return sendResponse(res, 200, 'Service deleted', await amc.deleteService(id, req.user));
});

// ---------- Admin: packages ----------

export const listPackagesController = wrap(async (req, res) => {
  const packages = await amc.listPackages({ status: req.query.status });
  return sendResponse(res, 200, 'AMC packages', { packages });
});

export const createPackageController = wrap(async (req, res) => {
  const pkg = await amc.createPackage(validateCreatePackageDto(req.body), req.user);
  return sendResponse(res, 201, 'Package created', { package: pkg });
});

export const updatePackageController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  const pkg = await amc.updatePackage(id, validateUpdatePackageDto(req.body), req.user);
  return sendResponse(res, 200, 'Package updated', { package: pkg });
});

export const updatePackageStatusController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  const { status } = validateStatusDto(req.body);
  const pkg = await amc.updatePackage(id, { status }, req.user);
  return sendResponse(res, 200, `Package ${status}`, { package: pkg });
});

export const deletePackageController = wrap(async (req, res) => {
  const id = validateObjectId(req.params.id, 'package id');
  return sendResponse(res, 200, 'Package deleted', await amc.deletePackage(id, req.user));
});

// ---------- Customer ----------

export const getCustomerPackagesController = wrap(async (_req, res) => {
  const packages = await amc.listCustomerPackages();
  return sendResponse(res, 200, 'AMC packages', { packages });
});

// ---------- Customer: bookings (the Construction booking engine, scoped to AMC) ----------

/** Book an AMC plan. Answers with the request and, when there is a visiting fee, the payment to open. */
export const createAmcRequestController = wrap(async (req, res) => {
  const data = validatePackageRequestDto(req.body);
  if (!data.amcPackageId) throw new ValidationError('Choose an AMC plan');
  const result = await packageRequests.createPackageRequest(req.user.userId, data);
  const message = result.razorpay
    ? 'Request saved. Pay the visiting fee to send it to contractors near you.'
    : 'Request received. It has been sent to contractors near you.';
  return sendResponse(res, 201, message, result);
});

export const listMyAmcRequestsController = wrap(async (req, res) => {
  const requests = await visits.listCustomerRequests(req.user.userId, { segment: 'amc' });
  return sendResponse(res, 200, 'Your AMC bookings', { requests });
});

/** Every per-booking customer route below is only valid for an AMC booking. */
export const requireAmcRequestParam = asyncHandler(async (req, _res, next) => {
  const id = validateObjectId(req.params.id, 'request id');
  const row = await PackageRequest.findOne({ _id: id, 'package.segment': 'amc' }).select('_id').lean();
  if (!row) throw new ValidationError('Request not found');
  next();
});
