import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { formatPaise } from '@hotelapp/shared/utils/booking.js'
import { C } from '../home/homeUi.jsx'
import { border } from './BookingParts.jsx'

// Add-ons: chosen while booking or asked for during the stay; the host accepts and is paid in cash at the villa.
const STATUS = { Requested: 'Waiting for the host', Accepted: 'Accepted: pay the host in cash', Collected: 'Paid in cash', Rejected: 'Declined by the host', Cancelled: 'Cancelled' }
const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function Offer({ x, busy, onAdd }) {
  const [days, setDays] = useState([])
  const perDay = x.per === 'night'
  const amount = x.pricePaise * (perDay ? days.length : 1)
  const total = amount + Math.round((amount * (x.gstRate || 0)) / 100)
  const toggle = (d) => setDays((list) => (list.includes(d) ? list.filter((v) => v !== d) : [...list, d]))
  return (
    <div className="rounded-xl border p-3 space-y-2" style={border}>
      <div className="flex items-start justify-between gap-3 text-sm">
        <div className="min-w-0">
          <p className="font-semibold">{x.name}</p>
          <p className="text-xs" style={{ color: C.muted }}>{formatPaise(x.pricePaise)} {perDay ? 'per day' : 'once'}{x.gstRate ? ` + ${x.gstRate}% GST` : ''}{x.description ? ` · ${x.description}` : ''}</p>
        </div>
        <button type="button" disabled={busy || (perDay && !days.length)} onClick={() => onAdd(x.key, perDay ? days : undefined).then((ok) => ok && setDays([]))} className="shrink-0 rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer" style={{ background: C.primaryDark }}>
          Add{total ? ` · ${formatPaise(total)}` : ''}
        </button>
      </div>
      {perDay && (
        <div className="flex flex-wrap gap-2">
          {x.days.map((d) => (
            <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => toggle(d)} className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${days.includes(d) ? 'bg-[#E5EEFF]' : ''}`} style={border}>{dayText(d)}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function StayAddOns({ bookingId }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const url = `/user/bookings/${bookingId}/addons`
  const load = useCallback(() => api.get(url).then((r) => setData(r.data.data)).catch(() => {}), [url])
  useEffect(() => { load() }, [load])
  useSocketEvent(BOOKING_EVENTS, (p) => { if (!p?.bookingId || p.bookingId === bookingId) load() })

  const send = async (path, body) => {
    setBusy(true)
    try {
      const res = await api.post(path, body)
      setData(res.data.data)
      toast.success(res.data.message)
      return true
    } catch (err) {
      toast.error(errorMessage(err))
      load()
      return false
    } finally { setBusy(false) }
  }

  if (!data || (!data.offered.length && !data.requests.length)) return null
  return (
    <section className="bg-white rounded-2xl border p-5 space-y-3" style={border}>
      <h2 className="app-heading--compact">Add-ons</h2>
      {data.requests.some((r) => ['Requested', 'Accepted'].includes(r.status)) && <p className="rounded-xl bg-amber-50 p-3 text-xs font-semibold text-amber-800">Not charged online. Pay the host at the villa, between check-in and check-out.</p>}
      {data.offered.length > 0 && <p className="text-xs" style={{ color: C.muted }}>Paid in cash to the host once they accept.</p>}
      {data.offered.map((x) => <Offer key={x.key} x={x} busy={busy} onAdd={(key, dates) => send(url, { key, dates })} />)}
      {data.requests.map((r) => (
        <div key={r.id} className="flex items-start justify-between gap-3 border-t pt-3 text-sm" style={border}>
          <div className="min-w-0">
            <p className="font-semibold">{r.name} · {formatPaise(r.totalPaise)}</p>
            <p className="text-xs" style={{ color: C.muted }}>{r.dates.length ? `${r.dates.map(dayText).join(', ')} · ` : ''}{r.gstPaise ? `includes ${formatPaise(r.gstPaise)} GST · ` : ''}{STATUS[r.status]}</p>
          </div>
          {r.status === 'Requested' && <button type="button" disabled={busy} onClick={() => send(`${url}/${r.id}/cancel`)} className="shrink-0 text-xs font-semibold text-red-600 cursor-pointer">Cancel</button>}
        </div>
      ))}
    </section>
  )
}
