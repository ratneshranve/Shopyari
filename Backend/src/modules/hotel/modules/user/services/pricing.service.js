import { HttpError, badRequest } from '../../../utils/httpError.js'
import { percentOf, formatInr } from '../../../utils/money.js'
import { DEFAULT_TZ, addDays, diffDays, eachDate, fromMinutes, isDateStr, isTimeStr, toMinutes, utcToZoned, weekdayOf, zonedToUtc } from '../../../utils/time.js'

// Turns a guest's selection (mode + dates / slot) into the exact interval and price. Pure functions:
// the villa, its price rules and the settings are passed in, so the result is the same everywhere
// (quote, hold, payment order) and easy to test. The client never supplies a price.

// What a guest can book: night, weekly and monthly stays. Each is a date range (a number of nights picked on the calendar),
// from the arrival time the guest picks (never before the villa's check-in time) to the departure time they pick (never after check-out).
const MODES = ['night', 'weekly', 'monthly']
const RANGE_MODES = ['night', 'weekly', 'monthly']
export const isMode = (m) => MODES.includes(m)

const enabled = (villa, mode) => Boolean(villa.bookingModes?.[mode]?.enabled)

// How many nights a stay may have: the host's own maximum for that booking type, but never more than the days the host has
// opened the calendar for ("show availability up to"). A calendar open for 30 days means at most 30 nights.
export const effectiveMaxNights = (villa, mode, fallback = 365) => Math.min(villa.bookingModes?.[mode]?.maxNights || fallback, villa.maxAdvanceDays || 365)

// Price rules are { startDate, endDate (inclusive), nightPricePaise?, adjustPct? }; the first match wins
function ruleFor(rules, date) {
  return rules.find((r) => r.startDate <= date && date <= r.endDate) || null
}
const nightsLabel = (rate, n) => `${formatInr(rate)} x ${n} night${n > 1 ? 's' : ''}`
const adjust = (paise, pct) => (pct ? Math.max(0, paise + percentOf(paise, pct)) : paise)

export function nightlyRate(villa, rules, date) {
  const p = villa.pricing || {}
  const base = p.basePricePaise || Math.round((villa.startingPrice || 0) * 100)
  const weekday = weekdayOf(date)
  const isWeekend = weekday === 6 || weekday === 0 // Saturday and Sunday night
  const normal = isWeekend && p.weekendPricePaise ? p.weekendPricePaise : base
  const rule = ruleFor(rules, date)
  if (!rule) return normal
  if (rule.nightPricePaise != null) return adjust(rule.nightPricePaise, rule.adjustPct)
  return adjust(normal, rule.adjustPct)
}

const QUARTER = 15 * 60 * 1000

/**
 * When a night that starts on `date` begins. Normally at the villa's check-in time. Booking tonight after that
 * time has gone is still allowed (same-day booking): the stay runs from now (rounded up to a quarter of an hour)
 * until the normal check-out time. No extra time is given: the guest
 * only gets what is left of the night, and it must start before midnight.
 * Returns { startAt, late }; late = true for such a same-day arrival, startAt = null when tonight is out of reach.
 */
export function nightStart(villa, date, now = new Date()) {
  const tz = villa.timezone || DEFAULT_TZ
  const usual = zonedToUtc(date, villa.checkInTime || '12:00', tz)
  if (usual.getTime() >= now.getTime()) return { startAt: usual, late: false }
  if (villa.allowSameDay === false || utcToZoned(now, tz).date !== date) return { startAt: usual, late: false }
  const earliest = new Date(Math.ceil(now.getTime() / QUARTER) * QUARTER)
  const midnight = zonedToUtc(addDays(date, 1), '00:00', tz)
  if (earliest >= midnight) return { startAt: null, late: true }
  return { startAt: earliest, late: true }
}

// The start / end instants of a selection, or a 400 when the selection does not make sense for this villa
export function resolveSelection(villa, mode, sel = {}, now = new Date()) {
  if (!isMode(mode)) throw badRequest('Choose a booking type: night, weekly or monthly')
  if (!enabled(villa, mode)) throw badRequest('This villa does not offer that booking type')
  const tz = villa.timezone || DEFAULT_TZ

  if (RANGE_MODES.includes(mode)) {
    const { checkIn, checkOut } = sel
    if (!isDateStr(checkIn) || !isDateStr(checkOut)) throw badRequest('Choose your check-in and check-out dates')
    const nights = diffDays(checkIn, checkOut)
    if (nights < 1) throw badRequest('Check-out must be after check-in')
    const { minNights = 1 } = villa.bookingModes[mode]
    const maxNights = effectiveMaxNights(villa, mode)
    if (nights < minNights) throw badRequest(`Minimum stay is ${minNights} night${minNights > 1 ? 's' : ''}`)
    if (nights > maxNights) throw badRequest(`Maximum stay is ${maxNights} nights`)
    // every night of the stay must fall inside the days the host has opened
    const ahead = (villa.maxAdvanceDays || 365) * 24 * 60 * 60 * 1000
    if (zonedToUtc(addDays(checkOut, -1), villa.checkInTime || '12:00', tz).getTime() > now.getTime() + ahead) throw badRequest(`Bookings are open up to ${villa.maxAdvanceDays || 365} days ahead. Please choose earlier dates.`)
    const begin = nightStart(villa, checkIn, now)
    if (begin.late && !begin.startAt) throw badRequest('It is too late to check in tonight. Please choose tomorrow or later.')
    let startAt = begin.startAt
    let endAt = zonedToUtc(checkOut, villa.checkOutTime || '11:00', tz)
    // The guest may choose a later arrival and an earlier departure, never extra time beyond the villa's own times
    if (sel.checkInTime !== undefined && sel.checkInTime !== '') {
      if (!isTimeStr(sel.checkInTime)) throw badRequest('Choose a valid check-in time')
      const want = zonedToUtc(checkIn, sel.checkInTime, tz)
      if (want < startAt) throw badRequest(`Check-in is possible from ${utcToZoned(startAt, tz).time}`)
      startAt = want
    }
    if (sel.checkOutTime !== undefined && sel.checkOutTime !== '') {
      if (!isTimeStr(sel.checkOutTime)) throw badRequest('Choose a valid check-out time')
      const want = zonedToUtc(checkOut, sel.checkOutTime, tz)
      if (want > endAt) throw badRequest(`Check-out is by ${utcToZoned(endAt, tz).time}`)
      endAt = want
    }
    if (endAt <= startAt) throw badRequest('Check-out must be after check-in')
    return {
      mode, nights, tz,
      startAt,
      endAt,
      slot: { date: checkIn },
      lateArrival: begin.late,
    }
  }
}

// How close to now a start may be, and how far ahead
export function assertBookable(villa, startAt, now = new Date()) {
  if (startAt.getTime() < now.getTime()) throw badRequest('That time has already passed')
  const ahead = (villa.maxAdvanceDays || 365) * 24 * 60 * 60 * 1000
  if (startAt.getTime() > now.getTime() + ahead) throw badRequest(`Bookings open up to ${villa.maxAdvanceDays || 365} days ahead`)
}

export function couponDiscount(coupon, basePaise, now = new Date()) {
  if (!coupon || coupon.status !== 'Active' || coupon.validTill < now) throw badRequest('This coupon is not valid')
  const value = coupon.discountType === 'percent' ? percentOf(basePaise, coupon.discountValue) : Math.round(coupon.discountValue * 100)
  return Math.min(value, basePaise)
}

/**
 * Full price breakdown for a selection. All amounts are whole paise.
 * Returns the interval too, so the caller reserves exactly what was priced.
 */
// `wanted` is a list of add-on keys, or { key, dates } for a "per day" add-on the guest wants only on some days.
// `days` are the dates of the stay (each night of a stay; the one date of a day booking). Without `dates`, a per-day add-on covers every day.
export function priceExtras(offered = [], wanted = [], { days = [] } = {}) {
  const asked = new Map()
  for (const w of Array.isArray(wanted) ? wanted : []) {
    const key = String(typeof w === 'object' && w ? w.key : w)
    asked.set(key, typeof w === 'object' && w && Array.isArray(w.dates) ? w.dates.map(String) : null)
  }
  const known = new Set(offered.map((x) => x.key))
  for (const key of asked.keys()) if (!known.has(key)) throw badRequest('One of the extras you chose is not offered by this villa')
  const chosen = []
  for (const x of offered) {
    if (!asked.has(x.key)) continue // every add-on is the guest's choice
    const perDay = x.per === 'night'
    let dates = []
    if (perDay) {
      const picked = asked.get(x.key)
      dates = picked ? [...new Set(picked)].filter((d) => days.includes(d)).sort() : [...days]
      if (picked && dates.length !== new Set(picked).size) throw badRequest(`Choose days within your stay for ${x.name}`)
      if (!dates.length) throw badRequest(`Choose at least one day for ${x.name}`)
    }
    const qty = perDay ? dates.length : 1
    const amountPaise = x.pricePaise * qty
    const gstRate = x.gstRate || 0
    chosen.push({ key: x.key, name: x.name, per: x.per || 'booking', qty, ...(perDay ? { dates } : {}), unitPaise: x.pricePaise, amountPaise, gstRate, gstPaise: percentOf(amountPaise, gstRate) })
  }
  return { chosen, extrasPaise: chosen.reduce((sum, x) => sum + x.amountPaise, 0) }
}

export function computeQuote({ villa, mode, selection, guests, groupType = '', extras: extraKeys = [], rules = [], settings, coupon = null, now = new Date() }) {
  const sel = resolveSelection(villa, mode, selection, now)
  assertBookable(villa, sel.startAt, now)

  const maxGuests = villa.maxGuests
  const count = Number(guests)
  if (!Number.isInteger(count) || count < 1) throw badRequest('Enter the number of guests')
  if (maxGuests && count > maxGuests) throw badRequest(`This villa allows up to ${maxGuests} guests`)

  // The group type must be one the villa welcomes (older villas with none set welcome everyone)
  const asked = String(groupType || '').trim()
  const allowed = villa.groupTypes || []
  let type = ''
  if (allowed.length) {
    if (!asked) throw badRequest('Tell us who is staying: ' + allowed.join(', '))
    type = allowed.find((g) => g.toLowerCase() === asked.toLowerCase()) || ''
    if (!type) throw badRequest(`This villa is not available for ${asked}. It welcomes ${allowed.join(', ')}.`)
  }

  const lines = []
  let roomPaise = 0
  let discountPaise = 0

  if (mode === 'night') {
    const dates = eachDate(selection.checkIn, selection.checkOut)
    const rates = dates.map((d) => nightlyRate(villa, rules, d))
    if (rates.some((r) => !r)) throw new HttpError(409, 'This villa has no price set for those dates')
    roomPaise = rates.reduce((a, b) => a + b, 0)
    const groups = new Map()
    for (const r of rates) groups.set(r, (groups.get(r) || 0) + 1)
    for (const [rate, n] of groups) lines.push({ label: nightsLabel(rate, n), amountPaise: rate * n })
  } else if (mode === 'weekly' || mode === 'monthly') {
    // The owner's own nightly rate for long stays; a seasonal percentage on a date still applies
    const base = villa.bookingModes[mode].pricePerNightPaise
    if (!base) throw new HttpError(409, 'This villa has no price set for this booking type')
    const rates = eachDate(selection.checkIn, selection.checkOut).map((d) => adjust(base, ruleFor(rules, d)?.adjustPct))
    roomPaise = rates.reduce((a, b) => a + b, 0)
    const groups = new Map()
    for (const r of rates) groups.set(r, (groups.get(r) || 0) + 1)
    for (const [rate, n] of groups) lines.push({ label: nightsLabel(rate, n), amountPaise: rate * n })
  }

  let couponPaise = 0
  if (coupon) {
    couponPaise = couponDiscount(coupon, roomPaise - discountPaise, now)
    lines.push({ label: `Coupon ${coupon.couponCode}`, amountPaise: -couponPaise })
  }

  const cleaningFeePaise = villa.pricing?.cleaningFeePaise || 0
  if (cleaningFeePaise) lines.push({ label: 'Cleaning fee', amountPaise: cleaningFeePaise })

  // Add-ons are paid to the host at the villa, so they are not part of this bill (or of commission,
  // payouts and refunds). They are priced here only to show the guest what to pay there.
  const stayDays = eachDate(selection.checkIn, selection.checkOut)
  const { chosen } = priceExtras(villa.extras, extraKeys, { days: stayDays })
  const atVilla = { items: chosen, totalPaise: chosen.reduce((sum, x) => sum + x.amountPaise + x.gstPaise, 0) }

  const stayPaise = roomPaise - discountPaise - couponPaise + cleaningFeePaise
  const taxPaise = percentOf(stayPaise, settings.gstRate || 0)
  if (taxPaise) lines.push({ label: `GST (${settings.gstRate}%)`, amountPaise: taxPaise })
  const totalPaise = stayPaise + taxPaise

  // What the platform keeps: commission on the stay with its GST, never on add-ons. No GST is added on the commission itself;
  // only the fixed platform fee carries it (rates come from admin settings)
  const commissionPaise = percentOf(totalPaise, settings.commissionRate || 0)
  const platformFeePaise = Math.round((settings.platformFee || 0) * 100)
  const commissionGstPaise = percentOf(platformFeePaise, settings.gstRate || 0)
  const ownerPayoutPaise = Math.max(0, totalPaise - commissionPaise - platformFeePaise - commissionGstPaise)

  return {
    mode,
    startAt: sel.startAt,
    endAt: sel.endAt,
    tz: sel.tz,
    slot: sel.slot,
    lateArrival: Boolean(sel.lateArrival),
    guests: count,
    groupType: type,
    atVilla,
    // Not part of the total: the guest hands this to the host at check-in and gets it back at check-out
    deposit: { amountPaise: villa.pricing?.securityDepositPaise || 0, note: villa.securityDepositNote || '' },
    pricing: {
      lines, nights: sel.nights, roomPaise, discountPaise, couponCode: coupon?.couponCode || '', couponPaise,
      cleaningFeePaise, extrasPaise: 0, taxPaise, totalPaise, commissionPaise, platformFeePaise, commissionGstPaise, ownerPayoutPaise,
    },
  }
}

// Lowest price a villa shows on its card: cheapest of its enabled modes
export function startingPricePaise(villa) {
  const m = villa.bookingModes || {}
  const p = villa.pricing || {}
  const prices = []
  if (m.night?.enabled && p.basePricePaise) prices.push(p.basePricePaise)
  if (m.weekly?.enabled && m.weekly.pricePerNightPaise) prices.push(m.weekly.pricePerNightPaise)
  if (m.monthly?.enabled && m.monthly.pricePerNightPaise) prices.push(m.monthly.pricePerNightPaise)
  return prices.length ? Math.min(...prices) : 0
}

export { addDays }
