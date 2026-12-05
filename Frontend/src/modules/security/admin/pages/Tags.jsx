import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Pager, TAG_TONE, Table, btnOutline, fmtDateTime, inputCls } from "../adminUi";

const LIMIT = 25;
const TYPE_LABEL = { self: "Personal", vehicle: "Vehicle", person: "Family", item: "Item" };
const REVIEW_TONE = { pending: "amber", approved: "green", rejected: "red" };
const REVIEW_LABEL = { pending: "Pending review", approved: "Approved", rejected: "Rejected" };

export default function SecurityAdminTags() {
  const [query, setQuery] = useState(() => ({
    search: "",
    type: "",
    status: "",
    review: new URLSearchParams(window.location.search).get("review") || "",
    page: 1,
  }));
  const [draft, setDraft] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.tags({ ...query, limit: LIMIT }));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (tag, status) => {
    if (status === "revoked" && !window.confirm(`Revoke ${tag.displayCode}? The sticker stops working permanently. The owner can issue a new one.`)) return;
    setBusy(tag.id);
    try {
      await securityAdminApi.setTagStatus(tag.id, status);
      toast.success(`Tag ${status === "active" ? "re-activated" : status}`);
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const review = async (tag, decision) => {
    let note;
    if (decision === "reject") {
      note = window.prompt(`Reject ${tag.displayCode}? Reason shown to the owner (optional):`, "");
      if (note === null) return;
    }
    setBusy(tag.id);
    try {
      await securityAdminApi.reviewTag(tag.id, decision, note?.trim() || undefined);
      toast.success(decision === "approve" ? "QR approved — the owner has been notified" : "QR rejected — the owner has been notified");
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const columns = [
    {
      key: "code",
      label: "Tag",
      render: (t) => (
        <div>
          <p className="font-mono text-[13px] font-semibold tracking-wider">{t.displayCode}</p>
          <p className="text-xs text-gray-500">{t.asset?.assetNo}</p>
        </div>
      ),
    },
    {
      key: "asset",
      label: "Protects",
      render: (t) => (
        <div>
          <p className="font-medium">{t.asset?.label || "—"}</p>
          <p className="text-xs text-gray-500">
            {TYPE_LABEL[t.asset?.type] || "—"}
            {t.asset?.plateNo ? ` · ${t.asset.plateNo}` : ""}
          </p>
        </div>
      ),
    },
    {
      key: "owner",
      label: "Owner",
      render: (t) => (
        <div>
          <p>{t.owner?.name || "—"}</p>
          <p className="text-xs text-gray-500">{t.owner?.phone}</p>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (t) => (
        <div className="space-y-1">
          <Badge tone={TAG_TONE[t.status]}>{t.status}</Badge>
          {t.review && t.review !== "approved" ? <Badge tone={REVIEW_TONE[t.review]}>{REVIEW_LABEL[t.review]}</Badge> : null}
          {t.review === "rejected" && t.reviewNote ? <p className="text-[11px] text-gray-500">{t.reviewNote}</p> : null}
          {t.revokedReason ? <p className="text-[11px] text-gray-500">{t.revokedReason.replace("_", " ")}</p> : null}
        </div>
      ),
    },
    {
      key: "usage",
      label: "Usage",
      render: (t) => (
        <div className="text-xs text-gray-600">
          <p>
            {t.scanCount} scans · {t.alertCount} alerts
            {t.spamCount ? <span className="ml-1 font-semibold text-rose-700">· {t.spamCount} spam</span> : null}
          </p>
          <p className="text-gray-400">Last scan {fmtDateTime(t.lastScannedAt)}</p>
        </div>
      ),
    },
    {
      key: "actions",
      label: "",
      className: "text-right",
      render: (t) =>
        t.status === "revoked" ? null : (
          <div className="flex justify-end gap-1.5">
            {t.review !== "approved" ? (
              <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs text-emerald-700`} disabled={busy === t.id} onClick={() => review(t, "approve")}>
                Approve
              </button>
            ) : null}
            {t.review === "pending" ? (
              <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs text-rose-700`} disabled={busy === t.id} onClick={() => review(t, "reject")}>
                Reject
              </button>
            ) : null}
            {t.status === "active" ? (
              <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === t.id} onClick={() => setStatus(t, "paused")}>
                Pause
              </button>
            ) : (
              <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === t.id} onClick={() => setStatus(t, "active")}>
                Activate
              </button>
            )}
            <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs text-rose-700`} disabled={busy === t.id} onClick={() => setStatus(t, "revoked")}>
              Revoke
            </button>
          </div>
        ),
    },
  ];

  return (
    <AdminPage>
      <AdminHeader title="Tags & owners" subtitle="Find any tag by code, asset number, plate, name or owner phone" onRefresh={load} refreshing={loading} />

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery((q) => ({ ...q, search: draft.trim(), page: 1 }));
        }}
      >
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className={`${inputCls} w-full pl-9`} placeholder="7K2M-9XPA… · QRS-000123 · MH12AB1234 · 98765…" value={draft} onChange={(e) => setDraft(e.target.value)} />
        </div>
        <select className={inputCls} value={query.type} onChange={(e) => setQuery((q) => ({ ...q, type: e.target.value, page: 1 }))}>
          <option value="">All types</option>
          <option value="vehicle">Vehicles</option>
          <option value="person">Family</option>
          <option value="item">Items</option>
          <option value="self">Personal</option>
        </select>
        <select className={inputCls} value={query.status} onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="revoked">Revoked</option>
        </select>
        <select className={inputCls} value={query.review} onChange={(e) => setQuery((q) => ({ ...q, review: e.target.value, page: 1 }))}>
          <option value="">Any review</option>
          <option value="pending">Pending review</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        <button type="submit" className={btnOutline}>
          Search
        </button>
      </form>

      <Table columns={columns} rows={data?.tags || []} loading={loading && !data} empty="No tags match." />
      <Pager page={query.page} total={data?.total} limit={LIMIT} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
    </AdminPage>
  );
}
