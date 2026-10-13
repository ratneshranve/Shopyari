/**
 * Public (no login) QR Security calls, kept apart from the app's axios client so
 * the scan page bundle stays small.
 */
// Plain fetch keeps the scan page small: it must open fast on a weak 3G signal.

const API_BASE = String(import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1").replace(/\/+$/, "");

const publicFetch = async (path, options = {}) => {
  const response = await fetch(`${API_BASE}/security/public${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  let body = null;
  try {
    body = await response.json();
  } catch {
    /* empty or non-JSON body */
  }
  if (!response.ok) {
    const err = new Error(body?.message || "Could not reach the server. Check your connection and try again.");
    err.status = response.status;
    throw err;
  }
  return body?.data;
};

export const publicApi = {
  getTag: (code) => publicFetch(`/t/${encodeURIComponent(code)}`),
  sendAlert: (code, body) => publicFetch(`/t/${encodeURIComponent(code)}/alerts`, { method: "POST", body: JSON.stringify(body) }),
  verifyPass: (token) => publicFetch(`/d/${encodeURIComponent(token)}`),
};
