import mongoose from 'mongoose';
import { ValidationError } from '../../../core/auth/errors.js';

/**
 * Small validators shared across construction controllers that don't belong to
 * any one flow (packages, budget services, materials, projects…).
 */

export const validateObjectId = (value, label = 'id') => {
  const id = String(value || '').trim();
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ValidationError(`Invalid ${label}`);
  }
  return id;
};

export const validateReasonDto = (body = {}, { required = true, label = 'reason' } = {}) => {
  const value = String(body?.reason ?? body?.note ?? '').trim();
  if (required && !value) throw new ValidationError(`Please give a ${label}`);
  if (value.length > 2000) throw new ValidationError('That is too long');
  return value;
};
