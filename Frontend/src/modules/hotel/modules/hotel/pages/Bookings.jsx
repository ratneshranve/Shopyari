import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useAsync } from '../components/useAsync.js'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { Btn, Empty, ErrorBox, Input, PageTitle, Pager, Pill, Select, Spinner, Tabs, Textarea } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, formatPaise, slotText, timeLeft } from '@hotelapp/shared/utils/booking.js'

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending requests' },
  { key: 'awaiting', label: 'Awaiting payment' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'upcoming', label: 'Upcoming stays' },
  { key: 'inhouse', label: 'In house' },
  { key: 'past', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled & rejected' },
]

// How the guest chose to pay, seen from the request onwards
function PlanTag({ plan }) {
  const part = plan?.type === 'partial'
  return <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${part ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'}`}>{part ? `Part payment (${plan.advancePercent}%)` : 'Full payment'}</span>
}

export default function Bookings() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') || 'all'
  const villa = params.get('villa') || ''
  const [search, setSearch] = useState(params.get('search') || '')
  const [q, setQ] = useState(params.get('search') || '')
  const [page, setPage] = useState(1)

  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1) }, 300); return () => clearTimeout(t) }, [search])

  const villas = useAsync(() => ownerAPI.villas(), [])
  const list = useAsync(() => ownerAPI.bookings({ tab: tab === 'all' ? undefined : tab, villa: villa || undefined, search: q || undefined, page }), [tab, villa, q, page])
  const d = list.data
  // New requests, payments and cancellations appear in the list without a refresh
  useSocketEvent(BOOKING_EVENTS, () => list.reload())
  const [busyId, setBusyId] = useState('')
  const [declining, setDeclining] = useState('') // id of the request being declined, with its reason
  const [reason, setReason] = useState('')

  // Accept or decline a request right from the list
  const respond = async (b, fn, ok) => {
    setBusyId(b.id)
    try {
      await fn()
      toast.success(ok)
      setDeclining('')
      setReason('')
      await list.reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusyId('')
    }
  }
  const set = (patch) => { const next = new URLSearchParams(params); Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k))); setParams(next, { replace: true }); setPage(1) }

  const tabs = TABS.map((t) => (t.key === 'pending' && d?.pendingRequests ? { ...t, badge: d.pendingRequests } : t))

  return (
    <>
      <PageTitle title="Bookings" subtitle="Requests, confirmed stays and everything in between" />
      <Tabs tabs={tabs} value={tab} onChange={(t) => set({ tab: t === 'all' ? '' : t })} />
      <div className="my-3 sm:my-4 flex flex-col sm:flex-row gap-2 sm:gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search booking ID or guest" className="!pl-8 !py-1.5 sm:!py-2 text-xs sm:text-sm" aria-label="Search bookings" />
        </div>
        <Select value={villa} onChange={(e) => set({ villa: e.target.value })} aria-label="Villa" className="!py-1.5 sm:!py-2 text-xs sm:text-sm !w-auto min-w-44">
          <option value="">All villas</option>
          {(villas.data || []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
        </Select>
      </div>

      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !d && <Spinner />}
      {d && d.items.length === 0 && <Empty title="Nothing here" text={tab === 'pending' ? 'No booking requests are waiting for you.' : 'No bookings match these filters.'} />}
      {d && d.items.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {d.items.map((b) => (
              <li key={b.id}>
                <Link to={`/hotel-partner/bookings/${b.id}`} className="block px-3.5 py-2.5 sm:px-4 sm:py-3.5 text-left hover:bg-slate-50 transition-colors">
                  {/* Mobile compact view */}
                  <div className="sm:hidden space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-semibold text-sm text-slate-900 leading-snug capitalize">{b.guest.name}</p>
                          <span className="text-[11px] font-mono text-slate-400 shrink-0">#{b.code}</span>
                        </div>
                        <p className="truncate text-[11px] text-slate-500 leading-tight capitalize">{b.villaName}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-sm text-slate-900 leading-snug">{formatPaise(b.payoutPaise)}</p>
                        <p className="text-[10px] text-slate-400 leading-tight">your payout</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 gap-2">
                      <p className="truncate font-medium text-slate-700">{slotText(b)}</p>
                      <span className="text-[11px] text-slate-500 shrink-0">{MODE_LABEL[b.mode]} · {b.guests} guests</span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5 pt-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                        <Pill>{b.status}</Pill>
                        <PlanTag plan={b.paymentPlan} />
                        {b.canRespond && <span className="text-[11px] font-semibold text-amber-700">{timeLeft(b.ownerResponseDueAt)}</span>}
                        {b.paymentPlan?.type === 'partial' && b.balance?.status === 'Due' && b.status === 'Confirmed' && (
                          <span className="text-[11px] font-semibold text-amber-700">Bal {formatPaise(b.paymentPlan.balancePaise)} due</span>
                        )}
                      </div>
                      {b.groupType && <span className="text-[11px] text-slate-400 shrink-0">{b.groupType}</span>}
                    </div>
                  </div>

                  {/* Desktop grid view */}
                  <div className="hidden sm:grid sm:grid-cols-[1.2fr_1.6fr_auto_auto] sm:items-center sm:gap-3">
                    <div className="min-w-0"><p className="truncate font-semibold text-slate-900 capitalize">{b.guest.name}</p><p className="truncate text-xs text-slate-500 capitalize">{b.code} · {b.villaName}</p></div>
                    <div className="min-w-0 text-sm text-slate-700"><p className="truncate">{slotText(b)}</p><p className="text-xs text-slate-500">{MODE_LABEL[b.mode]} · {b.guests} guests{b.groupType ? ` · ${b.groupType}` : ''}</p></div>
                    <div className="flex flex-wrap items-center gap-1.5"><Pill>{b.status}</Pill><PlanTag plan={b.paymentPlan} />{b.canRespond && <span className="text-xs font-semibold text-amber-700">{timeLeft(b.ownerResponseDueAt)}</span>}{b.paymentPlan?.type === 'partial' && b.balance?.status === 'Due' && b.status === 'Confirmed' && <span className="text-xs font-semibold text-amber-700">Balance {formatPaise(b.paymentPlan.balancePaise)} due</span>}</div>
                    <div className="text-right"><p className="font-semibold">{formatPaise(b.payoutPaise)}</p><p className="text-[11px] text-slate-500">your payout</p></div>
                  </div>
                </Link>
                {b.canRespond && (
                  <div className="px-3.5 pb-2.5 sm:px-4 sm:pb-3.5">
                    {declining === b.id ? (
                      <div className="space-y-2">
                        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={2} placeholder="Reason (the guest will see this)" aria-label="Reason for declining" />
                        <div className="flex gap-2">
                          <Btn size="sm" variant="outline" onClick={() => { setDeclining(''); setReason('') }}>Back</Btn>
                          <Btn size="sm" variant="danger" loading={busyId === b.id} onClick={() => respond(b, () => ownerAPI.reject(b.id, reason), 'Request declined')}>Decline request</Btn>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Btn size="sm" className="flex-1" loading={busyId === b.id} onClick={() => respond(b, () => ownerAPI.accept(b.id), 'Accepted. The guest can pay now.')}>Accept</Btn>
                        <Btn size="sm" variant="outline" className="flex-1" disabled={busyId === b.id} onClick={() => { setDeclining(b.id); setReason('') }}>Decline</Btn>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {d && <Pager page={d.page} pages={d.pages} onChange={setPage} />}
    </>
  )
}
