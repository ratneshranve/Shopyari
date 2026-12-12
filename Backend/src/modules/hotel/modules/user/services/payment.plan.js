// Partial payment: how a booking's total is split into an advance (paid online when booking) and a balance (paid at check-in),
// and how every payment is split between the host and the platform. Pure functions, all amounts are whole paise.

// A guest may arrive a little before the booked start. From this long before it, the balance can be paid or taken in cash and the
// guest can be checked in (the host decides when to press check-in).
export const CHECKIN_OPENS_BEFORE_MS = 60 * 60 * 1000
export const checkInOpensAt = (checkIn) => new Date(new Date(checkIn).getTime() - CHECKIN_OPENS_BEFORE_MS)

const MIN_PART = 100 // neither part may be smaller than Rs 1

/** The advance and the balance for a total, or null when the total cannot be split (each part must be at least Rs 1). */
export function planFor(totalPaise, percent) {
  const pct = Number(percent)
  if (!Number.isInteger(totalPaise) || totalPaise <= 0 || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return null
  const advancePaise = Math.round((totalPaise * pct) / 100)
  const balancePaise = totalPaise - advancePaise
  if (advancePaise < MIN_PART || balancePaise < MIN_PART) return null
  return { percent: pct, advancePaise, balancePaise }
}

/** What the guest may choose between when booking. `partial` is null when the admin has switched it off or the total is too small. */
export function paymentOptions(totalPaise, settings) {
  return { full: { amountPaise: totalPaise }, partial: settings?.partialPaymentEnabled ? planFor(totalPaise, settings.partialAdvancePercent) : null }
}

/**
 * One payment of a booking, split between the host and the platform. The host's part (pricing.ownerPayoutPaise, already after
 * commission, fee and GST) is shared across the payments in proportion to what each one pays, so commission comes off every
 * payment. The balance gets whatever is left, so the parts always add up exactly.
 */
export function splitPayment(booking, kind) {
  const total = booking.pricing?.totalPaise || 0
  const host = booking.pricing?.ownerPayoutPaise || 0
  const plan = booking.paymentPlan || {}
  if (kind === 'full' || plan.type !== 'partial') return { amountPaise: total, ownerSharePaise: host, platformSharePaise: Math.max(0, total - host) }
  const hostAdvance = Math.round((host * plan.advancePaise) / total)
  if (kind === 'advance') return { amountPaise: plan.advancePaise, ownerSharePaise: hostAdvance, platformSharePaise: plan.advancePaise - hostAdvance }
  const hostBalance = host - hostAdvance
  return { amountPaise: plan.balancePaise, ownerSharePaise: hostBalance, platformSharePaise: plan.balancePaise - hostBalance }
}

/** The kind of payment a booking is waiting for at booking time. */
export const firstPaymentKind = (booking) => (booking.paymentPlan?.type === 'partial' ? 'advance' : 'full')
