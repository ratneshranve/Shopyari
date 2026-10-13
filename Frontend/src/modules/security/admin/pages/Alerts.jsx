import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Pager, SEVERITY_LABEL, SEVERITY_TONE, Table, fmtDateTime, inputCls } from "../adminUi";

const LIMIT = 25;
const CHANNEL_TONE = { sent: "green", failed: "red", skipped: "gray", pending: "amber" };
const STATUS_TONE = { new: "red", seen: "amber", resolved: "green", spam: "gray" };

function Channel({ name, c }) {
  if (!c?.status) return null;
  return (
    <span className="inline-flex items-center gap-1" title={c.reason || ""}>
      <span className="text-[11px] text-gray-500">{name}</span>
      <Badge tone={CHANNEL_TONE[c.status]}>{c.status}</Badge>
    </span>
  );
}

export default function SecurityAdminAlerts() {
  const [params] = useSearchParams();
  const [query, setQuery] = useState({ severity: "", status: "", failed: params.get("failed") === "true" ? "true" : "", page: 1 });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.alerts({ ...query, limit: LIMIT }));
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    load();
  }, [load]);

  const columns = [
    {
      key: "alert",
      label: "Alert",
      render: (a) => (
        <div className="max-w-[280px]">
          <p className="font-medium">{a.reasonLabel}</p>
          <p className="text-xs text-gray-500">
            {a.alertNo} · {fmtDateTime(a.createdAt)}
          </p>
          {a.note ? <p className="mt-1 rounded bg-gray-50 px-2 py-1 text-xs text-gray-700">“{a.note}”</p> : null}
        </div>
      ),
    },
    { key: "severity", label: "Urgency", render: (a) => <Badge tone={SEVERITY_TONE[a.severity]}>{SEVERITY_LABEL[a.severity]}</Badge> },
    {
      key: "asset",
      label: "Tag",
      render: (a) => (
        <div>
          <p>{a.asset?.label}</p>
          <p className="text-xs text-gray-500">{a.asset?.assetNo}</p>
        </div>
      ),
    },
    {
      key: "owner",
      label: "Owner",
      render: (a) => (
        <div>
          <p>{a.owner?.name || "—"}</p>
          <p className="text-xs text-gray-500">{a.owner?.phone}</p>
        </div>
      ),
    },
    {
      key: "delivery",
      label: "Delivery",
      render: (a) => (
        <div className="flex flex-col gap-1">
          <Channel name="Push" c={a.channels?.push} />
          <Channel name="WhatsApp" c={a.channels?.whatsapp} />
          <Channel name="SMS" c={a.channels?.sms} />
        </div>
      ),
    },
    { key: "status", label: "Owner status", render: (a) => <Badge tone={STATUS_TONE[a.status]}>{a.status}</Badge> },
  ];

  return (
    <AdminPage>
      <AdminHeader title="All alerts" subtitle="Every alert strangers have sent, with delivery per channel. Hover a channel for the reason." onRefresh={load} refreshing={loading} />
      <div className="flex flex-wrap gap-2">
        <select className={inputCls} value={query.severity} onChange={(e) => setQuery((q) => ({ ...q, severity: e.target.value, page: 1 }))}>
          <option value="">Any urgency</option>
          <option value="critical">Urgent</option>
          <option value="high">Important</option>
          <option value="low">Info</option>
        </select>
        <select className={inputCls} value={query.status} onChange={(e) => setQuery((q) => ({ ...q, status: e.target.value, page: 1 }))}>
          <option value="">Any owner status</option>
          <option value="new">New</option>
          <option value="seen">Seen</option>
          <option value="resolved">Resolved</option>
          <option value="spam">Spam</option>
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-700">
          <input type="checkbox" checked={query.failed === "true"} onChange={(e) => setQuery((q) => ({ ...q, failed: e.target.checked ? "true" : "", page: 1 }))} />
          Delivery failures only
        </label>
      </div>
      <Table columns={columns} rows={data?.alerts || []} loading={loading && !data} empty="No alerts match." />
      <Pager page={query.page} total={data?.total} limit={LIMIT} onPage={(page) => setQuery((q) => ({ ...q, page }))} />
    </AdminPage>
  );
}
