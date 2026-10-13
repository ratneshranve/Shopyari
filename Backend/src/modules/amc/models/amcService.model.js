import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcService — one kind of maintenance work the office offers under AMC
 * (plumbing, water leakage, plaster, painting ...).
 *
 * It is a catalogue entry, not a price list: the price lives on the AmcPackage that
 * bundles it. Packages reference services by id, so renaming a service here renames
 * it everywhere, while a booking keeps its own snapshot of the names it was sold with.
 */
const amcServiceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    /** A lucide icon name the apps know how to draw; unknown names fall back to a wrench. */
    icon: { type: String, default: 'wrench', trim: true, maxlength: 40 },
    image: { type: String, default: '', trim: true },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_services', timestamps: true },
);

amcServiceSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });

export const AmcService = mongoose.models.AmcService
  || mongoose.model('AmcService', amcServiceSchema, 'amc_services');
