import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * AmcPackage — a yearly maintenance plan the office builds from AmcServices
 * ("Silver: plumbing, water leakage, plaster ... for 12 months").
 *
 * Only the office creates these. The customer picks one, pays the site visiting
 * fee, and a nearby contractor inspects the property; the office then quotes the
 * actual yearly amount. `price` is therefore an optional "starting from" figure
 * shown on the card, never what the customer is charged for the contract.
 *
 * Booked through the same engine as a construction package (PackageRequest with
 * `package.segment: 'amc'`), which is why `visitingFee` mirrors the field on
 * ConstructionPackage.
 */
const includedServiceSchema = new mongoose.Schema(
  {
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'AmcService', required: true },
    /** Scheduled visits for this service across the term. 0 = on call, no fixed schedule. */
    visitsPerYear: { type: Number, default: 0, min: 0, max: 365 },
    /** Anything the customer should know about this line, e.g. "labour + minor fittings". */
    note: { type: String, default: '', trim: true, maxlength: 200 },
  },
  { _id: false },
);

const amcPackageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    tagline: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    image: { type: String, default: '', trim: true },
    /** Small label on the card, e.g. "Most popular". */
    badge: { type: String, default: '', trim: true, maxlength: 40 },
    /** Card accent: silver | gold | platinum | other. Purely visual. */
    tier: { type: String, enum: ['silver', 'gold', 'platinum', 'other'], default: 'other' },

    durationMonths: { type: Number, default: 12, min: 1, max: 60 },
    /** "Starting from" yearly price in whole rupees. Null = quoted after the visit. */
    price: { type: Number, default: null, min: 0 },
    /** What the customer pays up front for the inspection visit. 0 = free visit. */
    visitingFee: { type: Number, default: 0, min: 0 },

    services: { type: [includedServiceSchema], default: [] },
    /** Extra selling points that are not a service, e.g. "24x7 helpline". */
    features: { type: [String], default: [] },
    terms: { type: String, default: '', trim: true, maxlength: 3000 },

    displayOrder: { type: Number, default: 0, index: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active', index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: actionPerformerSchema, default: null },
    createdBy: { type: actionPerformerSchema, default: null },
    updatedBy: { type: actionPerformerSchema, default: null },
  },
  { collection: 'amc_packages', timestamps: true },
);

amcPackageSchema.index({ isDeleted: 1, status: 1, displayOrder: 1 });

export const AmcPackage = mongoose.models.AmcPackage
  || mongoose.model('AmcPackage', amcPackageSchema, 'amc_packages');
