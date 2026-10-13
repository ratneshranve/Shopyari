import { Counter } from '../../../core/models/counter.model.js';
import { SecuritySettings } from '../models/securitySettings.model.js';
import { SecurityAlertReason, DEFAULT_ALERT_REASONS } from '../models/securityAlertReason.model.js';
import { ValidationError } from '../../../core/auth/errors.js';

const CACHE_MS = 30_000;
let settingsCache = { at: 0, value: null };
let reasonsCache = { at: 0, value: null };

/** Human-readable sequence numbers: QRS-000123, ALT-000045. */
export const nextSequence = async (model, prefix) => {
  const counter = await Counter.findOneAndUpdate(
    { model },
    { $inc: { seq: 1 } },
    { new: true, upsert: true },
  ).lean();
  return `${prefix}-${String(counter.seq).padStart(6, '0')}`;
};

export const getSettings = async (force = false) => {
  if (!force && settingsCache.value && Date.now() - settingsCache.at < CACHE_MS) {
    return settingsCache.value;
  }
  const doc = await SecuritySettings.findOneAndUpdate(
    { singleton: 'default' },
    { $setOnInsert: { singleton: 'default' } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  ).lean();
  settingsCache = { at: Date.now(), value: doc };
  return doc;
};

export const updateSettings = async (patch) => {
  const $set = {};
  const walk = (obj, prefix) => {
    Object.entries(obj || {}).forEach(([k, v]) => {
      const path = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, path);
      else if (v !== undefined) $set[path] = v;
    });
  };
  walk(patch, '');
  const doc = await SecuritySettings.findOneAndUpdate(
    { singleton: 'default' },
    { $set },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).lean();
  settingsCache = { at: Date.now(), value: doc };
  return doc;
};

/** Seeds the default reasons the first time anything asks for them. */
const ensureReasonsSeeded = async () => {
  const count = await SecurityAlertReason.estimatedDocumentCount();
  if (count > 0) return;
  await SecurityAlertReason.bulkWrite(
    DEFAULT_ALERT_REASONS.map((r) => ({
      updateOne: { filter: { key: r.key }, update: { $setOnInsert: r }, upsert: true },
    })),
  );
};

export const listReasons = async ({ includeInactive = false, force = false } = {}) => {
  if (!includeInactive && !force && reasonsCache.value && Date.now() - reasonsCache.at < CACHE_MS) {
    return reasonsCache.value;
  }
  await ensureReasonsSeeded();
  const filter = includeInactive ? {} : { active: true };
  const rows = await SecurityAlertReason.find(filter).sort({ order: 1, createdAt: 1 }).lean();
  if (!includeInactive) reasonsCache = { at: Date.now(), value: rows };
  return rows;
};

export const reasonsForAssetType = async (assetType) =>
  (await listReasons()).filter((r) => r.assetTypes.includes(assetType));

const invalidateReasons = () => {
  reasonsCache = { at: 0, value: null };
};

export const createReason = async (data) => {
  const exists = await SecurityAlertReason.exists({ key: data.key });
  if (exists) throw new ValidationError('A reason with this key already exists');
  const row = await SecurityAlertReason.create(data);
  invalidateReasons();
  return row.toObject();
};

export const updateReason = async (id, data) => {
  const { key, ...rest } = data; // the key is referenced by past alerts; never renamed
  const row = await SecurityAlertReason.findByIdAndUpdate(id, { $set: rest }, { new: true, runValidators: true }).lean();
  if (!row) throw new ValidationError('Reason not found');
  invalidateReasons();
  return row;
};

export const deleteReason = async (id) => {
  const row = await SecurityAlertReason.findById(id);
  if (!row) throw new ValidationError('Reason not found');
  if (row.key === 'other') throw new ValidationError('"Something else" is the fallback reason and cannot be deleted');
  await row.deleteOne();
  invalidateReasons();
  return { deleted: true };
};
