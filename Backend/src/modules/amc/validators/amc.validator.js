import { z } from 'zod';
import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string'
    ? `${issue.path.join('.')}: `
    : '';
  return `${where}${issue.message}`;
};

const trimmedList = (values, max = 30) => (values || [])
  .map((v) => String(v || '').trim())
  .filter(Boolean)
  .slice(0, max);

const objectId = (message) => z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), message);

const tidyStrings = (data, keys) => {
  const out = { ...data };
  keys.forEach((key) => { if (out[key] !== undefined) out[key] = out[key].trim(); });
  return out;
};

// ---------- Service ----------

const serviceSchema = z.object({
  name: z.string({ required_error: 'Service name is required' }).trim().min(1, 'Service name is required').max(120),
  description: z.string().max(1000).optional(),
  icon: z.string().max(40).optional(),
  image: z.string().max(1000).optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const validateCreateServiceDto = (body = {}) => {
  const result = serviceSchema.safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  return tidyStrings({
    ...result.data,
    description: result.data.description ?? '',
    icon: result.data.icon || 'wrench',
    image: result.data.image ?? '',
    displayOrder: result.data.displayOrder ?? 0,
    status: result.data.status || 'active',
  }, ['name', 'description', 'icon', 'image']);
};

export const validateUpdateServiceDto = (body = {}) => {
  const result = serviceSchema.partial().safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  return tidyStrings(result.data, ['name', 'description', 'icon', 'image']);
};

// ---------- Package ----------

// null and '' are matched BEFORE the number: z.coerce.number() turns both into 0,
// and a cleared price must stay "no price", not become ₹0.
const optionalPrice = z
  .union([
    z.null(),
    z.literal(''),
    z.coerce.number().int('Price must be a whole number of rupees').min(0, 'Price cannot be negative'),
  ])
  .optional();

const lineSchema = z.object({
  serviceId: objectId('Choose a valid service'),
  visitsPerYear: z.coerce.number().int('Visits must be a whole number').min(0).max(365).optional(),
  note: z.string().max(200).optional(),
});

const packageSchema = z.object({
  name: z.string({ required_error: 'Package name is required' }).trim().min(1, 'Package name is required').max(120),
  tagline: z.string().max(160).optional(),
  description: z.string().max(2000).optional(),
  image: z.string().max(1000).optional(),
  badge: z.string().max(40).optional(),
  tier: z.enum(['silver', 'gold', 'platinum', 'other']).optional(),
  durationMonths: z.coerce.number().int().min(1, 'Duration must be at least 1 month').max(60).optional(),
  price: optionalPrice,
  visitingFee: z.coerce.number().int('Visiting fee must be a whole number of rupees').min(0, 'Visiting fee cannot be negative').optional(),
  services: z.array(lineSchema).max(60).optional(),
  features: z.array(z.string().max(200)).max(30).optional(),
  terms: z.string().max(3000).optional(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

const normalizePackage = (data) => {
  const out = tidyStrings(data, ['name', 'tagline', 'description', 'image', 'badge', 'terms']);
  if (out.features !== undefined) out.features = trimmedList(out.features);
  if (out.price === '') out.price = null;
  if (out.services !== undefined) {
    out.services = out.services.map((line) => ({
      serviceId: line.serviceId,
      visitsPerYear: line.visitsPerYear ?? 0,
      note: (line.note || '').trim(),
    }));
  }
  return out;
};

export const validateCreatePackageDto = (body = {}) => {
  const result = packageSchema.safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  const d = result.data;
  return normalizePackage({
    ...d,
    tagline: d.tagline ?? '',
    description: d.description ?? '',
    image: d.image ?? '',
    badge: d.badge ?? '',
    tier: d.tier || 'other',
    durationMonths: d.durationMonths ?? 12,
    price: d.price ?? null,
    visitingFee: d.visitingFee ?? 0,
    services: d.services ?? [],
    features: d.features ?? [],
    terms: d.terms ?? '',
    displayOrder: d.displayOrder ?? 0,
    status: d.status || 'active',
  });
};

export const validateUpdatePackageDto = (body = {}) => {
  const result = packageSchema.partial().safeParse(body);
  if (!result.success) throw new ValidationError(firstIssue(result));
  return normalizePackage(result.data);
};
