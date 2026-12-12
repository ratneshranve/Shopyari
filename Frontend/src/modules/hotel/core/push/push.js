import { getApp, getApps, initializeApp } from 'firebase/app'
import { deleteToken, getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging'
import api from '@hotelapp/services/api/axios.js'

// Push notifications through Firebase Cloud Messaging. Load this file only when it is needed (import()), so Firebase
// is not part of every page. "area" is 'user' (guest) or 'hotel' (host), the same words the API paths use.

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}
const VAPID_KEY = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim()

export const pushConfigured = () => Boolean(config.apiKey && config.projectId && config.messagingSenderId && config.appId && VAPID_KEY)

// Inside the Flutter app (flutter_inappwebview) the WebView cannot do Web Push, so the app does it natively and the page
// asks it through these handlers:
//   getFcmToken            -> the phone's FCM token (string) or null
//   requestPushPermission  -> asks the user if needed, returns 'granted' | 'denied' | 'default'
//   getPushPermission      -> same answer, but never shows a prompt (optional: if missing, a token means 'granted')
//   deleteFcmToken         -> optional, forgets the token on the phone
const bridge = () => (typeof window !== 'undefined' ? window.flutter_inappwebview : undefined)
export const inApp = () => Boolean(bridge()?.callHandler)
const callApp = (name, ...args) => bridge().callHandler(name, ...args)

// The app injects its bridge a moment after the page starts, so wait briefly where a normal browser feature is missing
async function waitForApp() {
  if (inApp() || typeof window === 'undefined' || 'PushManager' in window) return inApp()
  await new Promise((resolve) => {
    const done = () => { window.removeEventListener('flutterInAppWebViewPlatformReady', done); resolve() }
    window.addEventListener('flutterInAppWebViewPlatformReady', done)
    setTimeout(done, 1500)
  })
  return inApp()
}

const appToken = async () => {
  const token = await callApp('getFcmToken').catch(() => null)
  return typeof token === 'string' ? token.trim() : ''
}

/** 'granted' | 'denied' | 'default' | 'unsupported' for this device (the app's answer inside the app). */
export async function currentPermission() {
  if (await waitForApp()) {
    const answer = await callApp('getPushPermission').catch(() => null)
    if (['granted', 'denied', 'default'].includes(answer)) return answer
    return (await appToken()) ? 'granted' : 'default'
  }
  return 'Notification' in window ? Notification.permission : 'unsupported'
}

/** True while this browser holds a Firebase subscription. The token itself lives only in Firebase and on the server. */
export async function hasDevice() {
  if (await waitForApp()) return Boolean(await appToken())
  if (!('serviceWorker' in navigator)) return false
  const registration = await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js').catch(() => null)
  return Boolean(registration && (await registration.pushManager.getSubscription().catch(() => null)))
}

/** 'ok', or why push cannot work here: 'unsupported' (browser), 'not-configured' (no Firebase keys). */
export async function pushSupport() {
  if (await waitForApp()) return 'ok' // the app brings its own Firebase, so no web keys are needed
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported'
  if (!pushConfigured()) return 'not-configured'
  return (await isSupported().catch(() => false)) ? 'ok' : 'unsupported'
}

export const pushPermission = currentPermission

const messaging = () => getMessaging(getApps().length ? getApp() : initializeApp(config))

function registerWorker() {
  const query = new URLSearchParams(config).toString()
  return navigator.serviceWorker.register(`/firebase-messaging-sw.js?${query}`)
}

async function deviceToken() {
  const registration = await registerWorker()
  await navigator.serviceWorker.ready
  const token = await getToken(messaging(), { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration })
  if (!token) throw new Error('Firebase did not give this device a token')
  return token
}

// Inside the mobile app (Flutter WebView) the device is saved as 'mobile', in a normal browser as 'web'
const platform = () => (typeof window !== 'undefined' && window.flutter_inappwebview ? 'mobile' : 'web')
const send = (area, token) => api.post(`/${area}/push/token`, { token, platform: platform() })

/** Asks the browser for permission (it must come from a tap), then registers this device with the server. */
export async function enablePush(area) {
  if ((await pushSupport()) !== 'ok') throw new Error('This browser cannot receive push notifications')
  if (inApp()) {
    const answer = await callApp('requestPushPermission').catch(() => 'denied')
    if (answer !== 'granted') throw new Error('Notifications are blocked for this app. Allow them in your phone settings, then try again.')
    const appDeviceToken = await appToken()
    if (!appDeviceToken) throw new Error('The app did not give this device a token')
    await send(area, appDeviceToken)
    return appDeviceToken
  }
  const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
  if (permission !== 'granted') throw new Error('Notifications are blocked for this site. Allow them in the browser settings, then try again.')
  const token = await deviceToken()
  await send(area, token)
  return token
}

/** After signing in: if this device is already subscribed, tell the server about it again (the server keeps the token). */
export async function refreshPush(area) {
  if ((await pushSupport()) !== 'ok' || (await currentPermission()) !== 'granted' || !(await hasDevice())) return
  await send(area, inApp() ? await appToken() : await deviceToken())
}

/**
 * Stops pushes for this person on this device. `keepDevice` (sign-out) only removes the server record, so another
 * account in the same browser keeps its notifications; without it the device is unsubscribed from Firebase too.
 * `authToken` lets a sign-out finish the call after the login is already cleared.
 */
export async function disablePush(area, authToken, { keepDevice = false } = {}) {
  if ((await pushSupport()) !== 'ok' || !(await hasDevice())) return
  const app = inApp()
  const token = app ? await appToken() : await getToken(messaging(), { vapidKey: VAPID_KEY, serviceWorkerRegistration: await registerWorker() }).catch(() => '')
  if (token) await api.delete(`/${area}/push/token`, { data: { token }, ...(authToken ? { headers: { Authorization: `Bearer ${authToken}` } } : {}) }).catch(() => {})
  if (!keepDevice) await (app ? callApp('deleteFcmToken') : deleteToken(messaging())).catch(() => {})
}

/** Messages that arrive while this page is open (the browser shows nothing itself in that case). */
export async function onForegroundMessage(handler) {
  if ((await pushSupport()) !== 'ok' || inApp()) return () => {} // inside the app, Flutter shows foreground pushes itself
  return onMessage(messaging(), handler)
}
