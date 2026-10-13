import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

const BASE = '/amc/admin';

/**
 * AMC admin API. The catalogue (services and plans) is AMC's own. Requests and
 * quotations run on the shared booking engine, and the methods for them keep the
 * names `constructionAdminApi` uses so the same request and quotation screens can
 * be driven by either — they are handed this object as their `api`.
 */
const amcAdminApi = {
  // ---------- Services ----------
  getServices: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/services`, { params }))?.services || [],
  createService: async (body) => unwrap(await axiosInstance.post(`${BASE}/services`, body))?.service,
  updateService: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/services/${id}`, body))?.service,
  deleteService: async (id) => unwrap(await axiosInstance.delete(`${BASE}/services/${id}`)),

  // ---------- Plans ----------
  getPackages: async (params = {}) => unwrap(await axiosInstance.get(`${BASE}/packages`, { params }))?.packages || [],
  createPackage: async (body) => unwrap(await axiosInstance.post(`${BASE}/packages`, body))?.package,
  updatePackage: async (id, body) => unwrap(await axiosInstance.patch(`${BASE}/packages/${id}`, body))?.package,
  deletePackage: async (id) => unwrap(await axiosInstance.delete(`${BASE}/packages/${id}`)),

  // ---------- Requests and quotations (same shapes as constructionAdminApi) ----------
  getPackageRequests: async (params = {}) => {
    const data = unwrap(await axiosInstance.get(`${BASE}/requests`, { params }));
    return {
      rows: data?.data || [],
      meta: data?.meta || { total: 0, page: 1, totalPages: 1 },
      counts: data?.counts || {},
    };
  },
  updatePackageRequestStatus: async (id, body) =>
    unwrap(await axiosInstance.patch(`${BASE}/requests/${id}/status`, body))?.request,
  redispatchPackageRequest: async (id) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/redispatch`)),
  sendPackageContract: async (id, body) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/contract`, body))?.request,
  getAssignableContractors: async (id) =>
    unwrap(await axiosInstance.get(`${BASE}/requests/${id}/contractors`))?.contractors || [],
  assignPackageRequest: async (id, contractorId) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/assign`, { contractorId }))?.request,
  refundPackageRequest: async (id, reason) =>
    unwrap(await axiosInstance.post(`${BASE}/requests/${id}/refund`, { reason }))?.request,
};

export default amcAdminApi;
