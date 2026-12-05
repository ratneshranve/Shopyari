import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { securityApi, errorMessage } from "../services/api";
import { useSecurityEvents } from "../services/socket";

/**
 * Module-wide state: the overview (personal QR, counts, unread alerts) and live
 * alert toasts. Pages read it instead of each fetching the same summary.
 */
const SecurityContext = createContext(null);

const playAlertTone = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [0, 0.22].forEach((delay) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.2);
    });
  } catch {
    /* sound is a nicety */
  }
};

export function SecurityProvider({ children }) {
  const navigate = useNavigate();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [alertTick, setAlertTick] = useState(0);
  const [driverTick, setDriverTick] = useState(0);

  const refresh = useCallback(async () => {
    try {
      const data = await securityApi.overview();
      setOverview(data);
      setError("");
      return data;
    } catch (e) {
      setError(errorMessage(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useSecurityEvents({
    "security:alert": (payload) => {
      setAlertTick((n) => n + 1);
      refresh();
      if (!payload?.title) return;
      if (payload.severity === "critical") playAlertTone();
      const show = payload.severity === "critical" ? toast.error : toast;
      show(payload.title, {
        description: payload.message,
        duration: payload.severity === "critical" ? 15000 : 6000,
        action: { label: "View", onClick: () => navigate(payload.asDriver ? "/security/driver" : "/security/alerts") },
      });
    },
    "security:driver-update": (payload) => {
      setDriverTick((n) => n + 1);
      refresh();
      if (payload?.title) toast(payload.title, { description: payload.message });
    },
    "security:duty-changed": () => {
      setDriverTick((n) => n + 1);
      refresh();
    },
    "security:tag-review": (payload) => {
      refresh();
      if (payload?.title) {
        const show = payload.review === "rejected" ? toast.error : toast.success;
        show(payload.title, { description: payload.message });
      }
    },
    "security:driver-invite": (payload) => {
      setDriverTick((n) => n + 1);
      refresh();
      if (payload?.title) {
        toast(payload.title, { description: payload.message, action: { label: "Open", onClick: () => navigate("/security/driver") } });
      }
    },
  });

  const value = useMemo(
    () => ({
      overview,
      loading,
      error,
      refresh,
      unread: overview?.unreadAlerts || 0,
      alertTick,
      driverTick,
    }),
    [overview, loading, error, refresh, alertTick, driverTick],
  );

  return <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>;
}

export const useSecurity = () => {
  const ctx = useContext(SecurityContext);
  if (!ctx) throw new Error("useSecurity must be used inside SecurityProvider");
  return ctx;
};
