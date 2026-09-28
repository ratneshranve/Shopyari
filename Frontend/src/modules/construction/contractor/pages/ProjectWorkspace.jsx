import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ChevronRight, FileText, HardHat, MessageSquare, ShieldAlert, Wallet,
} from "lucide-react";
import contractorApi from "../services/contractorApi";
import ContractorShell from "../components/ContractorShell";
import MoneyBar from "../../shared/MoneyBar";
import StageTimeline from "../../shared/StageTimeline";
import { PhotoPicker } from "../../shared/FilePicker";
import DocumentVault from "../../shared/DocumentVault";
import MessageThread from "../../shared/MessageThread";
import DisputePanel from "../../shared/DisputePanel";
import {
  fullMoney,
  dateTime,
  shortDate,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
} from "../../shared/format";

/**
 * BRD W14–W16 — where the contractor actually works a project.
 *
 * The submission form is the important part. BRD W16 makes photographs the thing
 * that unlocks payment, so the form refuses to submit without one and says so
 * up front rather than after a failed attempt — a contractor who has climbed
 * down off a site to file a claim should not be told at the last step that they
 * needed a photograph they can no longer take.
 *
 * Stages are submitted in order. Rather than letting a contractor fill in a form
 * that the server will reject, later stages simply do not offer the form and
 * explain which stage is blocking.
 */
export default function ProjectWorkspace() {
  const { id, section } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [activeStageId, setActiveStageId] = useState(null);
  const [unread, setUnread] = useState(0);
  const [missingDocs, setMissingDocs] = useState(0);
  const [openDisputes, setOpenDisputes] = useState(0);

  const goTo = (next) => navigate(next ? `/contractor/projects/${id}/${next}` : `/contractor/projects/${id}`);

  const load = useCallback(async () => {
    try {
      const result = await contractorApi.getProject(id);
      setData(result);
      setError("");
      // Land on whatever needs attention, not on stage 1 forever.
      const stages = result?.stages || [];
      const next = stages.find((s) => ["in_progress", "rejected", "submitted_for_approval"].includes(s.status))
        || stages.find((s) => s.status === "pending");
      setActiveStageId((current) => current || (next ? String(next._id) : null));
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load this project");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    contractorApi.unreadMessages(id).then(setUnread).catch(() => {});
  }, [id, section]);

  // Card badges: each loads and fails on its own, same as `unread` above — a
  // contractor should still see the menu even if one of these counts fails.
  useEffect(() => {
    contractorApi.listProjectDocuments(id)
      .then((r) => setMissingDocs((r?.missingTypes || []).length))
      .catch(() => {});
    contractorApi.listDisputes(id)
      .then((rows) => setOpenDisputes((rows || []).filter((d) => ["open", "under_review"].includes(d.status)).length))
      .catch(() => {});
  }, [id, section]);

  const project = data?.project;
  const stages = useMemo(() => data?.stages || [], [data]);
  const activeStage = useMemo(
    () => stages.find((s) => String(s._id) === String(activeStageId)) || null,
    [stages, activeStageId],
  );

  // Which stage is the contractor allowed to work on? The first that is not done.
  const currentSequence = useMemo(() => {
    const open = stages.find((s) => !["approved", "payment_released", "skipped"].includes(s.status));
    return open?.sequence ?? null;
  }, [stages]);

  if (loading) {
    return (
      <ContractorShell title="Project" onBack={() => navigate("/contractor/projects")}>
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
          <div className="h-40 animate-pulse rounded-2xl bg-gray-100" />
        </div>
      </ContractorShell>
    );
  }

  if (!project) {
    return (
      <ContractorShell title="Project" onBack={() => navigate("/contractor/projects")}>
        <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error || "Project not found"}
        </p>
      </ContractorShell>
    );
  }

  return (
    <ContractorShell
      title={project.title || project.projectNumber}
      subtitle={[
        project.projectNumber,
        project.customerId?.name,
        project.customerId?.phone,
      ].filter(Boolean).join(" · ")}
      onBack={() => (section ? goTo(null) : navigate("/contractor/projects"))}
      action={
        <span
          className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${
            PROJECT_STATUS_TONE[project.status] || "bg-gray-100 text-gray-600 ring-gray-200"
          }`}
        >
          {PROJECT_STATUS_LABEL[project.status] || project.status}
        </span>
      }
    >
      {!section && (
        <ProjectMenu
          project={project}
          stages={stages}
          unread={unread}
          missingDocs={missingDocs}
          openDisputes={openDisputes}
          onOpen={goTo}
        />
      )}

      {section === "documents" && (
        <DocumentVault projectId={id} api={contractorApi} side="contractor" />
      )}

      {section === "messages" && (
        <MessageThread
          projectId={id}
          api={contractorApi}
          side="contractor"
          peerName={project.customerId?.name || "the customer"}
        />
      )}

      {section === "disputes" && (
        <DisputePanel
          projectId={id}
          api={contractorApi}
          stages={stages}
          side="contractor"
        />
      )}

      {section === "work" && (
      <>
      {flash && (
        <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{flash}</p>
      )}
      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {project.status === "awaiting_funding" && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-800">
          <span className="font-medium">Do not start work yet.</span> The customer has not paid
          the money in, so nothing is held against this project and no stage can be claimed.
        </p>
      )}

      {project.status === "on_hold" && (
        <p className="rounded-xl bg-orange-50 px-4 py-3 text-sm leading-relaxed text-orange-800">
          <span className="font-medium">This project is on hold.</span>{" "}
          {project.holdReason || "Our team has paused it."} You cannot claim stages until it resumes.
        </p>
      )}

      <MoneyBar
        money={{
          agreedValue: project.agreedValue,
          fundedAmount: project.fundedAmount,
          releasedAmount: project.contractorPaidAmount ?? project.releasedAmount,
          refundedAmount: project.refundedAmount,
          retentionHeld: project.retentionHeld,
          retentionDueAt: project.retentionDueAt,
        }}
        side="contractor"
      />

      <section>
        <h2 className="mb-3 text-sm font-semibold text-gray-900">Stages</h2>
        <StageTimeline
          stages={stages}
          side="contractor"
          activeId={activeStageId}
          onSelect={(s) =>
            setActiveStageId((c) => (String(s._id) === String(c) ? null : String(s._id)))
          }
        />
      </section>

      {activeStage && (
        <StageWorkPanel
          key={activeStage._id}
          stage={activeStage}
          project={project}
          isCurrent={activeStage.sequence === currentSequence}
          blockedBy={
            activeStage.sequence !== currentSequence
              ? stages.find((s) => s.sequence === currentSequence)
              : null
          }
          onDone={async (message) => {
            setFlash(message);
            await load();
          }}
          onError={setError}
        />
      )}
      </>
      )}
    </ContractorShell>
  );
}

/**
 * The project's landing screen (BRD W14-W16, C19, C20, Q15) — a menu of the sections
 * a contractor can go into, each its own URL rather than an in-page tab, so it can be
 * bookmarked, shared, or reached with the browser's back button.
 *
 * Payment has its own card even though it opens the same "Work" screen the money
 * lives on today — a contractor looking for what's held against this project
 * shouldn't have to guess that it is filed under "Work".
 *
 * Each card's red badge is a COUNT OF WHAT IS PENDING there, not just unread
 * messages — money approved and waiting to be paid out, a stage sent back for
 * fixes, a required document never uploaded, a dispute still open.
 */
function ProjectMenu({ project, stages, unread, missingDocs, openDisputes, onOpen }) {
  const held = Math.round((
    (Number(project.fundedAmount) || 0)
    - (Number(project.contractorPaidAmount ?? project.releasedAmount) || 0)
    - (Number(project.refundedAmount) || 0)
  ) * 100) / 100;
  const doneCount = stages.filter((s) => ["approved", "payment_released"].includes(s.status)).length;
  const awaitingPayout = stages.filter((s) => s.status === "approved").length;
  const rejectedCount = stages.filter((s) => s.status === "rejected").length;

  const CARDS = [
    {
      key: "payment",
      to: "work",
      label: "Payment",
      icon: Wallet,
      tone: "bg-amber-100 text-amber-600",
      caption: awaitingPayout > 0
        ? `${awaitingPayout} stage${awaitingPayout === 1 ? "" : "s"} awaiting payout`
        : `${fullMoney(held)} held for you`,
      pending: awaitingPayout,
    },
    {
      key: "work",
      to: "work",
      label: "Work",
      icon: HardHat,
      tone: "bg-orange-100 text-orange-600",
      caption: rejectedCount > 0
        ? `${rejectedCount} sent back for fixes`
        : stages.length ? `${doneCount} of ${stages.length} stages done` : "Stages and submissions",
      pending: rejectedCount,
    },
    {
      key: "documents",
      to: "documents",
      label: "Documents",
      icon: FileText,
      tone: "bg-blue-100 text-blue-600",
      caption: missingDocs > 0 ? `${missingDocs} document${missingDocs === 1 ? "" : "s"} missing` : "Contracts and site files",
      pending: missingDocs,
    },
    {
      key: "messages",
      to: "messages",
      label: "Messages",
      icon: MessageSquare,
      tone: "bg-teal-100 text-teal-600",
      caption: unread > 0 ? `${unread} unread` : "Talk with the customer",
      pending: unread,
    },
    {
      key: "disputes",
      to: "disputes",
      label: "Disputes",
      icon: ShieldAlert,
      tone: "bg-rose-100 text-rose-600",
      caption: openDisputes > 0 ? `${openDisputes} open` : "Raise or track a dispute",
      pending: openDisputes,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {CARDS.map(({ key, to, label, icon: Icon, tone, caption, pending }) => (
        <button
          key={key}
          type="button"
          onClick={() => onOpen(to)}
          className="group relative flex flex-col items-start gap-2.5 rounded-2xl border border-gray-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md active:scale-[0.98]"
        >
          <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0">
            <span className="text-sm font-bold text-gray-900">{label}</span>
            <span className="mt-0.5 block truncate text-xs text-gray-500">{caption}</span>
          </span>
          {pending > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white shadow-sm ring-2 ring-white">
              {pending > 99 ? "99+" : pending}
            </span>
          )}
          <ChevronRight className="absolute bottom-3 right-3 h-4 w-4 text-gray-300 transition group-hover:text-orange-500" />
        </button>
      ))}
    </div>
  );
}


function StageWorkPanel({ stage, project, isCurrent, blockedBy, onDone, onError }) {
  const [notes, setNotes] = useState(stage.notes || "");
  const [photos, setPhotos] = useState([]);
  const [progress, setProgress] = useState(Number(stage.progressPercent) || 0);
  const [busy, setBusy] = useState("");

  const workable = project.status === "active" && isCurrent;
  const canSubmit = workable && ["pending", "in_progress", "rejected"].includes(stage.status);

  const retentionPct = Number(project.retentionPercent) || 0;
  const retained = stage.isRetention
    ? 0
    : Math.round(((Number(stage.amount) || 0) * retentionPct) / 100 * 100) / 100;
  const payable = Math.round(((Number(stage.amount) || 0) - retained) * 100) / 100;

  const saveProgress = async () => {
    setBusy("progress");
    try {
      await contractorApi.updateStageProgress(stage._id, { progressPercent: progress, notes });
      await onDone("Progress saved. The customer can see it.");
    } catch (err) {
      onError(err?.response?.data?.message || "Could not save progress");
    } finally {
      setBusy("");
    }
  };

  const submit = async () => {
    setBusy("submit");
    try {
      await contractorApi.submitStage(stage._id, {
        progressPercent: 100,
        notes: notes.trim(),
        photos,
      });
      await onDone("Sent to the customer for approval.");
      setPhotos([]);
    } catch (err) {
      onError(err?.response?.data?.message || "Could not submit this stage");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-gray-900">{stage.name}</h2>
        <p className="text-sm text-gray-500">
          <span className="font-semibold text-gray-900">{fullMoney(payable)}</span> to you
          {retained > 0 && ` · ${fullMoney(retained)} retention`}
        </p>
      </div>

      {stage.description && (
        <p className="mt-1 text-sm leading-relaxed text-gray-600">{stage.description}</p>
      )}
      {stage.targetDate && (
        <p className="mt-1 text-xs text-gray-500">Target date {shortDate(stage.targetDate)}</p>
      )}

      {stage.status === "rejected" && stage.rejectionReason && (
        <div className="mt-4 rounded-xl bg-rose-50 px-3.5 py-3">
          <p className="text-xs font-medium text-rose-900">The customer sent this back</p>
          <p className="mt-1 text-sm leading-relaxed text-rose-800">{stage.rejectionReason}</p>
        </div>
      )}

      {stage.status === "submitted_for_approval" && (
        <p className="mt-4 rounded-xl bg-amber-50 px-3.5 py-3 text-sm leading-relaxed text-amber-800">
          Submitted {dateTime(stage.submittedAt)}. Waiting for the customer to approve — once
          they do, our team pays you directly.
        </p>
      )}

      {stage.status === "approved" && (
        <p className="mt-4 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm leading-relaxed text-emerald-800">
          The customer approved this stage. Our team will pay you
          {Number(stage.amount) > 0
            ? ` ${fullMoney((Number(stage.amount) || 0) - (Number(stage.retainedAmount) || 0))}`
            : ""}{" "}
          shortly.
        </p>
      )}

      {stage.status === "payment_released" && (
        <p className="mt-4 rounded-xl bg-emerald-50 px-3.5 py-3 text-sm leading-relaxed text-emerald-800">
          {fullMoney(stage.payoutAmount || stage.releasedAmount)} was paid to you by our team
          {stage.payoutMethod ? ` via ${stage.payoutMethod}` : ""}
          {stage.releasedAt ? ` on ${shortDate(stage.releasedAt)}` : ""}
          {stage.payoutReference ? ` (ref ${stage.payoutReference})` : ""}.
          {Number(stage.commissionAmount) > 0 &&
            ` Platform commission of ${fullMoney(stage.commissionAmount)} was deducted.`}
          {Number(stage.retainedAmount) > 0 &&
            ` ${fullMoney(stage.retainedAmount)} is held as retention until the defect liability period ends.`}
        </p>
      )}

      {!isCurrent && blockedBy && !["approved", "payment_released"].includes(stage.status) && (
        <p className="mt-4 rounded-xl bg-gray-50 px-3.5 py-3 text-sm leading-relaxed text-gray-600">
          Stages are approved in order. Finish{" "}
          <span className="font-medium">{blockedBy.name}</span> first.
        </p>
      )}

      {canSubmit && (
        <div className="mt-5 space-y-4 border-t border-gray-100 pt-5">
          <div>
            <label htmlFor="progress" className="block text-xs font-medium text-gray-700">
              How far along is this stage? {progress}%
            </label>
            <input
              id="progress"
              type="range"
              min={0}
              max={100}
              step={5}
              value={progress}
              onChange={(e) => setProgress(Number(e.target.value))}
              className="mt-2 w-full accent-gray-900"
            />
          </div>

          <div>
            <label htmlFor="notes" className="block text-xs font-medium text-gray-700">
              What was done
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe the work completed in this stage."
              className="mt-1.5 w-full rounded-xl border border-gray-300 px-3.5 py-3 text-sm outline-none focus:border-gray-500"
            />
          </div>

          <div>
            <p className="text-xs font-medium text-gray-700">
              Photographs of the completed work
              <span className="ml-1 font-normal text-gray-500">— required</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-gray-500">
              This is the evidence the customer approves against. Clear photographs get
              approved faster and disputed less.
            </p>
            <div className="mt-2">
              <PhotoPicker
                values={photos}
                onChange={setPhotos}
                max={10}
                folder="construction/stages"
                label="Add site photographs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveProgress}
              disabled={Boolean(busy)}
              className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-medium text-gray-700 disabled:opacity-50"
            >
              {busy === "progress" ? "Saving…" : "Save progress"}
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={photos.length === 0 || Boolean(busy)}
              className="flex-1 rounded-xl bg-gray-900 px-4 py-3 text-sm font-medium text-white disabled:opacity-50"
            >
              {busy === "submit" ? "Submitting…" : "Submit for approval"}
            </button>
          </div>
          {photos.length === 0 && (
            <p className="text-center text-xs text-gray-500">
              Add at least one photograph to submit this stage.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
