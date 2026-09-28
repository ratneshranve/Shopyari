/** Shared formatting for the construction module — one source for money and dates. */

/** Indian short form: ₹32.7 L, ₹1.2 Cr. Used wherever space is tight. */
export const shortMoney = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(n % 10000000 ? 2 : 0)} Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(n % 100000 ? 2 : 0)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
};

/**
 * Full precision, for anything that forms part of an agreement. `null`/`undefined`
 * reads as "not set" (e.g. a budget-friendly booking with no listed rate, quoted
 * only after the site visit) rather than the misleading "₹0" `Number(null)` gives.
 */
export const fullMoney = (value) => {
  if (value == null) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

export const shortDate = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const dateTime = (d) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—";

export const hoursLeft = (d) => {
  if (!d) return null;
  const ms = new Date(d).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / 3600000);
};

// ---------- Projects and stages (Phase 5) ----------

export const PROJECT_STATUS_LABEL = {
  awaiting_funding: "Waiting for payment",
  active: "In progress",
  on_hold: "On hold",
  handover_pending: "Ready for handover",
  completed: "Completed",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const PROJECT_STATUS_TONE = {
  awaiting_funding: "bg-amber-50 text-amber-700 ring-amber-200",
  active: "bg-blue-50 text-blue-700 ring-blue-200",
  on_hold: "bg-orange-50 text-orange-700 ring-orange-200",
  handover_pending: "bg-violet-50 text-violet-700 ring-violet-200",
  completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  closed: "bg-gray-100 text-gray-600 ring-gray-200",
  cancelled: "bg-rose-50 text-rose-700 ring-rose-200",
};

export const STAGE_STATUS_LABEL = {
  pending: "Not started",
  in_progress: "Under way",
  submitted_for_approval: "Waiting for your approval",
  approved: "Approved · payout in progress",
  payment_released: "Paid",
  rejected: "Sent back",
  skipped: "Skipped",
};

/** What the contractor sees for the same stage — the wording differs by side. */
export const STAGE_STATUS_LABEL_CONTRACTOR = {
  ...STAGE_STATUS_LABEL,
  submitted_for_approval: "Awaiting customer approval",
  approved: "Approved · awaiting payout",
  rejected: "Changes requested",
};

export const STAGE_STATUS_TONE = {
  pending: "bg-gray-100 text-gray-600 ring-gray-200",
  in_progress: "bg-blue-50 text-blue-700 ring-blue-200",
  submitted_for_approval: "bg-amber-50 text-amber-700 ring-amber-200",
  approved: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  payment_released: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
  skipped: "bg-gray-100 text-gray-500 ring-gray-200",
};

/** One short line saying where a booked site visit is — text plus a badge tone. */
export const siteVisitStatus = (r) => {
  if (r.payment?.status === "pending") return { text: "Payment pending", tone: "bg-amber-50 text-amber-700" };
  if (r.payment?.status === "refunded") return { text: "Refunded", tone: "bg-slate-100 text-slate-600" };
  if (r.contract?.status === "sent") return { text: "Contract ready", tone: "bg-amber-50 text-amber-700" };
  if (r.contract?.status === "accepted") return { text: "Contract accepted", tone: "bg-emerald-50 text-emerald-700" };
  if (r.contract?.status === "rejected") return { text: "Contract declined", tone: "bg-slate-100 text-slate-600" };
  switch (r.visit?.stage) {
    case "on_the_way": return { text: "Contractor on the way", tone: "bg-blue-50 text-blue-700" };
    case "arrived": return { text: "Visit in progress", tone: "bg-blue-50 text-blue-700" };
    case "report_submitted": return { text: "Visit complete", tone: "bg-emerald-50 text-emerald-700" };
    case "assigned": return { text: "Contractor assigned", tone: "bg-emerald-50 text-emerald-700" };
    default: return { text: "Finding a contractor", tone: "bg-amber-50 text-amber-700" };
  }
};
