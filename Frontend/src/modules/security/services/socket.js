import { useEffect, useRef } from "react";
import { io } from "socket.io-client";

/**
 * One shared socket for the whole QR Security module, authenticated with the
 * customer login. The server auto-joins `user:<id>`, so owner alerts arrive
 * with no extra step; watching a driver needs an explicit, server-checked join.
 */

const backendOrigin = () => {
  const raw = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
  try {
    return new URL(raw).origin;
  } catch {
    return String(raw).replace(/\/api(?:\/v\d+)?\/?$/i, "");
  }
};

const customerToken = () => {
  try {
    return localStorage.getItem("user_accessToken") || localStorage.getItem("auth_customer") || localStorage.getItem("accessToken");
  } catch {
    return null;
  }
};

let socket = null;
let users = 0;

export const getSecuritySocket = () => {
  const token = customerToken();
  if (!token) return null;
  if (socket && socket.auth?.token !== token) {
    socket.disconnect();
    socket = null;
  }
  if (!socket) {
    socket = io(backendOrigin(), {
      path: "/socket.io/",
      transports: ["websocket", "polling"],
      reconnection: true,
      auth: { token },
    });
  }
  return socket;
};

/** Subscribe to security socket events for the life of a component. */
export function useSecurityEvents(handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const s = getSecuritySocket();
    if (!s) return undefined;
    users += 1;
    const names = Object.keys(ref.current || {});
    const bound = names.map((name) => {
      const fn = (...args) => ref.current?.[name]?.(...args);
      s.on(name, fn);
      return [name, fn];
    });
    return () => {
      bound.forEach(([name, fn]) => s.off(name, fn));
      users -= 1;
      // Keep the connection briefly so moving between pages does not reconnect.
      setTimeout(() => {
        if (users === 0 && socket) {
          socket.disconnect();
          socket = null;
        }
      }, 15_000);
    };
    // Handler identity changes every render; the ref keeps them current.
  }, [Object.keys(handlers || {}).join("|")]);
}

/** Owner: join a driver's live-location room (re-joins after reconnects). */
export function useWatchDriver(linkId, onPosition, onDuty) {
  const posRef = useRef(onPosition);
  const dutyRef = useRef(onDuty);
  posRef.current = onPosition;
  dutyRef.current = onDuty;

  useEffect(() => {
    const s = getSecuritySocket();
    if (!s || !linkId) return undefined;
    users += 1;
    const join = () => s.emit("security:watch", { linkId });
    const pos = (p) => p?.linkId === linkId && posRef.current?.(p);
    const duty = (p) => p?.linkId === linkId && dutyRef.current?.(p);
    s.on("connect", join);
    s.on("security:driver-position", pos);
    s.on("security:duty-changed", duty);
    if (s.connected) join();
    return () => {
      s.emit("security:unwatch", { linkId });
      s.off("connect", join);
      s.off("security:driver-position", pos);
      s.off("security:duty-changed", duty);
      users -= 1;
    };
  }, [linkId]);
}
