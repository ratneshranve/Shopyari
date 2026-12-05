import mongoose from 'mongoose';
import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';
import { STICKER_LAYOUTS } from '../services/sticker.service.js';

const firstIssue = (result) => {
  const issue = result.error.errors[0];
  const where = issue.path.length && typeof issue.path[0] === 'string' ? `${issue.path.join('.')}: ` : '';
  return `${where}${issue.message}`;
};

const parse = (schema, data) => {
  const result = schema.safeParse(data ?? {});
  if (!result.success) throw new ValidationError(firstIssue(result));
  return result.data;
};

export const validateObjectId = (value, label = 'id') => {
  if (!mongoose.Types.ObjectId.isValid(String(value || ''))) throw new ValidationError(`Invalid ${label}`);
  return String(value);
};

/** Only https (or our own relative upload paths) — photo URLs end up in <img> tags. */
const photoUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) =>
      v === '' ||
      /^https:\/\//i.test(v) ||
      /^http:\/\/localhost[:/]/i.test(v) ||
      // Local storage mode returns our own relative path.
      /^\/(api\/v1\/)?uploads\/[A-Za-z0-9._-]+$/.test(v),
    'That photo link is not valid',
  )
  .optional();

// Free text is stored and shown back as text only; this strips control chars and angle brackets.
const cleanText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v.replace(/[\u0000-\u001F\u007F<>]/g, ''));

const label = cleanText(40).pipe(z.string().min(1, 'Give it a name people will see when they scan'));

const alertPrefs = z
  .object({
    push: z.boolean().optional(),
    sms: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
    notifyOnDutyDriver: z.boolean().optional(),
  })
  .optional();

const vehicle = z.object({
  kind: z.enum(['car', 'bike', 'scooter', 'other']).default('car'),
  plateNo: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().regex(/^[A-Z0-9]{4,12}$/, 'Enter a valid number plate'))
    .optional()
    .or(z.literal('')),
  make: cleanText(40).optional(),
  model: cleanText(40).optional(),
  color: cleanText(24).optional(),
});

const person = z.object({
  firstName: cleanText(40).pipe(z.string().min(1, 'First name is required')),
  relation: cleanText(30).optional(),
  notes: cleanText(200).optional(),
});

const item = z.object({
  category: z.enum(['pet', 'bag', 'keys', 'wallet', 'gadget', 'other']).default('other'),
  description: cleanText(120).optional(),
});

const createAssetSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('vehicle'), label, photoUrl, alertPrefs, vehicle }),
  z.object({
    type: z.literal('person'),
    label,
    photoUrl,
    alertPrefs,
    person,
    guardianConsent: z.literal(true, { errorMap: () => ({ message: 'Please confirm you are the parent or guardian' }) }),
  }),
  z.object({ type: z.literal('item'), label, photoUrl, alertPrefs, item }),
]);

export const validateCreateAsset = (body) => parse(createAssetSchema, body);

export const validateUpdateAsset = (body) =>
  parse(
    z.object({
      label: label.optional(),
      photoUrl,
      alertPrefs,
      vehicle: vehicle.partial().optional(),
      person: person.partial().optional(),
      item: item.partial().optional(),
    }),
    body,
  );

export const validateTagStatus = (body) => parse(z.object({ status: z.enum(['active', 'paused']) }), body).status;

export const validateStickerLayout = (value) => (STICKER_LAYOUTS.includes(value) ? value : 'vehicle');

export const validateAlertStatus = (body) =>
  parse(z.object({ status: z.enum(['seen', 'resolved', 'spam', 'new']) }), body).status;

const objectId = z.string().refine((v) => mongoose.Types.ObjectId.isValid(v), 'Invalid id');

export const validateInviteDriver = (body) =>
  parse(
    z.object({
      driverName: cleanText(60).pipe(z.string().min(2, "Enter the driver's name")),
      photoUrl,
      vehicleAssetIds: z.array(objectId).max(20).default([]),
    }),
    body,
  );

export const validateDriverCode = (body) => parse(z.object({ code: z.string().trim().min(4).max(40) }), body);

export const validateDriverRequest = (body) =>
  parse(z.object({ code: z.string().trim().min(4).max(40), vehicleAssetIds: z.array(objectId).max(20).default([]) }), body);

export const validateUpdateDriver = (body) =>
  parse(
    z.object({
      driverName: cleanText(60).pipe(z.string().min(2)).optional(),
      photoUrl,
      vehicleAssetIds: z.array(objectId).max(20).optional(),
      status: z.enum(['active', 'suspended']).optional(),
    }),
    body,
  );

export const validateInviteCode = (body) =>
  parse(z.object({ code: z.string().trim().min(4).max(20), consentVersion: z.coerce.number().int().optional() }), body);

export const validateAccept = (body) => parse(z.object({ consentVersion: z.coerce.number().int() }), body);

export const validateStartDuty = (body) =>
  parse(z.object({ linkId: objectId, vehicleAssetId: objectId.optional().nullable() }), body);

const point = z.object({
  lat: z.coerce.number(),
  lng: z.coerce.number(),
  accuracy: z.coerce.number().nullable().optional(),
  speed: z.coerce.number().nullable().optional(),
  heading: z.coerce.number().nullable().optional(),
  at: z.union([z.string(), z.number()]).optional(),
});

export const validateLocationBatch = (body) =>
  parse(z.object({ points: z.array(point).min(1).max(500) }), body).points;

export const validatePublicAlert = (body) =>
  parse(
    z.object({
      reasonKey: z.string().trim().min(1).max(40),
      note: cleanText(280).optional(),
      idemKey: z.string().trim().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
      website: z.string().max(200).optional(), // honeypot
    }),
    body,
  );

// ---------- Admin ----------

const reasonBody = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{2,40}$/, 'Key: lower-case letters, numbers and _ only'),
  label: cleanText(80).pipe(z.string().min(2)),
  hint: cleanText(120).optional(),
  emoji: z.string().max(8).optional(),
  assetTypes: z.array(z.enum(['self', 'vehicle', 'person', 'item'])).min(1, 'Pick at least one type'),
  severity: z.enum(['low', 'high', 'critical']),
  noteRequired: z.boolean().optional(),
  active: z.boolean().optional(),
  order: z.coerce.number().int().min(0).max(999).optional(),
});

export const validateCreateReason = (body) => parse(reasonBody, body);
export const validateUpdateReason = (body) => parse(reasonBody.partial(), body);

export const validateAdminTagStatus = (body) =>
  parse(z.object({ status: z.enum(['active', 'paused', 'revoked']) }), body).status;

export const validateTagReview = (body) =>
  parse(z.object({ decision: z.enum(['approve', 'reject']), note: cleanText(200).optional() }), body);

export const validateSettings = (body) =>
  parse(
    z.object({
      limits: z
        .object({
          maxAssetsPerUser: z.coerce.number().int().min(1).max(500),
          maxDriversPerOwner: z.coerce.number().int().min(0).max(50),
          maxAlertsPerTagPerHour: z.coerce.number().int().min(1).max(100),
          maxSmsPerOwnerPerDay: z.coerce.number().int().min(0).max(200),
        })
        .partial()
        .optional(),
      channels: z.object({ sms: z.boolean(), whatsapp: z.boolean() }).partial().optional(),
      publicPage: z.object({ brandName: cleanText(60), supportText: cleanText(200) }).partial().optional(),
    }),
    body,
  );
