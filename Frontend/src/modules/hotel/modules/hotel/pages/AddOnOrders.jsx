import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { dateTime, formatPaise } from '@hotelapp/shared/utils/booking.js'
import { ownerAPI } from '../services/ownerAPI.js'
import { useAsync } from '../components/useAsync.js'
import { Card, Empty, ErrorBox, PageTitle, Pager, Spinner, Tabs } from '../components/ui.jsx'

// Add-ons guests chose. Accepting and recording cash happens on the booking's own page.
const TABS = [{ key: '', label: 'All' }, { key: 'Requested', label: 'Waiting for you' }, { key: 'Accepted', label: 'Cash pending' }, { key: 'Collected', label: 'Cash collected' }]
const STATUS = { Requested: 'Waiting for your reply', Accepted: 'Cash pending', Collected: 'Cash collected', Rejected: 'Declined', Cancelled: 'Cancelled' }
const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export default function AddOnOrders() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data: d, error, loading, reload } = useAsync(() => ownerAPI.addOnOrders({ status: status || undefined, page }), [status, page])
  useSocketEvent(BOOKING_EVENTS, () => reload())
  const sums = [['Cash collected', d?.summary.collected], ['Cash pending', d?.summary.pending], ['Waiting for your reply', d?.summary.waiting]]

  return (
    <>
      <PageTitle title="Add-on Orders" subtitle="Add-ons chosen by guests. You take the money at the villa and Zomzo Hotel takes no commission." />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {sums.map(([label, s]) => (
          <Card key={label}>
            <p className="text-xs font-semibold uppercase text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{formatPaise(s?.totalPaise || 0)}</p>
            <p className="text-xs text-slate-500">{s?.count || 0} order{s?.count === 1 ? '' : 's'}</p>
          </Card>
        ))}
      </div>
      <Tabs tabs={TABS} value={status} onChange={(t) => { setStatus(t); setPage(1) }} />
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !d && <Spinner />}
      {d && d.items.length === 0 && <Empty title="Nothing here" text="Add-ons guests ask for during their stay show up here." />}
      {d && d.items.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {d.items.map((r) => (
            <li key={r.id}>
              <Link to={`/hotel-partner/bookings/${r.bookingId}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{r.name}{r.dates.length ? ` (${r.dates.map(dayText).join(', ')})` : ''}</p>
                  <p className="text-xs text-slate-500">{r.guestName} · {r.bookingCode} · {r.villaName}</p>
                  <p className="text-xs text-slate-500">Asked {dateTime(r.createdAt)}{r.collectedAt ? ` · cash taken ${dateTime(r.collectedAt)}` : ''}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-bold text-slate-900">{formatPaise(r.totalPaise)}</p>
                  {r.gstPaise > 0 && <p className="text-[11px] text-slate-500">incl. {formatPaise(r.gstPaise)} GST</p>}
                  <p className="text-xs font-semibold text-sky-700">{STATUS[r.status]}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {d && <Pager page={d.page} pages={d.pages} onChange={setPage} />}
    </>
  )
}
