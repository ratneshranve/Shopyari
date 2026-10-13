import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BellOff, CheckCheck, CheckCircle2, Ban, QrCode } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import BottomNav from "../components/BottomNav";
import { AlertRow } from "../components/AlertRow";
import { Button, Empty, ErrorState, ListSkeleton, Segmented, SecurityShell, T, TopBar, formatDateTime } from "../components/ui";

const FILTERS = [
  { value: "open", label: "Open" },
  { value: "", label: "All" },
  { value: "resolved", label: "Resolved" },
];

const CHANNEL_LABELS = { push: "App", whatsapp: "WhatsApp", sms: "SMS" };

export default function Alerts() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const focusId = params.get("focus");
  const { refresh: refreshOverview, alertTick } = useSecurity();
  const [filter, setFilter] = useState(focusId ? "" : "open");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(focusId);
  const [busyId, setBusyId] = useState("");
  const focusRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setError("");
      setData(await securityApi.listAlerts({ status: filter || undefined, limit: 50 }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load, alertTick]);

  // Opening an alert from a notification marks it seen and scrolls it into view.
  useEffect(() => {
    if (!focusId || !data) return;
    const a = data.alerts.find((x) => x.id === focusId);
    if (a?.status === "new") setStatus(a, "seen", { quiet: true });
    setTimeout(() => focusRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  }, [focusId, Boolean(data)]);

  const setStatus = async (alert, status, { quiet } = {}) => {
    setBusyId(alert.id);
    try {
      const updated = await securityApi.updateAlert(alert.id, status);
      setData((d) => ({
        ...d,
        unread: Math.max(0, (d.unread || 0) - (alert.status === "new" && status !== "new" ? 1 : 0)),
        alerts: d.alerts
          .map((x) => (x.id === alert.id ? { ...x, ...updated } : x))
          .filter((x) => filter !== "open" || ["new", "seen"].includes(x.status)),
      }));
      refreshOverview();
      if (!quiet) toast.success(status === "resolved" ? "Marked as resolved" : status === "spam" ? "Marked as spam — thanks, this helps stop abuse" : "Updated");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyId("");
    }
  };

  const markAll = async () => {
    try {
      const { updated } = await securityApi.markAllSeen();
      toast.success(updated ? `${updated} marked as read` : "All caught up");
      load();
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const open = (a) => {
    setExpanded((cur) => (cur === a.id ? null : a.id));
    if (a.status === "new") setStatus(a, "seen", { quiet: true });
  };

  return (
    <SecurityShell nav={<BottomNav />}>
      <TopBar
        title="Alerts"
        subtitle={data ? (data.unread ? `${data.unread} unread` : "All caught up") : " "}
        backTo="/security"
        right={
          data?.unread ? (
            <button type="button" onClick={markAll} className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-semibold" style={{ border: `1px solid ${T.line}` }}>
              <CheckCheck size={15} /> Read all
            </button>
          ) : null
        }
      />
      <div className="px-4 pt-3">
        <Segmented value={filter} onChange={setFilter} options={FILTERS} />
      </div>

      <div className="space-y-2.5 px-4 pt-3">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <ListSkeleton rows={4} />
        ) : data.alerts.length === 0 ? (
          <Empty
            icon={BellOff}
            title={filter === "open" ? "No open alerts" : "No alerts yet"}
            text="When someone scans one of your QRs and sends an alert, you'll get a notification and it will appear here."
            action={
              <Button variant="outline" size="sm" icon={QrCode} onClick={() => navigate("/security/tags")}>
                View my tags
              </Button>
            }
          />
        ) : (
          data.alerts.map((a) => {
            const isOpen = expanded === a.id;
            return (
              <div key={a.id} ref={a.id === focusId ? focusRef : undefined}>
                <AlertRow
                  alert={a}
                  focused={a.id === focusId}
                  onClick={() => open(a)}
                  actions={
                    isOpen ? (
                      <div className="w-full space-y-3">
                        <div className="rounded-xl px-3 py-2.5 text-[12px]" style={{ backgroundColor: "#F7F3EC", color: T.inkSoft }}>
                          <p>
                            <span className="font-semibold" style={{ color: T.ink }}>{a.alertNo}</span> · {formatDateTime(a.createdAt)}
                          </p>
                          <p className="mt-1">
                            Sent via:{" "}
                            {Object.entries(a.channels || {})
                              .filter(([, c]) => c?.status === "sent")
                              .map(([k]) => CHANNEL_LABELS[k])
                              .join(", ") || "in-app"}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {a.status !== "resolved" ? (
                            <Button size="sm" icon={CheckCircle2} loading={busyId === a.id} onClick={() => setStatus(a, "resolved")}>
                              Resolved
                            </Button>
                          ) : null}
                          <Button size="sm" variant="outline" onClick={() => navigate(`/security/tags/${a.assetId}`)}>
                            Open tag
                          </Button>
                          {a.status !== "spam" ? (
                            <Button size="sm" variant="ghost" icon={Ban} onClick={() => setStatus(a, "spam")}>
                              Spam
                            </Button>
                          ) : null}
                        </div>
                      </div>
                    ) : null
                  }
                />
              </div>
            );
          })
        )}
      </div>
    </SecurityShell>
  );
}
