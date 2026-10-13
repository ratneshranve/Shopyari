import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Panel, btnPrimary, inputCls } from "../adminUi";

const LIMITS = [
  { key: "maxAssetsPerUser", label: "Tags per user", hint: "Vehicles, family and items one person can protect", min: 1, max: 500 },
  { key: "maxDriversPerOwner", label: "Drivers per owner", hint: "Open invites and linked drivers", min: 0, max: 50 },
  { key: "maxAlertsPerTagPerHour", label: "Alerts per tag per hour", hint: "Stops one sticker being used to flood an owner", min: 1, max: 100 },
  { key: "maxSmsPerOwnerPerDay", label: "SMS per owner per day", hint: "Cost cap — urgent alerts only ever use SMS", min: 0, max: 200 },
];

export default function SecurityAdminSettings() {
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    securityAdminApi
      .settings()
      .then((s) => setForm({ limits: { ...s.limits }, channels: { ...s.channels }, publicPage: { ...s.publicPage } }))
      .catch((e) => toast.error(adminErrorMessage(e)));
  }, []);

  const set = (group, key, value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }));

  const save = async () => {
    setSaving(true);
    try {
      await securityAdminApi.saveSettings(form);
      toast.success("Settings saved");
    } catch (e) {
      toast.error(adminErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPage>
      <AdminHeader
        title="Settings"
        subtitle="Limits, alert channels and the text on the public scan page"
        actions={
          <button type="button" className={btnPrimary} disabled={!form || saving} onClick={save}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        }
      />
      {!form ? (
        <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Limits">
            <div className="space-y-4">
              {LIMITS.map((l) => (
                <label key={l.key} className="flex items-center justify-between gap-4 text-sm">
                  <span>
                    <span className="block font-medium text-gray-800">{l.label}</span>
                    <span className="block text-xs text-gray-500">{l.hint}</span>
                  </span>
                  <input
                    type="number"
                    min={l.min}
                    max={l.max}
                    className={`${inputCls} w-24 text-right`}
                    value={form.limits[l.key] ?? ""}
                    onChange={(e) => set("limits", l.key, Number(e.target.value))}
                  />
                </label>
              ))}
            </div>
            <p className="mt-4 text-xs text-gray-500">These limits are also where a paid plan would plug in later.</p>
          </Panel>

          <div className="space-y-4">
            <Panel title="Alert channels">
              <div className="space-y-3 text-sm">
                {[
                  { key: "whatsapp", label: "WhatsApp", hint: "Important and urgent alerts" },
                  { key: "sms", label: "SMS", hint: "Urgent alerts only" },
                ].map((c) => (
                  <label key={c.key} className="flex items-center justify-between gap-4">
                    <span>
                      <span className="block font-medium text-gray-800">{c.label}</span>
                      <span className="block text-xs text-gray-500">{c.hint}</span>
                    </span>
                    <input type="checkbox" className="h-5 w-5" checked={Boolean(form.channels[c.key])} onChange={(e) => set("channels", c.key, e.target.checked)} />
                  </label>
                ))}
                <p className="text-xs text-gray-500">App push is always on. Turning a channel off here overrides every owner's preference.</p>
              </div>
            </Panel>

            <Panel title="Public scan page">
              <div className="space-y-4 text-sm">
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-800">Brand name</span>
                  <input className={`${inputCls} w-full`} maxLength={60} value={form.publicPage.brandName || ""} onChange={(e) => set("publicPage", "brandName", e.target.value)} />
                </label>
                <label className="block">
                  <span className="mb-1 block font-medium text-gray-800">Trust message</span>
                  <textarea
                    rows={3}
                    maxLength={200}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-gray-500 focus:ring-2 focus:ring-gray-200"
                    value={form.publicPage.supportText || ""}
                    onChange={(e) => set("publicPage", "supportText", e.target.value)}
                  />
                  <span className="text-xs text-gray-500">Shown under the tag name on every scan.</span>
                </label>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
