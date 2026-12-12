import InboxNotification from '../../models/InboxNotification.model.js'
import User from '../../modules/user/models/User.model.js'
import Owner from '../../modules/hotel/models/Owner.model.js'
import Admin from '../../modules/admin/models/Admin.model.js'
import UserSession from '../../modules/user/models/UserSession.model.js'
import OwnerSession from '../../modules/hotel/models/OwnerSession.model.js'
import { sendToTokens } from './fcm.js'
import { verifyAccessToken } from '../auth/token.util.js'

// Push notifications for guests (USER), hosts (OWNER) and admins (ADMIN). A person's devices live on their own
// record in two lists: `fcmTokens` for browsers (signed in on the website) and `fcmTokenMobile` for phones (signed in
// from the mobile app). A push goes to both lists. Everything here is best effort: a failed push never breaks the step
// that asked for it.

const MODELS = { USER: User, OWNER: Owner, ADMIN: Admin }
const MAX_DEVICES = 10 // per person per list; the oldest is dropped when another is added
const WEB = 'fcmTokens'
const MOBILE = 'fcmTokenMobile'
const BOTH = `${WEB} ${MOBILE}`

/** 'mobile' for the app (also 'android' / 'ios'), anything else is the website. */
export const normalizePlatform = (platform) => (['mobile', 'android', 'ios', 'app'].includes(String(platform || '').trim().toLowerCase()) ? 'mobile' : 'web')
const fieldFor = (platform) => (normalizePlatform(platform) === 'mobile' ? MOBILE : WEB)

const tokensOf = (row) => [...new Set([...(row?.[WEB] || []), ...(row?.[MOBILE] || [])])]

const SESSIONS = { USER: UserSession, OWNER: OwnerSession }
const isId = (v) => /^[a-f\d]{24}$/i.test(String(v || ''))

/**
 * Saves this device in the list for where it signed in from (web or mobile). A token belongs to one physical device, so
 * it is first taken off any other account of the same kind that had it (another guest who used this phone before), and it is remembered on
 * the sign-in session `sid` so ending that session also ends its pushes.
 */
export async function registerToken({ ownerType, ownerId, token, platform, sid }) {
  const Model = MODELS[ownerType]
  // "Same kind" only: one browser can still be a guest and a host at once, but not two different guests
  await Model.updateMany({ $or: [{ [WEB]: token }, { [MOBILE]: token }] }, { $pull: { [WEB]: token, [MOBILE]: token } })
  await Model.updateOne({ _id: ownerId }, { $push: { [fieldFor(platform)]: { $each: [token], $slice: -MAX_DEVICES } } }) // newest last
  const Session = SESSIONS[ownerType]
  if (Session) {
    await Session.updateMany({ pushToken: token }, { $set: { pushToken: '' } })
    if (isId(sid)) await Session.updateOne({ _id: sid }, { $set: { pushToken: token } })
  }
}

/**
 * Login in the mobile app can carry the phone's push token ({ fcmToken, platform }), so the device is saved in the same
 * step as the sign-in. Best effort: a bad or missing token never breaks the login.
 */
export async function saveLoginDevice(ownerType, ownerId, accessToken, body = {}) {
  try {
    const token = String(body?.fcmToken || '').trim()
    if (token.length < 20 || token.length > 4096 || /\s/.test(token)) return
    const { sid } = verifyAccessToken(accessToken)
    await registerToken({ ownerType, ownerId, token, platform: body?.platform || 'mobile', sid })
  } catch (err) {
    console.error(JSON.stringify({ at: 'push', event: 'login_device_failed', ownerType, error: err.message }))
  }
}

/** Sign-out: only this person on this device stops getting pushes (whichever list it was in). */
export const removeToken = ({ ownerType, ownerId, token }) => MODELS[ownerType].updateOne({ _id: ownerId }, { $pull: { [WEB]: token, [MOBILE]: token } })

/** Sessions ended (logged out, revoked, blocked): their devices stop getting this person's pushes. */
export async function dropSessionTokens(ownerType, ownerId, tokens) {
  const list = [...new Set((tokens || []).filter(Boolean))]
  if (list.length) await MODELS[ownerType].updateOne({ _id: ownerId }, { $pull: { [WEB]: { $in: list }, [MOBILE]: { $in: list } } })
}

/** A new sign-in replaced every older one: no device keeps this account's pushes until it registers again. */
export const clearAccountTokens = (ownerType, ownerId) => MODELS[ownerType].updateOne({ _id: ownerId }, { $set: { [WEB]: [], [MOBILE]: [] } })

// Firebase said these devices no longer exist: take them off whoever had them
const forget = (tokens) => (tokens.length
  ? Promise.all(Object.values(MODELS).map((M) => M.updateMany(
    { $or: [{ [WEB]: { $in: tokens } }, { [MOBILE]: { $in: tokens } }] },
    { $pull: { [WEB]: { $in: tokens }, [MOBILE]: { $in: tokens } } }
  )))
  : null)

/** Sends to every device of one person (web and mobile). Returns { sent, failed, devices, attempts }. */
export async function pushToAccount(ownerType, ownerId, payload) {
  const account = await MODELS[ownerType].findById(ownerId).select(BOTH).lean()
  const tokens = tokensOf(account)
  if (!tokens.length) return { sent: 0, failed: 0, devices: 0 }
  const res = await sendToTokens(tokens, payload)
  await forget(res.invalid)
  return { ...res, devices: tokens.length }
}

/** Sends the same message to many people (a broadcast). */
export async function pushToMany(ownerType, ownerIds, payload) {
  const ids = [...new Set(ownerIds.map(String))]
  const tokens = []
  for (let i = 0; i < ids.length; i += 1000) {
    const rows = await MODELS[ownerType].find({ _id: { $in: ids.slice(i, i + 1000) } }).select(BOTH).lean()
    rows.forEach((r) => tokens.push(...tokensOf(r)))
  }
  const res = await sendToTokens(tokens, payload)
  await forget(res.invalid)
  return res
}

// For the notification the app already writes to someone's inbox: the same words go to their devices, and what
// happened (delivered, no device, failed) is written back on that inbox row.
export async function pushNotification(ownerType, ownerId, { title, message, link }, noteId = null) {
  let push
  try {
    const res = await pushToAccount(ownerType, ownerId, { title, body: message, link, id: noteId ? String(noteId) : '' })
    const status = res.off ? 'off' : !res.devices ? 'no-device' : res.sent ? 'sent' : 'failed'
    push = { status, devices: res.devices, sent: res.sent || 0, failed: res.failed || 0, attempts: res.attempts || 1, at: new Date() }
    if (status === 'failed') console.error(JSON.stringify({ at: 'push', event: 'failed', ownerType, ownerId: String(ownerId), devices: res.devices, failed: res.failed }))
  } catch (err) {
    push = { status: 'failed', error: String(err.message).slice(0, 200), at: new Date() }
    console.error(JSON.stringify({ at: 'push', event: 'error', ownerType, ownerId: String(ownerId), error: err.message }))
  }
  if (noteId) await InboxNotification.updateOne({ _id: noteId }, { push }).catch(() => {})
  return push
}
