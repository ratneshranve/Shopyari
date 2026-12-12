import { computeRefund, policyOfBooking } from './refund.policy.js'
import { exactPlace, publicPlace } from '../../../utils/approxLocation.js'
import { checkInOpensAt } from './payment.plan.js'

// How a booking looks to the guest and to the owner. Money is sent in paise and in rupees.

const nightsOf = (b) => (['night', 'weekly', 'monthly', 'fullDayNight'].includes(b.mode) || !b.mode ? Math.max(Math.round((new Date(b.checkOut) - new Date(b.checkIn)) / 86400000), 1) : 0)

const common = (b) => ({
  id: String(b._id),
  code: b.refId,
  villaId: String(b.hotel),
  villaName: b.hotelName,
  city: b.city || '',
  mode: b.mode || 'night',
  status: b.status,
  paymentStatus: b.paymentStatus || 'Unpaid',
  confirmationMode: b.confirmationMode || 'instant',
  checkIn: b.checkIn,
  checkInOpensAt: checkInOpensAt(b.checkIn), // a guest can arrive a little early: payment and check-in open from here
  checkOut: b.checkOut,
  timezone: b.timezone || 'Asia/Kolkata',
  nights: nightsOf(b),
  guests: b.guests,
  groupType: b.groupType || '',
  // pay in full, or an advance online and the balance at check-in (online or in cash)
  paymentPlan: { type: b.paymentPlan?.type || 'full', advancePercent: b.paymentPlan?.advancePercent || 0, advancePaise: b.paymentPlan?.advancePaise || 0, balancePaise: b.paymentPlan?.balancePaise || 0 },
  balance: { status: b.balance?.status || 'None', method: b.balance?.method || '', paidAt: b.balance?.paidAt || null, paidPaise: b.balance?.paidPaise || 0 },
  // what the guest pays when the booking is first paid: the advance on a partial booking, else the whole price
  payNowPaise: b.paymentPlan?.type === 'partial' ? b.paymentPlan.advancePaise : (b.pricing?.totalPaise ?? Math.round((b.amount || 0) * 100)),
  // The security deposit is handed to the host at check-in and returned at check-out; it is not part of the price
  deposit: b.deposit?.amountPaise > 0 ? {
    amountPaise: b.deposit.amountPaise, note: b.deposit.note || '', status: b.deposit.status || 'Due',
    collectedAt: b.deposit.collectedAt || null, deductionPaise: b.deposit.deductionPaise || 0, deductionReason: b.deposit.deductionReason || '',
    refundPaise: b.deposit.refundPaise || 0, settledAt: b.deposit.settledAt || null,
  } : null,
  slot: b.slot ? { date: b.slot.date || '', packageName: b.slot.packageName || '', durationMinutes: b.slot.durationMinutes || 0 } : null,
  amount: b.amount,
  totalPaise: b.pricing?.totalPaise ?? Math.round((b.amount || 0) * 100),
  pricing: b.pricing ? { lines: b.pricing.lines || [], totalPaise: b.pricing.totalPaise, taxPaise: b.pricing.taxPaise, discountPaise: b.pricing.discountPaise, couponPaise: b.pricing.couponPaise, cleaningFeePaise: b.pricing.cleaningFeePaise, extrasPaise: b.pricing.extrasPaise || 0, extras: b.pricing.extras || [] } : null,
  ownerResponseDueAt: b.ownerResponseDueAt || null,
  payBy: b.payBy || null,
  holdExpiresAt: b.holdExpiresAt || null,
  createdAt: b.createdAt,
  history: (b.history || []).map((h) => ({ at: h.at, status: h.status, by: h.by, note: h.note })),
})

export function guestView(b, { villa, review, settings, owner, now = new Date() } = {}) {
  const live = ['Confirmed', 'Checked In'].includes(b.status)
  const paid = ['Paid', 'Partially Paid'].includes(b.paymentStatus) // the advance is enough to confirm a partial booking
  // The exact place, the arrival notes and the host's number are for a confirmed AND paid booking only. A pending request,
  // an unpaid hold, a cancelled, rejected or expired booking never gets them.
  const opened = live && paid
  const place = opened && villa ? exactPlace(villa) : null
  const careTaker = owner?.careTaker
  const preview = paid && b.status === 'Confirmed'
    ? computeRefund({ by: 'guest', paidPaise: b.settled?.paidOnlinePaise ?? b.pricing?.totalPaise ?? 0, startAt: b.checkIn, endAt: b.checkOut, timeZone: b.timezone, policy: policyOfBooking(b, settings), now })
    : null
  return {
    ...common(b),
    image: villa?.coverImage || '',
    // Where the villa is. `locationShared` tells the page whether the exact place is included.
    locationShared: Boolean(place),
    approxPlace: villa ? publicPlace(villa) : '',
    address: place?.address || '',
    mapUrl: place?.directionsUrl || '',
    exactLocation: place ? { ...place, checkInInstructions: villa.checkInInstructions || '', parkingInfo: villa.parkingInfo || '' } : null,
    host: opened && owner ? { name: owner.name || 'Host', phone: owner.phone || '' } : null,
    // Someone at the villa to call when the host does not pick up; shown only while the booking is live
    careTaker: opened && careTaker?.phone ? { name: careTaker.name || 'Caretaker', phone: careTaker.phone } : null,
    // The code is shown only once the booking is confirmed
    checkInCode: live ? b.checkInCode || '' : '',
    canCancel: ['Requested', 'Awaiting Payment', 'Confirmed'].includes(b.status),
    canPay: b.status === 'Awaiting Payment' && (!b.holdExpiresAt || b.holdExpiresAt > now),
    // the balance can be paid online from the moment the stay starts (check-in), until the host has taken it in cash or it is paid
    canPayBalance: b.status === 'Confirmed' && b.paymentPlan?.type === 'partial' && b.balance?.status === 'Due' && checkInOpensAt(b.checkIn) <= now,
    refundIfCancelled: preview ? { percent: preview.percent, refundPaise: preview.refundPaise, blackout: preview.blackout || '' } : null,
    cancellation: b.cancellation?.by ? { by: b.cancellation.by, reason: b.cancellation.reason, at: b.cancellation.at, refundPercent: b.cancellation.refundPercent, refundPaise: b.cancellation.refundPaise } : null,
    rejectReason: b.rejectReason || '',
    review: review ? { rating: review.rating, status: review.status } : null,
    canReview: b.status === 'Checked Out' && !review,
  }
}

export function ownerView(b, { now = new Date() } = {}) {
  return {
    ...common(b),
    guest: { name: b.guestName, phone: b.guestPhone || '' },
    payoutPaise: b.pricing?.ownerPayoutPaise || 0,
    commissionPaise: b.pricing?.commissionPaise || 0,
    canRespond: b.status === 'Requested' && b.ownerResponseDueAt > now,
    canCancel: b.status === 'Confirmed',
    canCheckIn: b.status === 'Confirmed',
    // the check-in button is shown, but only works once the check-in window is open and any balance is paid
    checkInOpen: checkInOpensAt(b.checkIn) <= now && new Date(b.checkOut) >= now,
    balanceDue: b.paymentPlan?.type === 'partial' && b.balance?.status === 'Due',
    canCollectBalance: b.status === 'Confirmed' && b.paymentPlan?.type === 'partial' && b.balance?.status === 'Due' && checkInOpensAt(b.checkIn) <= now && new Date(b.checkOut) >= now,
    canCheckOut: b.status === 'Checked In',
    checkedInAt: b.checkedInAt || null,
    checkedOutAt: b.checkedOutAt || null,
    rejectReason: b.rejectReason || '',
    cancellation: b.cancellation?.by ? { by: b.cancellation.by, reason: b.cancellation.reason, at: b.cancellation.at, refundPercent: b.cancellation.refundPercent, refundPaise: b.cancellation.refundPaise } : null,
  }
}
