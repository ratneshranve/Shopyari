import { useEffect, useState } from 'react'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { playChime } from '@hotelapp/modules/hotel/components/useOwnerAlerts.js'
import { PUSH_CHANGED } from './events.js'

// Mounted once for the whole app. For a guest or host whose browser already allowed notifications it
// (1) tells the server about this device again after signing in, and
// (2) shows a push that arrives while the page is open as a system notification (the browser shows nothing then).
// Firebase is only loaded for people who turned notifications on.
// Inside the Flutter app there is no browser permission to read: push.js asks the app itself (and does nothing if it says no)
const allowed = () => typeof window !== 'undefined' && (
  Boolean(window.flutter_inappwebview) || !('PushManager' in window) || ('Notification' in window && Notification.permission === 'granted')
)

export default function PushBridge() {
  const role = useAuthStore((s) => s.role)
  const signedIn = useAuthStore((s) => Boolean(s.token))
  const loginKey = useAuthStore((s) => s.token || '') // a different account on the same browser must register this device again
  const area = signedIn && (role === 'user' || role === 'hotel' || role === 'admin') ? role : ''
  const [changes, setChanges] = useState(0)
  useEffect(() => {
    const bump = () => setChanges((n) => n + 1)
    window.addEventListener(PUSH_CHANGED, bump)
    return () => window.removeEventListener(PUSH_CHANGED, bump)
  }, [])

  useEffect(() => {
    if (!area || !allowed()) return
    // Inside the app notifications are simply on: the device is registered at sign-in without the person having to switch anything on.
    // In a browser it is only registered again when the person already allowed notifications.
    import('./push.js').then((p) => (p.inApp() ? p.enablePush(area) : p.refreshPush(area))).catch(() => {})
  }, [area, loginKey])

  useEffect(() => {
    if (!area || !allowed()) return undefined
    let alive = true
    let stop = () => {}
    import('./push.js').then(async (p) => {
      const off = await p.onForegroundMessage((message) => {
        const { title, body } = message.notification || {}
        const { link } = message.data || {}
        if (!title) return
        playChime() // the page is open, so the browser plays no sound of its own
        // The browser shows nothing itself while this page is open, so show the same system notification it would
        // have shown in the background (the service worker opens the link on click)
        navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js').then((registration) => (
          registration?.showNotification(title, { body, tag: message.data?.id || message.messageId || message.fcmMessageId || `${title}|${body}`, data: { link: link || '/hotel' } })
        )).catch(() => {})
      })
      if (alive) stop = off
      else off()
    }).catch(() => {})
    return () => { alive = false; stop() }
  }, [area, changes])

  return null
}
