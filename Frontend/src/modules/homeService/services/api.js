import { setCreditsEnabled } from '../lib/creditUnit';
import axios from 'axios';
import smsproApi from '@core/api/axios';
import { apiCache } from '../utils/apiCache';
import { currentInnerPath, goTo } from '../lib/router';
import { hsLocal, hsSession } from '../lib/storage';

/**
 * Home Service API client.
 *
 * Base: SMSPRO's API + /home-service  (backend: src/modules/home-service, mounted at
 * /api/v1/home-service). Paths used by the screens stay exactly as in Doormeets
 * ('/public/categories', '/users/bookings', '/vendors/auth/…', '/admin/zones', …).
 *
 *  - Customer & admin requests go through SMSPRO's own axios instance, so they carry the SMSPRO
 *    login token and use SMSPRO's token refresh / session-expiry handling — one login.
 *  - Service-provider requests use the provider's own token (provider OTP login), refreshed via
 *    /vendors/auth/refresh-token, exactly like the original Doormeets vendor app.
 */
const SMSPRO_API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');
export const HS_API_BASE = `${SMSPRO_API_BASE}/home-service`;
const HS_PREFIX = '/home-service';

const PROVIDER_KEYS = { access: 'vendorAccessToken', refresh: 'vendorRefreshToken' };

const isProviderRequest = (url = '') => {
  const page = currentInnerPath();
  if (page.startsWith('/vendor') || page.startsWith('/worker')) return true;
  return String(url).includes('/vendors/auth');
};

// ─── Service-provider client ────────────────────────────────────────────────────
const providerApi = axios.create({
  baseURL: HS_API_BASE,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

providerApi.interceptors.request.use((config) => {
  const token = hsSession.getItem(PROVIDER_KEYS.access) || hsLocal.getItem(PROVIDER_KEYS.access);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  if (config.data instanceof FormData) delete config.headers['Content-Type'];
  return config;
});

let isRefreshing = false;
let failedQueue = [];
const processQueue = (error, token = null) => {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  failedQueue = [];
};

providerApi.interceptors.response.use(
  (response) => {
    // Wallet / dashboard responses carry the admin's Credits-vs-₹ display switch.
    const flag = response?.data?.data?.creditsEnabled ?? response?.data?.data?.stats?.creditsEnabled ?? response?.data?.creditsEnabled;
    if (typeof flag === 'boolean') setCreditsEnabled(flag);
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !String(originalRequest.url || '').includes('/vendors/auth/')) {
      if (originalRequest._retry) {
        handleLogout('vendor');
        return Promise.reject(error);
      }
      if (isRefreshing) {
        return new Promise((resolve, reject) => failedQueue.push({ resolve, reject })).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return providerApi(originalRequest);
        });
      }
      originalRequest._retry = true;
      isRefreshing = true;
      const refreshToken = hsSession.getItem(PROVIDER_KEYS.refresh) || hsLocal.getItem(PROVIDER_KEYS.refresh);
      if (!refreshToken) {
        isRefreshing = false;
        handleLogout('vendor');
        return Promise.reject(error);
      }
      try {
        const response = await axios.post(`${HS_API_BASE}/vendors/auth/refresh-token`, { refreshToken });
        const { accessToken, refreshToken: newRefreshToken } = response.data;
        const store = hsSession.getItem(PROVIDER_KEYS.access) ? hsSession : hsLocal;
        store.setItem(PROVIDER_KEYS.access, accessToken);
        if (newRefreshToken) store.setItem(PROVIDER_KEYS.refresh, newRefreshToken);
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        processQueue(null, accessToken);
        isRefreshing = false;
        return providerApi(originalRequest);
      } catch (refreshError) {
        const status = refreshError.response?.status;
        if ([400, 401, 403, 404].includes(status)) handleLogout('vendor');
        processQueue(refreshError, null);
        isRefreshing = false;
        return Promise.reject(refreshError);
      }
    }

    if (error.response?.status === 403 && error.response?.data?.code === 'ACCOUNT_PENDING') {
      const path = currentInnerPath();
      if (!['/vendor/pending-approval', '/vendor/verification', '/vendor/login', '/vendor/register'].some((p) => path.includes(p))) {
        goTo('/vendor/pending-approval');
      }
    }

    // Retry transient network errors once for GETs (same as the original Doormeets client).
    if ((error.code === 'ERR_NETWORK' || error.message === 'Network Error') && originalRequest && !originalRequest._retryNetwork) {
      if (!originalRequest.method || originalRequest.method.toLowerCase() === 'get') {
        originalRequest._retryNetwork = true;
        await new Promise((res) => setTimeout(res, 600));
        return providerApi(originalRequest);
      }
    }

    return Promise.reject(error);
  },
);

// ─── Customer / admin client (SMSPRO axios) ─────────────────────────────────────
const toSmsproConfig = (config = {}) => {
  const url = String(config.url || '');
  if (/^https?:\/\//i.test(url)) return config;
  return { ...config, url: `${HS_PREFIX}${url.startsWith('/') ? '' : '/'}${url}` };
};

const route = (config = {}) =>
  isProviderRequest(config.url) ? providerApi.request(config) : smsproApi.request(toSmsproConfig(config));

/** axios-instance-shaped facade used by every Home Service screen/service. */
function api(configOrUrl, maybeConfig) {
  if (typeof configOrUrl === 'string') return route({ ...(maybeConfig || {}), url: configOrUrl });
  return route(configOrUrl);
}
api.request = (config) => route(config);
api.get = (url, config = {}) => route({ ...config, method: 'get', url });
api.delete = (url, config = {}) => route({ ...config, method: 'delete', url });
api.head = (url, config = {}) => route({ ...config, method: 'head', url });
api.post = (url, data, config = {}) => route({ ...config, method: 'post', url, data });
api.put = (url, data, config = {}) => route({ ...config, method: 'put', url, data });
api.patch = (url, data, config = {}) => route({ ...config, method: 'patch', url, data });
api.defaults = { baseURL: HS_API_BASE, headers: providerApi.defaults.headers };

/** Sign out of the given Home Service role. Customer/admin sign-out belongs to SMSPRO. */
export const handleLogout = (role = null) => {
  const path = currentInnerPath();
  const resolved = role || (path.startsWith('/admin') ? 'admin' : path.startsWith('/vendor') ? 'vendor' : 'user');

  if (resolved === 'vendor' || resolved === 'worker') {
    ['vendorAccessToken', 'vendorRefreshToken', 'vendorData'].forEach((k) => {
      hsLocal.removeItem(k);
      hsSession.removeItem(k);
    });
    hsSession.removeItem('pendingVendorId');
    hsLocal.removeItem('role');
    if (path !== '/vendor/login' && path !== '/vendor/signup') goTo('/vendor/login');
    return;
  }
  if (resolved === 'admin') {
    if (path !== '/admin/login') goTo('/admin/login');
    return;
  }
  // Customer: SMSPRO's own axios already handles an expired session (refresh → login page).
};

export { apiCache };
export default api;
