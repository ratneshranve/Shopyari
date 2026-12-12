import mongoose from 'mongoose'
import CalendarConflict, { OPEN_CONFLICT } from '../../../models/CalendarConflict.model.js'
import CalendarFeed from '../../../models/CalendarFeed.model.js'
import Hotel from '../../../models/Hotel.model.js'
import { env } from '../../../config/env.js'
import { resolveConflict, refreshConflicts } from '../../../core/calendarSync/conflict.service.js'
import { getExport, regenerateExport, revokeExport } from '../../../core/calendarSync/export.service.js'
import { connectFeed, deleteFeed, feedView, loadOwnFeed, syncNow, updateFeed } from '../../../core/calendarSync/feed.service.js'
import { staleAfterMs } from '../../../core/calendarSync/sync.service.js'
import { conflictViews } from '../../../core/calendarSync/views.js'
import { badRequest, notFound } from '../../../utils/httpError.js'
import { ownVilla } from './villa.controller.js'

// Owner APIs for calendar sync. Every feed and conflict is loaded with the signed-in owner's id, so another
// owner's ids simply do not exist for them (404).

const LIMITATION = 'Calendars from other platforms are read every few minutes, not instantly. A booking made on another platform can take a few minutes (or longer, depending on that platform) to appear here, so a double booking is detected and flagged, not prevented.'

const villaOf = async (feed) => {
  const villa = await Hotel.findById(feed.villa)
  if (!villa) throw notFound('Villa not found')
  return villa
}

// GET /hotel/calendar-feeds?villa=<id>
export async function listFeeds(req, res) {
  const filter = { ownerId: req.owner._id }
  if (req.query.villa) filter.villa = (await ownVilla(req, req.query.villa))._id
  const feeds = await CalendarFeed.find(filter).sort({ createdAt: 1 })
  const villas = await Hotel.find({ _id: { $in: feeds.map((f) => f.villa) } }).select('name').lean()
  const name = new Map(villas.map((v) => [String(v._id), v.name]))
  res.json({ success: true, data: feeds.map((f) => ({ ...feedView(f), villaName: name.get(String(f.villa)) || '' })) })
}

// POST /hotel/villas/:id/calendar-feeds   { name, platform, url, exportLinked }
export async function createFeed(req, res) {
  const villa = await ownVilla(req)
  const b = req.body || {}
  const { feed, result } = await connectFeed({ villa, ownerId: req.owner._id, name: b.name, platform: b.platform, url: b.url, exportLinked: b.exportLinked })
  res.status(201).json({ success: true, message: 'Calendar connected', data: { ...feedView(feed), villaName: villa.name, imported: result.added || 0, conflictsChecked: true } })
}

// PATCH /hotel/calendar-feeds/:feedId   { name, platform, url, exportLinked, enabled }
export async function patchFeed(req, res) {
  const feed = await loadOwnFeed(req.owner._id, req.params.feedId)
  const villa = await villaOf(feed)
  const updated = await updateFeed(feed, villa, req.body || {})
  res.json({ success: true, data: { ...feedView(updated), villaName: villa.name } })
}

// DELETE /hotel/calendar-feeds/:feedId
export async function removeFeed(req, res) {
  const feed = await loadOwnFeed(req.owner._id, req.params.feedId)
  await deleteFeed(feed, await villaOf(feed).catch(() => null))
  res.json({ success: true })
}

// POST /hotel/calendar-feeds/:feedId/sync   "Sync Now"
export async function syncFeedNow(req, res) {
  const feed = await loadOwnFeed(req.owner._id, req.params.feedId)
  const { result, feed: after } = await syncNow(feed)
  res.json({ success: result.status !== 'failed', message: result.status === 'failed' ? result.message : 'Calendar synced', data: { result, feed: feedView(after) } })
}

// GET /hotel/villas/:id/calendar-sync/status
export async function syncStatus(req, res) {
  const villa = await ownVilla(req)
  const now = new Date()
  const feeds = (await CalendarFeed.find({ villa: villa._id }).sort({ createdAt: 1 })).map((f) => feedView(f, now))
  const enabled = feeds.filter((f) => f.status !== 'disabled')
  const times = (k) => enabled.map((f) => f[k]).filter(Boolean).map((d) => +new Date(d))
  const next = times('nextSyncAt')
  const last = times('lastSyncedAt')
  res.json({
    success: true,
    data: {
      intervalMs: env.calendarSyncIntervalMs, staleAfterMs: staleAfterMs(), limitation: LIMITATION, syncEnabled: env.calendarSyncEnabled,
      lastSyncedAt: last.length ? new Date(Math.max(...last)) : null,
      nextSyncAt: next.length ? new Date(Math.min(...next)) : null,
      importedEvents: enabled.reduce((s, f) => s + f.eventCount, 0),
      failed: feeds.filter((f) => f.health === 'error').map((f) => ({ id: f.id, name: f.name, error: f.lastError, message: f.lastErrorMessage, at: f.lastErrorAt, failures: f.consecutiveFailures })),
      stale: feeds.filter((f) => f.stale).map((f) => ({ id: f.id, name: f.name, lastSyncedAt: f.lastSyncedAt })),
      feeds,
    },
  })
}

// ---- export link -----------------------------------------------------------------------------------------

export async function exportGet(req, res) {
  res.json({ success: true, data: await getExport(await ownVilla(req)) })
}
export async function exportRegenerate(req, res) {
  res.json({ success: true, message: 'New link created. The old one no longer works, so update it on every platform that uses it.', data: await regenerateExport(await ownVilla(req)) })
}
export async function exportRevoke(req, res) {
  res.json({ success: true, message: 'Link turned off', data: await revokeExport(await ownVilla(req)) })
}

// ---- conflicts -------------------------------------------------------------------------------------------

// GET /hotel/calendar-conflicts?status=open|resolved|all&villa=<id>
export async function listConflicts(req, res) {
  const filter = { ownerId: req.owner._id }
  const status = req.query.status || 'open'
  if (status === 'open') filter.status = { $in: OPEN_CONFLICT }
  else if (status === 'resolved') filter.status = { $nin: OPEN_CONFLICT }
  else if (status !== 'all') throw badRequest('status must be open, resolved or all')
  if (req.query.villa) {
    if (!mongoose.isValidObjectId(req.query.villa)) throw notFound('Villa not found')
    filter.villa = (await ownVilla(req, req.query.villa))._id
  }
  await refreshConflicts({ ownerId: req.owner._id })
  const list = await CalendarConflict.find(filter).sort({ createdAt: -1 }).limit(100).lean()
  res.json({ success: true, data: await conflictViews(list) })
}

// GET /hotel/calendar-conflicts/count   how many need attention (for the menu badge)
export async function conflictCount(req, res) {
  res.json({ success: true, data: { count: await CalendarConflict.countDocuments({ ownerId: req.owner._id, status: { $in: OPEN_CONFLICT } }) } })
}

// POST /hotel/calendar-conflicts/:id/resolve   { action: keep_internal | cancel_internal | false_positive, note }
export async function resolve(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Conflict not found')
  const c = await resolveConflict({ conflictId: req.params.id, ownerId: req.owner._id, actor: { type: 'owner', id: req.owner._id }, action: req.body?.action, note: req.body?.note })
  const [view] = await conflictViews([c])
  res.json({ success: true, message: 'Conflict updated', data: view })
}
