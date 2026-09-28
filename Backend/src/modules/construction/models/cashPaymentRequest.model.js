import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

const CASH_PAYMENT_STATUSES = [
  'pending_admin_approval',
  // Legacy: raised before the office took over cash confirmation. Admin can still act on them.
  'pending_contractor_approval',
  'approved',
  'rejected',
  'cancelled',
];

const cashPaymentRequestSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConstructionProject',
      required: true,
      index: true,
    },
    stageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectStage',
      default: null,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FoodUser',
      required: true,
      index: true,
    },
    contractorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ContractorProfile',
      required: true,
      index: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 1,
    },

    commissionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commissionPercent: {
      type: Number,
      default: 0,
      min: 0,
    },

    walletTransactionReference: {
      type: String,
      trim: true,
      default: '',
    },

    status: {
      type: String,
      enum: CASH_PAYMENT_STATUSES,
      default: 'pending_admin_approval',
      index: true,
    },

    /** Cash is handed to the office; an admin confirms it was received. */
    adminApprovedAt: { type: Date, default: null },
    adminApprovedBy: { type: actionPerformerSchema, default: null },
    /** Receipt / reference the admin noted when confirming (optional). */
    receiptReference: { type: String, trim: true, default: '', maxlength: 120 },

    contractorApprovedAt: {
      type: Date,
      default: null,
    },
    contractorApprovedBy: {
      type: actionPerformerSchema,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },

    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
  },
  {
    collection: 'construction_cash_payments',
    timestamps: true,
  },
);

cashPaymentRequestSchema.index({ projectId: 1, status: 1, createdAt: -1 });
cashPaymentRequestSchema.index({ contractorId: 1, status: 1, createdAt: -1 });

export const CashPaymentRequest =
  mongoose.models.CashPaymentRequest ||
  mongoose.model('CashPaymentRequest', cashPaymentRequestSchema, 'construction_cash_payments');

export const CASH_PAYMENT_STATUS_VALUES = CASH_PAYMENT_STATUSES;
