import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Trash2 } from "lucide-react";
import { PageHeader, SectionCard } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import constructionAdminApi from "../services/adminApi";
import { CN_ADMIN_PAGE_CLASS } from "../utils/adminTheme";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

const KEPT = [
  "Module settings and commission rules",
  "Catalogue: packages, budget services, materials, categories, services, banners",
  "Contractor accounts, documents, portfolio and scores",
  "Wallet transaction history",
];

/**
 * Developer tools. "Clear all data" wipes what people create by using the app — requests,
 * bookings, quotations, projects, payments, disputes — and nothing that configures the
 * platform. Meant for testing; it is switched off on a production server unless the server
 * is explicitly told to allow it.
 */
export default function DevSettings() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      setSummary(await constructionAdminApi.getDevDataSummary());
    } catch (error) {
      toast.error(errorMessage(error, "Could not load the data summary"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const total = (summary?.groups || []).reduce((s, g) => s + g.count, 0)
    + (summary?.notifications || 0) + (summary?.activityRecords || 0);

  const clear = async () => {
    setBusy(true);
    try {
      const res = await constructionAdminApi.clearAllData(typed);
      setResult(res);
      setOpen(false);
      setTyped("");
      toast.success("Construction data cleared");
      await load();
    } catch (error) {
      toast.error(errorMessage(error, "Could not clear the data"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={CN_ADMIN_PAGE_CLASS}>
      <PageHeader
        eyebrow="Configuration"
        title="Dev Settings"
        description="Tools for testing. Be careful — these cannot be undone."
      />

      <SectionCard
        title="Clear all data"
        subtitle="Removes everything people created by using the construction app, so you can start a test from scratch."
      >
        {loading || !summary ? (
          <div className="h-32 animate-pulse rounded-lg bg-gray-50" />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Will be deleted
              </p>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {summary.groups.map((g) => (
                  <li key={g.key} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                    <span className="text-gray-700">{g.label}</span>
                    <span className="font-semibold tabular-nums text-gray-900">{g.count}</span>
                  </li>
                ))}
                <li className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <span className="text-gray-700">Related notifications</span>
                  <span className="font-semibold tabular-nums text-gray-900">{summary.notifications}</span>
                </li>
                <li className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <span className="text-gray-700">Activity records (construction only)</span>
                  <span className="font-semibold tabular-nums text-gray-900">{summary.activityRecords}</span>
                </li>
                <li className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <span className="text-gray-700">Customer money still locked (returned to their wallet)</span>
                  <span className="font-semibold tabular-nums text-gray-900">{summary.activeHolds}</span>
                </li>
              </ul>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                Will NOT be touched
              </p>
              <ul className="space-y-1.5 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-sm text-emerald-900">
                {KEPT.map((k) => <li key={k}>✓ {k}</li>)}
              </ul>

              {!summary.allowed && (
                <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 px-3.5 py-3 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  This is a production server, so clearing data is switched off. Set
                  ALLOW_DEV_DATA_CLEAR=true on the server to allow it.
                </p>
              )}

              <Button
                className="mt-4"
                variant="danger"
                disabled={!summary.allowed || total === 0}
                onClick={() => { setResult(null); setOpen(true); }}
              >
                <Trash2 className="mr-1.5 h-4 w-4" /> Clear all data
              </Button>
              {total === 0 && summary.allowed && (
                <p className="mt-2 text-xs text-gray-500">There is nothing to clear.</p>
              )}
            </div>
          </div>
        )}

        {result && (
          <div className="mt-5 rounded-lg border border-gray-200 bg-gray-50 p-3.5 text-sm text-gray-700">
            <p className="font-semibold text-gray-900">Cleared.</p>
            <p className="mt-1 text-xs">
              {Object.entries(result.deleted || {}).map(([k, v]) => `${k}: ${v}`).join(" · ")}
              {result.holdsReleased ? ` · customer holds released: ${result.holdsReleased}` : ""}
            </p>
          </div>
        )}
      </SectionCard>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <h2 className="flex items-center gap-2 text-base font-semibold text-rose-700">
              <AlertTriangle className="h-5 w-5" /> Clear all construction data?
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              This permanently deletes every request, booking, quotation, project, stage, payment
              record, dispute and construction activity record. Settings, the catalogue and
              contractor accounts are kept.
            </p>
            <p className="mt-3 text-sm text-gray-700">
              Type <span className="font-mono font-semibold">{summary?.confirmation}</span> to confirm.
            </p>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 font-mono text-sm"
              placeholder={summary?.confirmation}
              autoFocus
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => { setOpen(false); setTyped(""); }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || typed.trim() !== summary?.confirmation}
                onClick={clear}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy ? "Clearing…" : "Delete everything"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
