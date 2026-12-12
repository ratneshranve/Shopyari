import { isInActiveState } from '../../../utils/activeStates.js'
import crypto from 'crypto'
import Booking from '../../../models/Booking.model.js'
import Hotel from '../../../models/Hotel.model.js'
import GroupType from '../../../models/GroupType.model.js'
import { liveExtras } from './extras.service.js'
import Payment from '../../../models/Payment.model.js'
import PriceRule from '../../../models/PriceRule.model.js'
import Coupon from '../../../models/Coupon.model.js'
import Settings from '../../../models/Settings.model.js'
import AvailabilityBlock from '../../../models/AvailabilityBlock.model.js'
import { audit } from '../../../models/AuditLog.model.js'
import Owner from '../../hotel/models/Owner.model.js'
import { HttpError, badRequest, notFound } from '../../../utils/httpError.js'
import { formatInr } from '../../../utils/money.js'
import { notifyAdmins, notifyOwner, notifyUser } from '../../../core/notifications/notify.service.js'
import { announceAvailability, announceBookingChanged } from '../../../core/realtime/emit.js'
import * as payments from '../../../core/payments/payment.service.js'
import { gateway } from '../../../core/payments/gateway.js'
import { computeQuote, couponDiscount } from './pricing.service.js'
import { blockedUntilOf, findConflicts, placeBlock, releaseBlock, extendBlock, withVillaLock } from './availability.service.js'
import { computeRefund, currentPolicy, policyOfBooking } from './refund.policy.js'
import { addAtBooking, closeAllRequests, closeOpenRequests, waitingCount } from './addonRequest.service.js'
import { creditBooking, debitRefund } from '../../hotel/services/wallet.service.js'
import { creditRefund, walletOf } from './userWallet.service.js'
import { duesLimitReached, settleDuesPayment } from '../../hotel/services/cash.service.js'
import { checkInOpensAt, firstPaymentKind, paymentOptions, splitPayment } from './payment.plan.js'

// The booking life cycle. Every status change goes through setStatus(), which only moves a booking
// out of the statuses the caller expects, so two things happening at once (a payment and a timeout,
// a cancel and a check-in) can never both win.
//
//   instant:  Awaiting Payment -> Confirmed | Expired | Payment Failed
//   request:  Requested -> Awaiting Payment (owner accepts) | Rejected | Expired
//   after:    Confirmed -> Checked In -> Checked Out;  Confirmed -> Cancelled | No Show

const MAX_OPEN_REQUESTS = 5
const MIN = 60 * 1000
const HOUR = 60 * MIN
const money = formatInr

const when = (b) => new Date(b.checkIn).toLocaleString('en-IN', { timeZone: b.timezone || 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export async function setStatus(filter, from, to, patch = {}, by = 'system', note = '') {
  return Booking.findOneAndUpdate(
    { ...filter, status: { $in: from } },
    { $set: { status: to, ...patch }, $push: { history: { at: new Date(), status: to, by, note } } },
    { returnDocument: 'after' }
  )
}

const asVillaForPricing = (v) => (typeof v.toObject === 'function' ? v.toObject() : v)

async function loadBookableVilla(villaId, settings) {
  const villa = await Hotel.findById(villaId)
  const approved = villa && villa.status === 'Active' && (!villa.listingStatus || villa.listingStatus === 'Approved')
  if (!approved) throw notFound('Villa not found')
  if (!(await isInActiveState(villa))) throw new HttpError(409, 'Bookings are not open in this state right now')
  if (villa.ownerId) {
    const owner = await Owner.findById(villa.ownerId).select('status').lean()
    if (!owner || owner.status !== 'Active') throw new HttpError(409, 'This villa is not taking bookings right now')
    // commission dues over the admin's limit: no new bookings until the host pays
    if (settings && (await duesLimitReached(villa.ownerId, settings))) throw new HttpError(409, 'This villa is not taking bookings right now')
  }
  return villa
}

async function loadCoupon(code) {
  if (!code) return null
  const coupon = await Coupon.findOne({ couponCode: String(code).trim().toUpperCase() })
  if (!coupon) throw badRequest('This coupon is not valid')
  return coupon
}

/** Checks a coupon code on its own (before any dates are chosen). Throws 'This coupon is not valid' for an unknown, inactive or expired code. */
export async function checkCoupon(code, now = new Date()) {
  const coupon = await loadCoupon(code)
  if (!coupon) throw badRequest('Enter a coupon code first')
  couponDiscount(coupon, 100, now)
  return { code: coupon.couponCode, discountType: coupon.discountType, discountValue: coupon.discountValue }
}

/** Price and availability for a selection, without holding anything. */
export async function quoteBooking({ villaId, mode, selection, guests, groupType, extras, couponCode, now = new Date() }) {
  const settings = await Settings.get()
  const villa = await loadBookableVilla(villaId, settings)
  const [rules, coupon] = await Promise.all([PriceRule.find({ villa: villa._id }).sort({ startDate: 1 }).lean(), loadCoupon(couponCode)])
  // A group the admin has switched off can no longer be booked
  const live = new Set((await GroupType.find({ status: 'Active' }).select('name').lean()).map((g) => g.name))
  // Add-ons the admin has switched off can no longer be bought
  const extrasForPricing = await liveExtras(villa.extras || [])
  const forPricing = { ...asVillaForPricing(villa), groupTypes: (villa.groupTypes || []).filter((g) => live.has(g)), extras: extrasForPricing }
  const quote = computeQuote({ villa: forPricing, mode, selection, guests, groupType, extras, rules, settings, coupon, now })
  quote.payOptions = paymentOptions(quote.pricing.totalPaise, settings) // pay in full, or an advance now and the balance at check-in
  const conflicts = await findConflicts(villa._id, quote.startAt, blockedUntilOf(villa, quote.endAt), { now })
  return { villa, settings, quote, available: conflicts.length === 0 }
}

const codeOf = () => String(crypto.randomInt(100000, 1000000))

/** Creates a booking and holds the calendar for it. Repeating the same idempotency key returns the same booking. */
export async function createBooking({ user, villaId, mode, selection, guests, groupType, extras, payPlan, couponCode, idempotencyKey, now = new Date() }) {
  if (idempotencyKey) {
    const dup = await Booking.findOne({ user: user._id, idempotencyKey })
    if (dup) return { booking: dup, reused: true }
  }
  const settings = await Settings.get()
  if (settings.maintenanceMode) throw new HttpError(503, 'New bookings are paused for a short while. Please try again later.')
  if (user.status !== 'Active') throw new HttpError(403, 'This account cannot make bookings')

  const open = await Booking.countDocuments({ user: user._id, status: { $in: ['Requested', 'Awaiting Payment'] } })
  if (open >= MAX_OPEN_REQUESTS) throw new HttpError(429, 'You have several bookings waiting already. Finish or cancel one first.')

  const { villa, quote } = await quoteBooking({ villaId, mode, selection, guests, groupType, extras, couponCode, now })
  const instant = villa.confirmationMode !== 'request'
  const expiresAt = new Date(now.getTime() + (instant ? settings.instantHoldMinutes * MIN : settings.ownerResponseHours * HOUR))
  const p = quote.pricing
  // pay in full (the default), or pay an advance now and the balance at check-in when the admin has switched that on
  let plan = null
  if (payPlan === 'partial') {
    plan = quote.payOptions.partial
    if (!plan) throw badRequest('Paying part now is not available for this booking. Please pay in full.')
  } else if (payPlan && payPlan !== 'full') throw badRequest('Choose to pay in full or to pay part now')

  return withVillaLock(villa._id, async () => {
    // Look once more now that this request has the villa to itself
    const clash = await findConflicts(villa._id, quote.startAt, blockedUntilOf(villa, quote.endAt), { now })
    if (clash.length) throw new HttpError(409, 'Sorry, that time was just taken. Please choose another.')

    let booking
    try {
      booking = await Booking.create({
        user: user._id, guestName: user.name || 'Guest', guestPhone: user.phone || '',
        hotel: villa._id, hotelName: villa.name, ownerId: villa.ownerId, city: villa.city,
        guests: quote.guests, groupType: quote.groupType, checkIn: quote.startAt, checkOut: quote.endAt, mode, slot: quote.slot, timezone: quote.tz,
        confirmationMode: instant ? 'instant' : 'request',
        amount: p.totalPaise / 100, commission: p.commissionPaise / 100, platformFee: p.platformFeePaise / 100, gst: p.commissionGstPaise / 100,
        pricing: p,
        refundPolicy: (({ slabs, blackouts }) => ({ slabs, blackouts }))(currentPolicy(await Settings.get())),
        paymentPlan: plan ? { type: 'partial', advancePercent: plan.percent, advancePaise: plan.advancePaise, balancePaise: plan.balancePaise } : { type: 'full' },
        balance: { status: plan ? 'Due' : 'None' },
        deposit: { amountPaise: quote.deposit.amountPaise, note: quote.deposit.note, status: quote.deposit.amountPaise > 0 ? 'Due' : 'None' },
        status: instant ? 'Awaiting Payment' : 'Requested',
        requestedAt: now,
        ownerResponseDueAt: instant ? undefined : expiresAt,
        payBy: instant ? expiresAt : undefined,
        holdExpiresAt: expiresAt,
        idempotencyKey: idempotencyKey || undefined,
        history: [{ at: now, status: instant ? 'Awaiting Payment' : 'Requested', by: 'guest' }],
      })
    } catch (err) {
      if (err?.code === 11000 && idempotencyKey) return { booking: await Booking.findOne({ user: user._id, idempotencyKey }), reused: true }
      throw err
    }

    try {
      await placeBlock(villa, { type: 'hold', mode, booking: booking._id, owner: villa.ownerId, startAt: quote.startAt, endAt: quote.endAt, expiresAt }, { now })
    } catch (err) {
      await Booking.deleteOne({ _id: booking._id })
      throw err
    }

    await addAtBooking(booking, quote.atVilla.items)

    if (!instant) {
      notifyAdmins({ title: 'New booking request', message: `${booking.guestName} asked for ${villa.name}, ${when(booking)} (${money(p.totalPaise)}).`, link: '/admin/bookings/pending', category: 'booking', eventKey: `admin_request:${booking._id}` })
      notifyOwner(villa.ownerId, { title: 'New booking request', message: `${booking.guestName} wants ${villa.name} on ${when(booking)} (${money(p.totalPaise)}). ${quote.atVilla.items.length ? 'Accept or reject the add-ons first. ' : ''}Reply within ${settings.ownerResponseHours} hours.`, link: '/hotel/bookings?tab=pending', event: 'new_booking', booking: booking._id })
    }
    return { booking, reused: false }
  })
}

/** Owner answers a request. Accepting opens the payment window; rejecting frees the dates. */
export async function respondToRequest({ bookingId, ownerId, accept, reason = '', now = new Date() }) {
  const settings = await Settings.get()
  const booking = await Booking.findOne({ _id: bookingId, ownerId })
  if (!booking) throw notFound('Booking not found')

  if (accept) {
    if (booking.status === 'Requested' && (await waitingCount(booking._id))) throw new HttpError(409, 'Open the booking and accept or reject the add-ons first')
    const payBy = new Date(now.getTime() + settings.payWindowMinutes * MIN)
    const updated = await Booking.findOneAndUpdate(
      { _id: bookingId, ownerId, status: 'Requested', ownerResponseDueAt: { $gt: now } },
      { $set: { status: 'Awaiting Payment', payBy, holdExpiresAt: payBy }, $unset: { ownerResponseDueAt: 1 }, $push: { history: { at: now, status: 'Awaiting Payment', by: 'owner', note: 'Accepted' } } },
      { returnDocument: 'after' }
    )
    if (!updated) throw new HttpError(409, booking.status === 'Requested' ? 'This request has expired' : 'This request was already answered')
    const extended = await extendBlock(bookingId, payBy)
    if (!extended.matchedCount) {
      // The hold was swept just as the owner answered; take the dates again if they are still free
      const villa = await Hotel.findById(updated.hotel)
      try {
        await withVillaLock(villa._id, () => placeBlock(villa, { type: 'hold', mode: updated.mode, booking: updated._id, owner: villa.ownerId, startAt: updated.checkIn, endAt: updated.checkOut, expiresAt: payBy }, { now }))
      } catch (err) {
        await setStatus({ _id: bookingId }, ['Awaiting Payment'], 'Expired', {}, 'system', 'Dates were taken before payment')
        await closeAllRequests(bookingId)
        throw err
      }
    }
    notifyUser(updated.user, { title: 'Request accepted - pay to confirm', message: `${updated.hotelName} is yours if you pay ${money(updated.pricing.totalPaise)} within ${Math.round(settings.payWindowMinutes / 60 * 10) / 10} hours.`, link: `/bookings/${updated._id}`, event: 'booking_accepted', booking: updated._id })
    return updated
  }

  const rejected = await setStatus({ _id: bookingId, ownerId }, ['Requested'], 'Rejected', { rejectReason: reason }, 'owner', reason)
  if (!rejected) throw new HttpError(409, 'This request was already answered')
  await releaseBlock(bookingId)
  await closeAllRequests(bookingId)
  notifyUser(rejected.user, { title: 'Request declined', message: `${rejected.hotelName} could not accept your request.${reason ? ` ${reason}` : ''}`, link: `/bookings/${rejected._id}`, event: 'booking_rejected', booking: rejected._id })
  return rejected
}

/**
 * Starts (or resumes) payment for a booking that is waiting for it. With `useWallet` the guest's Zomzo Hotel wallet pays first:
 * if it covers everything the booking is paid right here, otherwise the gateway is asked only for what is left.
 */
// How much of the wallet the guest chose to use (whole paise); when they did not choose, as much as possible
const wantedWallet = (v) => (Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Math.max(0, Math.round(Number(v))) : Infinity)

export async function startPayment({ bookingId, userId, useWallet = false, walletPaise: wanted, now = new Date() }) {
  const booking = await Booking.findOne({ _id: bookingId, user: userId })
  if (!booking) throw notFound('Booking not found')
  if (booking.status !== 'Awaiting Payment') throw new HttpError(409, booking.status === 'Requested' ? 'The owner has not accepted this request yet' : 'This booking is not waiting for payment')
  if (booking.holdExpiresAt && booking.holdExpiresAt <= now) throw new HttpError(409, 'Your hold has expired. Please book again.')
  const kind = firstPaymentKind(booking)
  let walletPaise = 0
  if (useWallet) {
    // what is already held for this booking's open payment counts as available, so asking again does not shrink the amount
    const open = await Payment.findOne({ booking: booking._id, kind, status: 'Created', walletState: 'held' }).select('walletPaise').lean()
    const have = ((await walletOf(userId)).availablePaise || 0) + (open?.walletPaise || 0)
    walletPaise = Math.min(have, splitPayment(booking, kind).amountPaise, wantedWallet(wanted))
  }
  const { payment, gw } = await payments.createOrderForBooking(booking, kind, { walletPaise })
  if (payment.provider === 'wallet') {
    // the wallet covers everything: no gateway, the booking is confirmed now
    const gp = { id: `wallet_${payment._id}`, order_id: payment.orderId, amount: payment.amountPaise, status: 'captured', method: 'wallet' }
    await confirmAfterPayment(payment._id, gp, { now })
    return { paidWithWallet: true, bookingId: String(booking._id), code: booking.refId, walletPaise: payment.walletPaise, amountPaise: 0 }
  }
  return {
    mode: gw.mode, keyId: gw.keyId(), orderId: payment.orderId, amountPaise: payments.gatewayAmountOf(payment), walletPaise: payment.walletPaise || 0, currency: 'INR',
    bookingId: String(booking._id), code: booking.refId, villaName: booking.hotelName, expiresAt: booking.holdExpiresAt,
  }
}

/** The guest starts paying the balance online. Open from 1 hour before the stay starts, which is when check-in opens. */
export async function startBalancePayment({ bookingId, userId, useWallet = false, walletPaise: wanted, now = new Date() }) {
  const booking = await Booking.findOne({ _id: bookingId, user: userId })
  if (!booking) throw notFound('Booking not found')
  if (booking.paymentPlan?.type !== 'partial' || booking.balance?.status !== 'Due') throw new HttpError(409, 'There is no balance to pay on this booking')
  if (booking.status !== 'Confirmed') throw new HttpError(409, `This booking is ${booking.status.toLowerCase()}, so a balance cannot be paid`)
  if (now < checkInOpensAt(booking.checkIn)) throw new HttpError(409, 'You can pay the balance from 1 hour before your stay starts, at check-in')
  // the guest's Zomzo Hotel wallet (refunds of cancelled bookings) pays first; the gateway is asked only for what is left
  let walletPaise = 0
  if (useWallet) {
    const open = await Payment.findOne({ booking: booking._id, kind: 'balance', status: 'Created', walletState: 'held' }).select('walletPaise').lean()
    const have = ((await walletOf(userId)).availablePaise || 0) + (open?.walletPaise || 0)
    walletPaise = Math.min(have, splitPayment(booking, 'balance').amountPaise, wantedWallet(wanted))
  }
  const { payment, gw } = await payments.createOrderForBooking(booking, 'balance', { walletPaise })
  if (payment.provider === 'wallet') {
    // the wallet covers all of it: the balance is paid right here
    const gp = { id: `wallet_${payment._id}`, order_id: payment.orderId, amount: payment.amountPaise, status: 'captured', method: 'wallet' }
    await confirmAfterPayment(payment._id, gp, { now })
    return { paidWithWallet: true, bookingId: String(booking._id), code: booking.refId, walletPaise: payment.walletPaise, amountPaise: 0 }
  }
  return {
    mode: gw.mode, keyId: gw.keyId(), orderId: payment.orderId, amountPaise: payments.gatewayAmountOf(payment), walletPaise: payment.walletPaise || 0, currency: 'INR',
    bookingId: String(booking._id), code: booking.refId, villaName: booking.hotelName, expiresAt: null,
  }
}

// A balance payment arrived. If the balance is no longer due (paid in cash a moment ago, or the booking ended) it goes straight back.
async function confirmBalancePayment(payment, now) {
  const booking = await Booking.findById(payment.booking)
  const owed = booking && ['Confirmed', 'Checked In'].includes(booking.status) && booking.balance?.status === 'Due'
  const done = owed
    ? await Booking.findOneAndUpdate(
      { _id: booking._id, status: booking.status, 'balance.status': 'Due' },
      {
        $set: { 'balance.status': 'Paid', 'balance.method': 'online', 'balance.paidAt': now, 'balance.paidPaise': payment.amountPaise, paymentStatus: 'Paid' },
        $inc: { 'settled.paidOnlinePaise': payment.amountPaise, 'settled.ownerOnlinePaise': payment.ownerSharePaise, 'settled.platformOnlinePaise': payment.platformSharePaise },
        $push: { history: { at: now, status: booking.status, by: 'guest', note: `Balance ${money(payment.amountPaise)} paid online` } },
      },
      { returnDocument: 'after' }
    )
    : null
  if (!done) {
    await refundWholePayment(payment, 'The balance was not due')
    return { refunded: true, booking }
  }
  await creditBooking(done, { amountPaise: payment.ownerSharePaise, key: `credit:${done._id}:balance` }).catch((err) => console.error('Wallet credit failed for', done.refId, err.message))
  notifyUser(done.user, { title: 'Balance paid', message: `${done.hotelName}: your balance of ${money(payment.amountPaise)} is paid. Thank you!`, link: `/bookings/${done._id}`, event: 'payment_success', booking: done._id })
  notifyOwner(done.ownerId, { title: 'Balance received', message: `${done.guestName} paid the balance of ${money(payment.amountPaise)} online for ${done.hotelName}. You can check them in.`, link: `/hotel/bookings/${done._id}`, event: 'payment_success', booking: done._id })
  return { booking: done }
}

/** Puts a booking's dates on the calendar for good, unless someone else took them in the meantime. */
async function lockInCalendar(booking, villa) {
  return withVillaLock(villa._id, async () => {
    const until = blockedUntilOf(villa, booking.checkOut)
    const clash = await findConflicts(villa._id, booking.checkIn, until, { excludeBooking: booking._id })
    if (clash.length) return false
    const res = await AvailabilityBlock.updateMany({ booking: booking._id }, { type: 'booking', expiresAt: null, released: false, startAt: booking.checkIn, endAt: booking.checkOut, blockedUntil: until })
    if (!res.matchedCount) {
      await AvailabilityBlock.create({ villa: villa._id, owner: villa.ownerId, type: 'booking', mode: booking.mode, booking: booking._id, startAt: booking.checkIn, endAt: booking.checkOut, blockedUntil: until })
      announceAvailability({ villa: villa._id, owner: villa.ownerId, startAt: booking.checkIn, blockedUntil: until })
    }
    return true
  })
}

async function refundWholePayment(payment, reason) {
  const updated = await payments.requestRefund(payment, payment.amountPaise, `full:${payment._id}`, reason)
  if (updated) {
    if (!['balance', 'dues'].includes(payment.kind)) await Booking.updateOne({ _id: payment.booking, paymentStatus: { $in: ['Paid', 'Partially Paid', 'Unpaid', 'Failed'] } }, { paymentStatus: 'Refund Pending' })
    await payments.processRefund(payment._id, `full:${payment._id}`)
  }
}

/**
 * A verified, captured payment arrived (from the browser or the webhook). Safe to call twice.
 * Confirms the booking, or, if it can no longer be confirmed, sends the money straight back.
 */
export async function confirmAfterPayment(paymentDocId, gatewayPayment, { now = new Date() } = {}) {
  const payment = await payments.markPaid(paymentDocId, gatewayPayment)
  if (!payment) {
    const earlier = await Payment.findById(paymentDocId).select('booking')
    return { duplicate: true, booking: earlier ? await Booking.findById(earlier.booking) : null }
  }

  // the wallet part of this payment must really be spent (it is taken again if it was given back meanwhile); if not, the rest goes back
  if (payment.walletPaise > 0 && !(await payments.settleWalletPart(payment))) {
    await refundWholePayment(payment, 'Wallet balance was no longer available')
    return { refunded: true }
  }

  if (payment.kind === 'dues') return settleDuesPayment(payment)
  if (payment.kind === 'balance') return confirmBalancePayment(payment, now)

  const booking = await Booking.findById(payment.booking)
  if (!booking) {
    await refundWholePayment(payment, 'Booking not found')
    return { refunded: true }
  }
  const villa = await Hotel.findById(booking.hotel)

  if (['Confirmed', 'Checked In', 'Checked Out'].includes(booking.status)) {
    await refundWholePayment(payment, 'Duplicate payment for a confirmed booking')
    return { refunded: true, booking }
  }

  if (['Awaiting Payment', 'Expired', 'Payment Failed'].includes(booking.status) && villa) {
    const free = await lockInCalendar(booking, villa)
    if (free) {
      const code = codeOf()
      // Who gets what from this payment (older open orders carry no shares, so work them out)
      const split = splitPayment(booking, payment.kind || 'full')
      const shares = payment.ownerSharePaise || payment.platformSharePaise ? { owner: payment.ownerSharePaise, platform: payment.platformSharePaise } : { owner: split.ownerSharePaise, platform: split.platformSharePaise }
      const advance = payment.kind === 'advance'
      const confirmed = await setStatus(
        { _id: booking._id }, ['Awaiting Payment', 'Expired', 'Payment Failed'], 'Confirmed',
        {
          paymentStatus: advance ? 'Partially Paid' : 'Paid', confirmedAt: now, checkInCode: code, holdExpiresAt: null, payBy: null,
          'settled.paidOnlinePaise': payment.amountPaise, 'settled.ownerOnlinePaise': shares.owner, 'settled.platformOnlinePaise': shares.platform,
        }, 'system', advance ? 'Advance received' : 'Payment received'
      )
      if (confirmed) {
        // The host's share of this payment goes into their wallet now. A wallet problem must never undo a paid booking; it is retried by the backfill.
        await creditBooking(confirmed, advance ? { amountPaise: shares.owner, key: `credit:${confirmed._id}:advance` } : { amountPaise: shares.owner }).catch((err) => console.error('Wallet credit failed for', confirmed.refId, err.message))
        notifyAdmins({ title: 'Booking confirmed', message: `${confirmed.guestName} booked ${confirmed.hotelName}, ${when(confirmed)} (${money(payment.amountPaise)} paid).`, link: '/admin/bookings/confirmed', category: 'booking', eventKey: `admin_confirmed:${confirmed._id}` })
        const left = advance ? ` The balance of ${money(confirmed.paymentPlan.balancePaise)} is paid at check-in.` : ''
        notifyUser(confirmed.user, { title: 'Booking confirmed', message: `${confirmed.hotelName}, ${when(confirmed)}. Your check-in code is ${code}.${left}`, link: `/bookings/${confirmed._id}`, event: 'payment_success', booking: confirmed._id })
        if (await waitingCount(confirmed._id)) notifyOwner(confirmed.ownerId, { title: 'Add-ons to answer', message: `${confirmed.guestName} chose add-ons with their booking at ${confirmed.hotelName}. Accept or reject them.`, link: `/hotel/bookings/${confirmed._id}`, event: 'booking_status_updated', booking: confirmed._id, eventKey: `addons_waiting:${confirmed._id}` })
        notifyOwner(confirmed.ownerId, { title: 'Booking confirmed', message: `${confirmed.guestName} - ${confirmed.hotelName}, ${when(confirmed)} (${advance ? `advance ${money(payment.amountPaise)} paid, balance ${money(confirmed.paymentPlan.balancePaise)} at check-in` : `${money(confirmed.pricing.totalPaise)} paid`}).`, link: '/hotel/bookings', event: 'payment_success', booking: confirmed._id })
        return { booking: confirmed }
      }
      // Cancelled or rejected at the same moment: give the dates back
      await releaseBlock(booking._id)
    }
    await setStatus({ _id: booking._id }, ['Awaiting Payment', 'Payment Failed'], 'Expired', {}, 'system', 'Dates were taken before payment arrived')
    await closeAllRequests(booking._id)
    await refundWholePayment(payment, 'Dates no longer available')
    notifyUser(booking.user, { title: 'Payment refunded', message: `${booking.hotelName} was no longer available when your payment arrived, so it is being refunded in full.`, link: `/bookings/${booking._id}`, event: 'payment_failed', booking: booking._id })
    return { refunded: true }
  }

  await refundWholePayment(payment, `Payment received for a ${booking.status} booking`)
  return { refunded: true, booking }
}

/**
 * Cancels a booking. `by` decides who may and how much comes back:
 * guest and owner act on their own bookings (checked by the caller), admin on any.
 * The refund is never sent to the card / UPI: it is credited to the guest's Zomzo Hotel wallet.
 */
export async function cancelBooking({ bookingId, by, byId, reason = '', now = new Date() }) {
  const allowed = by === 'guest' ? ['Requested', 'Awaiting Payment', 'Confirmed'] : by === 'owner' ? ['Confirmed'] : ['Requested', 'Awaiting Payment', 'Confirmed', 'Checked In']
  const settings = await Settings.get()

  // refundPending stays true until the refund step below has finished; if the server stops midway, a background job finishes it
  const cancelled = await setStatus({ _id: bookingId }, allowed, 'Cancelled', { cancellation: { by, reason: String(reason).slice(0, 300), at: now, refundTo: 'wallet', refundPending: true } }, by, reason)
  if (!cancelled) throw new HttpError(409, 'This booking can no longer be cancelled')
  await releaseBlock(cancelled._id)
  await closeAllRequests(cancelled._id)
  // a booking cancelled before it was paid gives back any wallet money held for an open payment
  await payments.releaseWalletHoldsForBooking(cancelled._id, 'Booking cancelled')

  const refund = await settleCancellationRefund(cancelled, settings)

  if (by === 'owner') audit({ actorType: 'owner', actorId: byId, action: 'booking.owner_cancelled', targetType: 'Booking', targetId: cancelled._id, note: reason })
  if (by === 'admin') audit({ actorType: 'admin', actorId: byId, action: 'booking.admin_cancelled', targetType: 'Booking', targetId: cancelled._id, note: reason, meta: { refundPercent: refund.percent } })

  const refundText = refund.refundPaise ? ` ${money(refund.refundPaise)} has been added to your Zomzo Hotel wallet.` : ''
  if (by !== 'guest') notifyUser(cancelled.user, { title: 'Booking cancelled', message: `${cancelled.hotelName} on ${when(cancelled)} was cancelled by ${by === 'owner' ? 'the host' : by === 'admin' ? 'support' : 'the platform'}.${refundText}`, link: `/bookings/${cancelled._id}`, event: 'booking_cancelled', booking: cancelled._id })
  else if (refund.refundPaise) notifyUser(cancelled.user, { title: 'Refund added to your wallet', message: `${money(refund.refundPaise)} (${refund.percent}%) for ${cancelled.hotelName} was added to your Zomzo Hotel wallet. You can use it on your next booking or withdraw it.`, link: '/wallet', event: 'booking_cancelled', booking: cancelled._id })
  if (by !== 'owner') notifyOwner(cancelled.ownerId, { title: 'Booking cancelled', message: `${cancelled.guestName} - ${cancelled.hotelName}, ${when(cancelled)} was cancelled.`, link: '/hotel/bookings', event: 'booking_cancelled', booking: cancelled._id })
  return Booking.findById(cancelled._id)
}

/**
 * The money side of a cancellation: works out the refund, takes the host's matching share out of their wallet, records it on
 * the payments and credits the guest's wallet. Every step has its own once-only key, so running it again (the background job
 * does, after a crash) never refunds twice. The guest gets what the booking's refund rules say; the host and the admin cancelling means 100%.
 */
export async function settleCancellationRefund(cancelled, settings) {
  settings ||= await Settings.get()
  const { by, at } = cancelled.cancellation || {}
  // what the guest paid through the booking's own payments (a payment already refunded by this cancellation still counts)
  const cancelKey = `cancel:${cancelled._id}`
  const paid = (await Payment.find({ booking: cancelled._id, kind: { $in: ['full', 'advance', 'balance'] }, status: { $in: ['Paid', 'Partially Refunded', 'Refunded'] } }).sort({ paidAt: -1, createdAt: -1 }))
    .filter((p) => p.status === 'Paid' || p.refunds.some((r) => r.key.startsWith(cancelKey)))
  const paidTotal = paid.reduce((sum, p) => sum + p.amountPaise, 0)

  let refund = { percent: 0, refundPaise: 0 }
  if (paidTotal > 0) {
    refund = computeRefund({ by, paidPaise: paidTotal, startAt: cancelled.checkIn, endAt: cancelled.checkOut, timeZone: cancelled.timezone, policy: policyOfBooking(cancelled, settings), now: at || new Date() })
    if (refund.refundPaise > 0) {
      // The host's wallet loses the same share of what goes back to the guest
      await debitRefund(cancelled, refund.refundPaise, paidTotal).catch((err) => console.error('Wallet refund debit failed for', cancelled.refId, err.message))
      // newest payment first: the balance (if it was paid) goes back before the advance
      let left = refund.refundPaise
      for (const payment of paid) {
        const part = Math.min(left, payment.amountPaise)
        if (part <= 0) continue
        await payments.refundToWallet(payment, part, `${cancelKey}:${payment._id}`, `Cancelled by ${by}`)
        left -= part
      }
      await creditRefund({ userId: cancelled.user, bookingId: cancelled._id, bookingCode: cancelled.refId, amountPaise: refund.refundPaise, key: `refund:${cancelled._id}`, description: `Refund for cancelled booking ${cancelled.refId} (${refund.percent}%)` })
    }
  }
  const patch = { 'cancellation.refundPercent': refund.percent, 'cancellation.refundPaise': refund.refundPaise, 'cancellation.refundPending': false }
  if (refund.refundPaise > 0) patch.paymentStatus = refund.refundPaise >= paidTotal ? 'Refunded' : 'Partially Refunded'
  await Booking.updateOne({ _id: cancelled._id }, { $set: patch })
  return refund
}

// Finishes the refund of any cancellation the server stopped in the middle of
export async function recoverCancellationRefunds(now = new Date()) {
  const stuck = await Booking.find({ status: 'Cancelled', 'cancellation.refundPending': true, 'cancellation.at': { $lt: new Date(now.getTime() - 2 * MIN) } }).limit(50)
  for (const b of stuck) await settleCancellationRefund(b).catch((err) => console.error('Cancellation refund recovery failed for', b.refId, err.message))
  return stuck.length
}

const CHECKIN_ATTEMPTS = 5
const LOCK_MINUTES = 15

/** The owner types the guest's code to start the stay. */
export async function checkInWithCode({ bookingId, ownerId, code, depositCollected = false, now = new Date() }) {
  const booking = await Booking.findOne({ _id: bookingId, ownerId }).select('+checkInCode +checkInLockedUntil')
  if (!booking) throw notFound('Booking not found')
  if (booking.status !== 'Confirmed') throw new HttpError(409, `This booking is ${booking.status.toLowerCase()}, so it cannot be checked in`)
  // The balance of a partial booking is paid first, online or in cash; check-in follows
  if (booking.paymentPlan?.type === 'partial' && booking.balance?.status !== 'Paid') throw badRequest(`Collect the balance of ${money(booking.paymentPlan.balancePaise)} first (online or in cash), then check the guest in`)
  // The guest hands the security deposit to the host at check-in; the host confirms they received it
  const owesDeposit = booking.deposit?.status === 'Due' && booking.deposit.amountPaise > 0
  if (owesDeposit && !depositCollected) throw badRequest(`Collect the security deposit of ${money(booking.deposit.amountPaise)} from the guest, then confirm it to check them in`)
  if (booking.checkInLockedUntil && booking.checkInLockedUntil > now) throw new HttpError(429, 'Too many wrong codes. Try again in a few minutes.')

  // The code works from the moment the stay starts (the guest's own check-in time)
  if (now < checkInOpensAt(booking.checkIn)) throw new HttpError(409, 'Check-in opens 1 hour before the start time of the booking')
  if (now > booking.checkOut) throw new HttpError(409, 'This booking has already ended')

  const given = Buffer.from(String(code || '').trim())
  const real = Buffer.from(String(booking.checkInCode || ''))
  if (!given.length || given.length !== real.length || !crypto.timingSafeEqual(given, real)) {
    const bumped = await Booking.findOneAndUpdate({ _id: bookingId }, { $inc: { checkInAttempts: 1 } }, { returnDocument: 'after' }).select('+checkInAttempts')
    if (bumped.checkInAttempts >= CHECKIN_ATTEMPTS) {
      await Booking.updateOne({ _id: bookingId }, { checkInAttempts: 0, checkInLockedUntil: new Date(now.getTime() + LOCK_MINUTES * MIN) })
      throw new HttpError(429, 'Too many wrong codes. Try again in a few minutes.')
    }
    throw badRequest('That code is not correct')
  }

  const done = await setStatus({ _id: bookingId, ownerId }, ['Confirmed'], 'Checked In', { checkedInAt: now, checkInAttempts: 0, ...(owesDeposit ? { 'deposit.status': 'Collected', 'deposit.collectedAt': now } : {}) }, 'owner', owesDeposit ? 'Code verified, deposit collected' : 'Code verified')
  if (!done) throw new HttpError(409, 'This booking can no longer be checked in')
  notifyUser(done.user, { title: 'Checked in', message: `Welcome to ${done.hotelName}. Enjoy your stay!`, link: `/bookings/${done._id}`, event: 'booking_status_updated', booking: done._id })
  return done
}

export async function checkOut({ bookingId, ownerId, now = new Date(), by = 'owner' }) {
  const done = await setStatus({ _id: bookingId, ...(ownerId ? { ownerId } : {}) }, ['Checked In'], 'Checked Out', { checkedOutAt: now }, by)
  if (!done) throw new HttpError(409, 'Only a checked-in booking can be checked out')
  await closeOpenRequests(done._id)
  notifyUser(done.user, { title: 'Thanks for staying', message: `How was ${done.hotelName}? Leave a review.`, link: '/profile/reviews', event: 'booking_status_updated', booking: done._id })
  return done
}

/**
 * The host returns the security deposit, less anything damaged or broken. Works while the guest is in the villa or after checkout.
 * Money moves between host and guest directly; this records the amount and tells the guest.
 */
export async function settleDeposit({ bookingId, ownerId, deductionPaise = 0, reason = '', now = new Date() }) {
  const booking = await Booking.findOne({ _id: bookingId, ownerId })
  if (!booking) throw notFound('Booking not found')
  const d = booking.deposit || {}
  if (d.status === 'Settled') throw new HttpError(409, 'The deposit has already been settled')
  if (d.status !== 'Collected') throw new HttpError(409, 'There is no collected deposit to settle')
  if (!['Checked In', 'Checked Out'].includes(booking.status)) throw new HttpError(409, 'The deposit can be settled once the guest has checked in')

  const cut = Number(deductionPaise || 0)
  if (!Number.isInteger(cut) || cut < 0) throw badRequest('Enter the amount to keep as a whole number of paise')
  if (cut > d.amountPaise) throw badRequest(`You can keep at most the deposit of ${money(d.amountPaise)}`)
  const why = String(reason || '').trim().slice(0, 300)
  if (cut > 0 && !why) throw badRequest('Tell the guest what was damaged or broken')

  const refund = d.amountPaise - cut
  const done = await Booking.findOneAndUpdate(
    { _id: bookingId, ownerId, 'deposit.status': 'Collected' },
    { $set: { 'deposit.status': 'Settled', 'deposit.deductionPaise': cut, 'deposit.deductionReason': cut ? why : '', 'deposit.refundPaise': refund, 'deposit.settledAt': now },
      $push: { history: { at: now, status: booking.status, by: 'owner', note: cut ? `Deposit settled: ${money(refund)} returned, ${money(cut)} kept` : 'Deposit returned in full' } } },
    { returnDocument: 'after' }
  )
  if (!done) throw new HttpError(409, 'The deposit has already been settled')
  notifyUser(done.user, {
    title: 'Security deposit settled',
    message: cut ? `${done.hotelName}: ${money(refund)} of your ${money(d.amountPaise)} deposit is returned. ${money(cut)} was kept for: ${why}` : `${done.hotelName}: your security deposit of ${money(d.amountPaise)} is returned in full.`,
    link: `/bookings/${done._id}`, event: 'booking_status_updated', booking: done._id,
  })
  return done
}

// ---- background work -------------------------------------------------------------------------------

async function sweep(filter, to, note, notify, patch = {}) {
  const stale = await Booking.find(filter).limit(100)
  let n = 0
  for (const b of stale) {
    const done = await setStatus({ _id: b._id }, [b.status], to, patch, 'system', note)
    if (!done) continue
    n++
    await (to === 'Checked Out' ? closeOpenRequests : closeAllRequests)(done._id)
    // Only holds are released here: a payment that lands right now turns the block into a confirmed one
    if (to === 'Expired') await payments.releaseWalletHoldsForBooking(b._id, 'Booking expired')
    await AvailabilityBlock.updateMany({ booking: b._id, type: 'hold' }, { released: true })
    announceAvailability({ villa: b.hotel, owner: b.ownerId, startAt: b.checkIn, blockedUntil: b.checkOut })
    announceBookingChanged(done, { to: notify ? ['owner'] : ['owner', 'user'] })
    if (notify) notifyUser(done.user, { event: 'booking_status_updated', booking: done._id, ...notify(done) })
  }
  return n
}

export async function runBookingJobs(now = new Date()) {
  const settings = await Settings.get()
  const r = {}
  r.requestsExpired = await sweep({ status: 'Requested', ownerResponseDueAt: { $lt: now } }, 'Expired', 'The owner did not respond in time', (b) => ({ title: 'Request expired', message: `${b.hotelName} did not reply in time. You have not been charged.`, link: `/bookings/${b._id}` }))
  r.paymentsExpired = await sweep({ status: 'Awaiting Payment', holdExpiresAt: { $lt: now } }, 'Expired', 'Payment was not completed in time', (b) => ({ title: 'Booking expired', message: `Your hold on ${b.hotelName} ended because payment was not completed.`, link: `/bookings/${b._id}` }))
  r.noShows = await sweep({ status: 'Confirmed', checkOut: { $lt: new Date(now.getTime() - settings.noShowGraceHours * HOUR) } }, 'No Show', 'Guest did not check in', null)
  r.autoCheckouts = await sweep({ status: 'Checked In', checkOut: { $lt: new Date(now.getTime() - settings.autoCheckoutGraceHours * HOUR) } }, 'Checked Out', 'Checked out automatically', null, { checkedOutAt: now })

  // Calendar rows that no longer matter
  await AvailabilityBlock.deleteMany({ released: true, updatedAt: { $lt: new Date(now.getTime() - 2 * 24 * HOUR) } })
  await AvailabilityBlock.deleteMany({ type: 'hold', expiresAt: { $lt: new Date(now.getTime() - 24 * HOUR) } })

  r.reminders = await sendReminders(now)
  r.lateCheckIns = await sendLateCheckInNotices(now)
  r.refundsRetried = await payments.retryRefunds()
  r.walletHoldsReleased = await payments.releaseStaleWalletHolds()
  r.cancellationRefundsFinished = await recoverCancellationRefunds(now)
  r.reconciled = await reconcilePayments(now)
  return r
}

// A confirmed booking is reminded twice: about a day before check-in (guest and host) and about two hours before
// (guest). Each reminder is claimed with one atomic update, so it is sent once even when several servers run this.
const REMINDERS = [
  { field: 'dayBefore', within: 24 * HOUR, after: 2 * HOUR, guest: (b) => ({ title: 'Your stay is coming up', message: `${b.hotelName}, ${when(b)}. Your check-in code is in the booking.` }), host: (b) => ({ title: 'Guest arriving soon', message: `${b.guestName} checks in at ${b.hotelName}, ${when(b)}.` }) },
  { field: 'soon', within: 2 * HOUR, guest: (b) => ({ title: 'Check-in is almost here', message: `${b.hotelName} is ready for you ${when(b)}. Keep your check-in code handy.` }) },
]

async function sendReminders(now) {
  let n = 0
  for (const { field, within, after = 0, guest, host } of REMINDERS) {
    const key = `reminders.${field}`
    const due = await Booking.find({ status: 'Confirmed', checkIn: { $gt: new Date(now.getTime() + after), $lte: new Date(now.getTime() + within) }, [key]: { $exists: false } }).limit(100)
    for (const b of due) {
      const claimed = await Booking.updateOne({ _id: b._id, status: 'Confirmed', [key]: { $exists: false } }, { [key]: now })
      if (!claimed.modifiedCount) continue
      n++
      const base = { link: `/bookings/${b._id}`, event: 'booking_status_updated', booking: b._id, eventKey: `reminder_${field}:${b._id}` }
      notifyUser(b.user, { ...base, ...guest(b) })
      if (host) notifyOwner(b.ownerId, { ...base, link: '/hotel/bookings', ...host(b) })
    }
  }
  return n
}

// The check-in time has passed and the guest is still not checked in: tell the guest and the host, once. The host is asked to
// mark the check-in, which also moves the booking's money from pending to available. Claimed with one atomic update, like the reminders.
const LATE_AFTER = 30 * MIN
async function sendLateCheckInNotices(now) {
  const due = await Booking.find({ status: 'Confirmed', paymentStatus: { $in: ['Paid', 'Partially Paid'] }, checkIn: { $lt: new Date(now.getTime() - LATE_AFTER) }, checkOut: { $gt: now }, 'reminders.late': { $exists: false } }).limit(100)
  let n = 0
  for (const b of due) {
    const claimed = await Booking.updateOne({ _id: b._id, status: 'Confirmed', 'reminders.late': { $exists: false } }, { 'reminders.late': now })
    if (!claimed.modifiedCount) continue
    n++
    const base = { event: 'booking_status_updated', booking: b._id, eventKey: `reminder_late:${b._id}` }
    notifyUser(b.user, { ...base, link: `/bookings/${b._id}`, title: 'Your check-in time has passed', message: `Your check-in at ${b.hotelName} was ${when(b)}. If you have arrived, show your check-in code to the host. If you cannot come, please contact the host.` })
    notifyOwner(b.ownerId, { ...base, link: '/hotel/checkin', title: 'Guest has not been checked in', message: `${b.guestName} at ${b.hotelName} was due ${when(b)} and is not checked in yet. Mark the check-in when they arrive; the booking's earnings stay pending until then.` })
  }
  return n
}

// A payment the gateway captured but we never heard about (closed tab, missed webhook)
export async function reconcilePayments(now = new Date()) {
  let gw
  try { gw = gateway() } catch { return 0 }
  if (gw.mode !== 'razorpay') return 0
  const open = await Payment.find({ status: 'Created', provider: { $ne: 'wallet' }, createdAt: { $lt: new Date(now.getTime() - 5 * MIN), $gt: new Date(now.getTime() - 3 * 24 * HOUR) } }).limit(20)
  let n = 0
  for (const p of open) {
    try {
      const items = await gw.fetchOrderPayments(p.orderId)
      const hit = items.find((x) => x.status === 'captured' && x.amount === payments.gatewayAmountOf(p))
      if (hit) { await confirmAfterPayment(p._id, hit, { now }); n++ }
    } catch (err) {
      console.error('Reconcile failed for', p.orderId, err.message)
    }
  }
  return n
}
