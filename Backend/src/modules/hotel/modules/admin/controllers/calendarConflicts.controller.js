import mongoose from 'mongoose'
import CalendarConflict, { OPEN_CONFLICT } from '../../../models/CalendarConflict.model.js'
import { refreshConflicts, resolveConflict } from '../../../core/calendarSync/conflict.service.js'
import { conflictViews } from '../../../core/calendarSync/views.js'
import { badRequest, notFound } from '../../../utils/httpError.js'

// Admin view of calendar conflicts across every villa. The admin can resolve any of them.

// GET /admin/calendar-conflicts?status=open|resolved|all
export async function list(req, res) {
  const status = req.query.status || 'open'
  const filter = {}
  if (status === 'open') filter.status = { $in: OPEN_CONFLICT }
  else if (status === 'resolved') filter.status = { $nin: OPEN_CONFLICT }
  else if (status !== 'all') throw badRequest('status must be open, resolved or all')
  await refreshConflicts({})
  const list = await CalendarConflict.find(filter).sort({ createdAt: -1 }).limit(200).lean()
  res.json({ success: true, data: await conflictViews(list) })
}

// POST /admin/calendar-conflicts/:id/resolve   { action, note }
export async function resolve(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Conflict not found')
  const c = await resolveConflict({ conflictId: req.params.id, actor: { type: 'admin', id: req.auth.id }, action: req.body?.action, note: req.body?.note })
  const [view] = await conflictViews([c])
  res.json({ success: true, message: 'Conflict updated', data: view })
}
