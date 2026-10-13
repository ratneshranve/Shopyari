import mongoose from 'mongoose';
import { actionPerformerSchema } from '../../../core/models/actionPerformer.schema.js';

/**
 * ConstructionSettings — one document, admin-managed.
 *
 * This is what converts most of the BRD's open questions from build-blockers into
 * settings SMS Pro Venture controls. Every default below matches the recommendation
 * in the Decision Register, so shipping unchanged means shipping our advice; each
 * one can be overruled without a release.
 *
 *   Q13 who confirms a stage is done     → stages.stageApprovalMode + escalation
 *   Q16 what documents to store          → documentTypes
 *   commission                           → commission.*
 *
 * Only settings something actually reads live here. The old stage-plan guardrails,
 * site-visit charge, variation orders, cancellation terms and tiered commission were
 * removed with the enquiry pipeline — nothing enforced them.
 */

const UNITS = ['sqft', 'sqm', 'rft', 'rmt', 'cuft', 'cum', 'nos', 'lumpsum', 'day'];

const constructionSettingsSchema = new mongoose.Schema(
  {
    /** Guards the singleton — only one document may ever exist. */
    key: { type: String, default: 'construction', unique: true, immutable: true },

    // ---------- Stages and approval (BRD C17, W12, W16 · Q13) ----------
    stages: {
      /**
       * Q13 — the single most important fairness setting in the module.
       * customer_only lets a difficult customer withhold a contractor's payment
       * indefinitely, which is how a contractor network dies. The default lets the
       * customer approve first and escalates to a supervisor if they go quiet.
       */
      stageApprovalMode: {
        type: String,
        enum: ['customer_only', 'customer_or_supervisor', 'supervisor_required'],
        default: 'customer_or_supervisor',
      },
      approvalEscalationDays: { type: Number, default: 7, min: 1, max: 90 },
      /** 0 = never auto-approve. A last-resort backstop, off by default. */
      autoApproveAfterDays: { type: Number, default: 0, min: 0, max: 365 },
      /** BRD C18 — alert both sides once a stage passes its target date. */
      delayAlertAfterDays: { type: Number, default: 1, min: 0, max: 90 },
    },

    // ---------- Site visit dispatch (BRD W6, W7) ----------
    matching: {
      /** How many nearby contractors a paid site visit request is offered to at once. */
      shortlistSize: { type: Number, default: 5, min: 1, max: 20 },
      /** BRD W7 — a fast decline beats a slow non-answer; offer to the next batch after this. */
      leadResponseHours: { type: Number, default: 24, min: 1, max: 336 },
    },

    // ---------- Commission (BRD §13 · the platform's revenue model) ----------
    commission: {
      model: {
        type: String,
        enum: ['percentage', 'fixed', 'none'],
        default: 'percentage',
      },
      value: { type: Number, default: 5, min: 0 },
      /**
       * Commission taken from the contractor, per kind of project. `model`/`value` above is
       * the default for any project type without its own rule here.
       */
      rules: {
        type: [{
          segment: { type: String, enum: ['residential', 'commercial', 'budget_service', 'amc'], required: true },
          model: { type: String, enum: ['percentage', 'fixed', 'none'], default: 'percentage' },
          value: { type: Number, default: 0, min: 0 },
          _id: false,
        }],
        default: [],
      },
      chargedAt: {
        type: String,
        enum: ['on_acceptance', 'per_stage', 'on_completion'],
        default: 'per_stage',
      },
      chargedTo: {
        type: String,
        enum: ['contractor', 'customer', 'split'],
        default: 'contractor',
      },
    },

    // ---------- Money handling (BRD §13 · Q8) ----------
    money: {
      /** BRD §13 step 7 — a final portion held back after handover for defects. */
      retentionPercent: { type: Number, default: 5, min: 0, max: 25 },
      defectLiabilityDays: { type: Number, default: 90, min: 0, max: 1095 },

      /**
       * A separate, CONTRACTOR-side fee — the minimum amount taken from their
       * wallet the moment they accept a site visit request (package flow).
       * A contractor with too little balance is not blocked: the wallet goes
       * negative and it nets out automatically against their next payout.
       */
      siteVisitAcceptanceFeeEnabled: { type: Boolean, default: false },
      siteVisitAcceptanceFee: { type: Number, default: 0, min: 0 },
    },

    // ---------- Documents (BRD C19 · Q16) ----------
    documentTypes: {
      type: [String],
      default: [
        'Agreement / contract',
        'Approved drawings',
        'Government approvals & permits',
        'Structural certificates',
        'Material bills',
        'Completion certificate',
        'Warranty documents',
        'Site photographs',
      ],
    },

    updatedBy: { type: actionPerformerSchema, default: null },
  },
  {
    collection: 'construction_settings',
    timestamps: true,
    minimize: false,
  },
);

/** A switched-on fee must have an amount. */
constructionSettingsSchema.pre('validate', function checkCoherence(next) {
  const m = this.money || {};
  if (m.siteVisitAcceptanceFeeEnabled && !(Number(m.siteVisitAcceptanceFee) > 0)) {
    return next(new Error('Set a site visit acceptance fee greater than 0, or switch the charge off'));
  }
  next();
});

export const ConstructionSettings = mongoose.models.ConstructionSettings
  || mongoose.model(
    'ConstructionSettings',
    constructionSettingsSchema,
    'construction_settings',
  );

export const CONSTRUCTION_UNITS = UNITS;
