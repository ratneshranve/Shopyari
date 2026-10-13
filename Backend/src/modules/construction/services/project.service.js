import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { buildPaginationOptions, buildPaginatedResult } from '../../../utils/helpers.js';
import {
  createHold, refundHold, cancelHold, getHoldById, listHoldLedger, reconcileHold,
  getAvailableBalance,
} from '../../../core/wallet/hold.service.js';
import { creditWallet } from '../../../core/payments/wallet.service.js';
import { Payment } from '../../../core/payments/models/payment.model.js';
import {
  createRazorpayOrder, getRazorpayKeyId, isRazorpayConfigured, verifyPaymentSignature,
} from '../../food/orders/helpers/razorpay.helper.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { StageSubmission } from '../models/stageSubmission.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';
import { ContractorProfile } from '../models/contractorProfile.model.js';
/*
 * Mongoose resolves `.populate()` by MODEL NAME at call time, so every model
 * this file populates has to have been imported by SOMETHING before the first
 * request lands. Relying on another module's import chain to have done that is
 * order-dependent: it passes in one entry point and throws MissingSchemaError in
 * another. These imports exist to register the models, even where the binding
 * itself is not referenced below.
 */
import { ConstructionService } from '../models/constructionService.model.js';
import { FoodUser } from '../../../core/users/user.model.js';
import { getSettings } from './settings.service.js';
import { resolveCommissionRule } from './commission.service.js';
import { notifyAdmins } from './notify.service.js';
import { recordLedgerEntry, recomputeProjectTotals } from './paymentLedger.service.js';
import {
  buildSchedule, getPendingCashTotal, assertPayableNow, validateNewPlan,
} from './paymentSchedule.service.js';
import { logger } from '../../../utils/logger.js';

const alive = { isDeleted: { $ne: true } };
// A support operator pasting "C-12/A." into the search box must have it
// treated as text, not as regex syntax — and must not be able to turn the
// box into a CPU attack with a pathological pattern.
const REGEX_SPECIALS = new Set(['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\']);
const escapeRegex = (value) => String(value)
    .split('')
    .map((ch) => (REGEX_SPECIALS.has(ch) ? `\\${ch}` : ch))
    .join('');

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const HOLD_MODULE = 'construction';
const HOLD_REF_TYPE = 'construction_project';

const touch = (project, status, reason, performer = null) => {
  if (status && project.status !== status) {
    project.status = status;
    project.statusHistory.push({ status, reason: reason || '', at: new Date(), by: performer });
  }
  project.lastActivityAt = new Date();
};

/**
 * A package `contract` is a single fixed price, not an itemised, staged
 * quotation — there is no `proposedStages` to carry over. So the stage plan is
 * synthesised here: an advance/balance split when the contract has an advance,
 * otherwise `buildStages`' own fallback of one 100% "Completion" stage.
 *
 * Idempotent on packageRequestId (unique index), so a retried confirmation
 * returns the project that already exists rather than creating a second one.
 */
export const createProjectFromPackageContract = async (packageRequestId) => {
  const existing = await ConstructionProject.findOne({ packageRequestId, ...alive });
  if (existing) return existing.toObject();

  const request = await PackageRequest.findOne({ _id: packageRequestId, ...alive }).lean();
  if (!request) throw new ValidationError('Site visit request not found');
  if (request.contract?.status !== 'accepted') {
    throw new ValidationError('Only an accepted contract becomes a project');
  }
  if (!request.assignedContractorId) throw new ValidationError('No contractor is assigned to this request');

  const settings = await getSettings();
  const money = settings.money || {};
  const segment = request.package?.segment || '';
  // The commission for this kind of project, frozen onto the project from here on.
  const commissionRule = resolveCommissionRule(settings, segment);

  const agreedValue = round2(request.contract.price);
  if (agreedValue <= 0) throw new ValidationError('The agreed value must be greater than zero');

  let project;
  try {
    project = await ConstructionProject.create({
      packageRequestId: request._id,
      customerId: request.customerId,
      contractorId: request.assignedContractorId,
      title: request.package?.name || 'Construction project',
      agreedValue,
      retentionPercent: Number(money.retentionPercent) || 0,
      defectLiabilityDays: Number(money.defectLiabilityDays) || 0,
      segment,
      commission: {
        model: commissionRule.model,
        value: commissionRule.value,
        chargedAt: 'per_stage',
        chargedTo: 'contractor',
        collectedAmount: 0,
      },
      participants: [{
        userId: request.customerId,
        role: 'owner',
        canApproveStages: true,
        canApprovePayments: true,
      }],
      status: 'awaiting_funding',
      statusHistory: [{ status: 'awaiting_funding', reason: 'Contract confirmed by contractor', at: new Date() }],
    });
  } catch (err) {
    // Lost a race on the unique packageRequestId — return the winner.
    if (err?.code === 11000) {
      const raced = await ConstructionProject.findOne({ packageRequestId, ...alive });
      if (raced) return raced.toObject();
    }
    throw err;
  }

  const advance = round2(request.contract.advanceAmount || 0);
  const proposedStages = advance > 0 && advance < agreedValue
    ? [
      {
        name: 'Advance',
        percentage: round2((advance / agreedValue) * 100),
        description: 'Booking advance',
      },
      {
        // Subtracted from 100 rather than computed independently, so the two
        // percentages always sum to exactly 100 regardless of rounding.
        name: 'Balance on completion',
        percentage: round2(100 - round2((advance / agreedValue) * 100)),
        description: 'Remaining balance on completion',
      },
    ]
    : [];
  await buildStages(project, proposedStages);

  await PackageRequest.updateOne({ _id: request._id }, { $set: { projectId: project._id } });

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.created',
    after: {
      projectNumber: project.projectNumber,
      agreedValue,
      contractNumber: request.contract.number,
      contractorId: String(request.assignedContractorId),
    },
  });

  return project.toObject();
};

/**
 * Turn the quotation's proposed stages into real, payable milestones.
 *
 * Amounts are derived from percentages and then REMAINDER-CORRECTED on the last
 * stage. Percentages of an odd total do not divide cleanly, and rounding each
 * one independently would leave the stage amounts summing to slightly less or
 * more than the agreed value — which would break the escrow invariant the whole
 * module depends on.
 */
const buildStages = async (project, proposedStages) => {
  const stages = proposedStages.length
    ? proposedStages
    // A quotation with no stage plan still needs one milestone, or nothing is
    // ever payable. Better a single full-value stage than a stuck project.
    : [{ name: 'Completion', percentage: 100, description: 'Full project completion' }];

  const rows = [];
  let allocated = 0;

  stages.forEach((stage, index) => {
    const isLast = index === stages.length - 1;
    const amount = isLast
      ? round2(project.agreedValue - allocated)
      : round2((project.agreedValue * Number(stage.percentage)) / 100);
    allocated = round2(allocated + amount);

    rows.push({
      projectId: project._id,
      contractorId: project.contractorId,
      customerId: project.customerId,
      sequence: index + 1,
      name: stage.name,
      description: stage.description || '',
      percentage: Number(stage.percentage) || 0,
      amount,
      targetDate: stage.targetDays
        ? new Date(Date.now() + Number(stage.targetDays) * 86400000)
        : null,
      status: 'pending',
      // Stable, unique per stage — this is what makes a release idempotent.
      releaseReference: `stage_release_${project._id}_${index + 1}`,
    });
  });

  await ProjectStage.insertMany(rows);

  const total = round2(rows.reduce((s, r) => s + r.amount, 0));
  if (total !== round2(project.agreedValue)) {
    // Should be impossible after the remainder correction — but this invariant
    // is exactly the kind that must scream rather than drift quietly.
    logger.error(
      `[construction] stage amounts ${total} != agreed value ${project.agreedValue} `
      + `on ${project.projectNumber}`,
    );
  }
  return rows;
};

/** Shared by every funding path: is this project even fundable, and for how much? */
const validateFundable = async (project, amount) => {
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }
  const requested = round2(amount);
  if (!Number.isFinite(requested) || requested <= 0) {
    throw new ValidationError('Enter an amount greater than zero');
  }
  const outstanding = round2(project.agreedValue - project.fundedAmount);
  if (outstanding <= 0) throw new ValidationError('This project is already fully funded');
  if (requested > outstanding) {
    throw new ValidationError(
      `Only ₹${outstanding.toLocaleString('en-IN')} is still needed to fund this project.`,
    );
  }
  // Advance first, then each installment in turn.
  await assertPayableNow(project, requested);
  return requested;
};

/**
 * Lock `requested` against the project's escrow hold and mirror it into the ledger.
 * The one tail shared by every way money reaches this project's hold — wallet balance
 * today, an online Razorpay payment topping the wallet up first — so the status
 * transition, stage unlock and audit trail never drift between the two.
 */
const applyFundingHold = async (project, { customerId, requested, reference, meta = {} }) => {
  const result = await createHold({
    userId: customerId,
    module: HOLD_MODULE,
    refType: HOLD_REF_TYPE,
    refId: project._id,
    amount: requested,
    reason: `Funding ${project.projectNumber}`,
    reference,
    meta: { projectNumber: project.projectNumber, ...meta },
  });

  if (!result.alreadyProcessed) {
    project.holdId = result.hold.id;
    project.fundedAmount = round2(project.fundedAmount + requested);

    await recordLedgerEntry({
      projectId: project._id,
      category: 'funded',
      direction: 'in',
      method: 'online',
      amount: requested,
      reference,
      reason: `Funding ${project.projectNumber}`,
      source: { model: 'WalletHold', id: result.hold.id },
    });

    if (project.status === 'awaiting_funding' && project.fundedAmount > 0) {
      touch(project, 'active', 'Project funded');
      project.startedAt = project.startedAt || new Date();
      // The first stage becomes workable the moment there is money behind it.
      await ProjectStage.updateOne(
        { projectId: project._id, sequence: 1, status: 'pending' },
        { $set: { status: 'in_progress' }, $push: { statusHistory: { status: 'in_progress', reason: 'Project funded', at: new Date() } } },
      );
    }
    project.lastActivityAt = new Date();
    await project.save();

    await recordAudit({
      module: 'construction',
      entityType: 'project',
      entityId: project._id,
      action: 'project.funded',
      after: {
        amount: requested,
        fundedTotal: project.fundedAmount,
        agreedValue: project.agreedValue,
        holdId: String(result.hold.id),
        ...meta,
      },
    });
  }

  return {
    project: project.toObject(),
    hold: result.hold,
    alreadyProcessed: Boolean(result.alreadyProcessed),
  };
};

/**
 * BRD C22 / §13 steps 1–2 — the customer funds the project from their wallet balance.
 *
 * Money does NOT move to the platform. It stays in the customer's own wallet
 * and is marked reserved, which is the distinction that may matter a great deal
 * to the legal position (BRD Q8).
 */
export const fundProject = async (customerId, projectId, amount) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, ...alive });
  if (!project) throw new ValidationError('Project not found');

  const requested = await validateFundable(project, amount);

  const wallet = await getAvailableBalance(customerId);
  if (wallet.availableBalance < requested) {
    throw new ValidationError(
      `You have ₹${wallet.availableBalance.toLocaleString('en-IN')} available. `
      + 'Add money to your wallet first.',
    );
  }

  // Each top-up is its own ledger entry, so partial funding over time is a
  // readable history rather than a single mutating number.
  const fundedSoFar = round2(project.fundedAmount);
  return applyFundingHold(project, {
    customerId,
    requested,
    reference: `project_fund_${project._id}_${fundedSoFar}_${requested}`,
  });
};

/**
 * Same funding, paid by Razorpay instead of an existing wallet balance — "Pay Online"
 * always opens a real checkout rather than failing when the wallet is short.
 *
 * The payment still lands in the customer's own wallet first (via `creditWallet`,
 * right before the hold locks it) so BRD Q8's "money stays in the customer's own
 * wallet" holds exactly as it does for a wallet-funded payment — this only automates
 * the top-up step behind one click instead of asking the customer to visit their
 * wallet first.
 */
export const createProjectFundOrder = async (customerId, projectId, amount) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  const requested = await validateFundable(project, amount);

  if (!isRazorpayConfigured()) {
    throw new ValidationError('Online payment is not available right now. Please try again later.');
  }

  const amountPaise = Math.round(requested * 100);
  const order = await createRazorpayOrder(
    amountPaise,
    'INR',
    `PRJFUND-${String(project._id).slice(-8)}-${Date.now().toString(36)}`,
    { module: 'construction', type: 'project_fund', projectId: String(project._id) },
  );

  // Overwrites any earlier, abandoned attempt — one online payment in flight at a time
  // is all the UI ever offers, and an unpaid Razorpay order left behind is harmless.
  await ConstructionProject.updateOne(
    { _id: project._id },
    {
      $set: {
        pendingFund: {
          gatewayOrderId: order.id,
          amount: requested,
          status: 'pending',
          gatewayPaymentId: '',
          createdAt: new Date(),
        },
      },
    },
  );

  return {
    razorpay: {
      key: getRazorpayKeyId(),
      orderId: order.id,
      amount: amountPaise,
      currency: 'INR',
      name: 'Project payment',
      description: `${project.title || project.projectNumber} — ${project.projectNumber}`,
      notes: { projectId: String(project._id) },
    },
  };
};

/**
 * Called by the browser right after Razorpay checkout succeeds. Verifies the
 * signature, then claims the project's `pendingFund` slot with one atomic,
 * conditional update — the same order can fund this project at most once, no
 * matter how many times this is retried.
 */
export const verifyProjectFundPayment = async (customerId, projectId, { orderId, paymentId, signature } = {}) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, ...alive });
  if (!project) throw new ValidationError('Project not found');

  const orderIdClean = String(orderId || '').trim();
  const paymentIdClean = String(paymentId || '').trim();
  if (!orderIdClean || !paymentIdClean) throw new ValidationError('Payment details are missing');

  if (!project.pendingFund || project.pendingFund.gatewayOrderId !== orderIdClean) {
    throw new ValidationError('That payment does not belong to this project');
  }
  if (project.pendingFund.status === 'paid') {
    return { project: project.toObject(), alreadyProcessed: true };
  }
  if (!verifyPaymentSignature(orderIdClean, paymentIdClean, String(signature || '').trim())) {
    throw new ValidationError('Payment verification failed');
  }

  const requested = round2(project.pendingFund.amount);
  const claimed = await ConstructionProject.findOneAndUpdate(
    { _id: project._id, 'pendingFund.gatewayOrderId': orderIdClean, 'pendingFund.status': 'pending' },
    { $set: { 'pendingFund.status': 'paid', 'pendingFund.gatewayPaymentId': paymentIdClean } },
    { new: true },
  );
  if (!claimed) {
    // Another call (a retry) already claimed this exact order. Same outcome.
    const settled = await ConstructionProject.findById(project._id);
    return { project: settled.toObject(), alreadyProcessed: true };
  }

  // The office already has this money — it was captured by Razorpay the moment
  // checkout succeeded. If the project's own rules no longer allow a hold for it
  // (closed/cancelled since the order was created, or the schedule moved on), the
  // credit below still lands safely in the customer's wallet rather than vanishing;
  // this is loud so it gets a human's attention rather than drifting quietly.
  try {
    await validateFundable(claimed, requested);
  } catch (err) {
    logger.error(
      `[construction] online payment ${paymentIdClean} for ${claimed.projectNumber} `
      + `captured but could not be held: ${err.message}. Crediting wallet only.`,
    );
    await creditWallet({
      entityType: 'user',
      entityId: String(customerId),
      amount: requested,
      description: `Payment for ${claimed.projectNumber} (could not be applied — see support)`,
      category: 'other',
      metadata: {
        type: 'construction_project_fund_unapplied', projectId: String(claimed._id), gatewayPaymentId: paymentIdClean,
      },
      module: 'construction',
      countAsEarning: false,
    });
    return { project: claimed.toObject(), alreadyProcessed: false, heldBack: true };
  }

  await creditWallet({
    entityType: 'user',
    entityId: String(customerId),
    amount: requested,
    description: `Online payment for ${claimed.projectNumber}`,
    category: 'other',
    metadata: {
      type: 'construction_project_fund', projectId: String(claimed._id), gatewayOrderId: orderIdClean, gatewayPaymentId: paymentIdClean,
    },
    module: 'construction',
    countAsEarning: false,
  });

  // BRD Rule 2: one record of every payment. Logged loudly rather than thrown —
  // the money has already moved; a missing report row must not undo that.
  try {
    await Payment.create({
      refType: 'construction_project_fund',
      refId: claimed._id,
      userId: customerId,
      amount: requested,
      method: 'razorpay',
      gateway: 'razorpay',
      gatewayOrderId: orderIdClean,
      gatewayPaymentId: paymentIdClean,
      status: 'success',
      module: 'construction',
      metadata: { projectNumber: claimed.projectNumber },
    });
  } catch (error) {
    logger.error(`[construction] payment record not written for project fund ${claimed._id}: ${error.message}`);
  }

  return applyFundingHold(claimed, {
    customerId,
    requested,
    reference: `project_fund_online_${paymentIdClean}`,
    meta: { via: 'razorpay', gatewayOrderId: orderIdClean, gatewayPaymentId: paymentIdClean },
  });
};

/** BRD C14 / C21 — the customer's project dashboard. */
export const getProjectForCustomer = async (customerId, projectId) => {
  const project = await ConstructionProject
    .findOne({ _id: projectId, customerId, ...alive })
    .populate('contractorId', 'businessName contractorCode phone rating totalRatings profileImage')
    .populate('serviceId', 'name')
    .lean();
  if (!project) throw new ValidationError('Project not found');
  return decorateProject(project);
};

/** BRD W14 — the contractor's project workspace. */
export const getProjectForContractor = async (contractorId, projectId) => {
  const project = await ConstructionProject
    .findOne({ _id: projectId, contractorId, ...alive })
    .populate('customerId', 'name phone')
    .populate('serviceId', 'name')
    .lean();
  if (!project) throw new ValidationError('Project not found');
  return decorateProject(project);
};

const decorateProject = async (project) => {
  const [stages, submissions] = await Promise.all([
    ProjectStage.find({ projectId: project._id }).sort({ sequence: 1 }).lean(),
    StageSubmission.find({ projectId: project._id }).sort({ createdAt: -1 }).lean(),
  ]);

  const byStage = new Map();
  for (const s of submissions) {
    const key = String(s.stageId);
    if (!byStage.has(key)) byStage.set(key, []);
    byStage.get(key).push(s);
  }

  // Self-heal/reconcile releasedAmount to match actually released stages
  const releasedSum = stages.reduce(
    (sum, s) => sum + (s.status === 'payment_released' ? (Number(s.releasedAmount) || Number(s.amount) || 0) : 0),
    0,
  );
  const correctReleased = round2(releasedSum);
  if (project.releasedAmount !== correctReleased) {
    project.releasedAmount = correctReleased;
    await ConstructionProject.updateOne({ _id: project._id }, { $set: { releasedAmount: correctReleased } });
  }

  const held = round2(project.fundedAmount - project.releasedAmount - project.refundedAmount);
  const pendingCash = await getPendingCashTotal(project._id);
  const paymentSchedule = buildSchedule(project, stages, pendingCash);
  const approvedCount = stages.filter((s) =>
    ['approved', 'payment_released'].includes(s.status)).length;

  return {
    project: {
      ...project,
      heldAmount: held,
      outstandingToFund: round2(project.agreedValue - project.fundedAmount),
      paymentSchedule,
      // What the contractor has actually been paid (released less commission).
      contractorPaidAmount: round2(stages
        .filter((s) => s.status === 'payment_released')
        .reduce((sum, s) => sum + (Number(s.payoutAmount) > 0 ? Number(s.payoutAmount) : Number(s.releasedAmount) || 0), 0)),
      progressPercent: stages.length
        ? Math.round((approvedCount / stages.length) * 100)
        : 0,
    },
    stages: stages.map((s) => ({ ...s, submissions: byStage.get(String(s._id)) || [] })),
    // BRD C16 — every photograph, newest first, for the gallery.
    gallery: submissions.flatMap((s) => (s.photos || []).map((p) => ({
      ...p,
      stageId: String(s.stageId),
      submittedAt: s.createdAt,
    }))),
  };
};

export const listCustomerProjects = async (customerId, query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const filter = { customerId, ...alive };
  if (query.status) filter.status = query.status;
  // AMC projects are followed in the AMC app; the Construction list leaves them out.
  if (query.segment === 'amc') filter.segment = 'amc';
  else if (query.segment !== 'all') filter.segment = { $ne: 'amc' };

  const [docs, total] = await Promise.all([
    ConstructionProject.find(filter)
      .populate('contractorId', 'businessName rating profileImage')
      .populate('serviceId', 'name')
      .sort({ lastActivityAt: -1 })
      .skip(skip).limit(limit).lean(),
    ConstructionProject.countDocuments(filter),
  ]);

  return buildPaginatedResult({ docs: await attachStageCounts(docs), total, page, limit });
};

export const listContractorProjects = async (contractorId, query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const filter = { contractorId, ...alive };
  if (query.status) filter.status = query.status;

  const [docs, total] = await Promise.all([
    ConstructionProject.find(filter)
      .populate('customerId', 'name phone')
      .populate('serviceId', 'name')
      .sort({ lastActivityAt: -1 })
      .skip(skip).limit(limit).lean(),
    ConstructionProject.countDocuments(filter),
  ]);

  return buildPaginatedResult({ docs: await attachStageCounts(docs), total, page, limit });
};

/** Stage counts drive the "2 of 5 stages done" line on every project card. */
const attachStageCounts = async (projects) => {
  if (!projects.length) return projects;
  const ids = projects.map((p) => p._id);
  const rows = await ProjectStage.aggregate([
    { $match: { projectId: { $in: ids } } },
    {
      $group: {
        _id: '$projectId',
        total: { $sum: 1 },
        done: { $sum: { $cond: [{ $in: ['$status', ['approved', 'payment_released']] }, 1, 0] } },
        awaitingApproval: { $sum: { $cond: [{ $eq: ['$status', 'submitted_for_approval'] }, 1, 0] } },
      },
    },
  ]);
  const byId = new Map(rows.map((r) => [String(r._id), r]));
  return projects.map((p) => {
    const s = byId.get(String(p._id)) || { total: 0, done: 0, awaitingApproval: 0 };
    return {
      ...p,
      heldAmount: round2(p.fundedAmount - p.releasedAmount - p.refundedAmount),
      stageCount: s.total,
      stagesDone: s.done,
      stagesAwaitingApproval: s.awaitingApproval,
      progressPercent: s.total ? Math.round((s.done / s.total) * 100) : 0,
    };
  });
};

/**
 * The office sets a project's payment plan: an advance first, then the other installments.
 * Amounts must add up to the agreed value; fully paid installments keep their amounts.
 */
export const setPaymentPlan = async (projectId, installments, reqUser = null) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }

  const stages = await ProjectStage.find({ projectId }).sort({ sequence: 1 })
    .select('name amount description').lean();
  const cleaned = validateNewPlan(project, stages, installments);

  const before = (project.paymentPlan || []).map((p) => ({ label: p.label, amount: p.amount }));
  project.paymentPlan = cleaned;
  project.lastActivityAt = new Date();
  await project.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.payment_plan_set',
    before: { plan: before },
    after: { plan: cleaned.map((c) => ({ label: c.label, amount: c.amount })) },
    performedBy: extractPerformer(reqUser),
  });

  const pendingCash = await getPendingCashTotal(project._id);
  return buildSchedule(project.toObject(), stages, pendingCash);
};

/** BRD C21 — the money breakdown, straight from the ledger. */
export const getProjectMoney = async (projectId, { customerId, contractorId } = {}) => {
  const filter = { _id: projectId, ...alive };
  if (customerId) filter.customerId = customerId;
  if (contractorId) filter.contractorId = contractorId;

  const project = await ConstructionProject.findOne(filter).lean();
  if (!project) throw new ValidationError('Project not found');

  const stages = await ProjectStage.find({ projectId }).sort({ sequence: 1 })
    .select('sequence name amount status releasedAt releasedAmount').lean();

  const ledger = project.holdId ? await listHoldLedger(project.holdId) : [];

  return {
    agreedValue: project.agreedValue,
    funded: round2(project.fundedAmount),
    held: round2(project.fundedAmount - project.releasedAmount - project.refundedAmount),
    released: round2(project.releasedAmount),
    refunded: round2(project.refundedAmount),
    outstandingToFund: round2(project.agreedValue - project.fundedAmount),
    retentionPercent: project.retentionPercent,
    retentionAmount: round2((project.agreedValue * project.retentionPercent) / 100),
    stages,
    ledger,
  };
};

/**
 * Recompute a project's money cache from the escrow ledger.
 *
 * The ledger is authoritative; these totals are a cache. Used by the nightly
 * reconciliation job and by support when a number looks wrong.
 */
export const reconcileProjectMoney = async (projectId, { repair = false } = {}) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');

  // The construction payment ledger is the single source of truth for BOTH online and cash —
  // this check catches drift the wallet-hold check below cannot, because cash never touches a
  // wallet hold at all.
  const ledgerTotals = await recomputeProjectTotals(project._id);
  const ledgerDrift = {
    funded: round2(ledgerTotals.fundedAmount - project.fundedAmount),
    cashFunded: round2(ledgerTotals.cashFundedAmount - (project.cashFundedAmount || 0)),
    released: round2(ledgerTotals.releasedAmount - project.releasedAmount),
    cashReleased: round2(ledgerTotals.cashReleasedAmount - (project.cashReleasedAmount || 0)),
    refunded: round2(ledgerTotals.refundedAmount - project.refundedAmount),
    cashRefunded: round2(ledgerTotals.cashRefundedAmount - (project.cashRefundedAmount || 0)),
  };
  const ledgerInSync = Object.values(ledgerDrift).every((d) => d === 0);

  if (!project.holdId) {
    if (!ledgerInSync && repair) {
      Object.assign(project, {
        fundedAmount: ledgerTotals.fundedAmount,
        cashFundedAmount: ledgerTotals.cashFundedAmount,
        releasedAmount: ledgerTotals.releasedAmount,
        cashReleasedAmount: ledgerTotals.cashReleasedAmount,
        refundedAmount: ledgerTotals.refundedAmount,
        cashRefundedAmount: ledgerTotals.cashRefundedAmount,
      });
      await project.save();
    }
    return {
      projectId: String(projectId),
      inSync: ledgerInSync,
      ledgerDrift,
      noHold: true,
    };
  }

  const holdCheck = await reconcileHold(project.holdId, { repair });
  const hold = await getHoldById(project.holdId);

  const drift = {
    // Cash the office collected never went through the wallet hold, so leave it out.
    funded: round2(hold.amountHeld - (project.fundedAmount - (project.cashFundedAmount || 0))),
    released: round2(hold.amountReleased - (project.releasedAmount - (project.cashReleasedAmount || 0))),
    refunded: round2(hold.amountRefunded - (project.refundedAmount - (project.cashRefundedAmount || 0))),
  };
  const inSync = drift.funded === 0 && drift.released === 0 && drift.refunded === 0;

  if ((!inSync || !ledgerInSync) && repair) {
    // The unified ledger is authoritative for the cash side (the wallet hold has no view of
    // it at all); the hold is authoritative for the online side, and the two should agree —
    // `ledgerDrift.funded`/`released`/`refunded` being non-zero on top of a clean hold would
    // mean the ledger itself missed a write, which is worth knowing rather than papering over.
    project.fundedAmount = round2(hold.amountHeld + ledgerTotals.cashFundedAmount);
    project.cashFundedAmount = ledgerTotals.cashFundedAmount;
    project.releasedAmount = round2(hold.amountReleased + ledgerTotals.cashReleasedAmount);
    project.cashReleasedAmount = ledgerTotals.cashReleasedAmount;
    project.refundedAmount = round2(hold.amountRefunded + ledgerTotals.cashRefundedAmount);
    project.cashRefundedAmount = ledgerTotals.cashRefundedAmount;
    await project.save();
    logger.warn(`[construction] project ${project.projectNumber} money repaired from the wallet hold and payment ledger`);
  } else if (!inSync || !ledgerInSync) {
    logger.error(
      `[construction] project ${project.projectNumber} MONEY DRIFT hold=${JSON.stringify(drift)} ledger=${JSON.stringify(ledgerDrift)}`,
    );
  }

  return {
    projectId: String(projectId),
    projectNumber: project.projectNumber,
    inSync: inSync && holdCheck.inSync && ledgerInSync,
    drift,
    ledgerDrift,
    holdReconciliation: holdCheck,
    repaired: Boolean((!inSync || !ledgerInSync) && repair),
  };
};

// ---------- Admin (BRD A5, A6) ----------

/** BRD A5 — the full record for one project, unscoped to either party. */
export const getProjectAdmin = async (projectId) => {
  const project = await ConstructionProject
    .findOne({ _id: projectId, ...alive })
    .populate('customerId', 'name phone email')
    .populate('contractorId', 'businessName contractorCode phone rating')
    .populate('serviceId', 'name')
    .lean();
  if (!project) throw new ValidationError('Project not found');

  const [detail, money] = await Promise.all([
    decorateProject(project),
    getProjectMoney(projectId),
  ]);
  return { ...detail, money };
};

export const listProjectsAdmin = async (query = {}) => {
  const { page, limit, skip } = buildPaginationOptions(query);
  const filter = { ...alive };
  if (query.status) filter.status = query.status;
  if (query.contractorId) filter.contractorId = query.contractorId;

  // Support calls arrive as "my project number is..." or "the builder is...", so
  // one box has to cover all three. Customer and contractor live in other
  // collections, so their ids are resolved first and folded into the same $or.
  const search = String(query.search || '').trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const [contractors, customers] = await Promise.all([
      ContractorProfile.find({ $or: [{ businessName: rx }, { contractorCode: rx }] })
        .select('_id').limit(50).lean(),
      FoodUser.find({ $or: [{ name: rx }, { phone: rx }] })
        .select('_id').limit(50).lean(),
    ]);
    filter.$or = [
      { projectNumber: rx },
      { title: rx },
      { contractorId: { $in: contractors.map((c) => c._id) } },
      { customerId: { $in: customers.map((c) => c._id) } },
    ];
  }

  const [docs, total] = await Promise.all([
    ConstructionProject.find(filter)
      .populate('customerId', 'name phone')
      .populate('contractorId', 'businessName contractorCode')
      .sort({ lastActivityAt: -1 })
      .skip(skip).limit(limit).lean(),
    ConstructionProject.countDocuments(filter),
  ]);

  return buildPaginatedResult({ docs: await attachStageCounts(docs), total, page, limit });
};

/** BRD A6 — "put a project on hold… with the reason recorded." */
export const holdProject = async (projectId, reason, reqUser = null) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  if (['closed', 'cancelled'].includes(project.status)) {
    throw new ValidationError('This project is already closed');
  }

  const performer = extractPerformer(reqUser);
  project.onHoldReason = String(reason || '').trim();
  touch(project, 'on_hold', project.onHoldReason, performer);
  await project.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.held',
    after: { reason: project.onHoldReason },
    performedBy: performer,
  });
  return project.toObject();
};

/**
 * BRD A6 - "reassign the contractor".
 *
 * The last of the four interventions the BRD asks for, and much the most
 * delicate, because a project carries money that has already been released to
 * the original contractor for work they actually did.
 *
 * WHAT THIS DOES NOT DO
 * It does not claw anything back. Stages already paid stay paid - that money was
 * released against approved work, and taking it back afterwards would make stage
 * approval meaningless. The new contractor inherits only what is still unpaid.
 *
 * WHAT IT REFUSES
 *   - a stage that is mid-dispute, because the frozen money belongs to an
 *     argument about the OLD contractor and reassigning would orphan it
 *   - a stage awaiting approval, because the customer is being asked to judge
 *     work the outgoing contractor did; that has to resolve first
 *   - a contractor who is not approved, or who is at their declared capacity
 *
 * The project is left ON HOLD afterwards rather than active. A handover between
 * builders is never instant, and quietly resuming the clock would start the new
 * contractor against target dates agreed with someone else.
 */
export const reassignContractor = async (projectId, {
  newContractorId, reason, reqUser = null,
} = {}) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  if (['closed', 'cancelled', 'completed'].includes(project.status)) {
    throw new ValidationError('This project has already finished');
  }

  const trimmedReason = String(reason || '').trim();
  if (trimmedReason.length < 10) {
    throw new ValidationError('Record why the contractor is being changed - both sides will see it');
  }

  if (String(newContractorId) === String(project.contractorId)) {
    throw new ValidationError('That is already the contractor on this project');
  }

  const { ContractorProfile } = await import('../models/contractorProfile.model.js');
  const incoming = await ContractorProfile.findOne({ _id: newContractorId, ...alive });
  if (!incoming) throw new ValidationError('Contractor not found');
  if (incoming.status !== 'approved' || incoming.isActive === false) {
    throw new ValidationError('That contractor is not approved to take work');
  }

  // BRD W2 - declared capacity applies to a reassignment as much as to a new job.
  const liveForIncoming = await ConstructionProject.countDocuments({
    contractorId: incoming._id,
    status: { $in: ['active', 'handover_pending', 'awaiting_funding'] },
    ...alive,
  });
  if (incoming.maxConcurrentProjects > 0 && liveForIncoming >= incoming.maxConcurrentProjects) {
    throw new ValidationError(
      `${incoming.businessName} is already at their declared capacity of `
      + `${incoming.maxConcurrentProjects} projects`,
    );
  }

  const stages = await ProjectStage.find({ projectId: project._id });

  const disputed = stages.filter((st) => st.status === 'disputed');
  if (disputed.length > 0) {
    throw new ValidationError(
      `Resolve the dispute on "${disputed[0].name}" first - the money frozen there `
      + 'is part of a disagreement with the current contractor.',
    );
  }

  const awaiting = stages.filter((st) => st.status === 'submitted_for_approval');
  if (awaiting.length > 0) {
    throw new ValidationError(
      `"${awaiting[0].name}" is waiting for the customer to approve work the current `
      + 'contractor has already done. Settle that before reassigning.',
    );
  }

  const outgoingId = project.contractorId;
  const outgoing = await ContractorProfile.findById(outgoingId).select('businessName').lean();
  const performer = extractPerformer(reqUser);

  // Only stages that have NOT been paid transfer. Paid work stays with whoever
  // did it, on the record and in the money.
  const transferable = stages.filter(
    (st) => !['payment_released', 'approved'].includes(st.status),
  );

  project.contractorId = incoming._id;
  project.reassignmentHistory = [
    ...(project.reassignmentHistory || []),
    {
      fromContractorId: outgoingId,
      toContractorId: incoming._id,
      reason: trimmedReason,
      stagesTransferred: transferable.length,
      at: new Date(),
      by: performer,
    },
  ];
  project.onHoldReason = `Contractor changed to ${incoming.businessName}: ${trimmedReason}`;
  touch(project, 'on_hold', project.onHoldReason, performer);
  await project.save();

  for (const st of transferable) {
    st.contractorId = incoming._id;
    // Anything part-done goes back to the start: the new contractor has not
    // done that work and must not inherit a progress claim they cannot stand behind.
    if (['in_progress', 'rejected'].includes(st.status)) {
      st.status = 'pending';
      st.progressPercent = 0;
    }
    st.statusHistory.push({
      status: st.status,
      reason: `Reassigned to ${incoming.businessName}`,
      at: new Date(),
      by: performer,
    });
    await st.save();
  }

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.contractor_reassigned',
    before: { contractorId: String(outgoingId), contractor: outgoing?.businessName || null },
    after: { contractorId: String(incoming._id), contractor: incoming.businessName },
    performedBy: performer,
    metadata: {
      reason: trimmedReason,
      stagesTransferred: transferable.length,
      stagesLeftWithOutgoing: stages.length - transferable.length,
      releasedToOutgoing: round2(project.releasedAmount),
    },
  });

  return {
    project: project.toObject(),
    stagesTransferred: transferable.length,
    stagesRetainedByOutgoing: stages.length - transferable.length,
    outgoingContractor: outgoing?.businessName || null,
    newContractor: incoming.businessName,
  };
};

export const resumeProject = async (projectId, reqUser = null) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  if (project.status !== 'on_hold') throw new ValidationError('This project is not on hold');

  const performer = extractPerformer(reqUser);
  project.onHoldReason = '';
  touch(project, 'active', 'Resumed by admin', performer);
  await project.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.resumed',
    performedBy: performer,
  });
  return project.toObject();
};

/**
 * BRD Q14 — cancel a project midway.
 *
 * Approved stages are already paid and stay paid. Everything still held goes
 * back to the customer, because they have not received the work it was
 * reserved for. That is the `approved_stages_only` valuation, which is the
 * default in settings.
 */
export const cancelProject = async (projectId, reason, reqUser = null) => {
  const project = await ConstructionProject.findOne({ _id: projectId, ...alive });
  if (!project) throw new ValidationError('Project not found');
  if (['closed', 'cancelled'].includes(project.status)) {
    throw new ValidationError('This project is already closed');
  }

  // An approved stage is money the contractor is owed but the office has not paid yet.
  // Cancelling now would hand it back to the customer, so make the office pay first.
  const unpaid = await ProjectStage.countDocuments({ projectId: project._id, status: 'approved' });
  if (unpaid > 0) {
    throw new ValidationError(
      `${unpaid} approved stage${unpaid === 1 ? ' is' : 's are'} still waiting for the contractor payout. Pay ${unpaid === 1 ? 'it' : 'them'} first, then cancel.`,
    );
  }

  const performer = extractPerformer(reqUser);
  const held = round2(project.fundedAmount - project.releasedAmount - project.refundedAmount);

  let returnedToWallet = 0;
  if (project.holdId && held > 0) {
    const result = await cancelHold({
      holdId: project.holdId,
      reference: `project_cancel_${project._id}`,
      reason: `Project cancelled: ${String(reason || '').trim()}`,
      performedBy: performer,
    });
    returnedToWallet = result.returnedAmount || 0;
    project.refundedAmount = round2(project.refundedAmount + returnedToWallet);
    await recordLedgerEntry({
      projectId: project._id,
      category: 'cancellation_refund',
      direction: 'out',
      method: 'online',
      amount: returnedToWallet,
      payee: { entityType: 'customer', entityId: project.customerId },
      reference: `project_cancel_${project._id}_online`,
      reason: `${project.projectNumber} cancelled — returned to the customer`,
      performedBy: performer,
    });
  }

  // Cash the office collected is not in any wallet, so the office hands it back itself.
  const cashToReturn = round2(held - returnedToWallet);
  if (cashToReturn > 0) {
    project.refundedAmount = round2(project.refundedAmount + cashToReturn);
    project.cashRefundedAmount = round2((project.cashRefundedAmount || 0) + cashToReturn);
    await recordLedgerEntry({
      projectId: project._id,
      category: 'cancellation_refund',
      direction: 'out',
      method: 'cash',
      amount: cashToReturn,
      payee: { entityType: 'customer', entityId: project.customerId },
      reference: `project_cancel_${project._id}_cash`,
      reason: `${project.projectNumber} cancelled — cash to be returned to the customer`,
      performedBy: performer,
    });
    notifyAdmins({
      source: 'PROJECT_STATUS',
      title: 'Cash refund due',
      message: `${project.projectNumber} was cancelled. Return ₹${cashToReturn.toLocaleString('en-IN')} cash to the customer.`,
      link: `/admin/construction/projects/${project._id}`,
      metadata: { projectId: String(project._id), amount: cashToReturn },
    }).catch(() => {});
  }

  project.cancelledReason = String(reason || '').trim();
  touch(project, 'cancelled', project.cancelledReason, performer);
  await project.save();

  await ProjectStage.updateMany(
    { projectId: project._id, status: { $in: ['pending', 'in_progress', 'submitted_for_approval'] } },
    { $set: { status: 'rejected', rejectionReason: 'Project cancelled' } },
  );

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'project.cancelled',
    after: { reason: project.cancelledReason, returnedToCustomer: held, returnedToWallet, cashToReturn },
    performedBy: performer,
  });
  return project.toObject();
};

export const getProjectStats = async () => {
  const [byStatus, moneyAgg, awaitingApproval] = await Promise.all([
    ConstructionProject.aggregate([
      { $match: alive },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    ConstructionProject.aggregate([
      { $match: { ...alive, status: { $nin: ['cancelled'] } } },
      {
        $group: {
          _id: null,
          agreed: { $sum: '$agreedValue' },
          funded: { $sum: '$fundedAmount' },
          released: { $sum: '$releasedAmount' },
          refunded: { $sum: '$refundedAmount' },
        },
      },
    ]),
    // BRD A7 — the queue an operator actually works. A stage sitting here is a
    // contractor waiting to be paid for work they say is finished, so it is the
    // one count worth putting on the dashboard.
    ProjectStage.countDocuments({ status: 'submitted_for_approval' }),
  ]);

  const counts = byStatus.reduce((a, r) => ({ ...a, [r._id]: r.count }), {});
  const m = moneyAgg[0] || { agreed: 0, funded: 0, released: 0, refunded: 0 };

  return {
    awaitingFunding: counts.awaiting_funding || 0,
    active: counts.active || 0,
    onHold: counts.on_hold || 0,
    completed: (counts.completed || 0) + (counts.closed || 0),
    cancelled: counts.cancelled || 0,
    stagesAwaitingApproval: awaitingApproval,
    totalAgreedValue: round2(m.agreed),
    totalFunded: round2(m.funded),
    totalReleased: round2(m.released),
    totalRefunded: round2(m.refunded),
    // Refunds must come off too — money returned to a customer is no longer
    // held, and counting it as held overstates the platform's escrow position.
    totalHeld: round2(m.funded - m.released - m.refunded),
  };
};

export { touch as touchProject, round2 };
