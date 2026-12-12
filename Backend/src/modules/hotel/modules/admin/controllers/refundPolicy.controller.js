import Settings from '../../../models/Settings.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import { badRequest } from '../../../utils/httpError.js'
import { currentPolicy, publicPolicy } from '../../user/services/refund.policy.js'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const isDay = (d) => DATE.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d)
const list = (value, name, max) => {
  if (!Array.isArray(value) || value.length > max) throw badRequest(`${name} must be a list of up to ${max}`)
  return value
}

function readPolicy(body) {
  const seen = new Set()
  const slabs = list(body.slabs, 'Refund slabs', 10).map((s) => {
    const unit = s?.unit === 'hours' ? 'hours' : 'days'
    const value = Number(s?.value)
    const percent = Number(s?.percent)
    const max = unit === 'hours' ? 8760 : 365
    if (s?.value === '' || !Number.isInteger(value) || value < 0 || value > max) throw badRequest(`Each slab needs a whole number of ${unit} from 0 to ${max}`)
    if (s?.percent === '' || !Number.isFinite(percent) || percent < 0 || percent > 100) throw badRequest('Each slab needs a refund from 0 to 100%')
    const hours = unit === 'hours' ? value : value * 24
    if (seen.has(hours)) throw badRequest('Two slabs have the same time before check-in')
    seen.add(hours)
    return { value, unit, percent }
  })
  const blackouts = list(body.blackouts || [], 'Blackout periods', 30).map((b) => {
    const name = String(b?.name || '').trim().slice(0, 60)
    const from = String(b?.from || '')
    const to = String(b?.to || '')
    const yearly = b?.yearly === true
    if (!name) throw badRequest('Each blackout period needs a name')
    if (!isDay(from) || !isDay(to)) throw badRequest(`Choose both dates for "${name}"`)
    // a yearly period may run over the new year, a one-time one must end after it starts
    if (!yearly && to < from) throw badRequest(`"${name}" ends before it starts`)
    return { name, from, to, yearly }
  })
  const notes = list(body.notes || [], 'Notes', 10).map((n) => String(n || '').trim().slice(0, 200)).filter(Boolean)
  return { slabs, blackouts, notes }
}

const view = (s) => {
  const policy = currentPolicy(s)
  return { ...policy, preview: publicPolicy(policy) }
}

// GET /admin/refund-policy
export async function getRefundPolicy(req, res) {
  res.json({ success: true, data: view(await Settings.get()) })
}

// PUT /admin/refund-policy   { slabs, blackouts, notes }   applies to bookings made from now on
export async function saveRefundPolicy(req, res) {
  const policy = readPolicy(req.body || {})
  const s = await Settings.get()
  s.refundPolicy = policy
  s.markModified('refundPolicy')
  await s.save()
  audit({ actorType: 'admin', actorId: req.auth.id, action: 'settings.refund_policy_saved', targetType: 'Settings', targetId: s._id, meta: policy })
  res.json({ success: true, message: 'Refund rules saved', data: view(s) })
}
