import { useEffect, useState } from 'react'
import api from '@hotelapp/services/api/axios.js'
import { C } from '../home/homeUi.jsx'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { addDays, diffDays, todayStr, weekdayOf } from '@hotelapp/shared/utils/booking.js'

// "Flexible on dates? Check availability for": one tap picks Tonight, Tomorrow, This weekend or Next weekend as a NIGHT stay
// (the booking type switches to Night, whichever one was open) and the calendar moves to those dates. A weekend is the Saturday
// and Sunday nights: check in on Saturday, check out on Monday. Each card also says whether those nights are still free.
const border = { borderColor: '#DCE5F3' }
const dm = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** The four choices, counted from `today` (YYYY-MM-DD). */
export function nightPresets(today = todayStr()) {
  const day = weekdayOf(today) // 0 = Sunday ... 6 = Saturday
  // the weekend that is coming: the next Saturday (today if it is Saturday); on a Sunday only tonight is left of it
  const start = addDays(today, day === 0 ? 0 : 6 - day)
  const end = (from) => addDays(from, weekdayOf(from) === 0 ? 1 : 2)
  const next = day === 0 ? addDays(today, 6) : addDays(start, 7)
  return [
    { key: 'tonight', label: 'Tonight', checkIn: today, checkOut: addDays(today, 1) },
    { key: 'tomorrow', label: 'Tomorrow', checkIn: addDays(today, 1), checkOut: addDays(today, 2) },
    { key: 'weekend', label: 'This weekend', checkIn: start, checkOut: end(start) },
    { key: 'next-weekend', label: 'Next weekend', checkIn: next, checkOut: end(next) },
  ]
}

// `value` is the stay now chosen ({ checkIn, checkOut }), or empty when another booking type is open
export default function QuickDates({ villaId, minNights = 1, maxNights = 365, value, onPick }) {
  const [free, setFree] = useState(null) // date -> whether that night can be booked
  const [tick, setTick] = useState(0)
  useSocketEvent(['availability_updated', 'socket_reconnected'], (p) => { if (!p?.villaId || p.villaId === villaId) setTick((t) => t + 1) })

  useEffect(() => {
    let alive = true
    const from = todayStr()
    api.get(`/user/villas/${villaId}/availability`, { params: { from, to: addDays(from, 21) } })
      .then((res) => alive && setFree(Object.fromEntries(res.data.data.nights.map((n) => [n.date, n.available === true]))))
      .catch(() => alive && setFree({}))
    return () => { alive = false }
  }, [villaId, tick])

  // why a choice cannot be used: too short or too long for this villa, or a night in it is taken
  const problem = (p) => {
    const n = diffDays(p.checkIn, p.checkOut)
    if (n < minNights) return `Minimum ${minNights} nights`
    if (n > maxNights) return `Maximum ${maxNights} nights`
    if (free) for (let d = p.checkIn; d < p.checkOut; d = addDays(d, 1)) if (free[d] === false) return 'Not available'
    return ''
  }

  return (
    <div>
      <p className="text-sm font-semibold mb-2">Flexible on dates? Check availability for:</p>
      <div className="grid grid-cols-2 gap-2.5">
        {nightPresets().map((p) => {
          const why = problem(p)
          const on = value?.checkIn === p.checkIn && value?.checkOut === p.checkOut
          return (
            <button key={p.key} type="button" disabled={Boolean(why)} aria-pressed={on} onClick={() => onPick({ checkIn: p.checkIn, checkOut: p.checkOut })}
              className="rounded-2xl border px-3 py-3 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              style={on ? { background: C.primaryDark, color: '#fff', borderColor: C.primaryDark } : border}>
              <span className="block text-sm font-semibold">{p.label}</span>
              <span className="block text-xs mt-0.5" style={on ? { color: 'rgba(255,255,255,0.85)' } : { color: C.muted }}>{dm(p.checkIn)} – {dm(p.checkOut)}</span>
              {why && <span className="block text-[11px] mt-0.5 font-semibold text-red-600">{why}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
