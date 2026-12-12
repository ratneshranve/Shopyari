import { useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { confirmDialog } from '@hotelapp/shared/utils/confirm.js'
import { dateTime, formatPaise } from '@hotelapp/shared/utils/booking.js'
import { ownerAPI } from '../services/ownerAPI.js'
import { useAsync } from './useAsync.js'
import { Btn, Card } from './ui.jsx'

// Add-ons the guest chose. The host accepts, takes the cash at the villa and records it. No commission is charged.
const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function CashAddOns({ bookingId }) {
  const { data, reload } = useAsync(() => ownerAPI.bookingAddOns(bookingId), [bookingId])
  const [busy, setBusy] = useState(false)
  useSocketEvent(BOOKING_EVENTS, (p) => { if (!p?.bookingId || p.bookingId === bookingId) reload() })

  const answer = async (r, action, ok) => {
    if (action === 'collected' && !(await confirmDialog(`Confirm you took ${formatPaise(r.totalPaise)} in cash for ${r.name}?`, { title: 'Cash received?', confirmText: 'Yes, I took it', tone: 'default' }))) return
    setBusy(true)
    try {
      await ownerAPI.answerAddOn(bookingId, r.id, action)
      toast.success(ok)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      await reload()
      setBusy(false)
    }
  }

  if (!data?.requests.length) return null
  return (
    <Card title="Add-ons (cash at the villa)">
      <ul className="divide-y divide-slate-100">
        {data.requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{r.name} · {formatPaise(r.totalPaise)}</p>
              <p className="text-xs text-slate-500">
                {r.dates.length ? `${r.dates.map(dayText).join(', ')} · ` : ''}{r.gstPaise ? `includes ${formatPaise(r.gstPaise)} GST · ` : ''}
                {r.status === 'Requested' ? 'Waiting for your reply' : r.status === 'Accepted' ? 'Cash pending' : r.status === 'Collected' ? `Cash collected on ${dateTime(r.collectedAt)}` : r.status === 'Rejected' ? 'Declined' : 'Cancelled'}
              </p>
            </div>
            <div className="flex gap-2">
              {r.status === 'Requested' && data.canAnswer && <Btn loading={busy} onClick={() => answer(r, 'accept', 'Accepted. Collect the cash from the guest.')}>Accept</Btn>}
              {r.status === 'Requested' && <Btn variant="outline" disabled={busy} onClick={() => answer(r, 'reject', 'Declined')}>Reject</Btn>}
              {r.status === 'Accepted' && data.canCollect && <Btn loading={busy} onClick={() => answer(r, 'collected', 'Cash recorded')}>Cash collected</Btn>}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  )
}
