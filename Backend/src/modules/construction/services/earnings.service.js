import mongoose from 'mongoose';
import { getWalletBalance } from '../../../core/payments/wallet.service.js';
import { ConstructionProject } from '../models/constructionProject.model.js';
import { ProjectStage } from '../models/projectStage.model.js';
import { PackageRequest } from '../models/packageRequest.model.js';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (rows, pick) => round2(rows.reduce((s, r) => s + (Number(pick(r)) || 0), 0));

/**
 * BRD W17 — everything a contractor wants to know about money, in one read.
 *
 *   paid          stages the office has paid, with what was deducted
 *   toBePaid      approved by the customer, waiting for the office to pay
 *   awaiting      finished and claimed, waiting for the customer
 *   retention     held back until the defect period ends
 *   siteVisitFees what they paid the platform to accept site visit requests
 *
 * A stage paid before commission existed has no `payoutAmount`; its released amount is what
 * they received, so it is used as the fallback and no commission is shown for it.
 */
export const getContractorEarnings = async (contractorId) => {
  const id = new mongoose.Types.ObjectId(String(contractorId));

  const [projects, stages, wallet, visits] = await Promise.all([
    ConstructionProject.find({ contractorId: id, isDeleted: { $ne: true } })
      .select('projectNumber title agreedValue segment releasedAmount fundedAmount refundedAmount status retentionPercent retentionReleasedAt')
      .lean(),
    ProjectStage.find({ contractorId: id })
      .select('projectId sequence name amount status releasedAt releasedAmount payoutAmount retainedAmount commissionAmount payoutMethod payoutReference approvedAt submittedAt')
      .lean(),
    getWalletBalance('contractor', id).catch(() => ({ balance: 0 })),
    PackageRequest.find({ assignedContractorId: id, 'acceptanceFee.amount': { $gt: 0 } })
      .select('package.name package.segment contact.name acceptanceFee createdAt')
      .sort({ 'acceptanceFee.chargedAt': -1 })
      .limit(100)
      .lean(),
  ]);

  const projectById = new Map(projects.map((p) => [String(p._id), p]));
  const label = (s) => {
    const p = projectById.get(String(s.projectId));
    return { projectId: String(s.projectId), projectTitle: p?.title || '', projectNumber: p?.projectNumber || '' };
  };

  // ---- paid ----
  const paidStages = stages.filter((s) => s.status === 'payment_released');
  const paid = paidStages
    .map((s) => {
      const net = Number(s.payoutAmount) > 0 ? Number(s.payoutAmount) : Number(s.releasedAmount) || 0;
      return {
        _id: String(s._id),
        ...label(s),
        name: s.name,
        gross: round2(s.amount),
        commission: Number(s.payoutAmount) > 0 ? round2(s.commissionAmount) : 0,
        retained: round2(s.retainedAmount),
        net: round2(net),
        paidAt: s.releasedAt,
        method: s.payoutMethod || '',
        reference: s.payoutReference || '',
      };
    })
    .sort((a, b) => new Date(b.paidAt || 0) - new Date(a.paidAt || 0))
    .slice(0, 100);

  // ---- coming to the contractor ----
  const toBePaid = stages
    .filter((s) => s.status === 'approved')
    .map((s) => ({
      _id: String(s._id),
      ...label(s),
      name: s.name,
      gross: round2(s.amount),
      commission: round2(s.commissionAmount),
      retained: round2(s.retainedAmount),
      net: round2((s.amount || 0) - (s.retainedAmount || 0) - (s.commissionAmount || 0)),
      approvedAt: s.approvedAt,
    }))
    .sort((a, b) => new Date(a.approvedAt || 0) - new Date(b.approvedAt || 0));

  const awaiting = stages
    .filter((s) => s.status === 'submitted_for_approval')
    .map((s) => ({
      _id: String(s._id), ...label(s), name: s.name, gross: round2(s.amount), submittedAt: s.submittedAt,
    }));

  // Retention still held on stages already paid, for projects not yet closed out.
  const retentionHeld = round2(paidStages
    .filter((s) => !projectById.get(String(s.projectId))?.retentionReleasedAt)
    .reduce((t, s) => t + (Number(s.retainedAmount) || 0), 0));

  // ---- site visit fees ----
  const siteVisitFees = visits.map((v) => ({
    _id: String(v._id),
    packageName: v.package?.name || 'Site visit',
    segment: v.package?.segment || '',
    customerName: v.contact?.name || '',
    amount: round2(v.acceptanceFee?.amount),
    chargedAt: v.acceptanceFee?.chargedAt || v.createdAt,
    refundedAt: v.acceptanceFee?.refundedAt || null,
  }));
  const feesCharged = sum(siteVisitFees, (f) => f.amount);
  const feesRefunded = sum(siteVisitFees.filter((f) => f.refundedAt), (f) => f.amount);

  // ---- per project ----
  const perProject = projects.map((p) => {
    const mine = paidStages.filter((s) => String(s.projectId) === String(p._id));
    const earned = sum(mine, (s) => (Number(s.payoutAmount) > 0 ? s.payoutAmount : s.releasedAmount));
    const commission = sum(mine, (s) => (Number(s.payoutAmount) > 0 ? s.commissionAmount : 0));
    return {
      _id: String(p._id),
      title: p.title || p.projectNumber,
      projectNumber: p.projectNumber,
      segment: p.segment,
      status: p.status,
      agreedValue: round2(p.agreedValue),
      earned,
      commission,
      retentionPercent: p.retentionPercent,
      held: Math.max(0, round2((p.fundedAmount || 0) - (p.releasedAmount || 0) - (p.refundedAmount || 0))),
    };
  });

  const totalEarned = sum(paidStages, (s) => (Number(s.payoutAmount) > 0 ? s.payoutAmount : s.releasedAmount));

  return {
    summary: {
      totalEarned,
      commissionPaid: sum(paidStages.filter((s) => Number(s.payoutAmount) > 0), (s) => s.commissionAmount),
      toBePaid: sum(toBePaid, (s) => s.net),
      awaitingApproval: sum(awaiting, (s) => s.gross),
      retentionHeld,
      heldAgainstYourProjects: round2(projects.reduce(
        (t, p) => t + Math.max(0, (p.fundedAmount || 0) - (p.releasedAmount || 0) - (p.refundedAmount || 0)), 0,
      )),
      siteVisitFeesPaid: round2(feesCharged - feesRefunded),
      siteVisitFeesRefunded: feesRefunded,
      walletBalance: round2(wallet.balance),
    },
    paid,
    toBePaid,
    awaiting,
    siteVisitFees,
    projects: perProject,
  };
};
