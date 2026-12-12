import api from '@hotelapp/services/api/axios.js'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { useWishlist } from '@hotelapp/core/wishlist/wishlist.store.js'
import { useUnread } from '@hotelapp/core/notifications/unread.store.js'

// Logs the guest out here at once, then tells the server so this device's session ends there too.
export async function logoutUser() {
  const { role, refreshToken, token, clearAuth } = useAuthStore.getState()
  clearAuth()
  // this device must stop getting this person's notifications (Firebase is loaded only if it was ever turned on)
  const inApp = typeof window !== 'undefined' && Boolean(window.flutter_inappwebview)
  if ((role === 'user' || role === 'hotel') && (inApp || (typeof Notification !== 'undefined' && Notification.permission === 'granted'))) {
    import('@hotelapp/core/push/push.js').then((p) => p.disablePush(role, token, { keepDevice: true })).catch(() => {})
  }
  useWishlist.getState().clear()
  useUnread.getState().clear()
  if ((role === 'user' || role === 'hotel') && refreshToken) {
    await api.post(`/${role}/auth/logout`, { refreshToken }).catch(() => {})
  }
}
