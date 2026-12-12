// How much of a payment goes back to the guest when a booking is cancelled. Pure functions.
// The refund is credited to the guest's Zomzo Hotel wallet (never to the card / UPI).
//
// The admin writes the policy (Admin > Booking & Refund Rules):
//   slabs     [{ value, unit: 'days' | 'hours', percent }]  cancelled at least this long before check-in: this percent
//   blackouts [{ name, from, to, yearly }]                  a stay with any night in these dates: no refund
//   notes     [string]                                      shown to guests only, never used in the sum
// A booking keeps the slabs and blackouts that were in force when it was made.

const hoursOf = (slab) => (slab.unit === 'hours' ? slab.value : slab.value * 24)
const longestFirst = (slabs = []) => [...slabs].sort((a, b) => hoursOf(b) - hoursOf(a))

// The policy in force now. Until the admin saves one, it is the earlier single percentage.
export function currentPolicy(settings) {
  const saved = settings?.refundPolicy
  if (saved?.slabs) return { slabs: saved.slabs, blackouts: saved.blackouts || [], notes: saved.notes || [] }
  const percent = settings?.guestRefundPercent || 0
  return { slabs: percent > 0 ? [{ value: 0, unit: 'days', percent }] : [], blackouts: [], notes: [] }
}

// The rules that apply to a booking: the ones saved on it. A booking made before rules were saved on bookings keeps the
// earlier single percentage, whatever the admin has set up since.
export const policyOfBooking = (booking, settings) => booking.refundPolicy || currentPolicy({ guestRefundPercent: settings?.guestRefundPercent })

const localDay = (date, timeZone) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)

const covers = (b, day) => {
  if (!b.yearly) return day >= b.from && day <= b.to
  const [d, from, to] = [day, b.from, b.to].map((x) => x.slice(5))
  return from <= to ? d >= from && d <= to : d >= from || d <= to // e.g. 20 Dec to 2 Jan runs over the new year
}

// The first blackout that any night of the stay falls in (the check-out morning is not a night)
export function blackoutFor(blackouts = [], startAt, endAt, timeZone = 'Asia/Kolkata') {
  if (!blackouts.length || !startAt) return null
  const first = localDay(new Date(startAt), timeZone)
  const out = endAt ? localDay(new Date(endAt), timeZone) : first
  for (let day = first, n = 0; n < 800 && (day === first || day < out); day = nextDay(day), n++) {
    const hit = blackouts.find((b) => covers(b, day))
    if (hit) return hit
  }
  return null
}

/**
 * Who cancels decides the rule:
 *  - the host, an admin or the platform ('owner', 'admin', 'system'): full refund, always
 *  - the guest: nothing once the stay has started or on blackout dates, otherwise the percent of the slab they are in
 */
export function computeRefund({ by, paidPaise, startAt, endAt, timeZone, policy, now = new Date() }) {
  if (!paidPaise) return { percent: 0, refundPaise: 0 }
  let percent = 0
  let blackout = ''
  if (by === 'owner' || by === 'admin' || by === 'system') percent = 100
  else if (new Date(startAt) > now) {
    const hit = blackoutFor(policy?.blackouts, startAt, endAt, timeZone || 'Asia/Kolkata')
    const hoursLeft = (new Date(startAt) - now) / 3600000
    if (hit) blackout = hit.name
    else percent = longestFirst(policy?.slabs).find((s) => hoursLeft >= hoursOf(s))?.percent || 0
  }
  percent = Math.min(100, Math.max(0, percent))
  return { percent, refundPaise: Math.round((paidPaise * Math.round(percent * 100)) / 10000), ...(blackout ? { blackout } : {}) }
}

const span = (s) => `${s.value} ${s.value === 1 ? s.unit.slice(0, -1) : s.unit}`

// One card per slab, longest notice first, ending with "No refund" for anything later
function cardsFor(slabs) {
  const sorted = longestFirst(slabs)
  const cards = sorted.map((s, i) => {
    const above = sorted[i - 1]
    let text
    if (!above) text = s.value === 0 ? 'Any time before check-in' : `${span(s)} or more before check-in`
    else if (s.value === 0) text = `Less than ${span(above)} before check-in`
    else if (s.unit === 'days' && above.unit === 'days') text = above.value - 1 === s.value ? `${span(s)} before check-in` : `${s.value} to ${above.value - 1} days before check-in`
    else text = `${span(s)} to ${span(above)} before check-in`
    return { percent: s.percent, text }
  })
  const last = sorted[sorted.length - 1]
  if (!last) cards.push({ percent: 0, text: 'Once the booking is made' })
  else if (last.value > 0) cards.push({ percent: 0, text: `Less than ${span(last)} before check-in` })
  return cards
}

const dayText = (day, year) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

// What guests are shown: the cards, the blackout dates (past one-time ones left out) and the admin's notes
export function publicPolicy(policy, now = new Date()) {
  const today = localDay(now, 'Asia/Kolkata')
  return {
    cards: cardsFor(policy.slabs),
    blackouts: (policy.blackouts || []).filter((b) => b.yearly || b.to >= today)
      .map((b) => `${b.name}: ${dayText(b.from, !b.yearly)} to ${dayText(b.to, !b.yearly)}${b.yearly ? ' (every year)' : ''} is non-refundable.`),
    notes: [...(policy.notes || [])],
  }
}

// The rule in words, for the places that show one line
export function refundPolicyText(policy) {
  const { cards, blackouts } = publicPolicy(policy)
  if (cards.every((c) => !c.percent)) return 'This booking is non-refundable.'
  const rules = cards.map((c) => `${c.percent ? `${c.percent}% refund` : 'No refund'}: ${c.text.toLowerCase()}`).join('; ')
  return `Refunds are added to your Zomzo Hotel wallet. ${rules}.${blackouts.length ? ` ${blackouts.join(' ')}` : ''} If the host cancels, you get a full refund in your wallet.`
}
