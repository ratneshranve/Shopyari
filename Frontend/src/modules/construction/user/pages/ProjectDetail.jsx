import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft, CheckCircle2, ShieldCheck, AlertCircle, HardHat, Camera, Star, ChevronRight, X, Clock,
  Wallet, FileText, MessageSquare,
} from "lucide-react";
import { initRazorpayPayment } from "@food/utils/razorpay";
import constructionApi from "../services/api";
import { useFlavor } from "../flavor";
import MoneyBar from "../../shared/MoneyBar";
import StageTimeline from "../../shared/StageTimeline";
import DocumentVault from "../../shared/DocumentVault";
import MessageThread from "../../shared/MessageThread";
import DisputePanel from "../../shared/DisputePanel";
import { ConstructionPageShell, ConstructionPageHeader } from "../components/ui";
import {
  fullMoney, dateTime, shortDate, PROJECT_STATUS_LABEL, PROJECT_STATUS_TONE,
} from "../../shared/format";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/**
 * BRD C15–C17, C21–C23 — Customer Construction Project Workspace.
 */
export default function ProjectDetail() {
  const flavor = useFlavor();
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [cashRequests, setCashRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [flash, setFlash] = useState("");
  const [activeStageId, setActiveStageId] = useState(params.get("stage") || null);
  // Phase 6 tabs. The URL carries the tab so a notification can deep-link
  // straight to the conversation or the document that prompted it. No tab in
  // the URL means the card menu — the landing screen for this page. A
  // `?stage=` deep-link (from "My Projects") means "Payments", which is where
  // the stage timeline it wants to highlight actually lives.
  const [tab, setTab] = useState(params.get("tab") || (params.get("stage") ? "payments" : null));
  const [unread, setUnread] = useState(0);
  const [missingDocs, setMissingDocs] = useState(0);
  const [openDisputes, setOpenDisputes] = useState(0);
  const [dialog, setDialog] = useState(null); // { kind: 'approve' | 'reject', stage }

  const load = useCallback(async () => {
    try {
      const [result, cashRes] = await Promise.all([
        constructionApi.getProject(id),
        constructionApi.listCustomerCashRequests().catch(() => []),
      ]);
      setData(result);
      setCashRequests(
        (cashRes || []).filter(
          (c) => String(c.projectId?._id || c.projectId) === String(id),
        ),
      );
      setError("");
    } catch (err) {
      setError(errorMessage(err, "Could not load this project"));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // The message badge is the only thing on this screen that changes without
  // the customer doing anything, so it is fetched on its own and never blocks
  // the project from rendering.
  useEffect(() => {
    constructionApi.unreadMessages(id).then(setUnread).catch(() => {});
  }, [id, tab]);

  // Card badges: each loads and fails on its own, same as `unread` above — the
  // menu should still render even if one of these counts fails to come back.
  useEffect(() => {
    constructionApi.listProjectDocuments(id)
      .then((r) => setMissingDocs((r?.missingTypes || []).length))
      .catch(() => {});
    constructionApi.listDisputes(id)
      .then((rows) => setOpenDisputes((rows || []).filter((d) => ["open", "under_review"].includes(d.status)).length))
      .catch(() => {});
  }, [id, tab]);

  const selectTab = (next) => {
    setTab(next);
    const p = new URLSearchParams(params);
    if (!next) p.delete("tab"); else p.set("tab", next);
    setParams(p, { replace: true });
  };

  const project = data?.project;
  const stages = useMemo(() => data?.stages || [], [data]);
  const activeStage = useMemo(
    () => stages.find((s) => String(s._id) === String(activeStageId)) || null,
    [stages, activeStageId],
  );

  const selectStage = (stage) => {
    const next = String(stage._id) === String(activeStageId) ? null : String(stage._id);
    setActiveStageId(next);
    const p = new URLSearchParams(params);
    if (next) p.set("stage", next); else p.delete("stage");
    setParams(p, { replace: true });
  };

  const act = async (label, fn) => {
    setBusy(label);
    setError("");
    try {
      const message = await fn();
      setFlash(message || "Done");
      setDialog(null);
      await load();
    } catch (err) {
      setError(errorMessage(err, "Action could not be completed"));
    } finally {
      setBusy("");
    }
  };

  /**
   * "Pay Online" opens real Razorpay checkout for the installment amount — it never
   * depends on a wallet balance being topped up first. Kept outside `act()` because
   * the payment itself happens inside Razorpay's own popup, well after this function
   * has already returned.
   */
  const payOnline = async (amount) => {
    setBusy("fund");
    setError("");
    try {
      const { razorpay } = await constructionApi.createProjectFundOrder(id, amount);
      await initRazorpayPayment({
        key: razorpay.key,
        amount: razorpay.amount,
        currency: razorpay.currency,
        order_id: razorpay.orderId,
        name: razorpay.name,
        description: razorpay.description,
        notes: razorpay.notes,
        handler: async (response) => {
          try {
            const r = await constructionApi.verifyProjectFundPayment(id, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setFlash(
              r?.alreadyProcessed
                ? "Payment was already recorded."
                : `${fullMoney(amount)} paid. It is held safely by the platform for this project.`,
            );
            await load();
          } catch (err) {
            toast.error(
              errorMessage(err, "We could not confirm your payment yet. If money was deducted it will be confirmed shortly."),
            );
          } finally {
            setBusy("");
          }
        },
        onError: (paymentError) => {
          setBusy("");
          toast.error(paymentError?.description || "Payment failed. You can try again.");
        },
        onClose: () => {
          setBusy("");
          toast("Payment not completed. You can try again anytime.");
        },
      });
    } catch (err) {
      setBusy("");
      setError(errorMessage(err, "Could not start the payment. Please try again."));
    }
  };

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <div className="space-y-4 px-4 py-6">
          <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
          <div className="h-44 animate-pulse rounded-xl bg-slate-200/80" />
          <div className="h-64 animate-pulse rounded-xl bg-slate-200/80" />
        </div>
      </ConstructionPageShell>
    );
  }

  if (!project) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Project Workspace" backTo={flavor.projects} />
        <div className="px-4 py-8">
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error || "Project not found"}
          </p>
        </div>
      </ConstructionPageShell>
    );
  }

  // Cash the customer has already reported but the office has not confirmed yet is spoken for.
  const pendingCash = cashRequests
    .filter((c) => ["pending_admin_approval", "pending_contractor_approval"].includes(c.status))
    .reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const outstanding = Math.max(0, (Number(project.outstandingToFund) || 0) - pendingCash);
  const schedule = project.paymentSchedule || null;

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader
        title={project.title || project.serviceId?.name || "Construction Project"}
        subtitle={`Ref: ${project.projectNumber || ""} · ${project.contractorId?.businessName || ""}`}
        onBack={() => (tab ? selectTab(null) : navigate(flavor.projects))}
      />

      <div className="space-y-6 px-4 py-6 pb-28">
        {flash && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 shadow-2xs">
            {flash}
          </p>
        )}
        {error && (
          <p className="rounded-xl bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700 shadow-2xs">
            {error}
          </p>
        )}

        {!tab && (
          <ProjectMenu
            project={project}
            stages={stages}
            cashRequests={cashRequests}
            unread={unread}
            missingDocs={missingDocs}
            openDisputes={openDisputes}
            onOpen={selectTab}
          />
        )}

        {tab === "payments" && (
          <>
            {/* 1 — where the customer stands and what to pay next */}
            <PaymentSummary schedule={schedule} project={project} />

            {project.status !== "cancelled" && (
              <PayNowCard
                key={schedule?.current ? `${schedule.current.index}-${schedule.current.remaining}` : "none"}
                project={project}
                schedule={schedule}
                busy={busy === "fund"}
                onPay={(amount, mode) => {
                  if (mode === "cash") {
                    return act("fund", async () => {
                      const r = await constructionApi.requestCashPayment(id, { amount });
                      return r?.message || "Cash payment request raised. The office will confirm once the cash is received.";
                    });
                  }
                  return payOnline(amount);
                }}
              />
            )}

            {/* Cash the customer has reported and the office is confirming */}
            <CashRequestStatusCard
              requests={cashRequests}
              busy={Boolean(busy)}
              onCancel={(requestId) =>
                act("cash-cancel", async () => {
                  await constructionApi.cancelCashPayment(requestId);
                  return "Cash request cancelled.";
                })
              }
            />

            {/* 2 — the whole plan, advance first */}
            <PaymentPlanList schedule={schedule} />

            {/* 3 — how the money is being held and paid out */}
            <MoneyBar
              money={{
                agreedValue: project.agreedValue,
                fundedAmount: project.fundedAmount,
                releasedAmount: project.releasedAmount,
                refundedAmount: project.refundedAmount,
                retentionHeld: project.retentionHeld,
                retentionDueAt: project.retentionDueAt,
              }}
              side="customer"
            />

            {/* 4 — work progress: approving a stage is what lets our team pay the contractor */}
            <section className="space-y-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Work progress &amp; stage approvals
              </h2>
              <StageTimeline
                stages={stages}
                side="customer"
                activeId={activeStageId}
                onSelect={selectStage}
              />
            </section>

            {activeStage && (
              <StagePanel
                stage={activeStage}
                busy={busy}
                disabled={project.status === "on_hold"}
                retentionPercent={project.retentionPercent}
                onApprove={() => setDialog({ kind: "approve", stage: activeStage })}
                onReject={() => setDialog({ kind: "reject", stage: activeStage })}
              />
            )}
          </>
        )}

        {tab === "documents" && (
          <DocumentVault projectId={id} api={constructionApi} side="customer" />
        )}

        {tab === "messages" && (
          <MessageThread
            projectId={id}
            api={constructionApi}
            side="customer"
            peerName={project.contractorId?.businessName || "your contractor"}
          />
        )}

        {tab === "disputes" && (
          <DisputePanel
            projectId={id}
            api={constructionApi}
            stages={stages}
            side="customer"
          />
        )}

        {tab === "overview" && (
        <>
        {/* Status Header Bar */}
        <div className="flex items-center justify-between gap-3">
          <span className={`rounded-full px-3.5 py-1 text-xs font-extrabold ring-1 ring-inset ${PROJECT_STATUS_TONE[project.status] || "bg-slate-100 text-slate-600 ring-slate-200"}`}>
            {PROJECT_STATUS_LABEL[project.status] || project.status}
          </span>
          {project.targetCompletionDate && (
            <span className="text-xs font-bold text-slate-500">
              Target Completion: {shortDate(project.targetCompletionDate)}
            </span>
          )}
        </div>

        {project.status === "on_hold" && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs font-medium text-amber-900 shadow-2xs">
            <strong className="font-extrabold text-amber-950">Project On Hold:</strong>{" "}
            {project.holdReason || "This project is currently paused. Milestone releases are on hold."}
          </div>
        )}

        {/* Payment teaser — the full breakdown and installments live on their own tab. */}
        <button
          type="button"
          onClick={() => selectTab("payments")}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition-colors hover:border-amber-400/80"
        >
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-slate-400">Payments</p>
            <p className="mt-1 text-sm font-extrabold text-slate-900">
              {fullMoney(project.releasedAmount)} released of {fullMoney(project.agreedValue)}
            </p>
            {outstanding > 0.005 && (
              <p className="mt-0.5 text-xs font-bold text-amber-700">{fullMoney(outstanding)} still to pay</p>
            )}
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </button>

        {/* Handover & Review Section */}
        {project.status === "handover_pending" && (
          <HandoverCard
            project={project}
            busy={busy === "handover"}
            onConfirm={(body) =>
              act("handover", async () => {
                await constructionApi.confirmHandover(id, body);
                return "Handover confirmed! Project completed successfully.";
              })
            }
          />
        )}

        {(project.status === "completed" || project.status === "closed") && (
          <section className="rounded-3xl border border-emerald-300/80 bg-gradient-to-br from-emerald-50 to-emerald-100/40 p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 stroke-[2.5]" />
              Project Completed & Handed Over
            </div>
            <p className="text-xs font-medium leading-relaxed text-emerald-800">
              {project.status === "closed"
                ? "All milestone stages and retention amounts have been fully released."
                : `Handover confirmed. ${
                    Number(project.retentionHeld) > 0.005
                      ? `${fullMoney(project.retentionHeld)} retention will automatically release ${
                          project.retentionDueAt
                            ? `on ${shortDate(project.retentionDueAt)}`
                            : "after defect liability expiry"
                        }.`
                      : ""
                  }`}
            </p>
          </section>
        )}

        {/* Site Progress Photo Gallery */}
        {data?.gallery?.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-400">
              <Camera className="h-4 w-4 stroke-[2]" /> Site Progress Gallery ({data.gallery.length})
            </h2>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {data.gallery.map((photo, i) => (
                <a
                  key={`${photo.url}-${i}`}
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group aspect-square overflow-hidden rounded-2xl bg-slate-100 shadow-2xs ring-1 ring-slate-200"
                >
                  <img
                    src={photo.url}
                    alt={photo.caption || "Site photograph"}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Modal Dialogs */}
          </>
        )}

      {dialog?.kind === "approve" && (
          <ConfirmDialog
            title="Approve Stage Milestone?"
            tone="emerald"
            confirmLabel="Approve stage"
            busy={busy === "approve"}
            onClose={() => setDialog(null)}
            onConfirm={() =>
              act("approve", async () => {
                const r = await constructionApi.approveStage(dialog.stage._id);
                return r?.alreadyReleased
                  ? "This stage was already paid."
                  : "Approved! Our team will now pay the contractor from the money held for your project.";
              })
            }
          >
            <p className="text-xs font-medium leading-relaxed text-slate-700">
              You are approving <strong className="text-slate-900 font-extrabold">{dialog.stage.name}</strong>.{" "}
              Our team will pay <strong className="text-emerald-700 font-black">{fullMoney(payableOf(dialog.stage, project))}</strong> to{" "}
              {project.contractorId?.businessName || "the contractor"} from the money you have already paid to the platform.
            </p>
            {Number(project.retentionPercent) > 0 && !dialog.stage.isRetention && (
              <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                {fullMoney(retentionOf(dialog.stage, project))} ({project.retentionPercent}%) is kept back by the platform until defect liability expiry.
              </p>
            )}
          </ConfirmDialog>
        )}

        {dialog?.kind === "reject" && (
          <ReasonDialog
            title="Request Stage Corrections"
            confirmLabel="Send Back to Contractor"
            placeholder="Specify what work remains incomplete or needs rectifying..."
            busy={busy === "reject"}
            onClose={() => setDialog(null)}
            onConfirm={(reason) =>
              act("reject", async () => {
                await constructionApi.rejectStage(dialog.stage._id, reason);
                return "Stage sent back to contractor for corrections.";
              })
            }
          >
            Nothing will be paid out. The contractor will fix the specified work and resubmit.
          </ReasonDialog>
        )}
      </div>
    </ConstructionPageShell>
  );
}

/**
 * The project's landing screen (BRD C16-C20) — a card menu rather than a tab bar, each
 * card its own bookmarkable URL (`?tab=...`).
 *
 * Each card's red badge is a COUNT OF WHAT IS PENDING there — a stage waiting on
 * your approval, a cash payment the office hasn't confirmed yet, a required
 * document never uploaded, an unread message, a dispute still open — not just
 * decoration.
 */
function ProjectMenu({ project, stages, cashRequests, unread, missingDocs, openDisputes, onOpen }) {
  const released = Number(project.releasedAmount) || 0;
  const agreed = Number(project.agreedValue) || 0;
  const awaitingApproval = (stages || []).filter((s) => s.status === "submitted_for_approval").length;
  const cashConfirming = (cashRequests || [])
    .filter((c) => ["pending_admin_approval", "pending_contractor_approval"].includes(c.status)).length;
  const paymentsPending = awaitingApproval + cashConfirming;

  const CARDS = [
    {
      key: "overview",
      label: "Overview",
      icon: HardHat,
      tone: "bg-slate-100 text-slate-600",
      caption: PROJECT_STATUS_LABEL[project.status] || project.status,
      pending: 0,
    },
    {
      key: "payments",
      label: "Payments",
      icon: Wallet,
      tone: "bg-amber-100 text-amber-700",
      caption: awaitingApproval > 0
        ? `${awaitingApproval} stage${awaitingApproval === 1 ? "" : "s"} to approve`
        : `${fullMoney(released)} released of ${fullMoney(agreed)}`,
      pending: paymentsPending,
    },
    {
      key: "documents",
      label: "Documents",
      icon: FileText,
      tone: "bg-blue-100 text-blue-600",
      caption: missingDocs > 0 ? `${missingDocs} document${missingDocs === 1 ? "" : "s"} missing` : "Contracts and site files",
      pending: missingDocs,
    },
    {
      key: "messages",
      label: "Messages",
      icon: MessageSquare,
      tone: "bg-teal-100 text-teal-600",
      caption: unread > 0 ? `${unread} unread` : "Talk with your contractor",
      pending: unread,
    },
    {
      key: "disputes",
      label: "Disputes",
      icon: AlertCircle,
      tone: "bg-rose-100 text-rose-600",
      caption: openDisputes > 0 ? `${openDisputes} open` : "Raise or track a dispute",
      pending: openDisputes,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {CARDS.map(({ key, label, icon: Icon, tone, caption, pending }) => (
        <button
          key={key}
          type="button"
          onClick={() => onOpen(key)}
          className="group relative flex flex-col items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md active:scale-[0.98]"
        >
          <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="text-sm font-extrabold text-slate-900">{label}</span>
            <span className="mt-0.5 block truncate text-xs text-slate-500">{caption}</span>
          </span>
          {pending > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white shadow-sm ring-2 ring-white">
              {pending > 99 ? "99+" : pending}
            </span>
          )}
          <ChevronRight className="absolute bottom-3 right-3 h-4 w-4 text-slate-300 transition group-hover:text-amber-500" />
        </button>
      ))}
    </div>
  );
}


const retentionOf = (stage, project) => {
  if (stage.isRetention) return 0;
  const pct = Number(project.retentionPercent) || 0;
  return Math.round(((Number(stage.amount) || 0) * pct) / 100 * 100) / 100;
};
const payableOf = (stage, project) =>
  Math.round(((Number(stage.amount) || 0) - retentionOf(stage, project)) * 100) / 100;

const INSTALLMENT_STYLE = {
  paid: { chip: "bg-emerald-100 text-emerald-800 border-emerald-300", label: "Paid", dot: "bg-emerald-500" },
  confirming: { chip: "bg-amber-100 text-amber-800 border-amber-300", label: "Cash awaiting confirmation", dot: "bg-amber-500" },
  due: { chip: "bg-blue-100 text-blue-800 border-blue-300", label: "Pay now", dot: "bg-blue-500" },
  upcoming: { chip: "bg-slate-100 text-slate-600 border-slate-200", label: "Upcoming", dot: "bg-slate-300" },
};

/** Total / paid / left to pay, in one glance. */
function PaymentSummary({ schedule, project }) {
  const agreed = Number(project.agreedValue) || 0;
  const paid = Number(project.fundedAmount) || 0;
  const left = Math.max(0, Math.round((agreed - paid) * 100) / 100);
  const pct = agreed > 0 ? Math.min(100, Math.round((paid / agreed) * 100)) : 0;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[10px] font-extrabold uppercase text-slate-400">Project cost</p>
          <p className="text-sm font-black text-slate-900">{fullMoney(agreed)}</p>
        </div>
        <div>
          <p className="text-[10px] font-extrabold uppercase text-slate-400">You have paid</p>
          <p className="text-sm font-black text-emerald-700">{fullMoney(paid)}</p>
        </div>
        <div>
          <p className="text-[10px] font-extrabold uppercase text-slate-400">Still to pay</p>
          <p className="text-sm font-black text-amber-700">{fullMoney(left)}</p>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
      {schedule && (
        <p className="text-[11px] font-medium text-slate-500">
          {schedule.installments.filter((i) => i.status === "paid").length} of {schedule.installments.length} payments completed
        </p>
      )}
    </section>
  );
}

/**
 * The one payment that is due right now. The advance comes first; the next installment only
 * opens once the one before it is fully paid.
 */
function PayNowCard({ project, schedule, busy, onPay }) {
  const current = schedule?.current || null;
  const [mode, setMode] = useState("online");
  const [amount, setAmount] = useState(current ? String(current.remaining) : "");

  const agreedValue = Number(project?.agreedValue) || 0;
  const isCashAllowed = agreedValue >= 100000; // cash needs a project of ₹1 lakh or more

  if (!current) {
    const confirming = (schedule?.installments || []).some((i) => i.status === "confirming");
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900">
        {confirming
          ? "Your cash payment is waiting for the office to confirm. Nothing else is due right now."
          : "All payments are complete. Thank you!"}
      </section>
    );
  }

  const value = Number(amount) || 0;
  const valid = value > 0 && value <= current.remaining + 0.005;
  const heading = current.isAdvance
    ? "Step 1 · Pay your advance"
    : `Next payment · ${current.label}`;

  return (
    <section className="rounded-2xl border-2 border-blue-300 bg-gradient-to-br from-blue-50 via-white to-blue-50/40 p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-blue-600 stroke-[2.2]" />
          <h2 className="text-xs font-black uppercase tracking-wider text-slate-900">{heading}</h2>
        </div>
        {!isCashAllowed && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-black text-slate-600 border border-slate-200">
            Online only (under ₹1,00,000)
          </span>
        )}
      </div>

      <div className="rounded-xl bg-white p-3.5 border border-blue-100 shadow-2xs">
        <p className="text-[10px] font-extrabold uppercase text-slate-400">
          {current.isAdvance ? "Advance amount" : "Amount due"}
        </p>
        <p className="text-2xl font-black text-slate-900">{fullMoney(current.remaining)}</p>
        {current.paidAmount > 0.005 && (
          <p className="text-[11px] font-medium text-slate-500">
            {fullMoney(current.paidAmount)} of {fullMoney(current.amount)} already paid
          </p>
        )}
        <p className="mt-1 text-[11px] font-medium text-slate-500">
          {current.isAdvance
            ? "Work on your project starts once the advance is paid."
            : "The remaining installments open after this one."}
        </p>
      </div>

      <div>
        <p className="mb-1.5 text-[10px] font-extrabold uppercase text-slate-400">How would you like to pay?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode("online")}
            className={`py-2.5 px-3 rounded-xl border text-xs font-black transition-all ${
              mode === "online"
                ? "bg-slate-900 text-white border-slate-900 shadow-2xs"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            Pay Online
          </button>
          <button
            type="button"
            disabled={!isCashAllowed}
            onClick={() => isCashAllowed && setMode("cash")}
            className={`py-2.5 px-3 rounded-xl border text-xs font-black transition-all ${
              !isCashAllowed
                ? "opacity-40 cursor-not-allowed bg-slate-100 text-slate-400 border-slate-200"
                : mode === "cash"
                  ? "bg-amber-500 text-slate-950 border-amber-500 shadow-2xs"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            Pay Cash
          </button>
        </div>
      </div>

      <p className="rounded-xl bg-white/80 p-3 text-[11px] font-medium leading-relaxed text-slate-600 border border-slate-200/70">
        {mode === "cash"
          ? "Hand the cash to our office team (never to the contractor), then raise the request. An admin confirms once it is received, and only then does it count."
          : "Pay by UPI, card or netbanking. The amount is held by the platform for this project and released to the contractor only as work is approved."}
      </p>

      <div className="flex gap-2">
        <input
          type="number"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          max={current.remaining}
          min={1}
          className="min-w-0 flex-1 rounded-xl border border-blue-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-blue-500 font-bold text-slate-900 shadow-2xs"
          placeholder="Amount"
        />
        <button
          type="button"
          disabled={!valid || busy}
          onClick={() => onPay(value, mode)}
          className={`rounded-xl px-4 py-2.5 text-xs font-black shadow-2xs transition-all ${
            mode === "cash"
              ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
              : "bg-slate-900 text-white hover:bg-slate-800"
          } disabled:opacity-50`}
        >
          {busy ? "Processing…" : mode === "cash" ? "Raise Cash Request" : `Pay ${fullMoney(value)} Online`}
        </button>
      </div>

      {!valid && amount !== "" && (
        <p className="text-[11px] font-bold text-rose-600">
          Enter an amount between ₹1 and {fullMoney(current.remaining)}.
        </p>
      )}
    </section>
  );
}

/** Every installment in order — advance first — and where each one stands. */
function PaymentPlanList({ schedule }) {
  if (!schedule || schedule.installments.length === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">Your payment plan</h2>
      <ol className="overflow-hidden rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-xs">
        {schedule.installments.map((i) => {
          const st = INSTALLMENT_STYLE[i.status] || INSTALLMENT_STYLE.upcoming;
          return (
            <li key={i.index} className={`flex items-center gap-3 px-4 py-3.5 ${i.status === "due" ? "bg-blue-50/60" : ""}`}>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                  i.status === "paid" ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {i.status === "paid" ? "✓" : i.index}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-slate-900">
                  {i.isAdvance ? "Advance" : `Installment ${i.index}`}
                  <span className="font-semibold text-slate-500"> · {i.label}</span>
                </p>
                {i.status === "due" && i.paidAmount > 0.005 && (
                  <p className="text-[11px] font-medium text-slate-500">
                    {fullMoney(i.paidAmount)} paid, {fullMoney(i.remaining)} left
                  </p>
                )}
                {i.note && i.status !== "due" && (
                  <p className="truncate text-[11px] font-medium text-slate-400">{i.note}</p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-sm font-black text-slate-900">{fullMoney(i.amount)}</p>
                <span className={`mt-0.5 inline-block rounded-full border px-2 py-0.5 text-[10px] font-black ${st.chip}`}>
                  {st.label}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-[11px] font-medium text-slate-500">
        Installments are set by our team for your project. Each one opens after the one before it is paid.
      </p>
    </section>
  );
}

function StagePanel({ stage, busy, disabled, onApprove, onReject }) {
  const submission = stage.submissions?.[0];
  const awaiting = stage.status === "submitted_for_approval";

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4.5 shadow-2xs space-y-3.5">
      <div>
        <h2 className="text-sm font-extrabold text-slate-900">{stage.name}</h2>
        {stage.description && (
          <p className="mt-1 text-xs leading-relaxed text-slate-600 font-medium">{stage.description}</p>
        )}
      </div>

      {submission ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <p className="text-[11px] font-bold text-slate-400">
            Submitted {dateTime(submission.createdAt)}
            {submission.attempt > 1 ? ` · Attempt ${submission.attempt}` : ""}
          </p>
          {submission.notes && (
            <p className="text-xs leading-relaxed font-medium text-slate-700">
              "{submission.notes}"
            </p>
          )}
          {submission.photos?.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {submission.photos.map((p, i) => (
                <a
                  key={`${p.url}-${i}`}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="aspect-square overflow-hidden rounded-xl bg-white ring-1 ring-slate-200"
                >
                  <img
                    src={p.url}
                    alt={p.caption || `Evidence ${i + 1}`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </a>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs font-medium text-slate-400 italic">
          No work evidence submitted for this stage yet.
        </p>
      )}

      {awaiting && (
        <div className="space-y-3 pt-2">
          {disabled ? (
            <p className="rounded-2xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">
              Project is on hold — approvals are temporarily paused.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={onApprove}
                className="rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-xs font-extrabold text-white shadow-md shadow-emerald-500/20 hover:brightness-110 disabled:opacity-50 transition-all"
              >
                Approve Stage
              </button>
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={onReject}
                className="rounded-2xl border border-slate-200 bg-slate-100 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-200 disabled:opacity-50 transition-colors"
              >
                Request Correction
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function HandoverCard({ project, busy, onConfirm }) {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");

  return (
    <section className="rounded-3xl border border-amber-300/80 bg-gradient-to-br from-amber-50 to-amber-100/40 p-5 shadow-xs space-y-4">
      <div>
        <h2 className="text-sm font-extrabold text-slate-900">Confirm Work Handover & Rating</h2>
        <p className="mt-1 text-xs font-medium leading-relaxed text-amber-900">
          All stages complete. Confirming handover marks the project finished.
          {Number(project.retentionHeld) > 0.005 && (
            <> <strong className="font-black text-amber-950">{fullMoney(project.retentionHeld)}</strong> retention stays held until the defect period ends.</>
          )}
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-extrabold text-slate-800">Rate Contractor Performance</p>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              className={`flex h-11 w-11 items-center justify-center rounded-2xl text-base transition-all ${
                n <= rating ? "bg-amber-500 text-white shadow-xs" : "bg-white text-slate-300 ring-1 ring-slate-200"
              }`}
            >
              <Star className="h-5 w-5 fill-current" />
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={review}
        onChange={(e) => setReview(e.target.value)}
        rows={3}
        placeholder="Share your experience working with this contractor..."
        className="w-full rounded-2xl border border-slate-200 bg-white p-3.5 text-xs outline-none focus:border-amber-500 font-medium"
      />

      <button
        type="button"
        disabled={busy || rating === 0}
        onClick={() => onConfirm({ rating, review: review.trim() })}
        className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 py-3.5 text-xs font-extrabold text-white shadow-md shadow-amber-500/25 hover:brightness-110 disabled:opacity-50 transition-all"
      >
        {busy ? "Confirming..." : "Confirm Handover & Submit Rating"}
      </button>
    </section>
  );
}

function ConfirmDialog({ title, children, confirmLabel, busy, tone = "gray", onClose, onConfirm }) {
  return (
    <Modal onClose={onClose} title={title}>
      <div className="space-y-3">{children}</div>
      <div className="mt-5 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-2xl border border-slate-200 px-4 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          className="flex-1 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 py-3 text-xs font-extrabold text-white shadow-md shadow-emerald-500/20 hover:brightness-110 disabled:opacity-50 transition-all"
        >
          {busy ? "Processing…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

function ReasonDialog({ title, children, confirmLabel, placeholder, busy, onClose, onConfirm }) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= 5;

  return (
    <Modal onClose={onClose} title={title}>
      <p className="text-xs font-medium leading-relaxed text-slate-600">{children}</p>
      <textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={4}
        placeholder={placeholder}
        className="mt-3 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs outline-none focus:border-amber-500 font-medium"
      />
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className="rounded-2xl border border-slate-200 px-4 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(reason.trim())}
          disabled={!valid || busy}
          className="flex-1 rounded-2xl bg-slate-900 py-3 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
        >
          {busy ? "Sending…" : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

function Modal({ title, children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-xs p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="w-full max-w-md rounded-t-xl bg-white p-5 shadow-2xl sm:rounded-xl border border-slate-200"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h3 className="text-base font-extrabold text-slate-900">{title}</h3>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

function CashRequestStatusCard({ requests, onCancel, busy }) {
  if (!requests || requests.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
        Cash Payment Requests Status
      </h3>
      {requests.map((req) => {
        const isPending = ["pending_admin_approval", "pending_contractor_approval"].includes(req.status);
        const isApproved = req.status === "approved";
        const isRejected = req.status === "rejected";

        return (
          <div
            key={req._id}
            className={`relative overflow-hidden rounded-2xl border p-4 sm:p-4.5 shadow-xs transition-all space-y-3 ${
              isPending
                ? "border-amber-300 bg-gradient-to-br from-amber-500/10 via-amber-50 to-orange-50/60 text-amber-950"
                : isApproved
                  ? "border-emerald-300 bg-gradient-to-br from-emerald-500/10 via-emerald-50 to-teal-50/60 text-emerald-950"
                  : "border-rose-300 bg-rose-50 text-rose-950"
            }`}
          >
            {/* Top Row: Status Badge & Date */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl font-bold shadow-2xs shrink-0 ${
                    isPending
                      ? "bg-amber-500 text-slate-950"
                      : isApproved
                        ? "bg-emerald-500 text-white"
                        : "bg-rose-500 text-white"
                  }`}
                >
                  <Clock className="h-5 w-5 stroke-[2.2]" />
                </div>
                <div>
                  <h4 className="text-xs font-black tracking-tight text-slate-900">
                    {isPending
                      ? "Cash Request Raised — Awaiting Office Confirmation"
                      : isApproved
                        ? "Cash Received & Added to Your Project"
                        : "Cash Payment Request Declined"}
                  </h4>
                  <p className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mt-0.5">
                    <span>Raised on:</span>
                    <strong className="text-slate-800">{dateTime(req.createdAt)}</strong>
                  </p>
                </div>
              </div>

              {/* Status Pill */}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider shrink-0 ${
                  isPending
                    ? "bg-amber-100 text-amber-900 border border-amber-300 ring-2 ring-amber-400/20"
                    : isApproved
                      ? "bg-emerald-100 text-emerald-900 border border-emerald-300"
                      : "bg-rose-100 text-rose-900 border border-rose-300"
                }`}
              >
                {isPending && <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />}
                {isPending ? "Waiting for Office" : isApproved ? "Received" : req.status === "cancelled" ? "Cancelled" : "Declined"}
              </span>
            </div>

            {/* Financial Details Row */}
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/90 p-3 border border-slate-200/80 shadow-2xs text-xs">
              <div>
                <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Requested Cash Amount</span>
                <span className="text-sm font-black text-slate-900">{fullMoney(req.amount)}</span>
              </div>
              {req.receiptReference ? (
                <div>
                  <span className="text-[10px] font-extrabold uppercase text-slate-400 block">Receipt</span>
                  <span className="text-xs font-black text-slate-900">{req.receiptReference}</span>
                </div>
              ) : null}
            </div>

            {/* Meaningful Status Explanatory Note */}
            <p className="text-xs leading-relaxed font-medium text-slate-700 bg-white/50 p-2.5 rounded-lg border border-slate-200/50">
              {isPending && (
                <>
                  You raised a cash payment request on <strong className="font-bold text-slate-900">{dateTime(req.createdAt)}</strong> for <strong className="font-bold text-slate-900">{fullMoney(req.amount)}</strong>. Once you have handed the cash to our office, an admin will confirm receipt here.
                  {onCancel && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onCancel(req._id)}
                      className="ml-2 font-bold text-rose-700 underline disabled:opacity-50"
                    >
                      Cancel request
                    </button>
                  )}
                </>
              )}
              {isApproved && (
                <>
                  Our office confirmed receipt of <strong className="font-bold text-slate-900">{fullMoney(req.amount)}</strong> on <strong className="font-bold text-slate-900">{dateTime(req.adminApprovedAt || req.contractorApprovedAt)}</strong>. It is now held for your project and will be paid to the contractor stage by stage.
                </>
              )}
              {isRejected && (
                <>
                  {req.status === "cancelled" ? "You cancelled this request." : `Our office could not confirm this cash payment.${req.rejectionReason ? ` Reason: ${req.rejectionReason}` : ""}`}
                </>
              )}
            </p>
          </div>
        );
      })}
    </div>
  );
}
