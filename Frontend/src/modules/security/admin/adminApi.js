import axiosInstance from "@core/api/axios";

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

export const adminErrorMessage = (error, fallback = "Something went wrong") =>
  error?.response?.data?.message || error?.message || fallback;

/** QR Security admin API (admin / employee login; gated by `security::*` permissions). */
const securityAdminApi = {
  stats: async () => unwrap(await axiosInstance.get("/security/admin/stats")),
  tags: async (params) => unwrap(await axiosInstance.get("/security/admin/tags", { params })),
  setTagStatus: async (id, status) => unwrap(await axiosInstance.patch(`/security/admin/tags/${id}`, { status })),
  reviewTag: async (id, decision, note) => unwrap(await axiosInstance.patch(`/security/admin/tags/${id}/review`, { decision, note })),
  alerts: async (params) => unwrap(await axiosInstance.get("/security/admin/alerts", { params })),
  abuse: async () => unwrap(await axiosInstance.get("/security/admin/abuse")),
  reasons: async () => unwrap(await axiosInstance.get("/security/admin/reasons"))?.reasons || [],
  createReason: async (body) => unwrap(await axiosInstance.post("/security/admin/reasons", body)),
  updateReason: async (id, body) => unwrap(await axiosInstance.patch(`/security/admin/reasons/${id}`, body)),
  deleteReason: async (id) => unwrap(await axiosInstance.delete(`/security/admin/reasons/${id}`)),
  settings: async () => unwrap(await axiosInstance.get("/security/admin/settings")),
  saveSettings: async (body) => unwrap(await axiosInstance.patch("/security/admin/settings", body)),
};

export default securityAdminApi;
