import api from '@hotelapp/services/api/axios.js'

const data = (res) => res.data.data

export const adminAPI = {
  login: (body) => api.post('/admin/auth/login', body).then(data),
  me: () => api.get('/admin/auth/me').then(data),
  logout: () => api.post('/admin/auth/logout').then(data),
  updateProfile: (body) => api.patch('/admin/auth/profile', body).then(data),
  changePassword: (body) => api.post('/admin/auth/change-password', body).then(data),

  // Commission received, pending and owed on cash bookings
  commission: (params) => api.get('/admin/commission', { params }).then(data),

  // Host wallet withdrawals
  notifications: (params) => api.get('/admin/notifications', { params }).then(data),
  notificationsUnread: () => api.get('/admin/notifications/unread-count').then(data),
  readNotification: (id) => api.post(`/admin/notifications/${id}/read`).then(data),
  readAllNotifications: () => api.post('/admin/notifications/read-all').then(data),
  deleteNotification: (id) => api.delete(`/admin/notifications/${id}`).then(data),
  badges: () => api.get('/admin/badges').then(data),
  badgeSeen: (path) => api.post('/admin/badges/seen', { path }).then(data),
  withdrawals: (params) => api.get('/admin/withdrawals', { params }).then(data),
  withdrawalBank: (id) => api.get('/admin/withdrawals/' + id + '/bank').then(data),
  payWithdrawal: (id, body) => api.post('/admin/withdrawals/' + id + '/paid', body).then(data),
  rejectWithdrawal: (id, body) => api.post('/admin/withdrawals/' + id + '/reject', body).then(data),

  getDashboardStats: (params) => api.get('/admin/dashboard/stats', { params }).then(data),
  getSettings: () => api.get('/admin/settings').then(data),
  saveSettings: (body) => api.put('/admin/settings', body).then(data),
  getAuthPages: () => api.get('/admin/auth-pages').then(data),
  saveAuthPages: (body) => api.put('/admin/auth-pages', body).then(data),
  getHotelDetails: (id) => api.get(`/admin/hotels/${id}/details`).then(data),
  saveHotelDetails: (id, body) => api.put(`/admin/hotels/${id}/details`, body).then(data),
  getHomePage: () => api.get('/admin/home-page').then(data),
  saveHomePage: (body) => api.put('/admin/home-page', body).then(data),

  // Reports: path is e.g. "transactions" or "tax/<hotelId>"
  report: (path, params) => api.get(`/admin/reports/${path}`, { params }).then(data),

  // Broadcast notifications
  listBroadcasts: (params) => api.get('/admin/broadcasts', { params }).then(data),
  createBroadcast: (body) => api.post('/admin/broadcasts', body).then(data),
  deleteBroadcast: (id) => api.delete(`/admin/broadcasts/${id}`).then(data),
  searchRecipients: (q) => api.get('/admin/broadcasts/recipients', { params: { q } }).then(data),

  // Pages & Social Media (terms, privacy, refund, cancellation, about, social)
  addOnOrders: (params) => api.get('/admin/addon-orders', { params }).then(data),
  getRefundPolicy: () => api.get('/admin/refund-policy').then(data),
  saveRefundPolicy: (body) => api.put('/admin/refund-policy', body).then(data),
  getPage: (key) => api.get(`/admin/pages/${key}`).then(data),
  savePage: (key, body) => api.put(`/admin/pages/${key}`, body).then(data),

  // Developer tools (super admin only)
  getEnvSettings: () => api.get('/admin/developer/env').then(data),
  saveEnvSettings: (body) => api.put('/admin/developer/env', body).then(data),
  getUploadSettings: () => api.get('/admin/developer/upload-settings').then(data),
  saveUploadSettings: (body) => api.put('/admin/developer/upload-settings', body).then(data),
  getOperationalDataCounts: () => api.get('/admin/developer/operational-data').then(data),
  clearOperationalData: (body) => api.post('/admin/developer/operational-data/clear', body).then(data),

  // Owners, villa approvals, bookings, audit
  listOwners: (params) => api.get('/admin/owners', { params }).then(data),
  getOwner: (id) => api.get(`/admin/owners/${id}`).then(data),
  reviewKyc: (id, body) => api.post(`/admin/owners/${id}/kyc`, body).then(data),
  setOwnerStatus: (id, body) => api.patch(`/admin/owners/${id}/status`, body).then(data),
  listingInfo: (id) => api.get(`/admin/hotels/${id}/listing`).then(data),
  reviewListing: (id, body) => api.post(`/admin/hotels/${id}/listing`, body).then(data),

  // "Add villa": find or create the owner, send their KYC (approving it is reviewKyc)
  lookupOwner: (phone) => api.get('/admin/owners/lookup', { params: { phone } }).then(data),
  createOwner: (body) => api.post('/admin/owners', body).then(data),
  ownerProfile: (id) => api.get(`/admin/owners/${id}/profile`).then(data),
  submitOwnerKyc: (id, body) => api.post(`/admin/owners/${id}/kyc-details`, body).then(data),
  reviewVerification: (id, body) => api.post(`/admin/verifications/${id}`, body).then(data),
  cancelBooking: (id, body) => api.post(`/admin/bookings/${id}/cancel`, body).then(data),
  bookingPayments: (id) => api.get(`/admin/bookings/${id}/payments`).then(data),
  auditLogs: (params) => api.get('/admin/audit-logs', { params }).then(data),
  resetSubAdminPassword: (id, newPassword) => api.post(`/admin/sub-admins/${id}/reset-password`, { newPassword }).then((res) => res.data),

  // Generic resource calls; `endpoint` is the URL segment, e.g. "hotels" or "room-types"
  list: (endpoint, params) => api.get(`/admin/${endpoint}`, { params }).then(data),
  create: (endpoint, body) => api.post(`/admin/${endpoint}`, body).then(data),
  update: (endpoint, id, body) => api.patch(`/admin/${endpoint}/${id}`, body).then(data),
  remove: (endpoint, id) => api.delete(`/admin/${endpoint}/${id}`).then(data),
  options: (endpoint) => api.get(`/admin/${endpoint}/options`).then(data),
}
