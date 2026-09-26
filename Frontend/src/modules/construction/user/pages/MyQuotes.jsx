import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileSignature, ChevronRight } from "lucide-react";
import constructionApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader, EmptyState } from "../components/ui";
import { fullMoney, shortDate } from "../../shared/format";

/**
 * The office's price and terms for a Residential/Commercial package or a
 * Budget Friendly booking, once the site visit report is in — the "quotation"
 * step of that flow. Pulled from `MySiteVisits` bookings that have a contract.
 */
export default function MyQuotes() {
  const navigate = useNavigate();
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("live");

  useEffect(() => {
    let cancelled = false;
    constructionApi
      .listMySiteVisits()
      .then((rows) => {
        if (!cancelled) setContracts((rows || []).filter((v) => v.contract));
      })
      .catch((e) => {
        if (!cancelled) setError(e?.response?.data?.message || "Could not load your quotations");
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // A contract still waiting on the customer, unless its offer has lapsed.
  const contractIsLive = (v) => v.contract.status === "sent" && !v.contract.expired;

  const filtered = useMemo(() => {
    if (filter === "live") return contracts.filter(contractIsLive);
    if (filter === "accepted") return contracts.filter((v) => v.contract.status === "accepted");
    return contracts;
  }, [contracts, filter]);

  const liveCount = contracts.filter(contractIsLive).length;
  const totalCount = contracts.length;

  return (
    <ConstructionPageShell>
      <ConstructionPageHeader
        title="My Quotations"
        subtitle={
          loading
            ? "Loading…"
            : liveCount
              ? `${liveCount} quotation${liveCount === 1 ? "" : "s"} awaiting your decision`
              : `${totalCount} total quotation${totalCount === 1 ? "" : "s"} received`
        }
        backTo="/construction"
      />

      <div className="space-y-4 px-4 py-6">
        <div className="flex gap-2 p-1 bg-slate-200/60 rounded-2xl w-fit">
          {[
            ["live", "Waiting on you"],
            ["accepted", "Accepted"],
            ["all", "All Quotations"],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-all ${
                filter === value
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && (
          <p className="rounded-2xl bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">{error}</p>
        )}

        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-32 animate-pulse rounded-xl bg-slate-200/80" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title={filter === "live" ? "No quotations pending" : "No quotations received"}
            detail={
              totalCount === 0
                ? "Book a package, a budget-friendly service, or a site visit to receive a quotation once the visit report is in."
                : "No quotations matched the selected filter."
            }
            action={
              totalCount === 0 ? (
                <button
                  type="button"
                  onClick={() => navigate("/construction")}
                  className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-slate-800 transition-colors"
                >
                  Browse services
                </button>
              ) : null
            }
          />
        ) : (
          <ul className="space-y-3">
            {filtered.map((v) => {
              const c = v.contract;
              const live = contractIsLive(v);
              const statusText = c.expired
                ? "Expired"
                : { sent: "Awaiting your answer", accepted: "Accepted", rejected: "Declined" }[c.status] || c.status;
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/construction/quotations/visit/${v.id}`)}
                    className={`group flex w-full items-center gap-3.5 rounded-xl border bg-white p-4 text-left shadow-2xs transition-all hover:border-amber-400/80 active:scale-[0.99] ${
                      live ? "border-amber-300" : "border-slate-200"
                    }`}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                      <FileSignature className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black text-slate-900 group-hover:text-amber-700 transition-colors">
                        {v.package?.name} · site visit contract
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500">
                        {c.number} · {v.site?.city}
                        {c.sentAt ? ` · Sent ${shortDate(c.sentAt)}` : ""}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] font-medium">
                        <span className={`font-bold ${live ? "text-amber-700" : c.status === "accepted" ? "text-emerald-700" : "text-slate-600"}`}>
                          {statusText}
                        </span>
                        {live && c.validUntil ? (
                          <span className="font-semibold text-amber-700">· Valid until {shortDate(c.validUntil)}</span>
                        ) : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-black tabular-nums text-slate-900">{fullMoney(c.price)}</span>
                      <ChevronRight className="ml-auto mt-0.5 h-4 w-4 text-slate-400 group-hover:text-amber-600" />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ConstructionPageShell>
  );
}
