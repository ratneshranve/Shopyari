import crypto from 'crypto'
import CalendarConflict, { OPEN_CONFLICT } from '../../models/CalendarConflict.model.js'
import CalendarFeed, { FEED_PLATFORMS } from '../../models/CalendarFeed.model.js'
import { env } from '../../config/env.js'
import { encrypt, isEncryptionConfigured } from '../../utils/encryption.js'
import { HttpError, badRequest } from '../../utils/httpError.js'
import { FeedFetchError, fetchText, parseFeedUrl } from './safeFetch.js'
import { healthOf, removeFeedData, staleAfterMs, syncFeed } from './sync.service.js'

// What an owner can do with a connected calendar. Ownership is checked by the controller (ownVilla) and again here by
// always loading feeds with the owner's id, so one owner can never touch another owner's feed.

export const MAX_FEEDS_PER_VILLA = 10
export const MAX_FEEDS_PER_OWNER = 50
export const MANUAL_SYNC_GAP_MS = 60_000

const MESSAGES = {
  INVALID_URL: 'That is not a valid calendar link.',
  BLOCKED_URL: 'That address is not allowed. Use the public calendar link from the platform.',
  DNS_FAILED: 'We could not find that website.',
  TIMEOUT: 'The calendar took too long to respond.',
  NETWORK: 'We could not reach that calendar.',
  TOO_LARGE: 'The calendar file is too large.',
  NOT_ICAL: 'That link did not return a calendar (.ics) file.',
  TRUNCATED: 'The calendar file was incomplete. Please try again.',
  TOO_MANY_EVENTS: 'The calendar has too many events.',
  TOO_MANY_REDIRECTS: 'That link redirects too many times.',
  CALENDAR_BUSY: 'The villa calendar is busy. Please try again in a moment.',
  CONFIG: 'Calendar sync is not configured on this server yet.',
}
export const friendlyError = (code) => MESSAGES[code] || (/^HTTP_(\d+)$/.test(code || '') ? `The calendar site answered with an error (${code.slice(5)}).` : code ? 'We could not read that calendar.' : '')

const hashUrl = (u) => crypto.createHash('sha256').update(u).digest('hex')

function requireEncryption() {
  if (!isEncryptionConfigured()) throw new HttpError(503, MESSAGES.CONFIG)
}

// Checks the shape of the URL, rejects our own export links (importing yourself would loop), and returns what to store
function prepareUrl(input) {
  let url
  try { url = parseFeedUrl(input) } catch (err) { throw badRequest(friendlyError(err.code)) }
  try {
    const own = new URL(env.publicApiUrl)
    if (url.host.toLowerCase() === own.host.toLowerCase() && url.pathname.startsWith('/api/v1/hotel/calendar-sync/export/')) throw badRequest('That is your own Zomzo Hotel calendar. Paste a link from another platform.')
  } catch (err) { if (err instanceof HttpError) throw err }
  const normal = url.toString()
  return { url: normal, hash: hashUrl(normal), host: url.host }
}

function cleanName(v) {
  const name = String(v || '').trim()
  if (!name) throw badRequest('Give the calendar a name')
  return name.slice(0, 80)
}
function cleanPlatform(v) {
  const p = String(v || 'other')
  if (!FEED_PLATFORMS.includes(p)) throw badRequest('Choose a platform from the list')
  return p
}

export function feedView(feed, now = new Date()) {
  const health = healthOf(feed, now)
  return {
    id: String(feed._id), villaId: String(feed.villa), name: feed.name, platform: feed.platform, host: feed.urlHost,
    status: feed.status, health, exportLinked: Boolean(feed.exportLinked),
    lastSyncedAt: feed.lastSyncedAt || null, lastAttemptAt: feed.lastAttemptAt || null, nextSyncAt: feed.status === 'disabled' ? null : feed.nextSyncAt || null,
    eventCount: feed.eventCount || 0, invalidEvents: feed.invalidEvents || 0,
    consecutiveFailures: feed.consecutiveFailures || 0, lastError: feed.lastError || '', lastErrorMessage: friendlyError(feed.lastError), lastErrorAt: feed.lastErrorAt || null,
    unusualChange: Boolean(feed.unusualChange), stale: health === 'stale' || (health === 'error' && Boolean(feed.lastSyncedAt) && now - feed.lastSyncedAt > staleAfterMs()),
    createdAt: feed.createdAt,
  }
}

export async function loadOwnFeed(ownerId, feedId) {
  if (!/^[a-f\d]{24}$/i.test(String(feedId))) throw new HttpError(404, 'Calendar not found')
  const feed = await CalendarFeed.findOne({ _id: feedId, ownerId })
  if (!feed) throw new HttpError(404, 'Calendar not found')
  return feed
}

/** Connects a calendar. It is only saved if it can really be read right now ("Save and Connect"). */
export async function connectFeed({ villa, ownerId, name, platform, url, exportLinked = false }, { now = new Date(), fetcher = fetchText } = {}) {
  requireEncryption()
  const clean = { name: cleanName(name), platform: cleanPlatform(platform) }
  const target = prepareUrl(url)
  if ((await CalendarFeed.countDocuments({ villa: villa._id })) >= MAX_FEEDS_PER_VILLA) throw new HttpError(409, `A villa can have up to ${MAX_FEEDS_PER_VILLA} connected calendars`)
  if ((await CalendarFeed.countDocuments({ ownerId })) >= MAX_FEEDS_PER_OWNER) throw new HttpError(409, 'You have reached the limit of connected calendars')

  let feed
  try {
    feed = await CalendarFeed.create({
      villa: villa._id, ownerId, ...clean, urlEncrypted: encrypt(target.url), urlHash: target.hash, urlHost: target.host,
      exportLinked: Boolean(exportLinked), status: 'pending', silentNext: true, nextSyncAt: now,
    })
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, 'This calendar is already connected to this villa')
    throw err
  }

  const result = await syncFeed(feed._id, { now, fetcher, retryDelays: [] })
  if (result.status !== 'synced') {
    const code = result.code || result.reason
    await removeFeedData(feed, { villa })
    throw new HttpError(422, friendlyError(code) || 'We could not connect that calendar. Please try again.')
  }
  return { feed: await CalendarFeed.findById(feed._id), result }
}

export async function updateFeed(feed, villa, patch, { now = new Date(), fetcher = fetchText } = {}) {
  if (patch.name !== undefined) feed.name = cleanName(patch.name)
  if (patch.platform !== undefined) feed.platform = cleanPlatform(patch.platform)
  if (patch.exportLinked !== undefined) feed.exportLinked = Boolean(patch.exportLinked)

  let urlChange = null
  if (patch.url !== undefined && String(patch.url).trim()) {
    requireEncryption()
    const target = prepareUrl(patch.url)
    if (target.hash !== feed.urlHash) {
      if (await CalendarFeed.exists({ villa: feed.villa, urlHash: target.hash, _id: { $ne: feed._id } })) throw new HttpError(409, 'This calendar is already connected to this villa')
      urlChange = { urlEncrypted: encrypt(target.url), urlHash: target.hash, urlHost: target.host }
    }
  }
  await feed.save()

  if (patch.enabled === false && feed.status !== 'disabled') {
    await removeFeedData(feed, { villa, purge: false, now }) // frees the dates: the owner asked for it
    await CalendarFeed.updateOne({ _id: feed._id }, { $set: { status: 'disabled', syncLockUntil: null, eventCount: 0 } })
  } else if (patch.enabled === true && feed.status === 'disabled') {
    await CalendarFeed.updateOne({ _id: feed._id }, { $set: { status: 'pending', silentNext: true, consecutiveFailures: 0, lastError: '', nextSyncAt: now }, $unset: { errorNotifiedAt: '', staleNotifiedAt: '' } })
    const r = await syncFeed(feed._id, { now, fetcher, retryDelays: [] })
    if (r.status === 'failed') throw new HttpError(422, friendlyError(r.code))
  }

  if (urlChange) {
    const before = await CalendarFeed.findById(feed._id).select('+urlEncrypted urlHash urlHost')
    await CalendarFeed.updateOne({ _id: feed._id }, { $set: { ...urlChange, nextSyncAt: now, silentNext: true } })
    const r = await syncFeed(feed._id, { now, fetcher, retryDelays: [] })
    if (r.status !== 'synced') {
      await CalendarFeed.updateOne({ _id: feed._id }, { $set: { urlEncrypted: before.urlEncrypted, urlHash: before.urlHash, urlHost: before.urlHost, silentNext: false } })
      throw new HttpError(422, friendlyError(r.code || r.reason) || 'We could not read that calendar.')
    }
  }
  return CalendarFeed.findById(feed._id)
}

export async function deleteFeed(feed, villa) {
  await removeFeedData(feed, { villa })
}

/** "Sync Now". At most once a minute per calendar. */
export async function syncNow(feed, { now = new Date(), fetcher = fetchText } = {}) {
  if (feed.status === 'disabled') throw new HttpError(409, 'This calendar is switched off')
  if (feed.lastManualSyncAt && now - feed.lastManualSyncAt < MANUAL_SYNC_GAP_MS) {
    throw new HttpError(429, 'Please wait a minute before syncing again.', { nextAllowedAt: new Date(feed.lastManualSyncAt.getTime() + MANUAL_SYNC_GAP_MS) })
  }
  const result = await syncFeed(feed._id, { now, fetcher, manual: true })
  if (result.status === 'skipped' && result.reason === 'busy') throw new HttpError(409, 'This calendar is syncing right now.')
  return { result: { ...result, message: result.status === 'failed' ? friendlyError(result.code) : undefined }, feed: await CalendarFeed.findById(feed._id) }
}

export async function openConflictCount(filter) {
  return CalendarConflict.countDocuments({ ...filter, status: { $in: OPEN_CONFLICT } })
}
