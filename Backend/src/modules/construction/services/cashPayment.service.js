import { ValidationError } from '../../../core/auth/errors.js';
import { recordAudit } from '../../../core/audit/audit.service.js';
import { extractPerformer } from '../../../core/utils/performer.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { CashPaymentRequest } from '../models/cashPaymentRequest.model.js';
import { notifyAdmins } from './notify.service.js';
import { assertPayableNow } from './paymentSchedule.service.js';
import { recordLedgerEntry } from './paymentLedger.service.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const CASH_PAYMENT_MIN_THRESHOLD = 100000; // 1 Lakh threshold
const PENDING = ['pending_admin_approval', 'pending_contractor_approval'];

/**
 * Customer raises a Cash Payment Request for a project.
 *
 * Every rupee goes to the office first — the customer hands the cash to the admin
 * team, never to the contractor. The request just tells the office "I paid this much";
 * an admin confirms receipt (below), and only then does the money count as held for
 * the project. The contractor is paid later, by the office, stage by stage.
 *
 * Rules:
 * 1. Project agreedValue MUST be >= 100,000 (1 Lakh) for cash.
 * 2. The amount cannot exceed what is still unfunded (counting cash already pending).
 */
export const createCashPaymentRequest = async (customerId, { projectId, stageId = null, amount, notes = '' }) => {
  const project = await ConstructionProject.findOne({ _id: projectId, customerId, isDeleted: { $ne: true } });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }

  if (project.agreedValue < CASH_PAYMENT_MIN_THRESHOLD) {
    throw new ValidationError(
      `Cash payment is only available for projects with an agreed value of ₹${CASH_PAYMENT_MIN_THRESHOLD.toLocaleString('en-IN')} (1 Lakh) or more. For projects under 1 Lakh, please use online payment.`,
    );
  }

  const requestedAmount = round2(amount);
  if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
    throw new ValidationError('Enter a valid cash payment amount greater than zero');
  }

  const pending = await CashPaymentRequest.aggregate([
    { $match: { projectId: project._id, status: { $in: PENDING } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const pendingTotal = round2(pending[0]?.total || 0);
  const outstanding = round2(project.agreedValue - project.fundedAmount - pendingTotal);
  if (outstanding <= 0) {
    throw new ValidationError('This project is already fully funded, or the remaining amount is already covered by pending cash requests');
  }
  if (requestedAmount > outstanding) {
    throw new ValidationError(
      `Only ₹${outstanding.toLocaleString('en-IN')} is still needed to fund this project.`,
    );
  }
  // Advance first, then each installment in turn (cash awaiting confirmation counts as covered).
  await assertPayableNow(project, requestedAmount);

  const cashRequest = await CashPaymentRequest.create({
    projectId: project._id,
    stageId: stageId || null,
    customerId,
    contractorId: project.contractorId,
    amount: requestedAmount,
    status: 'pending_admin_approval',
    notes,
  });

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'cash_payment.requested',
    after: { requestId: cashRequest._id, amount: requestedAmount },
  });

  notifyAdmins({
    source: 'PAYMENT_RELEASED',
    title: 'Cash payment to confirm',
    message: `A customer says they paid ₹${requestedAmount.toLocaleString('en-IN')} in cash for ${project.projectNumber}. Confirm once you have received it.`,
    link: '/admin/construction/payments/user',
    metadata: { projectId: String(project._id), requestId: String(cashRequest._id), amount: requestedAmount },
  }).catch(() => {});

  return {
    cashRequest: cashRequest.toObject(),
    message: 'Cash payment request raised. The office will confirm once the cash is received.',
  };
};

/**
 * Admin confirms the office received the cash. The amount now counts as money held
 * for the project (funded), and an unfunded project starts.
 */
export const approveCashPaymentByAdmin = async (requestId, { reqUser = null, receiptReference = '' } = {}) => {
  const cashRequest = await CashPaymentRequest.findById(requestId);
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (!PENDING.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }

  const project = await ConstructionProject.findOne({ _id: cashRequest.projectId, isDeleted: { $ne: true } });
  if (!project) throw new ValidationError('Project not found');
  if (['cancelled', 'closed'].includes(project.status)) {
    throw new ValidationError('This project is closed');
  }

  const outstanding = round2(project.agreedValue - project.fundedAmount);
  if (cashRequest.amount > outstanding) {
    throw new ValidationError(
      `Only ₹${outstanding.toLocaleString('en-IN')} is still unfunded on this project — reject this request or ask the customer to raise the right amount.`,
    );
  }

  const performer = extractPerformer(reqUser);
  cashRequest.status = 'approved';
  cashRequest.adminApprovedAt = new Date();
  cashRequest.adminApprovedBy = performer;
  cashRequest.receiptReference = String(receiptReference || '').trim();
  await cashRequest.save();

  project.fundedAmount = round2(project.fundedAmount + cashRequest.amount);
  project.cashFundedAmount = round2((project.cashFundedAmount || 0) + cashRequest.amount);

  await recordLedgerEntry({
    projectId: project._id,
    category: 'funded',
    direction: 'in',
    method: 'cash',
    amount: cashRequest.amount,
    reference: `cash_fund_${cashRequest._id}`,
    reason: `${project.projectNumber} — cash confirmed received`,
    source: { model: 'CashPaymentRequest', id: cashRequest._id },
    performedBy: performer,
  });

  if (project.status === 'awaiting_funding' && project.fundedAmount > 0) {
    project.status = 'active';
    project.startedAt = project.startedAt || new Date();
    // The first stage becomes workable the moment there is money behind it.
    await ProjectStage.updateOne(
      { projectId: project._id, sequence: 1, status: 'pending' },
      {
        $set: { status: 'in_progress' },
        $push: { statusHistory: { status: 'in_progress', reason: 'Project funded (cash received)', at: new Date() } },
      },
    );
  }
  project.lastActivityAt = new Date();
  await project.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: project._id,
    action: 'cash_payment.approved',
    after: { requestId: cashRequest._id, amount: cashRequest.amount, fundedTotal: project.fundedAmount },
    performedBy: performer,
  });

  return { cashRequest: cashRequest.toObject(), project: project.toObject() };
};

/** Admin says the cash never arrived (or the amount was wrong). */
export const rejectCashPaymentByAdmin = async (requestId, { reason = '', reqUser = null } = {}) => {
  const cashRequest = await CashPaymentRequest.findById(requestId);
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (!PENDING.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }
  const rejectionReason = String(reason || '').trim();
  if (!rejectionReason) throw new ValidationError('Say why — the customer will see this');

  cashRequest.status = 'rejected';
  cashRequest.rejectionReason = rejectionReason;
  cashRequest.adminApprovedBy = extractPerformer(reqUser);
  await cashRequest.save();

  await recordAudit({
    module: 'construction',
    entityType: 'project',
    entityId: cashRequest.projectId,
    action: 'cash_payment.rejected',
    after: { requestId: cashRequest._id, amount: cashRequest.amount, reason: rejectionReason },
  });

  return cashRequest.toObject();
};

/** Customer withdraws a request the office has not confirmed yet. */
export const cancelCashPaymentRequest = async (customerId, requestId) => {
  const cashRequest = await CashPaymentRequest.findOne({ _id: requestId, customerId });
  if (!cashRequest) throw new ValidationError('Cash payment request not found');
  if (!PENDING.includes(cashRequest.status)) {
    throw new ValidationError(`This request is already ${cashRequest.status}`);
  }
  cashRequest.status = 'cancelled';
  await cashRequest.save();
  return cashRequest.toObject();
};

/**
 * List Cash Payment Requests for Customer / Admin.
 */
export const listCashPaymentRequests = async (filter = {}) => {
  return CashPaymentRequest.find(filter)
    .populate('projectId', 'projectNumber title agreedValue')
    .populate('customerId', 'name email phone')
    .populate('contractorId', 'businessName name phone')
    .populate('stageId', 'name sequence amount')
    .sort({ createdAt: -1 })
    .lean();
};
