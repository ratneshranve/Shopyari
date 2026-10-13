import axiosInstance from '@core/api/axios';

const unwrap = (response) => response?.data?.data ?? response?.data ?? response;

/**
 * Customer-facing AMC API. Plans come from the AMC catalogue; booking, payment and
 * following the site visit run on the shared Construction booking engine, exposed here
 * under /amc so the AMC kill-switch governs them. The method names for the visit
 * and quotation calls match `constructionApi`, which lets the shared pages run on either.
 */
const amcApi = {
  /** Plans the office has published, each with the services it covers. */
  getPackages: async () => unwrap(await axiosInstance.get('/amc/packages'))?.packages || [],

  /** Book a plan. Resolves to `{ request, razorpay }` — `razorpay` is the visiting-fee checkout, or null for a free visit. */
  createPackageRequest: async (body) => unwrap(await axiosInstance.post('/amc/package-requests', body)),
  getPackageRequestPayment: async (id) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/payment`)),
  verifyPackageRequestPayment: async (id, body) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/verify-payment`, body))?.request,

  // ---------- Following a booking (same names as constructionApi) ----------
  listMySiteVisits: async () => unwrap(await axiosInstance.get('/amc/package-requests'))?.requests || [],
  getMySiteVisit: async (id) => unwrap(await axiosInstance.get(`/amc/package-requests/${id}`))?.request,
  regenerateVisitOtp: async (id) =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/visit-otp`))?.request,
  acceptSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/contract/accept`, { note }))?.request,
  declineSiteVisitContract: async (id, note = '') =>
    unwrap(await axiosInstance.post(`/amc/package-requests/${id}/contract/decline`, { note }))?.request,
};

export default amcApi;
