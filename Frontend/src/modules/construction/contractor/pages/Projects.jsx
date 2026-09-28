import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import contractorApi from "../services/contractorApi";
import ContractorShell from "../components/ContractorShell";
import {
  fullMoney,
  shortDate,
  PROJECT_STATUS_LABEL,
  PROJECT_STATUS_TONE,
} from "../../shared/format";

/**
 * BRD W14 — the contractor's live projects.
 *
 * The number a contractor actually cares about is not the contract value, it is
 * "how much of my money is sitting there waiting for me to finish something", so
 * that is what each row leads with.
 */
export default function ContractorProjects() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [pendingConfirmations, setPendingConfirmations] = useState([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [projRes, visitRes] = await Promise.all([
        contractorApi.listProjects({ limit: 50, ...(status ? { status } : {}) }).catch((err) => {
          console.error("Failed to load contractor projects:", err);
          return { rows: [] };
        }),
        // A customer accepted a site-visit contract, waiting on us to confirm before it becomes a project.
        contractorApi.listPackageVisits().catch(() => []),
      ]);
      const rowsList = projRes?.rows || (Array.isArray(projRes) ? projRes : (projRes?.data || []));
      setRows(rowsList);
      setPendingConfirmations((visitRes || []).filter(
        (v) => v.contract?.status === "accepted"
          && (!v.contract.contractorConfirmation || v.contract.contractorConfirmation.status === "pending"),
      ));
      setError("");
    } catch (err) {
      setError(err?.response?.data?.message || "Could not load your projects");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [status]);

  const FILTERS = [
    ["", "All"],
    ["awaiting_funding", "Awaiting payment"],
    ["active", "In progress"],
    ["handover_pending", "Ready for handover"],
    ["completed", "Completed"],
  ];

  return (
    <ContractorShell
      title="Projects"
      subtitle={rows.length ? `${rows.length} total` : "Work you have won"}
      action={
        <button
          type="button"
          onClick={() => navigate("/contractor/earnings")}
          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-orange-600"
        >
          Earnings
        </button>
      }
    >
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value || "all"}
            type="button"
            onClick={() => setStatus(value)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              status === value
                ? "bg-gray-900 text-white"
                : "bg-white text-gray-600 ring-1 ring-gray-200 hover:ring-gray-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      {/* Customers who accepted a quotation — these become projects only once we confirm. */}
      {pendingConfirmations.length > 0 && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 space-y-3 shadow-xs">
          <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-950">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Waiting on your confirmation ({pendingConfirmations.length})
          </h3>
          <div className="space-y-2">
            {pendingConfirmations.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => navigate(`/contractor/package-requests/${v.id}`)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white p-3.5 text-left shadow-2xs hover:border-emerald-300"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-gray-900">{v.package?.name || "Contract"}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-gray-400">{v.contract?.number}</p>
                </div>
                <p className="shrink-0 text-sm font-bold tabular-nums text-emerald-700">{fullMoney(v.contract?.price)}</p>
              </button>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-8 text-center text-sm text-gray-500">
          No projects here yet. When a customer accepts your quotation, confirm it to turn it into a project.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((p) => {
            const held = Math.max(
              0,
              (Number(p.fundedAmount) || 0) - (Number(p.releasedAmount) || 0) - (Number(p.refundedAmount) || 0),
            );
            return (
              <li key={p._id}>
                <button
                  type="button"
                  onClick={() => navigate(`/contractor/projects/${p._id}`)}
                  className="w-full rounded-2xl border border-gray-200 bg-white p-4 text-left transition hover:border-gray-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900">
                        {p.title || p.projectNumber}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-gray-500">
                        {p.projectNumber}
                        {p.customerId?.name ? ` · ${p.customerId.name}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${
                        PROJECT_STATUS_TONE[p.status] || "bg-gray-100 text-gray-600 ring-gray-200"
                      }`}
                    >
                      {PROJECT_STATUS_LABEL[p.status] || p.status}
                    </span>
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-3">
                    <div>
                      <dt className="text-[11px] text-gray-500">Contract</dt>
                      <dd className="text-sm font-semibold text-gray-900">
                        {fullMoney(p.agreedValue)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-gray-500">Paid to you</dt>
                      <dd className="text-sm font-semibold text-emerald-700">
                        {fullMoney(p.releasedAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-gray-500">Held for you</dt>
                      <dd className="text-sm font-semibold text-blue-700">{fullMoney(held)}</dd>
                    </div>
                  </dl>

                  {p.status === "awaiting_funding" && (
                    <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-800">
                      Do not start work yet — the customer has not paid the money in.
                    </p>
                  )}
                  {p.targetCompletionDate && p.status === "active" && (
                    <p className="mt-2.5 text-xs text-gray-500">
                      Target completion {shortDate(p.targetCompletionDate)}
                    </p>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </ContractorShell>
  );
}
