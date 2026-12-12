import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CalendarDays, ChevronLeft, FileText, KeyRound, Loader2, MapPin, Navigation, ParkingSquare, Phone, Share2, ShieldCheck, Users } from 'lucide-react'
import { MapView } from '@hotelapp/shared/components/MapPin.jsx'
import { buildTripPdf } from '@hotelapp/shared/utils/tripPdf.js'
import { buildInvoicePdf } from '@hotelapp/shared/utils/invoicePdf.js'
import { downloadFile, pdfName, shareFile } from '@hotelapp/shared/utils/shareFile.js'
import { toast } from 'sonner'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { HomeNavbar } from '../../components/home/HomeNav.jsx'
import { C } from '../../components/home/homeUi.jsx'
import { Countdown, PayButton, PriceBreakdown, STATUS_PILL, border, statusUi } from '../../components/booking/BookingParts.jsx'
import { isConnected } from '@hotelapp/core/realtime/socket.js'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, dateTime, formatPaise, slotText } from '@hotelapp/shared/utils/booking.js'
import { sentenceCase } from '../../utils/format.js'
import StayAddOns from '../../components/booking/StayAddOns.jsx'

const POLL_STATUSES = ['Requested', 'Awaiting Payment']

function Timeline({ history }) {
  if (!history?.length) return null
  return (
    <ol className="space-y-2.5 border-l pl-4" style={border}>
      {history.map((h, i) => (
        <li key={i} className="relative text-sm">
          <span className="absolute -left-[21px] top-1.5 w-2 h-2 rounded-full" style={{ background: C.primaryDark }} />
          <span className="font-semibold">{h.status}</span> <span style={{ color: C.muted }}>· {dateTime(h.at)}{h.note ? ` · ${h.note}` : ''}</span>
        </li>
      ))}
    </ol>
  )
}

function CancelDialog({ booking, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const refund = booking.refundIfCancelled
  const paid = booking.paymentStatus === 'Paid'

  const confirm = async () => {
    setBusy(true)
    try {
      const res = await api.post(`/user/bookings/${booking.id}/cancel`, { reason })
      toast.success(res.data.message)
      onDone(res.data.data)
    } catch (err) {
      toast.error(errorMessage(err))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-6 space-y-4">
        <h2 className="app-heading--compact">Cancel this booking?</h2>
        {paid ? (
          <div className="rounded-xl p-3 text-sm" style={{ background: C.peach }}>
            {refund && refund.refundPaise > 0
              ? <>You will get <b>{formatPaise(refund.refundPaise)}</b> ({refund.percent}% of what you paid) added to your <Link to="/hotel/wallet" className="underline">Zomzo Hotel wallet</Link>.</>
              : refund?.blackout ? <>No refund: this stay falls on non-refundable dates ({refund.blackout}).</>
              : <>This booking is no longer eligible for a refund under the cancellation policy.</>}
          </div>
        ) : <p className="text-sm" style={{ color: C.muted }}>You have not paid yet, so nothing will be charged.</p>}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional)" className="w-full rounded-xl border px-4 py-3 text-sm min-h-[80px]" style={border} />
        <div className="flex gap-3">
          <button type="button" onClick={onClose} className="flex-1 rounded-full border py-2.5 text-sm font-semibold cursor-pointer" style={border}>Keep booking</button>
          <button type="button" onClick={confirm} disabled={busy} className="flex-1 rounded-full py-2.5 text-sm font-semibold text-white bg-red-600 disabled:opacity-60 cursor-pointer">{busy ? 'Cancelling…' : 'Yes, cancel'}</button>
        </div>
      </div>
    </div>
  )
}

// The exact place, shown only once the booking is confirmed and paid (the server decides; this just draws what it sent)
function ExactLocation({ b }) {
  const loc = b.exactLocation
  const [sharing, setSharing] = useState(false)
  // A PDF with the dates, address, directions and contacts, for the people travelling with you (the check-in code is left out)
  const shareTrip = async () => {
    setSharing(true)
    try {
      const blob = await buildTripPdf(b)
      if (!blob) return
      const result = await shareFile(blob, pdfName(`trip-${b.villaName}`, 'trip'), { title: `Trip to ${b.villaName}`, text: `My trip to ${b.villaName} (booking ${b.code})` })
      if (result === 'downloaded') toast.success('PDF saved. Attach it in WhatsApp to send it.')
    } catch {
      toast.error('Could not make the PDF. Please try again.')
    } finally {
      setSharing(false)
    }
  }
  const row = 'flex items-start gap-2.5 text-sm'
  return (
    <section className="bg-white rounded-2xl border p-5 space-y-4" style={border}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-2.5 min-w-0">
          <MapPin className="w-5 h-5 shrink-0 mt-0.5" style={{ color: C.primaryDark }} />
          <div className="min-w-0">
            <h2 className="app-heading--compact">Your villa's location</h2>
            <p className="text-sm mt-1 break-words">{loc.address || b.approxPlace}</p>
          </div>
        </div>
        {loc.directionsUrl && (
          <a href={loc.directionsUrl} target="_blank" rel="noreferrer" className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-white" style={{ background: C.primaryDark }}>
            <Navigation className="w-4 h-4" /> Get directions
          </a>
        )}
      </div>
      <button type="button" onClick={shareTrip} disabled={sharing} className="inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer" style={{ ...border, color: C.primaryDark }}>
        {sharing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Share trip details (PDF)
      </button>
      {loc.geo ? <MapView lat={loc.geo.lat} lng={loc.geo.lng} className="h-72 lg:h-96" /> : <p className="rounded-xl p-3 text-xs" style={{ background: C.cream, color: C.muted }}>The host has not pinned the villa on the map. Use the address above.</p>}
      {(loc.checkInInstructions || loc.parkingInfo || b.host) && (
        <div className="space-y-3 border-t pt-4" style={border}>
          {loc.checkInInstructions && <p className={row}><KeyRound className="w-4 h-4 shrink-0 mt-0.5" style={{ color: C.muted }} /><span><b className="block">Check-in instructions</b><span style={{ color: C.muted }}>{loc.checkInInstructions}</span></span></p>}
          {loc.parkingInfo && <p className={row}><ParkingSquare className="w-4 h-4 shrink-0 mt-0.5" style={{ color: C.muted }} /><span><b className="block">Parking</b><span style={{ color: C.muted }}>{loc.parkingInfo}</span></span></p>}
          {b.host?.phone && <p className={row}><Phone className="w-4 h-4 shrink-0 mt-0.5" style={{ color: C.muted }} /><span><b className="block">Host: {b.host.name}</b><a href={`tel:${b.host.phone}`} className="underline" style={{ color: C.primaryDark }}>{b.host.phone}</a></span></p>}
        </div>
      )}
    </section>
  )
}

export default function BookingDetail() {
  const { id } = useParams()
  const [b, setB] = useState(null)
  const [error, setError] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [invoicing, setInvoicing] = useState(false)

  // Always fetched fresh, so after the balance is paid the same invoice comes back as fully paid
  const getInvoice = async (action) => {
    setInvoicing(action)
    try {
      const inv = (await api.get(`/user/bookings/${id}/invoice`)).data.data
      const blob = await buildInvoicePdf(inv)
      if (action === 'download') { if (await downloadFile(blob, pdfName(inv.number, 'invoice')) === 'saved') toast.success('Invoice saved.') }
      else {
        const result = await shareFile(blob, pdfName(inv.number, 'invoice'), { title: inv.number, text: `Invoice ${inv.number}` })
        if (result === 'downloaded') toast.success('Invoice saved.')
      }
    } catch (err) { toast.error(errorMessage(err)) } finally { setInvoicing(false) }
  }

  const load =useCallback(() => api.get(`/user/bookings/${id}`).then((r) => setB(r.data.data)).catch((err) => setError(errorMessage(err))), [id])
  useEffect(() => { load() }, [load])
  // A live update for this booking reloads it at once
  useSocketEvent(BOOKING_EVENTS, (p) => { if (!p?.bookingId || p.bookingId === id) load() })

  // While waiting for the host or for payment, keep the page fresh
  useEffect(() => {
    if (!b || !POLL_STATUSES.includes(b.status)) return undefined
    // The live connection brings changes by itself; asking now and then is only the fallback
    let n = 0
    const t = setInterval(() => { if (!isConnected() || ++n % 6 === 0) load() }, 10000)
    return () => clearInterval(t)
  }, [b, load])

  const paid = (data) => {
    if (data) { setB(data); if (data.status === 'Confirmed') toast.success('Payment received. Your booking is confirmed!') } else { toast.message('Payment is being processed…'); load() }
  }

  if (error) return <><HomeNavbar /><div className="max-w-md mx-auto py-24 text-center"><p className="font-semibold">{error}</p><Link to="/hotel/bookings" className="underline text-sm">My bookings</Link></div></>
  if (!b) return <><HomeNavbar /><div className="max-w-3xl mx-auto px-4 py-10"><div className="h-72 rounded-2xl bg-[#E5EEFF] animate-pulse" /></div></>

  const ui = statusUi(b.status)
  const Icon = ui.icon
  const cancelText = b.cancellation
    ? `Cancelled by ${b.cancellation.by === 'owner' ? 'the host' : b.cancellation.by === 'admin' ? 'support' : b.cancellation.by === 'system' ? 'the platform' : 'you'}${b.cancellation.reason ? `: ${b.cancellation.reason}` : ''}. ${b.cancellation.refundPaise ? `${formatPaise(b.cancellation.refundPaise)} (${b.cancellation.refundPercent}%) was added to your Zomzo Hotel wallet.` : 'No refund applies.'}`
    : ''

  return (
    <div className="min-h-screen antialiased pb-16" style={{ background: C.cream, color: C.ink }}>
      <HomeNavbar />
      <div className="max-w-3xl mx-auto px-4 pt-11 md:pt-6 space-y-5">
        <Link to="/hotel/bookings" className="inline-flex items-center gap-1 text-sm font-medium" style={{ color: C.primaryDark }}><ChevronLeft className="w-4 h-4" /> My bookings</Link>

        <div className={`rounded-2xl border p-4 flex gap-3 ${ui.tone}`}>
          <Icon className="w-6 h-6 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">{ui.title}</p>
            <p className="text-sm">{b.status === 'Cancelled' ? cancelText : b.status === 'Rejected' && b.rejectReason ? `${ui.text} Reason: ${b.rejectReason}` : ui.text}</p>
            {b.status === 'Requested' && b.ownerResponseDueAt && <div className="mt-1.5"><Countdown to={b.ownerResponseDueAt} label="Host reply due:" /></div>}
            {b.status === 'Awaiting Payment' && b.holdExpiresAt && <div className="mt-1.5"><Countdown to={b.holdExpiresAt} label="Dates held:" /></div>}
          </div>
        </div>

        {['Confirmed', 'Checked In'].includes(b.status) && b.checkInCode && (
          <div className="rounded-2xl border bg-white p-5 text-center" style={border}>
            <p className="text-sm flex items-center justify-center gap-1.5" style={{ color: C.muted }}><ShieldCheck className="w-4 h-4" /> Your check-in code</p>
            <p className="font-serif-display text-4xl font-bold tracking-[0.3em] mt-1" style={{ color: C.primaryDark }}>{b.checkInCode}</p>
            <p className="text-xs mt-1" style={{ color: C.muted }}>Tell this code to the host when you arrive. Don't share it before.</p>
          </div>
        )}

        <section className="bg-white rounded-2xl border p-5 space-y-4" style={border}>
          <div className="flex gap-4">
            <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#E5EEFF] shrink-0">{b.image && <img src={assetUrl(b.image)} alt="" className="w-full h-full object-cover" />}</div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <Link to={`/hotel/villas/${b.villaId}`} className="font-serif-display text-lg font-semibold leading-tight">{b.villaName}</Link>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_PILL[b.status] || ''}`}>{sentenceCase(b.status)}</span>
              </div>
              {b.city && <p className="flex items-center gap-1 text-xs mt-0.5" style={{ color: C.muted }}><MapPin className="w-3.5 h-3.5" />{b.address || b.approxPlace || b.city}</p>}
              <p className="text-xs mt-1" style={{ color: C.muted }}>Booking {b.code} · {MODE_LABEL[b.mode]}</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <p className="flex items-start gap-2"><CalendarDays className="w-4 h-4 mt-0.5 shrink-0" style={{ color: C.muted }} /> <span className="min-w-0">{slotText(b)}</span></p>
            <p className="flex items-center gap-2"><Users className="w-4 h-4" style={{ color: C.muted }} /> {b.guests} {b.guests === 1 ? 'guest' : 'guests'}</p>
          </div>
        </section>

        {b.exactLocation ? <ExactLocation b={b} /> : ['Requested', 'Awaiting Payment'].includes(b.status) && (
          <section className="bg-white rounded-2xl border p-5 flex items-start gap-3" style={border}>
            <MapPin className="w-5 h-5 shrink-0 mt-0.5" style={{ color: C.primaryDark }} />
            <div>
              <h2 className="app-heading--compact">Location</h2>
              <p className="text-sm mt-1" style={{ color: C.muted }}>Exact location will be shared after booking confirmation. For now, the villa is in {b.approxPlace || b.city}.</p>
            </div>
          </section>
        )}

        {b.pricing && (
          <section className="bg-white rounded-2xl border p-5" style={border}>
          <h2 className="app-heading--compact mb-3">Payment</h2>
            <PriceBreakdown pricing={b.pricing} />
            <p className="text-xs mt-3" style={{ color: C.muted }}>Payment status: {b.paymentStatus}</p>
            {['Paid', 'Partially Paid'].includes(b.paymentStatus) && (
              <div className="mt-3 flex flex-wrap gap-2">
                {[['download', 'Download invoice', FileText], ['share', 'Share invoice', Share2]].map(([action, label, Icon]) => (
                  <button key={action} type="button" disabled={Boolean(invoicing)} onClick={() => getInvoice(action)} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-60" style={{ ...border, color: C.primaryDark }}>
                    {invoicing === action ? <Loader2 size={15} className="animate-spin" /> : <Icon size={15} />}
                    {label}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {b.paymentPlan?.type === 'partial' && ['Confirmed', 'Checked In', 'Checked Out'].includes(b.status) && (
          <section className="bg-white rounded-2xl border p-5 space-y-2" style={border}>
            <h2 className="app-heading--compact flex items-center justify-between gap-3"><span>Balance at check-in</span><span>{formatPaise(b.paymentPlan.balancePaise)}</span></h2>
            <p className="text-sm" style={{ color: C.muted }}>You paid {formatPaise(b.paymentPlan.advancePaise)} ({b.paymentPlan.advancePercent}%) when you booked.</p>
            {b.balance.status === 'Paid' ? (
              <p className="text-sm font-semibold text-emerald-700">Balance paid {b.balance.method === 'cash' ? 'in cash to the host' : 'online'}{b.balance.paidAt ? ` on ${dateTime(b.balance.paidAt)}` : ''}.</p>
            ) : (
              <>
                <p className="text-sm" style={{ color: C.muted }}>
                  {b.canPayBalance ? 'Pay the balance online below, or give cash to the host at check-in.' : `You can pay the balance online from ${dateTime(b.checkInOpensAt)}, 1 hour before your stay starts. Or give cash to the host at check-in.`}
                </p>
                <PayButton booking={b} balance disabled={!b.canPayBalance} onPaid={paid} onError={(m) => toast.error(m)} className="w-full" />
              </>
            )}
          </section>
        )}

        <StayAddOns bookingId={b.id} />

        {b.careTaker && (
          <section className="bg-white rounded-2xl border p-5 flex items-center justify-between gap-3" style={border}>
            <div className="min-w-0">
              <h2 className="app-heading--compact">Need help at the villa?</h2>
              <p className="text-xs mt-1" style={{ color: C.muted }}>If the host does not pick up, call the caretaker, {b.careTaker.name}.</p>
            </div>
            <a href={`tel:${b.careTaker.phone}`} className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-white" style={{ background: C.primaryDark }}><Phone className="w-4 h-4" /> {b.careTaker.phone}</a>
          </section>
        )}

        {b.deposit && ['Requested', 'Awaiting Payment', 'Confirmed', 'Checked In', 'Checked Out'].includes(b.status) && (
          <section className="bg-white rounded-2xl border p-5 space-y-2" style={border}>
            <h2 className="app-heading--compact flex items-center justify-between gap-3"><span>Security deposit</span><span>{formatPaise(b.deposit.amountPaise)}</span></h2>
            {b.deposit.status === 'Due' && <p className="text-sm" style={{ color: C.muted }}>Give this amount to the host when you check in. It is not part of the payment above. They return it when you check out, less the cost of anything lost or broken.</p>}
            {b.deposit.status === 'Collected' && <p className="text-sm" style={{ color: C.muted }}>The host received your deposit{b.deposit.collectedAt ? ` on ${dateTime(b.deposit.collectedAt)}` : ''}. It is returned at check-out, less the cost of anything lost or broken.</p>}
            {b.deposit.status === 'Settled' && (
              <div className="text-sm space-y-1">
                <p className="font-semibold text-emerald-700">{formatPaise(b.deposit.refundPaise)} returned to you by the host</p>
                {b.deposit.deductionPaise > 0 && <p style={{ color: C.muted }}>{formatPaise(b.deposit.deductionPaise)} was kept for: {b.deposit.deductionReason}</p>}
              </div>
            )}
            {b.deposit.note && <p className="text-xs" style={{ color: C.muted }}>Covers: {b.deposit.note}</p>}
          </section>
        )}

        <div className="flex flex-wrap gap-3">
          {b.canPay && <PayButton booking={b} onPaid={paid} onError={(m) => toast.error(m)} className="w-full" after={b.canCancel ? <button type="button" onClick={() => setCancelling(true)} className="shrink-0 rounded-full border px-4 py-3 text-xs font-semibold text-red-600 cursor-pointer" style={border}>Cancel booking</button> : null} />}
          {b.canCancel && !b.canPay && <button type="button" onClick={() => setCancelling(true)} className="self-center rounded-full border px-4 py-1.5 text-xs font-semibold text-red-600 cursor-pointer" style={border}>Cancel booking</button>}
          {b.canReview && <Link to="/hotel/bookings" className="rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ background: C.primary }}>Rate your stay</Link>}
        </div>

        <section className="bg-white rounded-2xl border p-5" style={border}>
          <h2 className="app-heading--compact mb-3">Progress</h2>
          <Timeline history={b.history} />
        </section>
      </div>
      {cancelling && <CancelDialog booking={b} onClose={() => setCancelling(false)} onDone={(data) => { setB(data); setCancelling(false) }} />}
    </div>
  )
}
