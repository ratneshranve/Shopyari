import { readFileSync } from 'fs'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getMessaging } from 'firebase-admin/messaging'
import { env } from '../../config/env.js'

// Sends push notifications through Firebase Cloud Messaging. Without FIREBASE_SERVICE_ACCOUNT in the environment push
// is simply off: nothing here ever throws into a booking step.

let app = null
let tried = false
let sender = null // tests replace the real sender

function start() {
  if (tried) return app
  tried = true
  try {
    // The whole key as JSON (best for a server), or the path of the downloaded key file (easy on a laptop)
    const file = process.env.FIREBASE_SERVICE_ACCOUNT_PATH
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT || (file ? readFileSync(file, 'utf8') : '')
    if (!raw) return null
    app = getApps()[0] || initializeApp({ credential: cert(JSON.parse(raw)) })
  } catch (err) {
    console.error('Push notifications are off: the Firebase service account could not be read:', err.message)
    app = null
  }
  return app
}

export const pushConfigured = () => Boolean(sender) || Boolean(start())
export const setPushSender = (fn) => { sender = fn }

// "/bookings/123" -> the full address of the web app, so a click on the notification opens it
const absolute = (link) => {
  if (!link) return env.corsOrigin
  if (/^https:\/\//i.test(link)) return link
  try { return new URL(link, env.corsOrigin).href } catch { return env.corsOrigin }
}

const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'])
const TEMPORARY = new Set(['messaging/server-unavailable', 'messaging/internal-error', 'messaging/message-rate-exceeded', 'messaging/unknown-error'])
const BATCH = 500
const MAX_ATTEMPTS = 3
const RETRY_BASE_MS = 1000
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Sends one notification to many devices. Returns how many were delivered to Firebase and which tokens
 * Firebase says no longer exist (so the caller can forget them).
 */
export async function sendToTokens(tokens, { title, body, link = '', kind = '', id = '' }) {
  const list = [...new Set(tokens)].filter(Boolean)
  if (!list.length) return { sent: 0, failed: 0, invalid: [] }
  if (sender) return sender(list, { title, body, link, kind, id })
  if (!start()) return { sent: 0, failed: list.length, invalid: [], off: true }

  const out = { sent: 0, failed: 0, invalid: [], attempts: 1 }
  const message = {
    notification: { title, body },
    // `id` is the inbox notification: the same id is sent as data and as the Android tag, so an app that also draws its own copy can recognise it
    data: { link: link || '', kind: kind || '', id: id || '' },
    webpush: { fcmOptions: { link: absolute(link) }, ...(id ? { notification: { title, body, tag: id } } : {}) }, // one tag per message: a second copy replaces the first instead of showing twice
    // Phones in the app: deliver at once (even in battery saving mode) on the app's own channel
    android: { priority: 'high', notification: { channelId: process.env.FCM_ANDROID_CHANNEL_ID || 'ovistays_default', sound: 'default', ...(id ? { tag: id } : {}) } },
  }
  for (let i = 0; i < list.length; i += BATCH) {
    let pending = list.slice(i, i + BATCH)
    // A temporary Firebase problem (busy, unavailable) is tried again after 1s, then 2s; anything else is final
    for (let attempt = 1; pending.length && attempt <= MAX_ATTEMPTS; attempt++) {
      if (attempt > 1) await wait(RETRY_BASE_MS * 2 ** (attempt - 2))
      out.attempts = Math.max(out.attempts, attempt)
      let res
      try {
        res = await getMessaging(app).sendEachForMulticast({ ...message, tokens: pending })
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) { out.failed += pending.length; console.error(JSON.stringify({ at: 'fcm', event: 'send_error', error: err.message, devices: pending.length })) }
        continue
      }
      const retry = []
      res.responses.forEach((r, n) => {
        if (r.success) out.sent++
        else if (DEAD.has(r.error?.code)) { out.failed++; out.invalid.push(pending[n]) }
        else if (TEMPORARY.has(r.error?.code) && attempt < MAX_ATTEMPTS) retry.push(pending[n])
        else { out.failed++; console.error(JSON.stringify({ at: 'fcm', event: 'device_failed', code: r.error?.code })) }
      })
      pending = retry
    }
  }
  return out
}
