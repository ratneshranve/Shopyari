import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, CalendarDays, ChevronRight } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import BackToClose from '@hotelapp/shared/components/BackToClose.jsx'
import { C } from '../home/homeUi.jsx'
import { CalendarIcon } from '../villa/Icons3D.jsx'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { addDays, addMonths, dayLabel, diffDays, formatPaise, fullDate, monthCells, monthLabel, monthStart, todayStr } from '@hotelapp/shared/utils/booking.js'

// The guest's view of the villa's calendar. It reads the same calendar the host manages (their blocks, bookings, imported
// calendars, rates), and only reaches as far ahead as the host opened it ("Show availability up to").

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// Loads the nights of a villa two months at a time, as the guest scrolls
function useCalendar(villaId) {
  const [nights, setNights] = useState({})
  const [meta, setMeta] = useState(null) // { openUntil, minNights, maxNights }
  const loaded = useRef(new Set())
  const [tick, setTick] = useState(0)

  // someone else took or freed a night: forget what was loaded and load it again
  useSocketEvent(['availability_updated', 'socket_reconnected'], (p) => {
    if (p?.villaId && p.villaId !== villaId) return
    loaded.current = new Set()
    setTick((t) => t + 1)
  })

  const ensure = useCallback((month) => {
    if (loaded.current.has(month)) return
    loaded.current.add(month).add(addMonths(month, 1))
    api.get(`/user/villas/${villaId}/availability`, { params: { from: month, to: addMonths(month, 2) } })
      .then((res) => {
        const d = res.data.data
        setMeta({ openUntil: d.openUntil, minNights: d.minNights, maxNights: d.maxNights })
        setNights((prev) => ({ ...prev, ...Object.fromEntries(d.nights.map((n) => [n.date, n])) }))
      })
      .catch(() => { loaded.current.delete(month); loaded.current.delete(addMonths(month, 1)) })
  }, [villaId])

  return { nights, meta, ensure, tick }
}

function Month({ month, nights, ensure, tick, root, cell }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    if (typeof IntersectionObserver === 'undefined') { ensure(month); return undefined }
    const watch = new IntersectionObserver((rows) => { if (rows.some((r) => r.isIntersecting)) ensure(month) }, { root: root?.current || null, rootMargin: '600px 0px' })
    watch.observe(el)
    return () => watch.disconnect()
  }, [month, ensure, tick, root])
  return (
    <section ref={ref} aria-label={monthLabel(month)}>
      <h3 className="px-5 pb-3 pt-6 text-lg font-semibold" style={{ color: C.ink }}>{monthLabel(month)}</h3>
      <div className="grid grid-cols-7 gap-y-1 px-3">
        {monthCells(month).map((d, i) => (d ? cell(d, nights[d]) : <span key={i} />))}
      </div>
    </section>
  )
}

function Sheet({ villaId, calendar, onClose, onBook }) {
  const { nights, meta, ensure, tick } = calendar
  const today = todayStr()
  const scroller = useRef(null)
  const [range, setRange] = useState({ checkIn: '', checkOut: '' })
  const { checkIn, checkOut } = range
  const minNights = meta?.minNights || 1
  const maxNights = meta?.maxNights || 30

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before }
  }, [onClose])

  const free = (d) => nights[d]?.available === true
  const rangeFree = (from, to) => { for (let d = from; d < to; d = addDays(d, 1)) if (!free(d)) return false; return true }
  const stayEnds = (d) => Boolean(checkIn) && d > checkIn && rangeFree(checkIn, d) && diffDays(checkIn, d) <= maxNights
  const canPick = (d) => d >= today && (stayEnds(d) || free(d))

  const pick = (d) => {
    if (!canPick(d)) return
    if (checkIn && d === checkIn) return setRange({ checkIn: '', checkOut: '' })
    // a later date moves the check-out
    if (stayEnds(d) && diffDays(checkIn, d) >= minNights) return setRange({ checkIn, checkOut: d })
    // a new check-in; the shortest stay is filled when it is free, so one tap is enough for a single night
    const end = addDays(d, minNights)
    setRange({ checkIn: d, checkOut: minNights <= maxNights && rangeFree(d, end) ? end : '' })
  }

  const count = checkIn && checkOut ? diffDays(checkIn, checkOut) : 0
  const total = count ? Array.from({ length: count }, (_, i) => nights[addDays(checkIn, i)]?.pricePaise || 0).reduce((a, b) => a + b, 0) : 0

  const cell = (d) => {
    const start = d === checkIn
    const end = d === checkOut
    const inside = checkIn && checkOut && d > checkIn && d < checkOut
    const ok = canPick(d)
    const edge = start || end
    return (
      <button key={d} type="button" onClick={() => pick(d)} disabled={!ok} aria-label={d} aria-pressed={edge}
        className="relative flex h-12 items-center justify-center text-[15px] font-medium disabled:cursor-default"
        style={{ background: inside || (start && checkOut) || (end && checkIn) ? C.peach : undefined, borderRadius: start && checkOut ? '9999px 0 0 9999px' : end ? '0 9999px 9999px 0' : 0 }}>
        <span className="flex h-11 w-11 items-center justify-center rounded-full"
          style={edge ? { background: C.primaryDark, color: '#fff' } : !ok ? { color: '#C4CCDA', textDecoration: d >= today ? 'line-through' : 'none' } : { color: C.ink }}>
          {Number(d.slice(8))}
        </span>
      </button>
    )
  }

  const first = monthStart(today)
  const last = monthStart(meta?.openUntil || addMonths(today, 12))
  const months = []
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m)

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Availability" className="fixed inset-0 z-[3000] flex flex-col antialiased" style={{ background: C.cream, color: C.ink }}>
      <BackToClose onClose={onClose} />
      <div className="flex items-center justify-between px-4 pb-1 pt-11 md:pt-5">
        <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full cursor-pointer hover:bg-[#F0F5FF]"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={() => setRange({ checkIn: '', checkOut: '' })} className="text-sm font-semibold underline cursor-pointer" style={{ color: C.ink }}>Clear</button>
      </div>
      <div className="px-5 pb-3 pt-1">
        <h2 className="text-2xl font-semibold" style={{ color: C.ink }}>{count ? `${count} night${count > 1 ? 's' : ''}` : checkIn ? 'Select check-out' : 'Select dates'}</h2>
        <p className="mt-1 text-sm" style={{ color: C.muted }}>
          {checkIn && checkOut ? `${dayLabel(checkIn)} - ${dayLabel(checkOut)}` : checkIn ? dayLabel(checkIn) : meta?.openUntil ? `Open for booking until ${fullDate(meta.openUntil)}` : 'Check which nights are free'}
          {minNights > 1 && !count ? ` · minimum ${minNights} nights` : ''}
        </p>
      </div>
      <div className="grid grid-cols-7 border-b px-3 pb-1 text-center text-[11px]" style={{ color: C.muted, borderColor: '#EAF0FA' }}>{DOW.map((d) => <span key={d}>{d}</span>)}</div>
      <div ref={scroller} className="flex-1 overflow-y-auto pb-6">
        {months.map((m) => <Month key={m} month={m} nights={nights} ensure={ensure} tick={tick} root={scroller} cell={cell} />)}
        {meta?.openUntil && <p className="px-5 pt-6 text-center text-xs" style={{ color: C.muted }}>The host has opened bookings until {fullDate(meta.openUntil)}.</p>}
      </div>
      <div className="safe-bottom flex items-center justify-between gap-3 border-t bg-[#F5F8FF]/95 px-5 py-3 backdrop-blur-md" style={{ borderColor: C.peach }}>
        <div>
          <p className="text-lg font-semibold underline" style={{ color: C.ink }}>{count ? formatPaise(total) : 'Add dates'}</p>
          <p className="text-xs underline" style={{ color: C.muted }}>{count ? `For ${count} night${count > 1 ? 's' : ''}` : 'to see the price'}</p>
        </div>
        <button type="button" disabled={!count} onClick={() => onBook(range)}
          className="rounded-xl px-8 py-3 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer disabled:cursor-default" style={{ background: C.primaryDark }}>
          Book now
        </button>
      </div>
    </div>,
    document.body
  )
}

// The card on the villa page: how far ahead the villa is open, and a button that opens the calendar
export default function AvailabilitySection({ villaId, onBook, asRow = false }) {
  const calendar = useCalendar(villaId)
  const [open, setOpen] = useState(false)
  const { meta, ensure } = calendar
  useEffect(() => { ensure(monthStart(todayStr())) }, [ensure, calendar.tick])
  if (asRow) {
    // the same look as the other "Things to know" rows
    return (
      <div>
        <button type="button" onClick={() => setOpen(true)} className="flex w-full gap-3 cursor-pointer">
          <CalendarIcon size={28} />
          <div className="min-w-0 flex-1 text-left">
            <p className="text-[15px] font-semibold" style={{ color: C.ink }}>Availability</p>
            <p className="text-sm" style={{ color: C.muted }}>{meta?.openUntil ? `Open for booking until ${fullDate(meta.openUntil)}` : 'See which nights are free'}</p>
            <p className="text-sm" style={{ color: C.muted }}>Check the free nights on the calendar.</p>
          </div>
          <ChevronRight className="mt-1 h-5 w-5 shrink-0" style={{ color: C.muted }} />
        </button>
        {open && <Sheet villaId={villaId} calendar={calendar} onClose={() => setOpen(false)} onBook={(range) => { setOpen(false); onBook(range) }} />}
      </div>
    )
  }
  return (
    <section>
      <div className="rounded-2xl border bg-white p-4" style={{ borderColor: '#DCE5F3' }}>
        <div className="flex items-start gap-2.5">
          <CalendarDays className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.primaryDark }} />
          <div className="min-w-0">
            <p className="font-serif-display text-base font-semibold" style={{ color: C.ink }}>Availability</p>
            <p className="mt-0.5 text-xs" style={{ color: C.muted }}>{meta?.openUntil ? `Open for booking until ${fullDate(meta.openUntil)}` : 'See which nights are free'}</p>
          </div>
        </div>
        <button type="button" onClick={() => setOpen(true)} className="mt-3 flex w-full items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer" style={{ background: C.peach, color: C.primaryDark }}>
          Check availability <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      {open && <Sheet villaId={villaId} calendar={calendar} onClose={() => setOpen(false)} onBook={(range) => { setOpen(false); onBook(range) }} />}
    </section>
  )
}
