import crypto from 'crypto'
import mongoose from 'mongoose'
import AvailabilityBlock from '../../models/AvailabilityBlock.model.js'
import CalendarConflict, { OPEN_CONFLICT } from '../../models/CalendarConflict.model.js'
import CalendarFeed from '../../models/CalendarFeed.model.js'
import ExternalCalendarEvent from '../../models/ExternalCalendarEvent.model.js'
import Hotel from '../../models/Hotel.model.js'
import { env } from '../../config/env.js'
import { decrypt } from '../../utils/encryption.js'
import { DAY, DEFAULT_TZ } from '../../utils/time.js'
import { withVillaLock } from '../../modules/user/services/availability.service.js'
import { announceAvailability } from '../realtime/emit.js'
import { allDayToInstants, fingerprint, parseFeed } from './ical.parse.js'
import { FeedFetchError, fetchText } from './safeFetch.js'
import { detectConflicts, exportDocFor, refreshConflicts } from './conflict.service.js'
import { datesLabel, platformLabel, toOwner } from './notify.js'

// Keeps Zomzo Hotel' calendar in step with an external iCal feed.
//
//  * A feed is fetched OUTSIDE any lock, and only a complete, valid fetch is applied. A failed fetch changes nothing:
//    imported events are never deleted because a request failed.
//  * An event missing from a complete fetch is first marked `missing` (its dates stay blocked) and only counted as
//    deleted after it stays missing across REMOVE_AFTER complete fetches (more when the whole feed suddenly looks empty).
//  * Each active event owns exactly one `external` AvailabilityBlock, so every existing availability check
//    (quote, hold, pay, confirm, search, owner calendar) respects it without knowing about feeds.
//  * Applying happens under the villa's calendar lease, in bulk, so a booking can never slip in half-way through.

export const REMOVE_AFTER = 2
export const REMOVE_AFTER_UNUSUAL = 3
export const ERROR_AFTER_FAILURES = 3
const LOCK_MS = 90_000
const BACKOFF_MIN = [5, 10, 20, 60]
const NOTE_BATCH = 5

export const staleAfterMs = () => 3 * env.calendarSyncIntervalMs
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Google Calendar events are busy days; booking platforms export stays
export const spanFor = (platform) => (platform === 'google' ? 'days' : 'stay')
const keyOf = (e) => `${e.uid}|${e.recurrenceId || ''}`
const blockReason = (feed, e) => `${feed.name}${e.summary ? `: ${e.summary}` : ''}`.slice(0, 200)

export function healthOf(feed, now = new Date()) {
  if (feed.status === 'disabled') return 'disabled'
  if (feed.syncLockUntil && feed.syncLockUntil > now) return 'syncing'
  if (feed.status === 'error') return 'error'
  if (!feed.lastSyncedAt) return 'pending'
  return now - feed.lastSyncedAt > staleAfterMs() ? 'stale' : 'healthy'
}

async function fetchWithRetry(url, { fetcher, sleep, delays }) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetcher(url)
    } catch (err) {
      const e = err instanceof FeedFetchError ? err : new FeedFetchError('NETWORK', { retryable: true })
      if (!e.retryable || attempt >= delays.length) throw e
      await sleep(Math.min(Math.max(delays[attempt], e.retryAfterMs || 0), 10_000))
    }
  }
}

/**
 * Syncs one feed now. Returns { status: 'synced' | 'failed' | 'skipped', ... } and never throws for feed problems.
 * Safe to call from several servers at once: only one gets the feed's lock, the others return 'skipped'.
 */
export async function syncFeed(feedId, opts = {}) {
  const { now = new Date(), fetcher = fetchText, sleep = defaultSleep, retryDelays = [1000, 3000], manual = false } = opts
  const token = crypto.randomUUID()
  const feed = await CalendarFeed.findOneAndUpdate(
    { _id: feedId, status: { $ne: 'disabled' }, $or: [{ syncLockUntil: null }, { syncLockUntil: { $lt: now } }] },
    { $set: { syncLockUntil: new Date(now.getTime() + LOCK_MS), syncLockToken: token, lastAttemptAt: now, ...(manual ? { lastManualSyncAt: now } : {}) } },
    { returnDocument: 'after' }
  ).select('+urlEncrypted')
  if (!feed) {
    const cur = await CalendarFeed.findById(feedId).select('status').lean()
    return { status: 'skipped', reason: !cur ? 'not_found' : cur.status === 'disabled' ? 'disabled' : 'busy' }
  }

  try {
    const villa = await Hotel.findById(feed.villa)
    if (!villa) {
      await removeFeedData(feed, { villa: null })
      return { status: 'skipped', reason: 'villa_gone' }
    }

    let parsed
    try {
      const body = await fetchWithRetry(decrypt(feed.urlEncrypted), { fetcher, sleep, delays: retryDelays })
      parsed = parseFeed(body.text, { villa, now, span: spanFor(feed.platform) })
    } catch (err) {
      return await recordFailure(feed, err, now)
    }

    const applied = await applyEvents({ feed, villa, parsed, now })
    if (applied.aborted) return { status: 'skipped', reason: 'feed_changed' }
    return { status: 'synced', ...applied.stats, invalid: parsed.invalid, unusualChange: applied.unusual }
  } catch (err) {
    return await recordFailure(feed, err, now)
  } finally {
    await CalendarFeed.updateOne({ _id: feed._id, syncLockToken: token }, { $set: { syncLockUntil: null, syncLockToken: '' } }).catch(() => {})
  }
}

async function recordFailure(feed, err, now) {
  const feedError = err instanceof FeedFetchError
  const busy = !feedError && err?.status === 503
  const code = feedError ? err.code : busy ? 'CALENDAR_BUSY' : err?.message?.includes('ENCRYPTION_KEY') ? 'CONFIG' : 'SYNC_ERROR'
  if (!feedError && !busy) console.error(JSON.stringify({ at: 'calendar-sync', feed: String(feed._id), error: String(err?.message || err).slice(0, 200) }))

  const failures = busy ? feed.consecutiveFailures : feed.consecutiveFailures + 1 // being busy is not the feed's fault
  const delayMs = busy ? 60_000 : Math.max(BACKOFF_MIN[Math.min(Math.max(failures, 1) - 1, BACKOFF_MIN.length - 1)] * 60_000, err?.retryAfterMs || 0) * (0.9 + Math.random() * 0.2)
  const toError = failures >= ERROR_AFTER_FAILURES
  await CalendarFeed.updateOne(
    { _id: feed._id, status: { $ne: 'disabled' } },
    { $set: { lastError: code, lastErrorAt: now, consecutiveFailures: failures, nextSyncAt: new Date(now.getTime() + delayMs), ...(toError ? { status: 'error' } : {}) } }
  )
  // The owner hears about a failing feed once, not on every retry. The events already imported stay exactly as they were.
  if (toError) {
    const first = await CalendarFeed.updateOne({ _id: feed._id, errorNotifiedAt: null }, { $set: { errorNotifiedAt: now } })
    if (first.modifiedCount) {
      toOwner(feed.ownerId, {
        title: 'Calendar sync is failing',
        message: `We could not read "${feed.name}" ${failures} times in a row (${code}). Its dates stay blocked, but new bookings there will not appear until it works again.`,
        event: 'calendar_sync_failed', key: `sync_failed:${feed._id}:${now.getTime()}`,
      })
    }
  }
  return { status: 'failed', code }
}

// ---- applying a complete feed -----------------------------------------------------------------------

async function applyEvents({ feed, villa, parsed, now }) {
  const silent = Boolean(feed.silentNext) || !feed.lastSyncedAt
  const plan = await withVillaLock(villa._id, async () => {
    if (!(await CalendarFeed.exists({ _id: feed._id, status: { $ne: 'disabled' } }))) return { aborted: true }
    return reconcile({ feed, villa, parsed, now })
  })
  if (plan.aborted) return plan

  announceAvailability(plan.spans)
  const exportDoc = await exportDocFor(villa._id)
  const echoes = new Set()
  for (const ev of plan.toCheck) {
    const found = await detectConflicts({ villa, feed, event: ev, now, exportDoc })
    if (found.echo) echoes.add(String(ev._id))
  }
  await refreshConflicts({ feed: feed._id }, { now })

  const eventCount = await ExternalCalendarEvent.countDocuments({ feed: feed._id, state: { $in: ['active', 'missing'] } })
  await CalendarFeed.updateOne({ _id: feed._id, status: { $ne: 'disabled' } }, {
    $set: {
      status: 'active', lastSyncedAt: now, nextSyncAt: new Date(now.getTime() + env.calendarSyncIntervalMs), consecutiveFailures: 0,
      lastError: '', eventCount, invalidEvents: parsed.invalid, unusualChange: plan.unusual, silentNext: false,
    },
    $unset: { errorNotifiedAt: '', staleNotifiedAt: '' },
  })
  if (feed.errorNotifiedAt) toOwner(feed.ownerId, { title: 'Calendar sync is working again', message: `"${feed.name}" synced successfully.`, event: 'calendar_sync_failed', key: `sync_recovered:${feed._id}:${now.getTime()}` })
  if (plan.unusual && !feed.unusualChange) {
    toOwner(feed.ownerId, { title: 'Unusual calendar change', message: `"${feed.name}" suddenly lost most or all of its bookings. We are keeping those dates blocked until it is confirmed on the next syncs.`, event: 'calendar_sync_failed', key: `sync_unusual:${feed._id}:${Math.floor(now / DAY)}` })
  }
  if (!silent) notifyChanges({ feed, villa, plan, echoes, now })
  return { stats: plan.stats, unusual: plan.unusual }
}

// Works out and writes everything in bulk. Runs inside the villa lock.
async function reconcile({ feed, villa, parsed, now }) {
  const existing = await ExternalCalendarEvent.find({ feed: feed._id })
  const byKey = new Map(existing.map((e) => [keyOf(e), e]))
  const stats = { added: 0, changed: 0, cancelled: 0, removed: 0, missing: 0, unchanged: 0 }
  const eventOps = []
  const blockOps = []
  const spans = []
  const toCheck = []
  const notes = { added: [], changed: [], cancelled: [] }
  const span = (startAt, endAt) => spans.push({ villa: villa._id, owner: villa.ownerId, startAt, blockedUntil: endAt })
  const blockSet = (e) => ({ villa: villa._id, owner: villa.ownerId, type: 'external', mode: 'manual', startAt: e.startAt, endAt: e.endAt, blockedUntil: e.endAt, expiresAt: null, released: false, reason: blockReason(feed, e) })
  const putBlock = (id, e) => blockOps.push({ updateOne: { filter: { externalEvent: id }, update: { $set: blockSet(e) }, upsert: true } })
  const dropBlock = (id) => blockOps.push({ updateMany: { filter: { externalEvent: id }, update: { $set: { released: true } } } })
  const live = (e) => e.state === 'active' || e.state === 'missing'

  const goneFps = new Set()
  const activeFps = new Set(parsed.events.filter((p) => !p.cancelled).map((p) => fingerprint(p.startAt, p.endAt)))
  const parsedKeys = new Set(parsed.events.map(keyOf))
  const unseen = existing.filter((e) => live(e) && !parsedKeys.has(keyOf(e)))
  for (const e of unseen) goneFps.add(fingerprint(e.startAt, e.endAt))

  // A feed that suddenly empties (or loses most of its events) is more likely broken than really empty
  const liveBefore = existing.filter((e) => live(e) && e.endAt >= new Date(now.getTime() - DAY))
  const goneNow = unseen.filter((e) => e.endAt >= new Date(now.getTime() - DAY))
  const parsedActive = parsed.events.filter((p) => !p.cancelled).length
  const unusual = (liveBefore.length > 0 && parsedActive === 0) || (liveBefore.length >= 4 && goneNow.length / liveBefore.length > 0.5)
  const threshold = unusual ? REMOVE_AFTER_UNUSUAL : REMOVE_AFTER

  for (const p of parsed.events) {
    const ex = byKey.get(keyOf(p))
    const state = p.cancelled ? 'cancelled' : 'active'
    const fields = { allDay: p.allDay, span: p.span, rawStart: p.rawStart, rawEnd: p.rawEnd, startAt: p.startAt, endAt: p.endAt, summary: p.summary, contentHash: p.hash }

    if (!ex) {
      const _id = new mongoose.Types.ObjectId()
      const doc = { _id, feed: feed._id, villa: villa._id, uid: p.uid, recurrenceId: p.recurrenceId, ...fields, state, missCount: 0, isEcho: false, firstSeenAt: now, lastSeenAt: now }
      eventOps.push({ insertOne: { document: doc } })
      if (state === 'active') {
        putBlock(_id, p)
        span(p.startAt, p.endAt)
        toCheck.push(doc)
        stats.added++
        if (!goneFps.has(fingerprint(p.startAt, p.endAt))) notes.added.push(doc)
      }
      continue
    }

    const wasLive = live(ex)
    const changed = ex.contentHash !== p.hash
    eventOps.push({ updateOne: { filter: { _id: ex._id }, update: { $set: { ...fields, state, missCount: 0, lastSeenAt: now } } } })
    if (state === 'active') {
      if (changed || !wasLive) {
        putBlock(ex._id, p)
        if (wasLive) span(ex.startAt, ex.endAt)
        span(p.startAt, p.endAt)
        toCheck.push({ ...ex.toObject(), ...fields, state })
        if (wasLive) { stats.changed++; notes.changed.push({ ...ex.toObject(), ...fields }) } else { stats.added++; notes.added.push({ ...ex.toObject(), ...fields }) }
      } else stats.unchanged++
    } else if (wasLive) {
      dropBlock(ex._id)
      span(ex.startAt, ex.endAt)
      stats.cancelled++
      if (!ex.isEcho) notes.cancelled.push(ex.toObject())
    }
  }

  // Events a complete fetch did not contain
  for (const e of unseen) {
    if (e.endAt < new Date(now.getTime() - DAY)) { // over long ago: the provider simply stopped listing it
      eventOps.push({ updateOne: { filter: { _id: e._id }, update: { $set: { state: 'past' } } } })
      dropBlock(e._id)
      continue
    }
    const misses = e.missCount + 1
    if (misses >= threshold) {
      eventOps.push({ updateOne: { filter: { _id: e._id }, update: { $set: { state: 'removed', missCount: misses } } } })
      dropBlock(e._id)
      span(e.startAt, e.endAt)
      stats.removed++
      if (!e.isEcho && !activeFps.has(fingerprint(e.startAt, e.endAt))) notes.cancelled.push(e.toObject())
    } else {
      eventOps.push({ updateOne: { filter: { _id: e._id }, update: { $set: { state: 'missing', missCount: misses } } } })
      stats.missing++
    }
  }

  if (eventOps.length) await ExternalCalendarEvent.bulkWrite(eventOps, { ordered: false })
  if (blockOps.length) await AvailabilityBlock.bulkWrite(blockOps, { ordered: false })
  return { stats, spans, toCheck, notes, unusual }
}

function notifyChanges({ feed, villa, plan, echoes, now }) {
  const tz = villa.timezone || DEFAULT_TZ
  const where = platformLabel(feed.platform)
  const future = (e) => new Date(e.endAt) > now
  const items = [
    ...plan.notes.added.filter((e) => future(e) && !echoes.has(String(e._id))).map((e) => ({ kind: 'added', e })),
    ...plan.notes.changed.filter((e) => future(e) && !echoes.has(String(e._id))).map((e) => ({ kind: 'changed', e })),
    ...plan.notes.cancelled.filter(future).map((e) => ({ kind: 'cancelled', e })),
  ]
  if (!items.length) return
  if (items.length > NOTE_BATCH) {
    const count = (k) => items.filter((i) => i.kind === k).length
    toOwner(villa.ownerId, {
      title: `Calendar updated: ${feed.name}`, message: `${count('added')} new, ${count('changed')} changed and ${count('cancelled')} cancelled bookings were found for ${villa.name}.`,
      event: 'new_external_booking', key: `ext_batch:${feed._id}:${now.getTime()}`,
    })
    return
  }
  const titles = { added: 'New booking on another platform', changed: 'External booking changed', cancelled: 'External booking cancelled' }
  const events = { added: 'new_external_booking', changed: 'new_external_booking', cancelled: 'external_booking_cancelled' }
  for (const { kind, e } of items) {
    const label = datesLabel(e.startAt, e.endAt, tz)
    const message = kind === 'cancelled' ? `A ${where} booking for ${villa.name} (${label}) was cancelled. Those dates are free again.` : `A ${where} booking for ${villa.name} (${label}) was ${kind === 'added' ? 'found and those dates are now blocked' : 'changed'}.`
    toOwner(villa.ownerId, { title: titles[kind], message, event: events[kind], key: `ext_${kind}:${feed._id}:${e.uid}:${e.contentHash}` })
  }
}

// ---- other things that change events -------------------------------------------------------------------------

/** Frees every date a feed holds (feed removed, disabled, or its villa deleted). Events are kept unless `purge`. */
export async function removeFeedData(feed, { villa, purge = true, now = new Date() } = {}) {
  const run = async () => {
    const events = await ExternalCalendarEvent.find({ feed: feed._id, state: { $in: ['active', 'missing'] } }).select('startAt endAt').lean()
    const ids = await ExternalCalendarEvent.find({ feed: feed._id }).distinct('_id')
    await AvailabilityBlock.updateMany({ externalEvent: { $in: ids }, released: false }, { $set: { released: true } })
    if (purge) await ExternalCalendarEvent.deleteMany({ feed: feed._id })
    else await ExternalCalendarEvent.updateMany({ feed: feed._id, state: { $in: ['active', 'missing'] } }, { $set: { state: 'removed' } })
    await CalendarConflict.updateMany(
      { feed: feed._id, status: { $in: OPEN_CONFLICT } },
      { $set: { status: 'auto_resolved' }, $push: { history: { at: now, actorType: 'system', action: 'auto_resolved', note: 'The calendar was disconnected' } } }
    )
    announceAvailability(events.map((e) => ({ villa: feed.villa, owner: feed.ownerId, startAt: e.startAt, blockedUntil: e.endAt })))
  }
  if (villa) await withVillaLock(villa._id, run)
  else await run() // the villa no longer exists, so there is no calendar to protect
  if (purge) await CalendarFeed.deleteOne({ _id: feed._id })
}

/** The villa's timezone or check-in / check-out time changed: recompute every all-day event's blocks. */
export async function recomputeVillaEvents(villaId, { now = new Date() } = {}) {
  const villa = await Hotel.findById(villaId)
  if (!villa) return 0
  const feeds = await CalendarFeed.find({ villa: villa._id }).lean()
  const changed = []
  const spans = []
  await withVillaLock(villa._id, async () => {
    const events = await ExternalCalendarEvent.find({ villa: villa._id, allDay: true, state: { $in: ['active', 'missing'] } })
    const eventOps = []
    const blockOps = []
    for (const e of events) {
      const { startAt, endAt } = allDayToInstants(villa, e.rawStart, e.rawEnd, e.span)
      if (+startAt === +e.startAt && +endAt === +e.endAt) continue
      spans.push({ villa: villa._id, owner: villa.ownerId, startAt: e.startAt, blockedUntil: e.endAt }, { villa: villa._id, owner: villa.ownerId, startAt, blockedUntil: endAt })
      eventOps.push({ updateOne: { filter: { _id: e._id }, update: { $set: { startAt, endAt } } } })
      blockOps.push({ updateOne: { filter: { externalEvent: e._id }, update: { $set: { startAt, endAt, blockedUntil: endAt } } } })
      changed.push({ ...e.toObject(), startAt, endAt })
    }
    if (eventOps.length) await ExternalCalendarEvent.bulkWrite(eventOps, { ordered: false })
    if (blockOps.length) await AvailabilityBlock.bulkWrite(blockOps, { ordered: false })
  })
  announceAvailability(spans)
  const exportDoc = await exportDocFor(villa._id)
  const feedById = new Map(feeds.map((f) => [String(f._id), f]))
  for (const e of changed) {
    const feed = feedById.get(String(e.feed))
    if (feed) await detectConflicts({ villa, feed, event: e, now, exportDoc })
  }
  return changed.length
}

/** Everything calendar sync holds for a villa goes with it. */
export async function purgeVillaCalendar(villaId) {
  const feeds = await CalendarFeed.find({ villa: villaId })
  for (const f of feeds) await removeFeedData(f, { villa: null })
  const { default: CalendarExport } = await import('../../models/CalendarExport.model.js')
  await CalendarExport.deleteOne({ villa: villaId })
}

/** Tells the owner once when a feed has gone without a successful sync for too long (and is not already reported as failing). */
export async function flagStaleFeeds({ now = new Date() } = {}) {
  const cutoff = new Date(now.getTime() - staleAfterMs())
  const stale = await CalendarFeed.find({ status: 'active', lastSyncedAt: { $lt: cutoff }, consecutiveFailures: { $lt: ERROR_AFTER_FAILURES }, staleNotifiedAt: null }).limit(200)
  let n = 0
  for (const f of stale) {
    const claimed = await CalendarFeed.updateOne({ _id: f._id, staleNotifiedAt: null }, { $set: { staleNotifiedAt: now } })
    if (!claimed.modifiedCount) continue
    n++
    toOwner(f.ownerId, { title: 'Calendar is out of date', message: `"${f.name}" has not synced for a while, so bookings made there may not be blocked here yet.`, event: 'calendar_stale', key: `stale:${f._id}:${now.getTime()}` })
  }
  return n
}
