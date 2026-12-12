import Select from '../common/Select.jsx'
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import { C } from '../home/homeUi.jsx'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, addDays, addMonths, dayLabel, diffDays, localTimeOf, monthCells, monthLabel, monthStart, todayStr } from '@hotelapp/shared/utils/booking.js'

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const fromMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const fmt12 = (t) => { const h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'AM' : 'PM'}` }
// Every half hour from..to, plus the exact limits themselves
const timeOptions = (from, to) => {
  const out = new Set([from, to])
  for (let m = Math.ceil(toMin(from) / 30) * 30; m <= toMin(to); m += 30) out.add(fromMin(m))
  return [...out].filter((t) => toMin(t) >= toMin(from) && toMin(t) <= toMin(to)).sort()
}
const short = (paise) => {
  const r = Math.round(paise / 100)
  return r >= 1000 ? `${Math.round(r / 100) / 10}k`.replace('.0k', 'k') : String(r)
}

// Pick check-in and check-out on a month calendar. Nights that are taken, blocked or too soon are greyed out,
// and a range can only be completed across free nights. The server checks everything again when booking.
export default function DateRangePicker({ villaId, checkIn, checkOut, onChange, minNights = 1, maxNights = 365, checkInTime = '12:00', checkOutTime = '11:00', arrival = '', departure = '', onTimes, otherModes = [], onSwitchMode, ratePaise = 0 }) {
  const [month, setMonth] = useState(() => monthStart(checkIn || todayStr()))
  const [nights, setNights] = useState({}) // date -> { available, pricePaise }
  const [loading, setLoading] = useState(false)
  const today = todayStr()
  const [tick, setTick] = useState(0)
  // Nights taken or freed by someone else show up without a refresh
  useSocketEvent(['availability_updated', 'socket_reconnected'], (p) => { if (!p?.villaId || p.villaId === villaId) setTick((t) => t + 1) })

  useEffect(() => {
    let alive = true
    const from = month
    const to = addMonths(month, 2)
    setLoading(true)
    api.get(`/user/villas/${villaId}/availability`, { params: { from, to } })
      .then((res) => {
        if (!alive) return
        setNights((prev) => ({ ...prev, ...Object.fromEntries(res.data.data.nights.map((n) => [n.date, n])) }))
      })
      .catch(() => {})
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [villaId, month, tick])

  // a quick choice (Tonight, This weekend...) can be in another month: the calendar goes to it
  useEffect(() => { if (checkIn) setMonth((m) => (checkIn >= m && checkIn < addMonths(m, 1) ? m : monthStart(checkIn))) }, [checkIn])

  const free = (d) => nights[d]?.available === true
  // Every night from `from` up to (not including) `to` is free
  const rangeFree = (from, to) => {
    for (let d = from; d < to; d = addDays(d, 1)) if (!free(d)) return false
    return true
  }

  // A date is pickable as a later check-out of the stay being chosen, or as a new check-in
  const stayEnds = (d) => Boolean(checkIn) && d > checkIn && rangeFree(checkIn, d) && diffDays(checkIn, d) <= maxNights
  const canPick = (d) => d >= today && (stayEnds(d) || free(d))

  // Choosing a check-in also fills the shortest stay (one night for Night, 7 for Weekly...) when it is free, so one tap is
  // enough for a single night. Tapping a later date moves the check-out.
  const startAt = (d) => {
    const end = addDays(d, Math.max(1, minNights))
    return onChange({ checkIn: d, checkOut: minNights <= maxNights && rangeFree(d, end) ? end : '' })
  }
  const pick = (d) => {
    if (!canPick(d)) return
    if (checkIn && d === checkIn) return onChange({ checkIn: '', checkOut: '' })
    if (stayEnds(d) && diffDays(checkIn, d) >= Math.max(1, minNights)) return onChange({ checkIn, checkOut: d })
    return startAt(d)
  }

  // Tonight: the server says whether it can still be booked, and from what time the guest could arrive
  const tonight = nights[today]
  const sameDayClosed = tonight && !tonight.available
  const sameDayOpen = tonight?.available && tonight.lateArrival
  const cells = useMemo(() => monthCells(month), [month])
  const canGoBack = month > monthStart(today)

  return (
    <div className="rounded-2xl border bg-white p-3.5" style={{ borderColor: '#DCE5F3' }}>
      <div className="flex items-center justify-between mb-2">
        <button type="button" disabled={!canGoBack} onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month" className="w-8 h-8 rounded-full border flex items-center justify-center disabled:opacity-30 cursor-pointer" style={{ borderColor: '#DCE5F3' }}><ChevronLeft className="w-4 h-4" /></button>
        <p className="text-sm font-semibold">{monthLabel(month)}{loading && <span className="ml-2 text-xs font-normal" style={{ color: C.muted }}>updating…</span>}</p>
        <button type="button" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month" className="w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer" style={{ borderColor: '#DCE5F3' }}><ChevronRight className="w-4 h-4" /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] font-semibold mb-1" style={{ color: C.muted }}>{DOW.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d, i) => {
          if (!d) return <span key={i} />
          const start = d === checkIn
          const end = d === checkOut
          const inside = checkIn && checkOut && d > checkIn && d < checkOut
          const ok = canPick(d)
          return (
            <button key={d} type="button" onClick={() => pick(d)} disabled={!ok} aria-pressed={start || end} aria-label={d}
              className={`h-12 flex flex-col items-center justify-center text-sm transition-colors ${start || end ? 'rounded-xl text-white font-semibold' : inside ? 'font-medium' : ok ? 'rounded-xl hover:bg-[#F0F5FF] cursor-pointer' : 'text-gray-300 line-through'}`}
              style={start || end ? { background: C.primaryDark } : inside ? { background: C.peach } : undefined}>
              <span>{Number(d.slice(8))}</span>
              {nights[d]?.available && !(start || end) && <span className="text-[9px] leading-none" style={{ color: C.muted }}>{short(ratePaise || nights[d].pricePaise)}</span>}
            </button>
          )
        })}
      </div>
      {checkIn && checkOut && onTimes && (() => {
        const earliest = nights[checkIn]?.lateArrival ? localTimeOf(nights[checkIn].arriveFrom) : checkInTime
        const arrivals = timeOptions(earliest, '23:45')
        const departures = timeOptions('00:00', checkOutTime)
        return (
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <label className="rounded-xl p-2.5 block" style={{ background: C.peach }}>
              <span className="block" style={{ color: C.muted }}>Your check-in time</span>
              <Select value={arrival || earliest} onChange={(e) => onTimes({ arrival: e.target.value, departure: departure || checkOutTime })} className="mt-1 w-full rounded-lg border bg-white px-2 py-1.5 text-sm font-semibold" style={{ borderColor: '#DCE5F3' }}>
                {arrivals.map((t) => <option key={t} value={t}>{fmt12(t)}</option>)}
              </Select>
              <span className="mt-1 block" style={{ color: C.muted }}>{dayLabel(checkIn)} · earliest {fmt12(earliest)}</span>
            </label>
            <label className="rounded-xl p-2.5 block" style={{ background: C.peach }}>
              <span className="block" style={{ color: C.muted }}>Your check-out time</span>
              <Select value={departure || checkOutTime} onChange={(e) => onTimes({ arrival: arrival || earliest, departure: e.target.value })} className="mt-1 w-full rounded-lg border bg-white px-2 py-1.5 text-sm font-semibold" style={{ borderColor: '#DCE5F3' }}>
                {departures.map((t) => <option key={t} value={t}>{fmt12(t)}</option>)}
              </Select>
              <span className="mt-1 block" style={{ color: C.muted }}>{dayLabel(checkOut)} · latest {fmt12(checkOutTime)}</span>
            </label>
          </div>
        )
      })()}
      {checkIn && !(checkOut && onTimes) && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl p-2.5" style={{ background: C.peach }}><p style={{ color: C.muted }}>Check-in</p><p className="font-semibold">{dayLabel(checkIn)}</p><p>from {nights[checkIn]?.lateArrival ? localTimeOf(nights[checkIn].arriveFrom) : checkInTime}</p></div>
          <div className="rounded-xl p-2.5" style={{ background: checkOut ? C.peach : '#F0F5FF' }}><p style={{ color: C.muted }}>Check-out</p><p className="font-semibold">{checkOut ? dayLabel(checkOut) : 'Pick a date'}</p><p>{checkOut ? `by ${checkOutTime}` : ''}</p></div>
        </div>
      )}
      {sameDayOpen && month === monthStart(today) && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800">
          <p className="font-semibold">You can still book tonight</p>
          <p>Check-in for today is possible from <b>{localTimeOf(tonight.arriveFrom)}</b> (instead of {checkInTime}). Check-out stays at {checkOutTime} the next day, so you get the rest of the night.</p>
        </div>
      )}
      {sameDayClosed && month === monthStart(today) && (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
          <p className="font-semibold">Tonight is not available</p>
          <p>It is too late to check in today, or tonight is already booked. The earliest night is tomorrow.</p>
          {otherModes.length > 0 && <p className="mt-1">Want something today? <button type="button" className="font-semibold underline cursor-pointer" onClick={() => onSwitchMode(otherModes[0])}>Try {otherModes.map((m) => MODE_LABEL[m]).join(' or ')}</button>.</p>}
        </div>
      )}
      <p className="mt-2 text-[11px]" style={{ color: C.muted }}>
        {!checkIn ? 'Choose your check-in date' : !checkOut ? 'Now choose your check-out date' : `${diffDays(checkIn, checkOut)} night${diffDays(checkIn, checkOut) > 1 ? 's' : ''} selected. Tap a later date for a longer stay.`}
        {minNights > 1 && ` · minimum ${minNights} nights`}
      </p>
    </div>
  )
}
