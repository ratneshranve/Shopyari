import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Bell, Car, IdCard, MessageSquare, Package, QrCode, Users, UserRound } from "lucide-react";
import securityAdminApi, { adminErrorMessage } from "../adminApi";
import { AdminHeader, AdminPage, Badge, Panel, Stat } from "../adminUi";

// Single-series charts, validated: #A97E2C passes lightness, chroma and 3:1 contrast on white.
const BAR = "#A97E2C";

const dayLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function DailyBars({ title, data, dataKey, unit }) {
  const [table, setTable] = useState(false);
  const total = data.reduce((s, d) => s + d[dataKey], 0);
  return (
    <Panel
      title={`${title} · last 14 days`}
      action={
        <button type="button" onClick={() => setTable((t) => !t)} className="text-xs font-semibold text-gray-500 hover:text-gray-800">
          {table ? "Show chart" : "Show table"}
        </button>
      }
    >
      <p className="mb-3 text-2xl font-extrabold tabular-nums text-gray-900">
        {total} <span className="text-sm font-medium text-gray-500">{unit}</span>
      </p>
      {table ? (
        <div className="max-h-56 overflow-y-auto text-sm">
          <table className="w-full">
            <tbody className="divide-y divide-gray-100">
              {data.map((d) => (
                <tr key={d.day}>
                  <td className="py-1.5 text-gray-600">{dayLabel(d.day)}</td>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-gray-900">{d[dataKey]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 4, right: 4, left: -18, bottom: 0 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="#F1F1EF" />
              <XAxis dataKey="day" tickFormatter={dayLabel} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#6B7280" }} axisLine={false} tickLine={false} width={40} />
              <Tooltip
                cursor={{ fill: "rgba(169,126,44,0.08)" }}
                labelFormatter={dayLabel}
                formatter={(v) => [v, title]}
                contentStyle={{ borderRadius: 10, border: "1px solid #E5E7EB", fontSize: 12 }}
              />
              <Bar dataKey={dataKey} fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

export default function SecurityAdminDashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setError("");
      setStats(await securityAdminApi.stats());
    } catch (e) {
      setError(adminErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <AdminPage>
      <AdminHeader title="Overview" subtitle="Tags, scans, alerts and drivers across the platform" onRefresh={load} refreshing={loading} />
      {error ? <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p> : null}

      {!stats ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
      ) : (
        <>
          {!stats.providers.sms || !stats.providers.whatsapp ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {!stats.providers.whatsapp ? "WhatsApp" : ""}
                {!stats.providers.sms && !stats.providers.whatsapp ? " and " : ""}
                {!stats.providers.sms ? "SMS" : ""} not configured — alerts are going out as app push only. Add the provider keys
                (SECURITY_SMS_DLT_TEMPLATE_ID, WHATSAPP_CLOUD_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_SECURITY_ALERT_TEMPLATE) to the backend environment.
              </span>
            </div>
          ) : null}

          {stats.pendingReview ? (
            <button
              type="button"
              onClick={() => navigate("/admin/security/tags?review=pending")}
              className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 hover:bg-amber-100"
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span className="flex-1">
                <b>{stats.pendingReview}</b> QR{stats.pendingReview > 1 ? "s are" : " is"} waiting for approval. Owners can't use them until you approve.
              </span>
              <span className="font-semibold">Review →</span>
            </button>
          ) : null}

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Owners" value={stats.owners} hint="Users with at least one tag" icon={UserRound} />
            <Stat label="Active tags" value={stats.activeTags} icon={QrCode} tone="gold" />
            <Stat label="Open alerts" value={stats.openAlerts} hint="Not yet seen by owner" icon={Bell} tone={stats.openAlerts ? "red" : "default"} />
            <Stat label="Drivers on duty" value={`${stats.onDuty} / ${stats.drivers}`} hint="Live now / linked" icon={IdCard} tone="green" />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <DailyBars title="Scans" unit="scans" data={stats.daily} dataKey="scans" />
            <DailyBars title="Alerts" unit="alerts sent" data={stats.daily} dataKey="alerts" />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Panel title="What people protect">
              <ul className="space-y-3 text-sm">
                {[
                  { k: "Vehicles", v: stats.assets.vehicle, icon: Car },
                  { k: "Family members", v: stats.assets.person, icon: Users },
                  { k: "Items & pets", v: stats.assets.item, icon: Package },
                  { k: "Personal QRs", v: stats.assets.self, icon: UserRound },
                ].map((row) => (
                  <li key={row.k} className="flex items-center gap-3">
                    <row.icon className="h-4 w-4 text-gray-400" />
                    <span className="flex-1 text-gray-700">{row.k}</span>
                    <span className="font-semibold tabular-nums text-gray-900">{row.v}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Alerts by urgency (all time)">
              <ul className="space-y-3 text-sm">
                {[
                  { k: "critical", label: "Urgent", tone: "red", hint: "Push + WhatsApp + SMS" },
                  { k: "high", label: "Important", tone: "amber", hint: "Push + WhatsApp" },
                  { k: "low", label: "Info", tone: "gray", hint: "Push only" },
                ].map((row) => (
                  <li key={row.k} className="flex items-center gap-3">
                    <Badge tone={row.tone}>{row.label}</Badge>
                    <span className="flex-1 text-xs text-gray-500">{row.hint}</span>
                    <span className="font-semibold tabular-nums text-gray-900">{stats.alerts[row.k] || 0}</span>
                  </li>
                ))}
              </ul>
              {stats.channelFailures ? (
                <button type="button" onClick={() => navigate("/admin/security/alerts?failed=true")} className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-rose-700">
                  <AlertTriangle className="h-3.5 w-3.5" /> {stats.channelFailures} alerts had an SMS/WhatsApp delivery failure
                </button>
              ) : null}
            </Panel>
          </div>
        </>
      )}
    </AdminPage>
  );
}
