import crypto from 'crypto'
import CalendarFeed from '../../models/CalendarFeed.model.js'
import JobLease from '../../models/JobLease.model.js'
import { env } from '../../config/env.js'
import { escalateConflicts } from './conflict.service.js'
import { fetchText } from './safeFetch.js'
import { flagStaleFeeds, syncFeed } from './sync.service.js'

// The background calendar sync. It may run on any number of servers (PM2 instances) at once:
//  1. a named lease in the database lets only one server run a round at a time, and
//  2. every feed has its own lock, so even if two rounds overlap a feed is never fetched twice.
// Rounds are short and frequent; each feed's own `nextSyncAt` (5 minutes, with backoff after failures) decides when it is due.

const LEASE_NAME = 'calendar-sync'
const LEASE_MS = 2 * 60 * 1000
const instanceId = `${process.pid}-${crypto.randomUUID().slice(0, 8)}`
let busyHere = false

async function claimLease(holder, now, ms) {
  try {
    const doc = await JobLease.findOneAndUpdate(
      { name: LEASE_NAME, expiresAt: { $lt: now } },
      { $set: { holder, expiresAt: new Date(now.getTime() + ms) } },
      { upsert: true, returnDocument: 'after' }
    )
    return doc?.holder === holder
  } catch (err) {
    if (err?.code === 11000) return false // another server holds an unexpired lease
    throw err
  }
}

const releaseLease = (holder, now) => JobLease.updateOne({ name: LEASE_NAME, holder }, { $set: { expiresAt: now } }).catch(() => {})

// Runs tasks with a global limit and a per-host limit, so one provider is never hit by every feed at once
async function runPool(items, { concurrency, perHost, task }) {
  const queue = [...items]
  const perHostActive = new Map()
  const running = new Set()
  const out = []
  while (queue.length || running.size) {
    let started = false
    for (let i = 0; i < queue.length && running.size < concurrency; i++) {
      const item = queue[i]
      const host = item.urlHost || ''
      if ((perHostActive.get(host) || 0) >= perHost) continue
      queue.splice(i, 1)
      i--
      perHostActive.set(host, (perHostActive.get(host) || 0) + 1)
      const p = task(item).then((r) => out.push(r)).catch((err) => out.push({ status: 'failed', code: 'SYNC_ERROR', error: err.message })).finally(() => {
        perHostActive.set(host, perHostActive.get(host) - 1)
        running.delete(p)
      })
      running.add(p)
      started = true
    }
    if (running.size) await Promise.race(running)
    else if (!started) break
  }
  return out
}

/** One round: sync every feed that is due, then flag stale feeds and escalate open conflicts. */
export async function runCalendarSyncTick({
  now = new Date(), fetcher = fetchText, holder = instanceId, concurrency = 4, perHost = 2, leaseMs = LEASE_MS, limit = 300, retryDelays, sleep,
} = {}) {
  if (!(await claimLease(holder, now, leaseMs))) return { skipped: true, reason: 'another server is running it' }
  try {
    const due = await CalendarFeed.find({
      status: { $in: ['pending', 'active', 'error'] }, nextSyncAt: { $lte: now },
      $or: [{ syncLockUntil: null }, { syncLockUntil: { $lt: now } }],
    }).sort({ nextSyncAt: 1 }).limit(limit).select('urlHost').lean()

    const results = await runPool(due, { concurrency, perHost, task: (f) => syncFeed(f._id, { now, fetcher, ...(retryDelays ? { retryDelays } : {}), ...(sleep ? { sleep } : {}) }) })
    const count = (s) => results.filter((r) => r.status === s).length
    const stale = await flagStaleFeeds({ now })
    const escalated = await escalateConflicts({ now })
    return { skipped: false, due: due.length, synced: count('synced'), failed: count('failed'), skippedFeeds: count('skipped'), stale, escalated }
  } finally {
    await releaseLease(holder, now)
  }
}

let timer = null
export function startCalendarSync() {
  if (timer || !env.calendarSyncEnabled) return
  const tick = async () => {
    if (busyHere) return
    busyHere = true
    try { await runCalendarSyncTick() } catch (err) { console.error('Calendar sync round failed:', err.message) } finally { busyHere = false }
  }
  timer = setInterval(tick, 60 * 1000)
  timer.unref()
  console.log('Calendar sync started')
}

export function stopCalendarSync() {
  clearInterval(timer)
  timer = null
}
