import axiosInstance from "@core/api/axios";

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/** Server message for a failed call, in words a person can act on. */
export const errorMessage = (error, fallback = "Something went wrong. Please try again.") =>
  error?.response?.data?.message || error?.message || fallback;

/**
 * QR Security — owner and driver API. Every call needs the customer login;
 * the public scan pages use `publicApi` below instead.
 */
export const securityApi = {
  overview: async () => unwrap(await axiosInstance.get("/security/me")),

  listAssets: async (type) =>
    unwrap(await axiosInstance.get("/security/assets", { params: type ? { type } : {} }))?.assets || [],
  createAsset: async (body) => unwrap(await axiosInstance.post("/security/assets", body)),
  getAsset: async (id) => unwrap(await axiosInstance.get(`/security/assets/${id}`)),
  updateAsset: async (id, body) => unwrap(await axiosInstance.patch(`/security/assets/${id}`, body)),
  archiveAsset: async (id) => unwrap(await axiosInstance.delete(`/security/assets/${id}`)),
  setTagStatus: async (id, status) => unwrap(await axiosInstance.patch(`/security/assets/${id}/tag`, { status })),
  rotateTag: async (id) => unwrap(await axiosInstance.post(`/security/assets/${id}/tag/rotate`)),
  listScans: async (id) => unwrap(await axiosInstance.get(`/security/assets/${id}/scans`))?.scans || [],

  /** Downloads the sticker PDF and hands it to the browser as a file. */
  downloadSticker: async (id, layout, filename) => {
    const response = await axiosInstance.get(`/security/assets/${id}/sticker.pdf`, {
      params: { layout },
      responseType: "blob",
    });
    const url = URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || `qr-${layout}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  },

  listAlerts: async (params = {}) => unwrap(await axiosInstance.get("/security/alerts", { params })),
  updateAlert: async (id, status) => unwrap(await axiosInstance.patch(`/security/alerts/${id}`, { status })),
  markAllSeen: async () => unwrap(await axiosInstance.post("/security/alerts/seen-all")),

  /** { drivers: linked drivers, invites: unused codes } */
  listDrivers: async () => {
    const data = unwrap(await axiosInstance.get("/security/drivers"));
    return { drivers: data?.drivers || [], invites: data?.invites || [] };
  },
  /** Issues a one-time code (valid 24 h) for the owner to give to their driver. */
  createInvite: async (body) => unwrap(await axiosInstance.post("/security/drivers", body)),
  /** Who owns this personal QR code (name + last 4 phone digits), before sending a request. */
  lookupDriver: async (code) => unwrap(await axiosInstance.post("/security/drivers/lookup", { code })),
  /** Sends a driver request; the driver accepts it in their own app. */
  requestDriver: async (code, vehicleAssetIds = []) =>
    unwrap(await axiosInstance.post("/security/drivers/request", { code, vehicleAssetIds })),
  cancelInvite: async (id) => unwrap(await axiosInstance.delete(`/security/drivers/invites/${id}`)),
  updateDriver: async (linkId, body) => unwrap(await axiosInstance.patch(`/security/drivers/${linkId}`, body)),
  revokeDriver: async (linkId) => unwrap(await axiosInstance.delete(`/security/drivers/${linkId}`)),
  driverLive: async (linkId) => unwrap(await axiosInstance.get(`/security/drivers/${linkId}/live`)),
  driverSessions: async (linkId) => unwrap(await axiosInstance.get(`/security/drivers/${linkId}/sessions`))?.sessions || [],
  sessionRoute: async (sessionId) => unwrap(await axiosInstance.get(`/security/sessions/${sessionId}/route`)),

  // ---------- Driver side ----------
  myLinks: async () => unwrap(await axiosInstance.get("/security/driver/links")),
  previewInvite: async (code) => unwrap(await axiosInstance.post("/security/driver/invites/preview", { code })),
  redeemInvite: async (code, consentVersion) =>
    unwrap(await axiosInstance.post("/security/driver/invites/redeem", { code, consentVersion })),
  acceptLink: async (id, consentVersion) =>
    unwrap(await axiosInstance.post(`/security/driver/links/${id}/accept`, { consentVersion })),
  exitLink: async (id) => unwrap(await axiosInstance.post(`/security/driver/links/${id}/exit`)),
  getPass: async (id) => unwrap(await axiosInstance.get(`/security/driver/links/${id}/pass`)),
  startDuty: async (linkId, vehicleAssetId) =>
    unwrap(await axiosInstance.post("/security/driver/duty/start", { linkId, vehicleAssetId: vehicleAssetId || null })),
  stopDuty: async () => unwrap(await axiosInstance.post("/security/driver/duty/stop")),
  sendLocations: async (points) => unwrap(await axiosInstance.post("/security/driver/location/batch", { points })),

  uploadPhoto: async (file) => {
    const form = new FormData();
    form.append("file", file);
    form.append("folder", "security/assets");
    return unwrap(await axiosInstance.post("/uploads/image", form))?.url;
  },
};
