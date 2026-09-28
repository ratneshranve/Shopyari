import { z } from 'zod';
import { ValidationError } from '../../../core/auth/errors.js';

/**
 * Settings are updated section by section — the admin UI saves one card at a time,
 * and a partial payload must never blank out a section it did not send.
 */
const stagesSchema = z.object({
  stageApprovalMode: z
    .enum(['customer_only', 'customer_or_supervisor', 'supervisor_required'])
    .optional(),
  approvalEscalationDays: z.coerce.number().int().min(1).max(90).optional(),
  autoApproveAfterDays: z.coerce.number().int().min(0).max(365).optional(),
  delayAlertAfterDays: z.coerce.number().int().min(0).max(90).optional(),
});

const matchingSchema = z.object({
  shortlistSize: z.coerce.number().int().min(1).max(20).optional(),
  leadResponseHours: z.coerce.number().int().min(1).max(336).optional(),
});

const commissionSchema = z.object({
  model: z.enum(['percentage', 'fixed', 'none']).optional(),
  value: z.coerce.number().min(0).optional(),
});

const moneySchema = z.object({
  retentionPercent: z.coerce.number().min(0).max(25).optional(),
  defectLiabilityDays: z.coerce.number().int().min(0).max(1095).optional(),
  siteVisitAcceptanceFeeEnabled: z.boolean().optional(),
  siteVisitAcceptanceFee: z.coerce.number().min(0).optional(),
});

const settingsSchema = z.object({
  stages: stagesSchema.optional(),
  matching: matchingSchema.optional(),
  commission: commissionSchema.optional(),
  money: moneySchema.optional(),
  documentTypes: z.array(z.string().max(120)).max(40).optional(),
});

const trimList = (values, max) => (values || [])
  .map((v) => String(v || '').trim())
  .filter(Boolean)
  .slice(0, max);

export const validateUpdateSettingsDto = (body = {}) => {
  const result = settingsSchema.safeParse(body);
  if (!result.success) {
    const issue = result.error.errors[0];
    const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
    throw new ValidationError(`${where}${issue.message}`);
  }
  const data = result.data;

  if (data.documentTypes !== undefined) {
    data.documentTypes = trimList(data.documentTypes, 40);
  }

  return data;
};
