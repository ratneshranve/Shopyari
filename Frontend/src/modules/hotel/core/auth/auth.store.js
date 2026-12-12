import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

/**
 * Zomzo Hotel sign-ins, per area of the app:
 *   /hotel/...          guest   -> the Shopyari customer session (user_accessToken), managed by Shopyari's login
 *   /admin/hotel/...    admin   -> the Shopyari admin session (admin_accessToken)
 *   /hotel-partner/...  owner   -> the Hotel Partner's own OTP session, stored here
 * role: 'admin' | 'user' | 'hotel'. refreshToken is kept for hotel partners only (Shopyari refreshes the other two).
 */
export const authAreaOf = (pathname = window.location.pathname) =>
  pathname === '/admin/hotel' || pathname.startsWith('/admin/hotel/') ? 'admin'
    : pathname === '/hotel-partner' || pathname.startsWith('/hotel-partner/') ? 'hotel' : 'user'

/** Where Shopyari keeps each bridged session. */
export const SHOPYARI_KEYS = {
  user: { access: 'user_accessToken', refresh: 'user_refreshToken', user: 'user_user' },
  admin: { access: 'admin_accessToken', refresh: 'admin_refreshToken', user: 'admin_user' },
}

const keyFor = (area = authAreaOf()) => `zomzo-hotel-auth-${area}`
const read = (k) => { try { return localStorage.getItem(k) } catch { return null } }
const readJson = (k) => { try { return JSON.parse(read(k) || 'null') } catch { return null } }

const areaStorage = {
  getItem: () => {
    const area = authAreaOf()
    const shop = SHOPYARI_KEYS[area]
    if (shop) {
      const token = read(shop.access)
      return token ? JSON.stringify({ state: { token, refreshToken: null, user: readJson(shop.user), role: area }, version: 0 }) : null
    }
    return read(keyFor(area))
  },
  setItem: (_name, value) => {
    if (SHOPYARI_KEYS[authAreaOf()]) return // Shopyari owns that session
    try { localStorage.setItem(keyFor(), value) } catch { /* storage unavailable */ }
  },
  removeItem: () => {
    if (SHOPYARI_KEYS[authAreaOf()]) return
    try { localStorage.removeItem(keyFor()) } catch { /* storage unavailable */ }
  },
}

const EMPTY = { token: null, refreshToken: null, user: null, role: null }

export const useAuthStore = create(
  persist(
    (set) => ({
      ...EMPTY,
      setAuth: ({ token, refreshToken = null, user, role }) => set({ token, refreshToken, user, role }),
      setUser: (user) => set({ user }),
      clearAuth: () => set(EMPTY),
    }),
    { name: 'zomzo-hotel-auth', storage: createJSONStorage(() => areaStorage), skipHydration: false }
  )
)

// Moving between areas swaps in that area's own sign-in
let currentArea = authAreaOf()
export function syncAuthArea(pathname) {
  const next = authAreaOf(pathname)
  if (next === currentArea) return
  currentArea = next
  useAuthStore.setState(EMPTY)
  useAuthStore.persist.rehydrate()
}

// Shopyari signs in, out or refreshes the session in this tab or another one: follow it
if (typeof window !== 'undefined') {
  const follow = () => { if (SHOPYARI_KEYS[authAreaOf()]) useAuthStore.persist.rehydrate() }
  ;['userAuthChanged', 'adminAuthChanged', 'authRefreshed', 'storage'].forEach((e) => window.addEventListener(e, follow))
}
