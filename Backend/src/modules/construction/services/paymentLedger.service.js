import { ConstructionPaymentLedger } from '../models/paymentLedger.model.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Write one row to the construction payment ledger — the single source of truth for both
 * online and cash money on a project.
 *
 * Idempotent on `reference`: a retried write for the same event is swallowed silently (the
 * caller already has its own idempotency on the underlying wallet-hold or cash-request
 * operation; this just mirrors that same guarantee into the unified ledger). Never throws for
 * a duplicate — callers should not have to special-case "already logged" on top of "already
 * processed".
 */
export const recordLedgerEntry = async ({
  projectId, stageId = null, category, direction, method, amount,
  commissionAmount = 0, retainedAmount = 0, payee = null, reference, reason = '',
  source = null, performedBy = null, meta = null,
}) => {
  const value = round2(amount);
  if (!(value > 0)) return null; // nothing moved — nothing to log (e.g. the cash portion was zero)

  try {
    const row = await ConstructionPaymentLedger.create({
      projectId,
      stageId,
      category,
      direction,
      method,
      amount: value,
      commissionAmount: round2(commissionAmount),
      retainedAmount: round2(retainedAmount),
      payee: payee ? { entityType: payee.entityType, entityId: payee.entityId } : undefined,
      reference,
      reason,
      source: source ? { model: source.model, id: source.id } : undefined,
      performedBy,
      meta,
    });
    return row.toObject();
  } catch (err) {
    if (err?.code === 11000) return null; // already recorded — the earlier write is the truth
    throw err;
  }
};

/** Everything that has ever moved on this project, oldest first — what a project's "Ledger" tab reads. */
export const getProjectLedger = async (projectId) => ConstructionPaymentLedger
  .find({ projectId })
  .sort({ createdAt: 1 })
  .lean();

/**
 * Rebuild a project's money totals purely from the ledger — what reconciliation compares the
 * cached fields against. If this and the cached fields ever disagree, THIS is right.
 */
export const recomputeProjectTotals = async (projectId) => {
  const rows = await ConstructionPaymentLedger.find({ projectId }).lean();
  const sum = (pred) => round2(rows.filter(pred).reduce((s, r) => s + r.amount, 0));

  const fundedOnline = sum((r) => r.category === 'funded' && r.method === 'online');
  const fundedCash = sum((r) => r.category === 'funded' && r.method === 'cash');
  const payoutCategories = ['stage_payout', 'retention_payout', 'dispute_payout'];
  const releasedOnline = sum((r) => payoutCategories.includes(r.category) && r.method === 'online');
  const releasedCash = sum((r) => payoutCategories.includes(r.category) && r.method === 'cash');
  const refundCategories = ['dispute_refund', 'cancellation_refund'];
  const refundedOnline = sum((r) => refundCategories.includes(r.category) && r.method === 'online');
  const refundedCash = sum((r) => refundCategories.includes(r.category) && r.method === 'cash');
  const commission = round2(rows.reduce((s, r) => s + (r.commissionAmount || 0), 0));

  return {
    fundedAmount: round2(fundedOnline + fundedCash),
    cashFundedAmount: fundedCash,
    releasedAmount: round2(releasedOnline + releasedCash),
    cashReleasedAmount: releasedCash,
    refundedAmount: round2(refundedOnline + refundedCash),
    cashRefundedAmount: refundedCash,
    commissionCollected: commission,
  };
};
