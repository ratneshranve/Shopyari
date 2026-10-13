import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { AmcService } from '../models/amcService.model.js';
import { AmcPackage } from '../models/amcPackage.model.js';

const alive = { isDeleted: { $ne: true } };

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const exactNameRegex = (name) => new RegExp(`^${escapeRegex(name)}$`, 'i');

const audit = (entityType, action, extra) => recordAudit({
  module: 'amc',
  entityType,
  ...extra,
  action,
});

// ---------- Services (admin) ----------

const assertNoDuplicateService = async (name, { excludeId } = {}) => {
  const filter = { name: exactNameRegex(name), ...alive };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await AmcService.findOne(filter).select('name').lean();
  if (existing) throw new ValidationError(`"${existing.name}" already exists`);
};

export const listServices = async ({ status } = {}) => {
  const filter = { ...alive };
  if (status === 'active' || status === 'inactive') filter.status = status;
  return AmcService.find(filter).sort({ displayOrder: 1, name: 1 }).lean();
};

export const createService = async (data, reqUser = null) => {
  await assertNoDuplicateService(data.name);
  const performer = extractPerformer(reqUser);
  const doc = await AmcService.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('service', 'amc_service.created', {
    entityId: doc._id,
    after: { name: doc.name },
    performedBy: performer,
  });
  return doc.toObject();
};

export const updateService = async (id, data, reqUser = null) => {
  const doc = await AmcService.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Service not found');
  if (data.name && data.name.toLowerCase() !== doc.name.toLowerCase()) {
    await assertNoDuplicateService(data.name, { excludeId: id });
  }
  const before = { name: doc.name, status: doc.status };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, { updatedBy: performer });
  await doc.save();
  await audit('service', 'amc_service.updated', {
    entityId: doc._id,
    before,
    after: { name: doc.name, status: doc.status },
    performedBy: performer,
  });
  return doc.toObject();
};

export const deleteService = async (id, reqUser = null) => {
  const doc = await AmcService.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Service not found');

  // A package that still lists it would silently lose a line the customer was sold.
  const inUse = await AmcPackage
    .findOne({ ...alive, 'services.serviceId': doc._id })
    .select('name')
    .lean();
  if (inUse) {
    throw new ValidationError(`"${doc.name}" is part of the "${inUse.name}" package. Remove it from the package first.`);
  }

  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();
  await audit('service', 'amc_service.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  return { id: String(id) };
};

// ---------- Packages (admin) ----------

/** Every service a package lists must be a real, live one — never trusted from the client. */
const assertServicesExist = async (services = []) => {
  if (!services.length) return;
  const ids = services.map((s) => s.serviceId);
  if (new Set(ids.map(String)).size !== ids.length) {
    throw new ValidationError('A service can only be added to a package once');
  }
  const found = await AmcService.countDocuments({ _id: { $in: ids }, ...alive });
  if (found !== ids.length) throw new ValidationError('One of the selected services is no longer available');
};

const assertNoDuplicatePackage = async (name, { excludeId } = {}) => {
  const filter = { name: exactNameRegex(name), ...alive };
  if (excludeId) filter._id = { $ne: excludeId };
  const existing = await AmcPackage.findOne(filter).select('name').lean();
  if (existing) throw new ValidationError(`"${existing.name}" already exists`);
};

export const listPackages = async ({ status } = {}) => {
  const filter = { ...alive };
  if (status === 'active' || status === 'inactive') filter.status = status;
  return AmcPackage
    .find(filter)
    .populate('services.serviceId', 'name icon status isDeleted')
    .sort({ displayOrder: 1, name: 1 })
    .lean();
};

export const createPackage = async (data, reqUser = null) => {
  await assertNoDuplicatePackage(data.name);
  await assertServicesExist(data.services);
  const performer = extractPerformer(reqUser);
  const doc = await AmcPackage.create({ ...data, createdBy: performer, updatedBy: performer });
  await audit('package', 'amc_package.created', {
    entityId: doc._id,
    after: { name: doc.name, services: doc.services.length, visitingFee: doc.visitingFee },
    performedBy: performer,
  });
  return doc.toObject();
};

export const updatePackage = async (id, data, reqUser = null) => {
  const doc = await AmcPackage.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Package not found');
  if (data.name && data.name.toLowerCase() !== doc.name.toLowerCase()) {
    await assertNoDuplicatePackage(data.name, { excludeId: id });
  }
  if (data.services) await assertServicesExist(data.services);
  const before = { name: doc.name, status: doc.status, visitingFee: doc.visitingFee };
  const performer = extractPerformer(reqUser);
  Object.assign(doc, data, { updatedBy: performer });
  await doc.save();
  await audit('package', 'amc_package.updated', {
    entityId: doc._id,
    before,
    after: { name: doc.name, status: doc.status, visitingFee: doc.visitingFee },
    performedBy: performer,
  });
  return doc.toObject();
};

export const deletePackage = async (id, reqUser = null) => {
  const doc = await AmcPackage.findOne({ _id: id, ...alive });
  if (!doc) throw new ValidationError('Package not found');
  const performer = extractPerformer(reqUser);
  doc.isDeleted = true;
  doc.deletedAt = new Date();
  doc.deletedBy = performer;
  await doc.save();
  await audit('package', 'amc_package.deleted', {
    entityId: doc._id,
    before: { name: doc.name },
    performedBy: performer,
  });
  return { id: String(id) };
};

// ---------- Customer ----------

/** What the app shows: active packages with their active services spelled out. */
export const listCustomerPackages = async () => {
  const docs = await AmcPackage
    .find({ ...alive, status: 'active' })
    .populate('services.serviceId', 'name icon description status isDeleted')
    .sort({ displayOrder: 1, name: 1 })
    .lean();

  return docs.map((pkg) => ({
    id: String(pkg._id),
    name: pkg.name,
    tagline: pkg.tagline,
    description: pkg.description,
    image: pkg.image,
    badge: pkg.badge,
    tier: pkg.tier,
    durationMonths: pkg.durationMonths,
    price: pkg.price,
    visitingFee: pkg.visitingFee,
    features: pkg.features,
    terms: pkg.terms,
    services: (pkg.services || [])
      .filter((line) => line.serviceId && line.serviceId.status === 'active' && !line.serviceId.isDeleted)
      .map((line) => ({
        id: String(line.serviceId._id),
        name: line.serviceId.name,
        icon: line.serviceId.icon,
        description: line.serviceId.description,
        visitsPerYear: line.visitsPerYear,
        note: line.note,
      })),
  }));
};

/** The package as a booking needs it: live, with the names to freeze onto the request. */
export const loadBookablePackage = async (id) => {
  const pkg = await AmcPackage
    .findOne({ _id: id, ...alive, status: 'active' })
    .populate('services.serviceId', 'name status isDeleted')
    .lean();
  if (!pkg) return null;
  return {
    ...pkg,
    serviceNames: (pkg.services || [])
      .filter((line) => line.serviceId && line.serviceId.status === 'active' && !line.serviceId.isDeleted)
      .map((line) => line.serviceId.name),
  };
};
