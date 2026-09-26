import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Building2, ChevronRight, FileText } from "lucide-react";
import contractorApi from "../services/contractorApi";
import { fullMoney, shortDate } from "../../shared/format";
import ContractorShell from "../components/ContractorShell";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** How the office's quotation on a site visit is described to the contractor. */
const VISIT_QUOTE = {
  sent: { label: "Sent to customer", tone: "bg-blue-50 text-blue-700" },
  accepted: { label: "Accepted", tone: "bg-emerald-50 text-emerald-700" },
  rejected: { label: "Declined", tone: "bg-red-50 text-red-700" },
};

/**
 * Quotations on a paid site visit (package, budget-friendly) — written by the
 * office from the report the contractor sent, so they are read-only here and
 * open the visit they belong to.
 */
export default function Quotations() {
  const navigate = useNavigate();
  const [visitQuotes, setVisitQuotes] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const visits = await contractorApi.listPackageVisits();
      setVisitQuotes(visits.filter((v) => v.contract));
    } catch (error) {
      toast.error(errorMessage(error, "Could not load your quotations"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <ContractorShell title="Quotations" subtitle={`${visitQuotes.length} total`}>
      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-gray-100" />)}
        </div>
      ) : visitQuotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
            <FileText className="h-7 w-7" />
          </div>
          <h2 className="text-base font-semibold text-gray-900">No quotations yet</h2>
          <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-gray-500">
            Once you take on a site visit and send in your report, the office writes the price
            here for the customer to accept.
          </p>
          <button
            type="button"
            onClick={() => navigate("/contractor/package-requests")}
            className="mt-5 rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
          >
            Go to your visit requests
          </button>
        </div>
      ) : (
        <section>
          <p className="mb-2.5 text-xs leading-relaxed text-gray-500">
            <Building2 className="mr-1 inline h-3.5 w-3.5" />
            Written by the office from the report you sent. You cannot edit these; open the visit
            to see the full record.
          </p>
          <ul className="space-y-2.5">
            {visitQuotes.map((v) => {
              const state = VISIT_QUOTE[v.contract.status] || VISIT_QUOTE.sent;
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/contractor/package-requests/${v.id}`)}
                    className="flex w-full items-center gap-3 rounded-xl border border-gray-200 p-3.5 text-left hover:border-gray-300 hover:bg-gray-50/70"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{v.package?.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-gray-400">
                        {v.contract.number} · {v.reference}
                      </p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${state.tone}`}>
                          {state.label}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          {v.site?.city} · {shortDate(v.contract.respondedAt || v.contract.sentAt)}
                        </span>
                      </div>
                    </div>
                    <p className="shrink-0 text-sm font-bold tabular-nums text-gray-900">{fullMoney(v.contract.price)}</p>
                    <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </ContractorShell>
  );
}
