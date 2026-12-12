import axios from 'axios'
import { useAuthStore, authAreaOf, SHOPYARI_KEYS } from '@hotelapp/core/auth/auth.store.js'
import { SHOPYARI_API_BASE } from '@hotelapp/services/api/config.js'

const api = axios.create({
  baseURL: `${SHOPYARI_API_BASE}/hotel`,
})

// Guests and admins use their Shopyari session, read fresh on every call (Shopyari may have refreshed it)
const currentToken = () => {
  const shop = SHOPYARI_KEYS[authAreaOf()]
  if (shop) { try { return localStorage.getItem(shop.access) } catch { return null } }
  return useAuthStore.getState().token
}

api.interceptors.request.use((config) => {
  const token = currentToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Identical GET requests made at the same moment (two components asking for the same data, or React
// StrictMode running an effect twice in development) share one network call.
//
// Public, slow-changing pages (villa lists, a villa's page, filters, destinations, offers) are also kept for a short while. Going
// from one page to another and back then shows the data at once instead of a skeleton and a new request every time. Anything that
// belongs to the signed-in guest, or must be exact (bookings, wallet, availability, prices, payments), is never kept.
const KEEP_MS = 60 * 1000
const KEEP_MAX = 60
const KEEPABLE = /^\/user\/(villas(\/filters|\/nearby|\/[a-f\d]{24})?|destinations|offers)$/
const kept = new Map() // key -> { at, response }
export const clearApiCache = () => kept.clear()

const defaultAdapter = axios.getAdapter(api.defaults.adapter)
const pendingGets = new Map()
api.defaults.adapter = (config) => {
  if (String(config.method || 'get').toLowerCase() !== 'get') return defaultAdapter(config)
  const key = [config.baseURL, config.url, JSON.stringify(config.params || {}), config.headers?.Authorization || ''].join('|')
  const keep = KEEPABLE.test(String(config.url || '').split('?')[0]) && !config.noCache
  if (keep) {
    const hit = kept.get(key)
    if (hit && Date.now() - hit.at < KEEP_MS) return Promise.resolve({ ...hit.response, config })
    if (hit) kept.delete(key)
  }
  if (!pendingGets.has(key)) {
    pendingGets.set(key, defaultAdapter(config).finally(() => pendingGets.delete(key)))
  }
  const request = pendingGets.get(key)
  if (keep) {
    request.then((response) => {
      if (kept.size >= KEEP_MAX) kept.delete(kept.keys().next().value)
      kept.set(key, { at: Date.now(), response })
    }).catch(() => {})
  }
  return request
}

// Calls that must never trigger a token refresh (their 401 means "wrong login", not "expired")
const AUTH_CALL = /\/auth\/(login|send-otp|verify-otp|register|refresh|logout)/

// One refresh at a time: requests that fail together wait for the same new token
let refreshing = null
export function refreshAccessToken() {
  refreshing ||= (async () => {
    const shop = SHOPYARI_KEYS[authAreaOf()]
    if (shop) {
      // Shopyari session: renewed through Shopyari, then shared with the rest of the app
      const res = await axios.post(`${SHOPYARI_API_BASE}/food/auth/refresh-token`, { refreshToken: localStorage.getItem(shop.refresh) })
      const token = res.data?.data?.accessToken || res.data?.accessToken
      if (!token) throw new Error('No token')
      localStorage.setItem(shop.access, token)
      useAuthStore.setState({ token })
      return token
    }
    const { refreshToken } = useAuthStore.getState()
    const res = await axios.post(`${api.defaults.baseURL}/hotel/auth/refresh`, { refreshToken })
    const { token, refreshToken: next } = res.data.data
    useAuthStore.setState({ token, refreshToken: next })
    return token
  })().finally(() => { refreshing = null })
  return refreshing
}

// An expired access token is renewed quietly; if that is not possible the user is logged out
// and route guards redirect to login.
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const { config, response } = error
    if (response?.status !== 401 || AUTH_CALL.test(config?.url || '')) return Promise.reject(error)

    const { role, refreshToken } = useAuthStore.getState()
    const bridged = Boolean(SHOPYARI_KEYS[authAreaOf()]) && Boolean(localStorage.getItem(SHOPYARI_KEYS[authAreaOf()].refresh))
    if ((bridged || (role === 'hotel' && refreshToken)) && !config._retried) {
      try {
        const token = await refreshAccessToken()
        // A copy, because merged duplicate GETs share this config and each one must get its own retry
        const headers = axios.AxiosHeaders.from(config.headers)
        headers.set('Authorization', `Bearer ${token}`)
        return api({ ...config, headers, _retried: true })
      } catch (refreshError) {
        // A network hiccup is not a reason to log out; only a refusal from the server is
        if (refreshError.response && refreshError.response.status !== 401) return Promise.reject(error)
      }
    }
    useAuthStore.getState().clearAuth()
    return Promise.reject(error)
  }
)

export const errorMessage = (error) =>
  error.response?.data?.message || (error.request ? 'Cannot reach the server' : error.message)

export default api
