import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionPaymentLedger — the single source of truth for every rupee that moves on a
 * construction project, online or cash.
 *
 * Before this, online money lived in the core `WalletHoldLedger` (shared with every other
 * module) and cash money lived nowhere at all — it was a handful of counters
 * (`cashFundedAmount`, `cashReleasedAmount`, `cashRefundedAmount` on `ConstructionProject`)
 * incremented directly, in five different service files, with no row-level record of any one
 * cash movement. Two admins looking at the same project's history had to check two different
 * places, and one of those places had no history at all.
 *
 * Every write here is IMMUTABLE and idempotent on `reference` (unique, partial index below) —
 * a retried request writes the same row twice and only the first sticks. Nothing may ever
 * update or delete a row once written: the ledger is worthless as a source of truth the moment
 * it can be edited after the fact.
 *
 * `direction` is 'in' for money entering the project's holding (an online payment or a
 * confirmed cash payment) and 'out' for money leaving it (a stage payout, retention, a dispute
 * settlement, a cancellation refund) — to a contractor or back to a customer.
 *
 * The cached totals on `ConstructionProject` (`fundedAmount`, `cashFundedAmount`, etc.) remain
 * for fast reads, but `paymentLedger.service.js#recomputeProjectTotals` can always rebuild them
 * from this collection — this is the ledger that reconciliation trusts.
 */
const CATEGORIES = [
  'funded',              // money entered the project's holding
  'stage_payout',        // paid to the contractor after a stage was approved
  'retention_payout',    // retention paid to the contractor after handover
  'dispute_payout',      // a dispute settled in the contractor's favour
  'dispute_refund',      // a dispute settled back to the customer
  'cancellation_refund', // returned to the customer when a project was cancelled
];

const paymentLedgerSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConstructionProject',
      required: true,
      index: true,
    },
    /** Set when the entry is tied to one milestone, e.g. a stage payout or its retention. */
    stageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProjectStage',
      default: null,
      index: true,
    },

    category: { type: String, enum: CATEGORIES, required: true, index: true },
    direction: { type: String, enum: ['in', 'out'], required: true },
    method: { type: String, enum: ['online', 'cash'], required: true, index: true },

    amount: { type: Number, required: true, min: 0 },
    /** Only meaningful on a payout row — what the platform kept and what stayed held back. */
    commissionAmount: { type: Number, default: 0, min: 0 },
    retainedAmount: { type: Number, default: 0, min: 0 },

    /** Who the money went to, on an 'out' row. Empty on an 'in' row — it enters the pool, not a person. */
    payee: {
      entityType: { type: String, enum: ['customer', 'contractor', ''], default: '' },
      entityId: { type: mongoose.Schema.Types.ObjectId, default: null },
    },

    /**
     * Idempotency key. Always derived from the business event, never random — a retried
     * approval or a double-tapped button must land on the SAME reference and be rejected by
     * the unique index, not create a second row with a random suffix.
     */
    reference: { type: String, required: true, trim: true },
    reason: { type: String, trim: true, default: '', maxlength: 300 },

    /** Where this entry is mirrored from, for tracing — the wallet hold ledger entry, or the cash request. */
    source: {
      model: { type: String, enum: ['WalletHold', 'CashPaymentRequest', ''], default: '' },
      id: { type: mongoose.Schema.Types.ObjectId, default: null },
    },

    performedBy: { type: actionPerformerSchema, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { collection: 'construction_payment_ledger', timestamps: true },
);

paymentLedgerSchema.index({ projectId: 1, createdAt: 1 });
paymentLedgerSchema.index({ reference: 1 }, { unique: true });

const rejectMutation = (operation) => function blockMutation(next) {
  next(new Error(`construction_payment_ledger is append-only — ${operation} is not permitted.`));
};
paymentLedgerSchema.pre('updateOne', { document: false, query: true }, rejectMutation('updateOne'));
paymentLedgerSchema.pre('updateMany', { document: false, query: true }, rejectMutation('updateMany'));
paymentLedgerSchema.pre('findOneAndUpdate', rejectMutation('findOneAndUpdate'));
paymentLedgerSchema.pre('deleteOne', { document: false, query: true }, rejectMutation('deleteOne'));
paymentLedgerSchema.pre('deleteMany', { document: false, query: true }, rejectMutation('deleteMany'));
paymentLedgerSchema.pre('findOneAndDelete', rejectMutation('findOneAndDelete'));
paymentLedgerSchema.pre('save', function blockResave(next) {
  if (!this.isNew) return next(new Error('construction_payment_ledger rows are immutable once written.'));
  next();
});

export const ConstructionPaymentLedger = mongoose.models.ConstructionPaymentLedger
  || mongoose.model('ConstructionPaymentLedger', paymentLedgerSchema, 'construction_payment_ledger');

export const PAYMENT_LEDGER_CATEGORIES = CATEGORIES;
