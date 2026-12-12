import { useState } from 'react'
import { confirmDialog } from '@hotelapp/shared/utils/confirm.js'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, MapPin, Phone, User, Users } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { ownerAPI } from '../services/ownerAPI.js'
import { buildInvoicePdf } from '@hotelapp/shared/utils/invoicePdf.js'
import { downloadFile, pdfName, shareFile } from '@hotelapp/shared/utils/shareFile.js'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, ErrorBox, Field, Input, Pill, Spinner, Textarea } from '../components/ui.jsx'
import PayQr from '../components/PayQr.jsx'
import CashAddOns from '../components/CashAddOns.jsx'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, dateTime, formatPaise, slotText, timeLeft } from '@hotelapp/shared/utils/booking.js'

function Row({ label, children }) {
  return <div className="flex justify-between gap-4 py-2 text-sm"><dt className="text-slate-500">{label}</dt><dd className="text-right font-medium text-slate-900">{children}</dd></div>
}

// One booking on its own page: who, when, money, what the owner can do now, and what happened so far
export default function BookingPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: b, error, loading, reload } = useAsync(() => ownerAPI.booking(id), [id])
  const getInvoice = async (action) => {
    try {
      const inv = await ownerAPI.invoice(id)
      const blob = await buildInvoicePdf(inv)
      if (action === 'download') { if (await downloadFile(blob, pdfName(inv.number, 'invoice')) === 'saved') toast.success('Invoice saved.') }
      else if (await shareFile(blob, pdfName(inv.number, 'invoice'), { title: inv.number, text: `Invoice ${inv.number}` }) === 'downloaded') toast.success('Invoice saved.')
    } catch (err) { toast.error(errorMessage(err)) }
  }
  const [mode, setMode] = useState(null) // 'reject' | 'cancel' | 'checkin'
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [collected, setCollected] = useState(false) // host confirms they received the security deposit
  const [keep, setKeep] = useState('') // rupees kept from the deposit for damage

  // the page updates the moment the guest pays the balance: the server tells us over the socket (no repeated requests)
  useSocketEvent(BOOKING_EVENTS, (p) => { if (!p?.bookingId || p.bookingId === id) reload() })

  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/hotel-partner/bookings'))

  const run = async (fn, ok) => {
    setBusy(true)
    try {
      await fn()
      toast.success(ok)
      setMode(null)
      setText('')
      setCollected(false)
      setKeep('')
      await reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !b) return <Spinner />
  if (error) return <div className="space-y-3"><button type="button" onClick={back} className="text-sm font-semibold text-sky-700">← Back</button><ErrorBox message={error} onRetry={reload} /></div>

  const canAct = b.canRespond || b.canCheckIn || b.canCheckOut || b.canCancel
  const dep = b.deposit
  const keepPaise = Math.round(Number(keep || 0) * 100)
  const keepOk = Number.isFinite(keepPaise) && keepPaise >= 0 && keepPaise <= (dep?.amountPaise || 0) && (keepPaise === 0 || text.trim())
  const depositPay = { deductionPaise: keepPaise, reason: text.trim() }
  // the form that returns the deposit, used at check-out and again later if it was skipped
  const settleForm = dep && (
    <div className="space-y-2">
      <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">The guest gave you a deposit of <b>{formatPaise(dep.amountPaise)}</b>. Return it to them, less the cost of anything lost or broken.</p>
      <Field label="Amount to keep for damage (₹)" hint={`Leave 0 to return all ${formatPaise(dep.amountPaise)}. You return ${formatPaise(Math.max(0, dep.amountPaise - (keepOk ? keepPaise : 0)))}.`}><Input type="number" min="0" max={dep.amountPaise / 100} value={keep} onChange={(e) => setKeep(e.target.value)} /></Field>
      {keepPaise > 0 && <Field label="What was damaged or broken? (the guest will see this)"><Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></Field>}
    </div>
  )

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <button type="button" onClick={back} className="inline-flex items-center gap-1 text-sm font-semibold text-sky-700 cursor-pointer"><ChevronLeft className="h-4 w-4" /> Bookings</button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Booking {b.code}</h1>
          <p className="text-sm text-slate-500">{MODE_LABEL[b.mode]} · {b.confirmationMode === 'request' ? 'Request to book' : 'Instant booking'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2"><Pill>{b.status}</Pill><Pill>{b.paymentStatus}</Pill></div>
      </div>

      {b.status === 'Requested' && b.ownerResponseDueAt && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Reply within {timeLeft(b.ownerResponseDueAt).replace(' left', '')}, or this request expires and the dates open up again.</p>}
      {b.status === 'Awaiting Payment' && b.holdExpiresAt && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Waiting for the guest to pay ({timeLeft(b.holdExpiresAt)}). The dates stay held for them until then.</p>}

      <Card>
        <div className="flex gap-4">
          <div className="h-20 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100">{b.villa?.image && <img src={assetUrl(b.villa.image)} alt="" className="h-full w-full object-cover" />}</div>
          <div className="min-w-0">
            <Link to={b.villa ? `/hotel-partner/villas/${b.villa.id}` : '/hotel-partner/villas'} className="font-semibold text-slate-900 hover:text-sky-700">{b.villa?.name || b.villaName}</Link>
            {b.villa?.address && <p className="mt-0.5 flex items-start gap-1 text-xs text-slate-500"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{b.villa.address}</p>}
          </div>
        </div>
        <dl className="mt-4 divide-y divide-slate-100">
          <Row label={<span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" /> When</span>}>{slotText(b)}</Row>
          <Row label={<span className="flex items-center gap-1.5"><Users className="h-4 w-4" /> Guests</span>}>{b.guests}</Row>
          {b.groupType && <Row label="Group">{b.groupType}</Row>}
          {b.checkedInAt && <Row label="Checked in">{dateTime(b.checkedInAt)}</Row>}
          {b.checkedOutAt && <Row label="Checked out">{dateTime(b.checkedOutAt)}</Row>}
        </dl>
      </Card>

      <Card title="Guest">
        <dl className="divide-y divide-slate-100">
          <Row label={<span className="flex items-center gap-1.5"><User className="h-4 w-4" /> Name</span>}>{b.guest.name}</Row>
          {b.guest.phone && <Row label={<span className="flex items-center gap-1.5"><Phone className="h-4 w-4" /> Phone</span>}><a href={`tel:${b.guest.phone}`} className="text-sky-700">{b.guest.phone}</a></Row>}
        </dl>
      </Card>

      {b.paymentPlan?.type === 'partial' && ['Confirmed', 'Checked In', 'Checked Out', 'No Show'].includes(b.status) && (
        <Card title="Balance at check-in">
          <dl className="divide-y divide-slate-100">
            <Row label="Total">{formatPaise(b.totalPaise)}</Row>
            <Row label={`Paid online when booking (${b.paymentPlan.advancePercent}%)`}>{formatPaise(b.paymentPlan.advancePaise)}</Row>
            <Row label="Balance"><span className="text-base font-bold text-slate-900">{formatPaise(b.paymentPlan.balancePaise)}</span></Row>
          </dl>
          {b.balance.status === 'Paid' ? (
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">Balance collected {b.balance.method === 'cash' ? 'in cash' : 'online'}{b.balance.paidAt ? ` on ${dateTime(b.balance.paidAt)}` : ''}.</p>
          ) : b.status === 'Confirmed' && !b.canCollectBalance ? (
            <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">You can collect the balance from {dateTime(b.checkInOpensAt)}, 1 hour before the stay starts. The guest can be checked in once it is paid.</p>
          ) : b.canCollectBalance ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-900">Guest pays online</p>
                <p className="mt-1 text-xs text-slate-500">The guest scans this code, or taps "Pay balance" in their Zomzo Hotel booking. The money goes to Zomzo Hotel and your share is added to your wallet. This page updates by itself.</p>
                <div className="mt-3 flex justify-center"><PayQr url={`${window.location.origin}/bookings/${b.id}`} /></div>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm font-semibold text-slate-900">Guest pays cash</p>
                <p className="mt-1 text-xs text-slate-500">You keep the cash. Zomzo Hotel's commission on it is added to your commission due, which you pay online from your Wallet.</p>
                {b.cash?.limitReached ? (
                  <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">Your commission due of {formatPaise(b.cash.duePaise)} has reached the limit of {formatPaise(b.cash.limitPaise)}. <Link to="/hotel-partner/wallet" className="font-semibold underline">Pay your dues</Link> first, or ask the guest to pay online.</p>
                ) : (
                  <Btn className="mt-3 w-full" loading={busy} onClick={async () => { if (await confirmDialog(`Confirm you took ${formatPaise(b.paymentPlan.balancePaise)} in cash from the guest?`, { title: "Cash received?", confirmText: "Yes, I took it", tone: "default" })) run(() => ownerAPI.collectCash(b.id), 'Cash recorded. You can check the guest in now.') }}>I took {formatPaise(b.paymentPlan.balancePaise)} in cash</Btn>
                )}
              </div>
            </div>
          ) : null}
        </Card>
      )}

      <CashAddOns bookingId={b.id} />

      <Card title="Payment">
        <p className={`mb-3 rounded-lg p-3 text-sm ${b.paymentPlan?.type === 'partial' ? 'bg-amber-50 text-amber-800' : 'bg-sky-50 text-sky-800'}`}>
          {b.paymentPlan?.type === 'partial'
            ? <><b>Part payment:</b> {formatPaise(b.paymentPlan.advancePaise)} ({b.paymentPlan.advancePercent}%) online when booking, {formatPaise(b.paymentPlan.balancePaise)} at check-in (online or cash).</>
            : <><b>Full payment:</b> the guest pays the whole amount online. Nothing to collect at check-in.</>}
        </p>
        {b.pricing?.lines && (
          <ul className="space-y-1.5 text-sm">
            {b.pricing.lines.map((l, i) => <li key={i} className="flex justify-between"><span className={l.amountPaise < 0 ? 'text-emerald-700' : 'text-slate-600'}>{l.label}</span><span>{l.amountPaise < 0 ? '−' : ''}{formatPaise(Math.abs(l.amountPaise))}</span></li>)}
          </ul>
        )}
        <dl className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
          <Row label={b.paymentPlan?.type === 'partial' ? 'Guest paid so far' : 'Guest paid'}>{formatPaise(b.paymentPlan?.type === 'partial' ? (['Paid', 'Partially Paid'].includes(b.paymentStatus) ? b.paymentPlan.advancePaise + (b.balance?.status === 'Paid' ? b.balance.paidPaise : 0) : 0) : b.totalPaise)}</Row>
          <Row label="Platform fees">−{formatPaise(Math.max(0, b.totalPaise - b.payoutPaise))}</Row>
          <Row label="Your payout"><span className="text-base font-bold text-slate-900">{formatPaise(b.payoutPaise)}</span></Row>
          {b.payment?.method && <Row label="Paid with">{b.payment.method}</Row>}
          {['Paid', 'Partially Paid'].includes(b.paymentStatus) && <Row label="Invoice"><span className="flex gap-3 font-semibold text-blue-700"><button type="button" onClick={() => getInvoice('download')} className="underline">Download</button><button type="button" onClick={() => getInvoice('share')} className="underline">Share</button></span></Row>}
          {b.payment?.refundedPaise > 0 && <Row label="Refunded to guest">{formatPaise(b.payment.refundedPaise)}</Row>}
        </dl>
      </Card>

      {dep && !['Cancelled', 'Rejected', 'Expired'].includes(b.status) && (
        <Card title="Security deposit">
          <dl className="divide-y divide-slate-100">
            <Row label="Deposit">{formatPaise(dep.amountPaise)}</Row>
            <Row label="Status">{dep.status === 'Due' ? 'To collect at check-in' : dep.status === 'Collected' ? 'You are holding it' : 'Settled'}</Row>
            {dep.collectedAt && <Row label="Collected">{dateTime(dep.collectedAt)}</Row>}
            {dep.status === 'Settled' && <Row label="Returned to guest">{formatPaise(dep.refundPaise)}</Row>}
            {dep.deductionPaise > 0 && <Row label="Kept for damage">{formatPaise(dep.deductionPaise)} · {dep.deductionReason}</Row>}
          </dl>
          {dep.status === 'Collected' && b.status === 'Checked Out' && (
            mode === 'settle' ? (
              <div className="mt-3 space-y-2">
                {settleForm}
                <div className="flex gap-2"><Btn variant="outline" onClick={() => { setMode(null); setKeep(''); setText('') }}>Back</Btn><Btn loading={busy} disabled={!keepOk} onClick={() => run(() => ownerAPI.settleDeposit(b.id, depositPay), 'Deposit settled. The guest has been told.')}>Confirm</Btn></div>
              </div>
            ) : <div className="mt-3"><Btn onClick={() => setMode('settle')}>Return deposit</Btn></div>
          )}
        </Card>
      )}

      {(b.rejectReason || b.cancellation) && (
        <Card title="Why it ended">
          <dl className="divide-y divide-slate-100">
            {b.rejectReason && <Row label="Decline reason">{b.rejectReason}</Row>}
            {b.cancellation && <Row label="Cancelled by">{b.cancellation.by}</Row>}
            {b.cancellation?.reason && <Row label="Reason">{b.cancellation.reason}</Row>}
            {b.cancellation?.refundPaise > 0 && <Row label="Refund">{formatPaise(b.cancellation.refundPaise)} ({b.cancellation.refundPercent}%)</Row>}
          </dl>
        </Card>
      )}

      {canAct && (
        <Card title="What would you like to do?">
          {b.canCheckIn && b.balanceDue && (
            <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Check-in opens after the balance of {formatPaise(b.paymentPlan.balancePaise)} is collected, online or in cash. {b.canCollectBalance ? 'See "Balance at check-in" above.' : `You can collect it from ${dateTime(b.checkInOpensAt)}.`}</p>
          )}
          {b.canCheckIn && !b.balanceDue && !b.checkInOpen && (
            <p className="mb-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Check-in opens at {dateTime(b.checkInOpensAt)}, 1 hour before the stay starts.</p>
          )}
          {mode === null && (
            <div className="flex flex-wrap gap-2">
              {b.canRespond && <Btn loading={busy} onClick={() => run(() => ownerAPI.accept(b.id), 'Accepted. The guest can pay now.')}>Accept request</Btn>}
              {b.canRespond && <Btn variant="outline" onClick={() => setMode('reject')}>Decline</Btn>}
              {b.canCheckIn && <Btn disabled={!b.checkInOpen || b.balanceDue} onClick={() => setMode('checkin')}>Check in guest</Btn>}
              {b.canCheckOut && (dep?.status === 'Collected'
                ? <Btn onClick={() => setMode('checkout')}>Check out guest</Btn>
                : <Btn loading={busy} onClick={() => run(() => ownerAPI.checkOut(b.id), 'Guest checked out')}>Check out guest</Btn>)}
              {b.canCancel && <Btn variant="danger" onClick={() => setMode('cancel')}>Cancel booking</Btn>}
            </div>
          )}
          {mode === 'reject' && (
            <div className="space-y-2">
              <Field label="Reason (the guest will see this)"><Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></Field>
              <div className="flex gap-2"><Btn variant="outline" onClick={() => setMode(null)}>Back</Btn><Btn variant="danger" loading={busy} onClick={() => run(() => ownerAPI.reject(b.id, text), 'Request declined')}>Decline request</Btn></div>
            </div>
          )}
          {mode === 'cancel' && (
            <div className="space-y-2">
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">The guest will get a <b>full refund</b>. Cancelling confirmed bookings can affect your listing.</p>
              <Field label="Why are you cancelling? (required, the guest will see this)"><Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} /></Field>
              <div className="flex gap-2"><Btn variant="outline" onClick={() => setMode(null)}>Back</Btn><Btn variant="danger" loading={busy} disabled={!text.trim()} onClick={() => run(() => ownerAPI.cancel(b.id, text), 'Booking cancelled')}>Cancel booking</Btn></div>
            </div>
          )}
          {mode === 'checkin' && (
            <div className="space-y-2">
              <Field label="Ask the guest for their 6-digit check-in code" hint="They can see it in their booking on the Zomzo Hotel app."><Input value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoFocus className="text-center text-xl tracking-[0.4em]" /></Field>
              {dep?.status === 'Due' && (
                <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  <input type="checkbox" className="mt-1" checked={collected} onChange={(e) => setCollected(e.target.checked)} />
                  <span>I have collected the security deposit of <b>{formatPaise(dep.amountPaise)}</b> from the guest. I will return it at check-out, less any damage.</span>
                </label>
              )}
              <div className="flex gap-2"><Btn variant="outline" onClick={() => { setMode(null); setCollected(false) }}>Back</Btn><Btn loading={busy} disabled={text.length < 6 || (dep?.status === 'Due' && !collected)} onClick={() => run(() => ownerAPI.checkIn(b.id, text, collected), 'Guest checked in')}>Verify &amp; check in</Btn></div>
            </div>
          )}
          {mode === 'checkout' && (
            <div className="space-y-2">
              {settleForm}
              <div className="flex gap-2"><Btn variant="outline" onClick={() => { setMode(null); setKeep(''); setText('') }}>Back</Btn><Btn loading={busy} disabled={!keepOk} onClick={() => run(() => ownerAPI.checkOut(b.id, depositPay), 'Guest checked out and the deposit is settled')}>Check out &amp; return deposit</Btn></div>
            </div>
          )}
        </Card>
      )}

      <Card title="Progress">
        <ol className="space-y-3 border-l border-slate-200 pl-4">
          {b.history.map((h, i) => (
            <li key={i} className="relative text-sm">
              <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-sky-600" />
              <span className="font-semibold text-slate-900">{h.status}</span> <span className="text-slate-500">· {dateTime(h.at)} · {h.by}{h.note ? ` · ${h.note}` : ''}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
