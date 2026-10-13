import mongoose from 'mongoose';

/**
 * Anything an owner protects with a QR: themselves, a vehicle, a family member,
 * or an item. Drivers are not assets — they are people with their own login and
 * live in SecurityDriverLink.
 *
 * Only `type` and `label` are ever shown to a stranger who scans the tag. Every
 * other field is private to the owner.
 */
export const ASSET_TYPES = ['self', 'vehicle', 'person', 'item'];

const securityAssetSchema = new mongoose.Schema(
  {
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'FoodUser', required: true, index: true },
    type: { type: String, enum: ASSET_TYPES, required: true },
    assetNo: { type: String, required: true, unique: true },
    label: { type: String, required: true, trim: true, maxlength: 40 },
    photoUrl: { type: String, default: '' },

    vehicle: {
      kind: { type: String, enum: ['car', 'bike', 'scooter', 'other'], default: undefined },
      plateNo: { type: String, trim: true, uppercase: true, default: undefined },
      make: { type: String, trim: true, default: undefined },
      model: { type: String, trim: true, default: undefined },
      color: { type: String, trim: true, default: undefined },
    },
    person: {
      firstName: { type: String, trim: true, default: undefined },
      relation: { type: String, trim: true, default: undefined },
      notes: { type: String, trim: true, default: undefined },
      // DPDP Act: a parent adding a child's data records explicit consent.
      guardianConsentAt: { type: Date, default: undefined },
    },
    item: {
      category: { type: String, enum: ['pet', 'bag', 'keys', 'wallet', 'gadget', 'other'], default: undefined },
      description: { type: String, trim: true, default: undefined },
    },

    alertPrefs: {
      push: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
      // Vehicles only: also tell the driver currently on duty with this car.
      notifyOnDutyDriver: { type: Boolean, default: true },
    },

    status: { type: String, enum: ['active', 'archived'], default: 'active', index: true },
  },
  { timestamps: true },
);

securityAssetSchema.index({ ownerId: 1, type: 1, status: 1 });
// One self asset per owner, created on first visit.
securityAssetSchema.index(
  { ownerId: 1 },
  { unique: true, partialFilterExpression: { type: 'self' }, name: 'one_self_per_owner' },
);

export const SecurityAsset = mongoose.model('SecurityAsset', securityAssetSchema, 'security_assets');
