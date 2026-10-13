import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Panel, TAG_TONE, Table, btnOutline, fmtDateTime } from "../adminUi";

/**
 * Trust & safety: stickers being used to harass owners. Owners marking alerts
 * as spam is the signal; scanner fingerprints are salted hashes, never IPs.
 */
export default function SecurityAdminAbuse() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await securityAdminApi.abuse());
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pause = async (t) => {
    setBusy(t.id);
    try {
      await securityAdminApi.setTagStatus(t.id, "paused");
      toast.success(`${t.displayCode} paused`);
      load();
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setBusy("");
    }
  };

  return (
    <AdminPage>
      <AdminHeader title="Abuse reports" subtitle="Tags owners keep marking as spam, and devices sending the most alerts this week" onRefresh={load} refreshing={loading} />

      <Panel title="Tags marked as spam" bodyClassName="p-0">
        <Table
          loading={loading && !data}
          rows={data?.spammedTags || []}
          empty={
            <span className="inline-flex items-center gap-2 text-emerald-700">
              <ShieldCheck className="h-4 w-4" /> No owner has reported spam.
            </span>
          }
          columns={[
            { key: "code", label: "Tag", render: (t) => <span className="font-mono font-semibold">{t.displayCode}</span> },
            { key: "asset", label: "Protects", render: (t) => `${t.asset?.label || "—"} (${t.asset?.assetNo || ""})` },
            { key: "owner", label: "Owner", render: (t) => `${t.owner?.name || "—"} · ${t.owner?.phone || ""}` },
            { key: "spam", label: "Spam / alerts", render: (t) => <span className="font-semibold text-rose-700">{t.spamCount} / {t.alertCount}</span> },
            { key: "status", label: "Status", render: (t) => <Badge tone={TAG_TONE[t.status]}>{t.status}</Badge> },
            {
              key: "a",
              label: "",
              className: "text-right",
              render: (t) =>
                t.status === "active" ? (
                  <button type="button" className={`${btnOutline} h-8 px-2.5 text-xs`} disabled={busy === t.id} onClick={() => pause(t)}>
                    Pause tag
                  </button>
                ) : null,
            },
          ]}
        />
      </Panel>

      <Panel title="Noisy scanners (last 7 days)" bodyClassName="p-0">
        <Table
          loading={loading && !data}
          rowKey={(r) => r.fingerprint}
          rows={data?.noisyScanners || []}
          empty="No device has sent an unusual number of alerts."
          columns={[
            { key: "fingerprint", label: "Device fingerprint", render: (r) => <span className="font-mono text-xs">{r.fingerprint}</span> },
            { key: "alerts", label: "Alerts sent" },
            { key: "spam", label: "Marked spam", render: (r) => (r.spam ? <span className="font-semibold text-rose-700">{r.spam}</span> : 0) },
            { key: "tags", label: "Different tags" },
            { key: "last", label: "Last alert", render: (r) => fmtDateTime(r.last) },
          ]}
        />
      </Panel>
      <p className="text-xs text-gray-500">
        Built-in protection already limits each device to a few alerts per hour and each tag to the hourly cap set in Settings.
      </p>
    </AdminPage>
  );
}
