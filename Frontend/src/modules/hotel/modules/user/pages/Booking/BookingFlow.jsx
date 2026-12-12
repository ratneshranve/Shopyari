import RefundPolicy from '@hotelapp/shared/components/RefundPolicy.jsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { CalendarDays, CalendarRange, ChevronLeft, Minus, Moon, Plus, Tag } from 'lucide-react'
import { toast } from 'sonner'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { HomeNavbar } from '../../components/home/HomeNav.jsx'
import { C } from '../../components/home/homeUi.jsx'
import { useVillaDetails } from '../../hooks/useVillaDetails.js'
import DateRangePicker from '../../components/booking/DateRangePicker.jsx'
import QuickDates from '../../components/booking/QuickDates.jsx'
import { PriceBreakdown, border } from '../../components/booking/BookingParts.jsx'
import { watchVilla } from '@hotelapp/core/realtime/socket.js'
import { useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, formatPaise, fullDate, localTimeOf, todayStr, addDays, diffDays, dayLabel } from '@hotelapp/shared/utils/booking.js'

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random())

// The three ways to book the whole villa. A type the villa does not offer stays visible but cannot be picked.
const MODE_ORDER = ['night', 'weekly', 'monthly']
const RANGE_MODES = ['night', 'weekly', 'monthly']
const MODE_INFO = {
  night: { icon: Moon, hint: () => 'Overnight stay' },
  weekly: { icon: CalendarDays, hint: (c) => `${c.minNights}+ nights` },
  monthly: { icon: CalendarRange, hint: (c) => `${c.minNights}+ nights` },
}

const rateOf = (m, c) => (m === 'night' ? c.basePricePaise : c.pricePerNightPaise)

function ModeCards({ cfg, mode, onChange }) {
  return (
    <div role="radiogroup" aria-label="Booking type" className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
      {MODE_ORDER.map((m, i) => {
        const { icon: Icon, hint } = MODE_INFO[m]
        const on = mode === m
        const offered = Boolean(cfg[m]?.enabled)
        return (
          <button key={m} type="button" role="radio" aria-checked={on} disabled={!offered} onClick={() => onChange(m)}
            className={`flex min-h-[58px] sm:min-h-[88px] flex-col items-center justify-center gap-0.5 sm:gap-1 rounded-xl sm:rounded-2xl border px-1 sm:px-2 py-2 sm:py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#003B97] disabled:cursor-not-allowed disabled:opacity-45 ${on ? 'text-white border-transparent shadow-md' : 'bg-white hover:bg-[#F0F5FF] cursor-pointer'}`}
            style={on ? { background: C.primaryDark } : border}>
            <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            <span className="text-xs sm:text-sm font-semibold leading-tight">{MODE_LABEL[m]}</span>
            {offered && rateOf(m, cfg[m]) > 0 && <span className="text-xs sm:text-sm font-bold leading-tight">{formatPaise(rateOf(m, cfg[m]))}<span className="font-normal text-[10px]">/night</span></span>}
            {offered && <span className="text-[10px] sm:text-[11px] leading-tight" style={on ? { color: 'rgba(255,255,255,0.85)' } : { color: C.muted }}>Max {cfg[m].maxNights} nights</span>}
            <span className={`${offered ? 'hidden sm:block' : ''} text-[10px] sm:text-[11px] leading-tight`} style={on ? { color: 'rgba(255,255,255,0.85)' } : { color: C.muted }}>{offered ? hint(cfg[m]) : 'Not offered'}</span>
          </button>
        )
      })}
    </div>
  )
}

function Stepper({ value, onChange, min = 1, max = 50 }) {
  return (
    <div className="inline-flex items-center gap-3">
      <button type="button" aria-label="Fewer guests" disabled={value <= min} onClick={() => onChange(value - 1)} className="w-9 h-9 rounded-full border flex items-center justify-center disabled:opacity-30 cursor-pointer" style={border}><Minus className="w-4 h-4" /></button>
      <span className="w-6 text-center font-semibold">{value}</span>
      <button type="button" aria-label="More guests" disabled={value >= max} onClick={() => onChange(value + 1)} className="w-9 h-9 rounded-full border flex items-center justify-center disabled:opacity-30 cursor-pointer" style={border}><Plus className="w-4 h-4" /></button>
    </div>
  )
}


// Pay everything now, or an advance now and the balance at check-in (online or in cash to the host)
function PlanChoice({ options, total, value, onChange }) {
  const card = (key, title, body) => (
    <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
      className="w-full text-left rounded-xl border p-3 cursor-pointer" style={value === key ? { borderColor: C.primaryDark, background: '#F0F5FF' } : border}>
      <span className="flex items-center justify-between gap-3 text-sm font-semibold"><span>{title}</span><span style={{ color: C.primaryDark }}>{body.amount}</span></span>
      <span className="block text-xs mt-0.5" style={{ color: C.muted }}>{body.text}</span>
    </button>
  )
  const p = options.partial
  return (
    <div className="space-y-2" role="radiogroup" aria-label="How to pay">
      <p className="text-sm font-semibold">How would you like to pay?</p>
      {card('full', 'Pay in full', { amount: formatPaise(total), text: 'Nothing left to pay at check-in.' })}
      {card('partial', `Pay ${p.percent}% now`, { amount: formatPaise(p.advancePaise), text: `Then ${formatPaise(p.balancePaise)} at check-in: pay online in the app, or give cash to the host.` })}
    </div>
  )
}

const PER_TEXT = { booking: 'per booking', night: 'per day' }

// Paid extras the host offers (bonfire, kitchen...): the guest ticks what they want.
// A "per day" extra also asks for which days of the stay the guest wants it.
function ExtrasPicker({ extras, chosen, onToggle, stayDays, skipped, onToggleDay }) {
  return (
    <div className="space-y-2">
      {extras.map((x) => {
        const on = chosen.includes(x.key)
        const skip = skipped[x.key] || []
        const days = stayDays.filter((d) => !skip.includes(d))
        return (
          <div key={x.key} className="rounded-xl border p-3" style={on ? { borderColor: C.primaryDark, background: '#F0F5FF' } : border}>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" className="mt-1" checked={on} onChange={() => onToggle(x.key)} />
              <span className="flex-1 min-w-0">
                <span className="flex items-center justify-between gap-3 text-sm font-semibold"><span>{x.name}</span><span style={{ color: C.primaryDark }}>{formatPaise(x.pricePaise)} <span className="font-normal text-xs" style={{ color: C.muted }}>{PER_TEXT[x.per]}</span></span></span>
                {x.description && <span className="block text-xs mt-0.5" style={{ color: C.muted }}>{x.description}</span>}
              </span>
            </label>
            {on && x.per === 'night' && (
              <div className="mt-3 pl-7">
                {stayDays.length === 0 ? (
                  <p className="text-xs" style={{ color: C.muted }}>Choose your dates to pick the days.</p>
                ) : (
                  <>
                    <p className="text-xs font-semibold mb-1.5">Which days do you want it? <span className="font-normal" style={{ color: C.muted }}>{days.length} of {stayDays.length} · {formatPaise(x.pricePaise * days.length)}</span></p>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Days for ${x.name}`}>
                      {stayDays.map((d) => {
                        const picked = !skip.includes(d)
                        return (
                          <button key={d} type="button" aria-pressed={picked} disabled={picked && days.length === 1} onClick={() => onToggleDay(x.key, d)}
                            className="rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
                            style={picked ? { background: C.primaryDark, color: '#fff', borderColor: C.primaryDark } : border}>{dayLabel(d)}</button>
                        )
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

const complete = (mode, sel) => Boolean(sel.checkIn && sel.checkOut)

export default function BookingFlow() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { villa, loading, notFound } = useVillaDetails(id)
  const cfg = villa?.booking

  const handleBackToVilla = () => {
    if (location.state?.fromVilla || (window.history.state && window.history.state.idx > 0)) {
      navigate(-1)
    } else {
      navigate(`/hotel/villas/${id}`, { replace: true })
    }
  }

  const modes = useMemo(() => (cfg ? MODE_ORDER.filter((m) => cfg[m]?.enabled) : []), [cfg])
  const [mode, setMode] = useState('')
  const [sel, setSel] = useState({})
  const [guests, setGuests] = useState(2)
  const [groupType, setGroupType] = useState('')
  const [extras, setExtras] = useState([]) // keys of the optional paid extras the guest ticked
  const [skipped, setSkipped] = useState({}) // per-day extras: the days of the stay the guest does NOT want it
  const toggleExtra = (key) => { setExtras((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key])); idemKey.current = newKey() }
  const toggleDay = (key, day) => { setSkipped((s) => { const cur = s[key] || []; return { ...s, [key]: cur.includes(day) ? cur.filter((d) => d !== day) : [...cur, day] } }); idemKey.current = newKey() }
  const [payPlan, setPayPlan] = useState('full') // 'full', or 'partial' when the admin allows paying part now
  const groupOptions = villa?.groupTypes || []
  const [coupon, setCoupon] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState('')
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const [couponError, setCouponError] = useState('') // shown under the coupon box, not under the price
  const [quoting, setQuoting] = useState(false)
  const [busy, setBusy] = useState(false)
  const idemKey = useRef(newKey())
  const couponToasted = useRef('') // the coupon the guest was already told about
  const applyCoupon = async () => {
    const code = coupon.trim().toUpperCase()
    if (!code) return toast.error('Enter a coupon code first')
    setCouponError('')
    try {
      await api.post('/user/bookings/coupon-check', { code }) // a wrong or expired code is refused here, even before dates are chosen
    } catch (err) {
      const msg = errorMessage(err)
      setAppliedCoupon(''); couponToasted.current = ''
      setCouponError(msg); toast.error(msg)
      return
    }
    if (code === appliedCoupon) return toast.success('Coupon applied successfully')
    setAppliedCoupon(code)
    // with no price to check it against yet (dates not chosen), the guest is told right away; otherwise the answer comes with the price
    if (!mode || !complete(mode, sel) || (needsGroup && !groupType)) { couponToasted.current = code; toast.success('Coupon applied. Your discount shows once you choose your dates.') }
  }

  // Back from the Offers page: the coupon that was picked is applied, and what was chosen before is put back
  const resumed = useRef(false)
  useEffect(() => {
    const st = location.state
    if (resumed.current || !modes.length || !st?.coupon) return
    resumed.current = true
    arrived.current = true
    if (st.resume?.mode && modes.includes(st.resume.mode)) { setMode(st.resume.mode); setSel(st.resume.sel || {}); setGuests(st.resume.guests || 2); if (st.resume.groupType) setGroupType(st.resume.groupType) }
    setCoupon(st.coupon)
    setAppliedCoupon(st.coupon)
  }, [modes, location.state])

  // Dates chosen in the villa's Availability calendar arrive with the visit: start on Night with them filled in
  const arrived = useRef(false)
  useEffect(() => {
    const dates = location.state?.dates
    if (arrived.current || !modes.length || !dates?.checkIn || !dates?.checkOut || !modes.includes('night')) return
    arrived.current = true
    setMode('night')
    setSel({ checkIn: dates.checkIn, checkOut: dates.checkOut, checkInTime: '', checkOutTime: '' })
  }, [modes, location.state])
  useEffect(() => { if (!mode && modes.length) setMode(modes[0]) }, [modes, mode])

  const changeMode = (m) => { setMode(m); setSel({}); setQuote(null); setQuoteError('') }
  // a quick choice (Tonight, This weekend...) is always a night stay: the booking type switches to Night and the calendar goes to those dates
  const pickQuick = (range) => { if (mode !== 'night') { setMode('night'); setQuote(null); setQuoteError('') } setSel({ ...range, checkInTime: '', checkOutTime: '' }) }
  const maxGuests = villa?.maxGuests || 50

  // Price the selection whenever it changes
  const [calendarTick, setCalendarTick] = useState(0)
  useEffect(() => { watchVilla(id); return () => watchVilla('') }, [id])
  useSocketEvent(['availability_updated', 'socket_reconnected'], (p) => { if (!p?.villaId || p.villaId === id) setCalendarTick((t) => t + 1) })
  // A villa that welcomes only one kind of group needs no choice
  useEffect(() => { if (villa?.groupTypes?.length === 1) setGroupType(villa.groupTypes[0]) }, [villa])
  const needsGroup = Boolean(villa?.groupTypes?.length)
  // the dates of the stay: each night of a stay, or the one date of a day booking
  const stayDays = useMemo(() => {
    return sel.checkIn && sel.checkOut ? Array.from({ length: Math.max(0, diffDays(sel.checkIn, sel.checkOut)) }, (_, i) => addDays(sel.checkIn, i)) : []
  }, [sel])
  // what is sent: a plain key, or { key, dates } for a per-day extra the guest wants only on some days
  const extrasPayload = extras.map((key) => {
    const x = cfg?.extras?.find((e) => e.key === key)
    const skip = skipped[key] || []
    return x?.per === 'night' && skip.length ? { key, dates: stayDays.filter((d) => !skip.includes(d)) } : key
  })
  const selKey = JSON.stringify([mode, sel, guests, groupType, extrasPayload, appliedCoupon, calendarTick])
  useEffect(() => {
    if (!mode || !complete(mode, sel) || (needsGroup && !groupType)) { setQuote(null); setQuoteError(''); return undefined }
    let alive = true
    setQuoting(true)
    setQuoteError('')
    const t = setTimeout(() => {
      api.post('/user/bookings/quote', { villaId: id, mode, selection: sel, guests, groupType: groupType || undefined, extras: extrasPayload, couponCode: appliedCoupon || undefined })
        .then((r) => {
          if (!alive) return
          setQuote(r.data.data); idemKey.current = newKey()
          if (appliedCoupon && couponToasted.current !== appliedCoupon) { couponToasted.current = appliedCoupon; toast.success('Coupon applied successfully') }
        })
        .catch((err) => {
          if (!alive) return
          const msg = errorMessage(err)
          if (appliedCoupon && /coupon/i.test(msg)) {
            // a bad coupon is not a problem with the booking: drop it so the price shows without it, and say why next to the coupon box
            setCouponError(msg); setAppliedCoupon(''); couponToasted.current = ''
            toast.error(msg)
            return
          }
          setQuote(null); setQuoteError(msg)
          if (appliedCoupon && couponToasted.current !== appliedCoupon) { couponToasted.current = appliedCoupon; toast.error(msg) }
        })
        .finally(() => alive && setQuoting(false))
    }, 250)
    return () => { alive = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey, id])

  // part payment only applies while the quote offers it
  const plan = quote?.payOptions?.partial ? payPlan : 'full'

  const submit = async () => {
    setBusy(true)
    try {
      const res = await api.post('/user/bookings', { villaId: id, mode, selection: sel, guests, groupType: groupType || undefined, extras: extrasPayload, payPlan: plan, couponCode: appliedCoupon || undefined }, { headers: { 'Idempotency-Key': idemKey.current } })
      navigate(`/hotel/bookings/${res.data.data.id}`, { replace: true })
    } catch (err) {
      toast.error(errorMessage(err))
      setBusy(false)
    }
  }

  if (loading) return <><HomeNavbar /><div className="max-w-3xl mx-auto px-4 py-10"><div className="h-64 rounded-2xl bg-[#E5EEFF] animate-pulse" /></div></>
  if (notFound || !villa) return <><HomeNavbar /><div className="max-w-md mx-auto py-24 text-center"><p className="font-semibold">This villa is not available.</p><Link to="/hotel/villas" className="underline text-sm">Browse villas</Link></div></>
  if (!modes.length) return <><HomeNavbar /><div className="max-w-md mx-auto py-24 text-center"><p className="font-semibold">This villa is not taking bookings yet.</p><button type="button" onClick={handleBackToVilla} className="underline text-sm cursor-pointer">Back to the villa</button></div></>

  const instant = cfg.confirmationMode !== 'request'
  const cover = villa.photos?.[0]?.url

  return (
    <div className="min-h-screen antialiased pb-28 lg:pb-10" style={{ background: C.cream, color: C.ink }}>
      <HomeNavbar />
      <div className="max-w-5xl mx-auto px-4 pt-11 md:pt-6">
        <button
          type="button"
          onClick={handleBackToVilla}
          className="inline-flex items-center gap-1 text-sm font-medium mb-3 cursor-pointer hover:opacity-80 transition-opacity"
          style={{ color: C.primaryDark }}
        >
          <ChevronLeft className="w-4 h-4" /> Back to the villa
        </button>
        <h1 className="app-heading">Book {villa.name}</h1>
        <p className="text-sm mt-1" style={{ color: C.muted }}>{villa.location}</p>

        <div className="mt-4 sm:mt-6 grid gap-4 sm:gap-6 lg:grid-cols-[1fr_380px] items-start">
          <div className="space-y-4 sm:space-y-6">
            <section className="space-y-3 sm:space-y-4">
              <h2 className="app-heading--compact">1. What would you like to book?</h2>
              <ModeCards cfg={cfg} mode={mode} onChange={changeMode} />
              {cfg.night?.enabled && <QuickDates villaId={id} minNights={cfg.night.minNights} maxNights={cfg.night.maxNights} value={mode === 'night' ? sel : {}} onPick={pickQuick} />}
              {RANGE_MODES.includes(mode) && (
                <DateRangePicker key={mode} villaId={id} checkIn={sel.checkIn} checkOut={sel.checkOut} minNights={cfg[mode].minNights} maxNights={cfg[mode].maxNights} ratePaise={mode === 'night' ? 0 : cfg[mode].pricePerNightPaise} checkInTime={cfg.checkInTime} checkOutTime={cfg.checkOutTime} arrival={sel.checkInTime} departure={sel.checkOutTime} onTimes={({ arrival, departure }) => setSel((s) => ({ ...s, checkInTime: arrival, checkOutTime: departure }))} otherModes={modes.filter((m) => m === 'day' || m === 'fullDayNight')} onSwitchMode={changeMode} onChange={(r) => setSel({ ...r, checkInTime: '', checkOutTime: '' })} />
              )}
              {RANGE_MODES.includes(mode) && <p className="text-xs" style={{ color: C.muted }}>You can arrive any time from {cfg.checkInTime} and must leave by {cfg.checkOutTime}. Pick your own times above once you choose the dates.</p>}
            </section>

            <section className="bg-white rounded-2xl border p-3.5 sm:p-5 space-y-2.5 sm:space-y-3" style={border}>
              <h2 className="app-heading--compact">2. Guests</h2>
              <Stepper value={Math.min(guests, maxGuests)} onChange={setGuests} max={maxGuests} />
              <p className="text-xs" style={{ color: C.muted }}>Up to {maxGuests} guests.</p>
              {needsGroup && (
                <div className="pt-2">
                  <p className="text-sm font-semibold mb-2">Who is staying?</p>
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Group type">
                    {groupOptions.map((g) => (
                      <button key={g} type="button" role="radio" aria-checked={groupType === g} onClick={() => setGroupType(g)}
                        className="rounded-xl border px-4 py-2 text-sm font-semibold cursor-pointer"
                        style={groupType === g ? { background: C.primaryDark, color: '#fff', borderColor: C.primaryDark } : border}>{g}</button>
                    ))}
                  </div>
                  {!groupType && <p className="text-xs mt-1.5" style={{ color: C.muted }}>Choose one to see the price. This villa welcomes {groupOptions.join(', ')}.</p>}
                </div>
              )}
            </section>

            {cfg.extras?.length > 0 && (
              <section className="bg-white rounded-2xl border p-3.5 sm:p-5 space-y-2.5" style={border}>
                <h2 className="app-heading--compact">Extras</h2>
                <p className="text-xs" style={{ color: C.muted }}>Optional add-ons from the host. You pay for them at the villa, not now.</p>
                <ExtrasPicker extras={cfg.extras} chosen={extras} onToggle={toggleExtra} stayDays={stayDays} skipped={skipped} onToggleDay={toggleDay} />
              </section>
            )}

            <section className="bg-white rounded-2xl border p-3.5 sm:p-5 space-y-2.5 sm:space-y-3" style={border}>
              <h2 className="app-heading--compact flex items-center gap-2"><Tag className="w-4 h-4" /> Coupon</h2>
              <div className="flex gap-2">
                <input value={coupon} onChange={(e) => { setCoupon(e.target.value); setCouponError('') }} onKeyDown={(e) => { if (e.key === 'Enter') applyCoupon() }} placeholder="Enter code" autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false} className="flex-1 uppercase rounded-xl border bg-white px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#003B97]/40" style={border} />
                <button type="button" onClick={applyCoupon} className="rounded-xl border px-4 text-sm font-semibold cursor-pointer" style={border}>Apply</button>
              </div>
              {couponError && <p role="alert" className="text-sm text-red-600">{couponError}</p>}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <Link to="/hotel/offers" state={{ applyTo: location.pathname, resume: { mode, sel, guests, groupType } }} className="inline-block text-xs font-semibold underline" style={{ color: C.primaryDark }}>View all coupons &amp; offers</Link>
                {appliedCoupon && <button type="button" className="text-xs font-semibold text-red-600 underline cursor-pointer" onClick={() => { setAppliedCoupon(''); setCoupon(''); couponToasted.current = ''; toast.success('Coupon removed') }}>Remove {appliedCoupon}</button>}
              </div>
            </section>

          </div>

          <aside className="lg:sticky lg:top-24 bg-white rounded-2xl border p-5 space-y-4" style={border}>
            <div className="flex gap-3">
              {cover && <img src={assetUrl(cover)} alt="" className="w-20 h-16 rounded-xl object-cover" />}
              <div className="min-w-0">
                <p className="font-semibold leading-tight truncate">{villa.name}</p>
                <p className="text-xs" style={{ color: C.muted }}>{MODE_LABEL[mode]}{sel.checkIn && sel.checkOut ? ` · ${fullDate(sel.checkIn)}, ${quote ? localTimeOf(quote.startAt) : cfg.checkInTime} → ${fullDate(sel.checkOut)}, ${quote ? localTimeOf(quote.endAt) : cfg.checkOutTime}` : ''}{sel.date ? ` · ${fullDate(sel.date)}` : ''}</p>
              </div>
            </div>

            {quoting && <p className="text-sm" style={{ color: C.muted }}>Calculating price…</p>}
            {quoteError && <p role="alert" className="text-sm text-red-600">{quoteError}</p>}
            {!quote && !quoting && !quoteError && <p className="text-sm" style={{ color: C.muted }}>Choose your dates to see the price.</p>}
            {quote && <PriceBreakdown pricing={quote.pricing} />}
            {quote?.atVilla?.items.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1.5 text-sm text-amber-900">
                <p className="font-semibold">Pay at the villa (not charged now)</p>
                {quote.atVilla.items.map((x) => (
                  <p key={x.key} className="flex justify-between gap-3 text-xs">
                    <span>{x.name}{x.qty > 1 ? ` (${x.qty} days)` : ''}{x.gstPaise ? `, incl. ${x.gstRate}% GST` : ''}</span>
                    <span className="shrink-0 font-semibold">{x.amountPaise ? formatPaise(x.amountPaise + x.gstPaise) : 'Free'}</span>
                  </p>
                ))}
                <p className="flex justify-between border-t border-amber-200 pt-1.5 font-semibold"><span>Total at the villa</span><span>{formatPaise(quote.atVilla.totalPaise)}</span></p>
                <p className="text-xs">Give this to the host in cash between check-in and check-out. The host accepts these first.</p>
              </div>
            )}
            {quote?.payOptions?.partial && <PlanChoice options={quote.payOptions} total={quote.pricing.totalPaise} value={plan} onChange={(p) => { setPayPlan(p); idemKey.current = newKey() }} />}
            {quote && !quote.available && <p role="alert" className="text-sm text-red-600">Sorry, that time was just taken. Please choose another.</p>}

            <button type="button" onClick={submit} disabled={!quote || !quote.available || busy}
              className="w-full rounded-full py-3 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer" style={{ background: C.primaryDark }}>
              {busy ? 'Please wait…' : instant ? (plan === 'partial' ? `Pay ${formatPaise(quote.payOptions.partial.advancePaise)} now` : 'Continue to payment') : 'Send booking request'}
            </button>
            <p className="text-xs text-center" style={{ color: C.muted }}>
              {instant ? 'Your dates are held for a short time while you pay.' : 'The host will reply soon. You pay only after they accept.'}
            </p>
            {villa.policies?.refund && <RefundPolicy policy={villa.policies.refund} compact />}
          </aside>
        </div>
      </div>
    </div>
  )
}
