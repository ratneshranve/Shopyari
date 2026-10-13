import { useEffect, useRef, useState } from "react";
import { getSecuritySocket } from "../services/socket";
import { securityApi } from "../services/api";

const SEND_EVERY_MS = 5000;
const SEND_EVERY_M = 20;
const BUFFER_KEY = "security_duty_buffer";
const MAX_BUFFER = 500;

const distanceM = (a, b) => {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const readBuffer = () => {
  try {
    return JSON.parse(localStorage.getItem(BUFFER_KEY) || "[]");
  } catch {
    return [];
  }
};
const writeBuffer = (points) => {
  try {
    localStorage.setItem(BUFFER_KEY, JSON.stringify(points.slice(-MAX_BUFFER)));
  } catch {
    /* storage full or blocked — live sending still works */
  }
};

/**
 * Streams the driver's location while on duty.
 *
 * - Sends at most every 5 s / 20 m over the socket, acknowledged by the server.
 * - Anything that fails (no signal, socket down) is buffered on the phone and
 *   flushed in one batch when the connection comes back, so the trip has no gaps.
 * - Holds a screen wake lock: a browser stops GPS when the screen locks.
 */
export function useDutyTracker(active) {
  const [state, setState] = useState({ status: "idle", lastSentAt: null, accuracy: null, error: "", buffered: 0 });
  const lastSent = useRef(null);
  const wakeLock = useRef(null);

  useEffect(() => {
    if (!active) {
      setState((s) => ({ ...s, status: "idle", error: "" }));
      return undefined;
    }
    if (!("geolocation" in navigator)) {
      setState((s) => ({ ...s, status: "error", error: "This phone or browser can't share location." }));
      return undefined;
    }

    let cancelled = false;
    const socket = getSecuritySocket();

    const flush = async () => {
      const pending = readBuffer();
      if (!pending.length) return;
      try {
        await securityApi.sendLocations(pending);
        writeBuffer([]);
        if (!cancelled) setState((s) => ({ ...s, buffered: 0, lastSentAt: new Date() }));
      } catch {
        /* still offline — try again later */
      }
    };

    const buffer = (point) => {
      const next = [...readBuffer(), point];
      writeBuffer(next);
      if (!cancelled) setState((s) => ({ ...s, buffered: next.length }));
    };

    const send = (point) => {
      if (!socket?.connected) {
        buffer(point);
        return;
      }
      socket.timeout(8000).emit("security:driver-location", point, (err, res) => {
        if (err || !res?.ok) buffer(point);
        else if (!cancelled) setState((s) => ({ ...s, status: res.onDuty === false ? "stopped" : "live", lastSentAt: new Date() }));
      });
    };

    const onPosition = (pos) => {
      const point = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: Math.round(pos.coords.accuracy),
        speed: pos.coords.speed,
        heading: pos.coords.heading,
        at: new Date(pos.timestamp || Date.now()).toISOString(),
      };
      if (!cancelled) setState((s) => ({ ...s, accuracy: point.accuracy, status: s.status === "idle" || s.status === "locating" ? "live" : s.status, error: "" }));
      const prev = lastSent.current;
      if (prev && Date.now() - prev.t < SEND_EVERY_MS && distanceM(prev, point) < SEND_EVERY_M) return;
      lastSent.current = { ...point, t: Date.now() };
      send(point);
    };

    const onError = (err) => {
      if (cancelled) return;
      const msg =
        err.code === 1
          ? "Location permission is off. Allow location for this site in your browser settings."
          : err.code === 3
            ? "Getting a GPS fix is taking long. Move near a window or outdoors."
            : "Couldn't get your location right now.";
      setState((s) => ({ ...s, status: "error", error: msg }));
    };

    setState((s) => ({ ...s, status: "locating", buffered: readBuffer().length }));
    const watchId = navigator.geolocation.watchPosition(onPosition, onError, { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 });

    const requestWake = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          wakeLock.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        /* not supported or denied */
      }
    };
    requestWake();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        requestWake();
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    socket?.on("connect", flush);
    window.addEventListener("online", flush);
    const flushTimer = setInterval(flush, 30_000);
    flush();

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener("visibilitychange", onVisible);
      socket?.off("connect", flush);
      window.removeEventListener("online", flush);
      clearInterval(flushTimer);
      wakeLock.current?.release?.().catch(() => {});
      wakeLock.current = null;
      lastSent.current = null;
    };
  }, [active]);

  return state;
}
