import { ValidationError } from '../../../core/auth/errors.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { CashPaymentRequest } from '../models/cashPaymentRequest.model.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const PENDING_CASH = ['pending_admin_approval', 'pending_contractor_approval'];

/**
 * The customer's payment plan for one project: an ADVANCE first, then the
 * installments the office set for this project.
 *
 * The plan is a list of amounts that sums to the agreed value. Money the customer
 * pays (online, or cash once an admin confirms it) is one pool — `fundedAmount` — and
 * is filled into the installments in order, so "is installment 2 paid?" is just
 * "has the pool reached the end of installment 2?". That keeps a single money total
 * and a single ledger while still giving the customer a clear "pay this next" view.
 *
 * A project the office has not edited has no stored plan; it falls back to one
 * installment per work stage (the first one is the advance).
 */
export const resolvePlan = (project, stages = []) => {
  const stored = Array.isArray(project.paymentPlan) ? project.paymentPlan : [];
  if (stored.length > 0) {
    return stored.map((p) => ({
      _id: p._id ? String(p._id) : null,
      label: p.label,
      amount: round2(p.amount),
      note: p.note || '',
    }));
  }
  return stages.map((s) => ({
    _id: null,
    label: s.name,
    amount: round2(s.amount),
    note: s.description || '',
  }));
};

/** Fill the pool into the plan and say where each installment stands. */
export const buildSchedule = (project, stages = [], pendingCash = 0) => {
  const plan = resolvePlan(project, stages);
  const funded = round2(project.fundedAmount);
  const pool = round2(funded + pendingCash);

  let before = 0;
  let currentFound = false;
  const rows = plan.map((item, index) => {
    const paidAmount = round2(Math.min(Math.max(funded - before, 0), item.amount));
    const covered = round2(Math.min(Math.max(pool - before, 0), item.amount));
    const pendingAmount = round2(covered - paidAmount);
    const remaining = round2(item.amount - covered);
    before = round2(before + item.amount);

    let status;
    if (remaining <= 0.005 && pendingAmount <= 0.005) status = 'paid';
    else if (remaining <= 0.005) status = 'confirming';
    else if (!currentFound) { status = 'due'; currentFound = true; }
    else status = 'upcoming';

    return {
      index: index + 1,
      _id: item._id,
      label: item.label,
      note: item.note,
      amount: item.amount,
      paidAmount,
      pendingAmount,
      remaining: remaining <= 0.005 ? 0 : remaining,
      status,
      isAdvance: index === 0,
    };
  });

  const current = rows.find((r) => r.status === 'due') || null;
  return {
    installments: rows,
    current,
    totalPaid: funded,
    totalPending: round2(pendingCash),
    totalAgreed: round2(project.agreedValue),
    isCustom: Array.isArray(project.paymentPlan) && project.paymentPlan.length > 0,
  };
};

export const getPendingCashTotal = async (projectId) => {
  const rows = await CashPaymentRequest.aggregate([
    { $match: { projectId, status: { $in: PENDING_CASH } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  return round2(rows[0]?.total || 0);
};

/** Load everything and build the schedule — for callers that only have the project. */
export const loadSchedule = async (project) => {
  const [stages, pendingCash] = await Promise.all([
    ProjectStage.find({ projectId: project._id }).sort({ sequence: 1 }).select('name amount description').lean(),
    getPendingCashTotal(project._id),
  ]);
  return buildSchedule(project, stages, pendingCash);
};

/**
 * A payment may only go towards the installment that is due now — advance first, then the
 * next, in order. Returns that installment or throws a message the customer can act on.
 */
export const assertPayableNow = async (project, amount) => {
  const schedule = await loadSchedule(project);
  const { current } = schedule;
  if (!current) {
    throw new ValidationError(
      'Every installment is already paid, or is waiting for the office to confirm a cash payment.',
    );
  }
  if (round2(amount) > current.remaining + 0.005) {
    throw new ValidationError(
      `Only ₹${current.remaining.toLocaleString('en-IN')} is due for "${current.label}". `
      + 'Pay this installment first — the next one opens after it.',
    );
  }
  return current;
};

/**
 * Validate an admin-edited plan. Installments that are already fully paid cannot change
 * amount (the money in them is spent), everything else can, but the total must equal the
 * agreed value exactly.
 */
export const validateNewPlan = (project, stages, installments) => {
  if (!Array.isArray(installments) || installments.length < 1) {
    throw new ValidationError('Add at least one installment');
  }
  if (installments.length > 20) throw new ValidationError('A plan can have at most 20 installments');

  const cleaned = installments.map((i, n) => {
    const label = String(i?.label || '').trim();
    const amount = round2(i?.amount);
    if (!label) throw new ValidationError(`Installment ${n + 1} needs a name`);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new ValidationError(`Installment ${n + 1} needs an amount above zero`);
    }
    return { label: label.slice(0, 120), amount, note: String(i?.note || '').trim().slice(0, 300) };
  });

  const total = round2(cleaned.reduce((s, i) => s + i.amount, 0));
  if (total !== round2(project.agreedValue)) {
    throw new ValidationError(
      `The installments add up to ₹${total.toLocaleString('en-IN')} but the agreed value is `
      + `₹${round2(project.agreedValue).toLocaleString('en-IN')}. They must match exactly.`,
    );
  }

  // Fully paid installments keep their amounts.
  const current = buildSchedule(project, stages, 0).installments;
  current.forEach((row, idx) => {
    if (row.status === 'paid' || row.paidAmount > 0.005) {
      const fullyPaid = row.remaining <= 0.005;
      if (fullyPaid && (!cleaned[idx] || cleaned[idx].amount !== row.amount)) {
        throw new ValidationError(
          `"${row.label}" is already paid (₹${row.amount.toLocaleString('en-IN')}) — its amount cannot change.`,
        );
      }
    }
  });

  return cleaned;
};
