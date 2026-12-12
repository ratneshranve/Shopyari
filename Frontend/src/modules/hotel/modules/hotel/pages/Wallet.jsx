import { useState } from 'react'
import { confirmDialog } from '@hotelapp/shared/utils/confirm.js'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Clock, Landmark, Pencil } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, Empty, ErrorBox, Field, Input, Modal, PageTitle, Pager, Pill, Select, Spinner, Stat, Tabs } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'
import { BOOKING_EVENTS, useSocketEvent } from '@hotelapp/core/realtime/useSocketEvent.js'
import { MODE_LABEL, addDays, dateOnly, dateTime, formatPaise, todayStr } from '@hotelapp/shared/utils/booking.js'
import ImageUpload from '@hotelapp/shared/components/ImageUpload.jsx'
import DuesPayButton from '../components/DuesPayButton.jsx'
import { assetUrl } from '@hotelapp/services/api/config.js'

// One page for the host's money: what can be taken out now, what is on its way, what each booking earned, and the history.

// How each ledger row reads: a label, a sign and a colour
const TX = {
  booking_credit: { label: 'Booking', sign: '+', tone: 'text-emerald-700', icon: ArrowDownLeft },
  refund_debit: { label: 'Guest refund', sign: '−', tone: 'text-red-600', icon: ArrowUpRight },
  withdrawal_paid: { label: 'Sent to your bank', sign: '', tone: 'text-slate-500', icon: Landmark },
  cash_commission_due: { label: 'Cash commission due', sign: '−', tone: 'text-red-600', icon: ArrowUpRight },
  dues_paid: { label: 'Commission dues paid', sign: '', tone: 'text-emerald-700', icon: ArrowDownLeft },
}
const TABS = [{ key: 'history', label: 'History' }, { key: 'earnings', label: 'Earnings' }]
const EMPTY_BANK = { holderName: '', accountNumber: '', ifsc: '', bankName: '', upi: '', upiQr: '' }
const STAY_STATUS = { Earned: 'Stay completed', Upcoming: 'Upcoming' }

export default function Wallet() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'kamai' || params.get('tab') === 'earnings' ? 'earnings' : 'history'
  const [withdrawing, setWithdrawing] = useState(false)
  const [editingBank, setEditingBank] = useState(false)
  const [amount, setAmount] = useState('')
  const [bank, setBank] = useState(EMPTY_BANK)
  const [busy, setBusy] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)

  const wallet = useAsync(() => ownerAPI.wallet(), [])
  const w = wallet.data
  const refresh = () => { wallet.reload(); setRefreshTick((t) => t + 1) }
  // a booking was paid, cancelled or checked in: the balance and the held amount change
  useSocketEvent(BOOKING_EVENTS, refresh)

  const min = w ? w.minWithdrawalPaise / 100 : 500
  const canWithdraw = w && !w.cash.limitReached && w.bank.complete && !w.openWithdrawal && w.withdrawablePaise >= w.minWithdrawalPaise

  // Why the button is greyed out, in one sentence
  const reason = !w || canWithdraw ? '' : w.cash.limitReached ? `Your commission due of ${formatPaise(w.cash.duePaise)} has reached the limit. Pay your dues first.` : w.openWithdrawal ? 'A withdrawal is on its way to your bank. You can ask for another once it is done.'
    : !w.bank.complete ? 'Add your bank account or UPI details first.'
      : w.lockedPaise > 0 && w.withdrawablePaise + w.lockedPaise >= w.minWithdrawalPaise ? `${formatPaise(w.lockedPaise)} becomes available after you check the guest in.`
        : `You need at least ₹${min.toLocaleString('en-IN')} to withdraw. You have ${formatPaise(w.withdrawablePaise)}.`

  const withdraw = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await ownerAPI.withdraw(Number(amount))
      toast.success('Withdrawal requested. It will be sent to your bank.')
      setWithdrawing(false); setAmount(''); refresh()
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const cancel = async (id) => {
    if (!(await confirmDialog('Cancel this withdrawal? The amount goes back to your wallet.', { title: 'Cancel withdrawal', confirmText: 'Cancel withdrawal', cancelText: 'Keep it' }))) return
    try { await ownerAPI.cancelWithdrawal(id); toast.success('Withdrawal cancelled'); refresh() } catch (err) { toast.error(errorMessage(err)) }
  }
  const saveBank = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await ownerAPI.saveBank(bank)
      toast.success('Payout details saved')
      setEditingBank(false); setBank(EMPTY_BANK); wallet.reload()
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const setB = (k) => (e) => setBank((b) => ({ ...b, [k]: e.target.value }))
  const openBank = () => { setBank({ ...EMPTY_BANK, holderName: w.bank.holderName, ifsc: w.bank.ifsc, bankName: w.bank.bankName, upi: w.bank.upi, upiQr: w.bank.upiQr }); setEditingBank(true) }

  return (
    <>
      <PageTitle title="Wallet" />
      {wallet.error && <ErrorBox message={wallet.error} onRetry={wallet.reload} />}
      {!w && wallet.loading && <Spinner />}
      {w && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Total earnings" value={formatPaise(w.totalEarningsPaise)} sub="Online and cash, after fees" />
            <Stat label="Available balance" value={formatPaise(w.withdrawablePaise)} sub="Ready for your bank" />
            <Stat label="Pending earnings" value={formatPaise(w.lockedPaise)} sub="Available after you check the guest in" tone={w.lockedPaise ? 'warn' : undefined} />
            <Stat label="Commission due" value={formatPaise(w.cash.duePaise)} sub={w.cash.limitReached ? 'Limit reached, please pay' : `On cash bookings · limit ${formatPaise(w.cash.limitPaise)}`} tone={w.cash.duePaise ? 'warn' : undefined} />
          </div>

          {(w.cash.duePaise > 0 || w.cash.collectedPaise > 0) && (
            <Card title="Cash bookings and commission due">
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-slate-500">Cash collected</dt><dd className="font-semibold text-slate-900">{formatPaise(w.cash.collectedPaise)}</dd></div>
                <div><dt className="text-xs text-slate-500">Your share of it</dt><dd className="font-semibold text-slate-900">{formatPaise(w.cash.ownerSharePaise)}</dd></div>
                <div><dt className="text-xs text-slate-500">Commission due</dt><dd className="font-semibold text-red-600">{formatPaise(w.cash.duePaise)}</dd></div>
                <div><dt className="text-xs text-slate-500">Dues paid so far</dt><dd className="font-semibold text-emerald-700">{formatPaise(w.cash.paidPaise)}</dd></div>
              </dl>
              <CommissionDueBar cash={w.cash} />
              {w.cash.limitReached && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">Your commission due has reached the limit of {formatPaise(w.cash.limitPaise)}. Until you pay it you cannot take cash, receive new bookings or withdraw money.</p>}
              {w.cash.duePaise > 0 && <div className="mt-3"><DuesPayButton amountPaise={w.cash.duePaise} onPaid={refresh} /></div>}
            </Card>
          )}

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3">
            <p className="min-w-0 flex-1 text-sm text-slate-600">{reason || `You can withdraw up to ${formatPaise(w.withdrawablePaise)}.`}</p>
            <Btn onClick={() => { setAmount(''); setWithdrawing(true) }} disabled={!canWithdraw}>Withdraw money</Btn>
          </section>

          {w.lockedPaise > 0 && (
            <Card title="Available after check-in">
              <p className="mb-3 text-xs text-slate-500">When you mark the guest as checked in, that booking's money moves to "Available to withdraw".</p>
              <ul className="-my-2 divide-y divide-slate-100 text-sm">
                {w.held.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0"><p className="font-medium text-slate-900">{h.code}</p><p className="truncate text-xs text-slate-500">{h.villa} · check-in {dateOnly(h.checkIn)}</p></div>
                    <p className="shrink-0 font-semibold text-slate-900">{formatPaise(h.payoutPaise)}</p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {w.openWithdrawal && (
            <Card title="On its way to your bank">
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{w.openWithdrawal.code} · {formatPaise(w.openWithdrawal.amountPaise)}</p>
                  <p className="text-xs text-slate-500">Requested {dateTime(w.openWithdrawal.requestedAt)} · to {w.openWithdrawal.bank.last4 ? `${w.openWithdrawal.bank.bankName || 'bank'} •••• ${w.openWithdrawal.bank.last4}` : 'your UPI'}</p>
                </div>
                <Btn variant="outline" size="sm" onClick={() => cancel(w.openWithdrawal.id)}>Cancel request</Btn>
              </div>
            </Card>
          )}

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Payout account</p>
              <p className="truncate font-medium text-slate-900">
                {w.bank.hasBank ? `${w.bank.bankName || 'Bank'} •••• ${w.bank.last4}${w.bank.upi ? ` · UPI ${w.bank.upi}` : ''}` : w.bank.upi ? `UPI ${w.bank.upi}` : w.bank.upiQr ? 'UPI QR code' : 'No bank or UPI added yet'}
              </p>
            </div>
            <Btn variant="outline" size="sm" onClick={openBank} disabled={Boolean(w.openWithdrawal)}><Pencil className="h-3.5 w-3.5" /> {w.bank.complete ? 'Change' : 'Add'}</Btn>
          </section>

          <div>
            <Tabs tabs={TABS} value={tab} onChange={(t) => setParams(t === 'history' ? {} : { tab: t }, { replace: true })} />
            <div className="mt-4">
              {tab === 'history' ? <Ledger tick={refreshTick} /> : <Earnings tick={refreshTick} />}
            </div>
          </div>
        </div>
      )}

      <Modal open={withdrawing} title="Withdraw money" onClose={() => setWithdrawing(false)}>
        <form onSubmit={withdraw} className="space-y-4">
          <p className="text-sm text-slate-600">Available to withdraw: <b>{w && formatPaise(w.withdrawablePaise)}</b>. The smallest withdrawal is ₹{min.toLocaleString('en-IN')}.</p>
          <Field label="Amount (₹)"><Input type="number" min={min} max={w ? w.withdrawablePaise / 100 : undefined} step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></Field>
          {w?.bank.complete && <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">It will be sent to {w.bank.hasBank ? `${w.bank.holderName}, ${w.bank.bankName || 'bank'} •••• ${w.bank.last4}` : `your UPI${w.bank.upi ? ` (${w.bank.upi})` : ' QR code'}`}. The admin sends it by hand, so it can take a little while.</p>}
          <div className="flex justify-end gap-2">
            <Btn variant="outline" onClick={() => setWithdrawing(false)}>Cancel</Btn>
            <Btn type="submit" loading={busy}>Request withdrawal</Btn>
          </div>
        </form>
      </Modal>

      <Modal open={editingBank} title={w?.bank.complete ? 'Change payout details' : 'Add payout details'} onClose={() => setEditingBank(false)}>
        <form onSubmit={saveBank} className="space-y-5">
          <p className="text-sm text-slate-600">Add a bank account, a UPI ID or QR code, or both. You only need one of them.</p>

          <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">Bank account</legend>
            <Field label="Account holder name"><Input value={bank.holderName} onChange={setB('holderName')} maxLength={80} /></Field>
            <Field label="Account number" hint={w?.bank.hasBank ? `Saved: •••• ${w.bank.last4}. Leave empty to keep it.` : undefined}><Input value={bank.accountNumber} onChange={setB('accountNumber')} inputMode="numeric" maxLength={18} placeholder={w?.bank.hasBank ? `•••• ${w.bank.last4}` : ''} /></Field>
            <Field label="IFSC code" hint="For example HDFC0001234"><Input value={bank.ifsc} onChange={(e) => setBank((b) => ({ ...b, ifsc: e.target.value.toUpperCase() }))} maxLength={11} /></Field>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
            <legend className="px-1 text-sm font-semibold text-slate-800">UPI</legend>
            <Field label="UPI ID"><Input value={bank.upi} onChange={setB('upi')} maxLength={60} placeholder="name@bank" /></Field>
            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">UPI QR code <span className="font-normal text-slate-400">(optional)</span></p>
              <ImageUpload id="upi-qr" value={bank.upiQr} preset="misc" onChange={(url) => setBank((b) => ({ ...b, upiQr: url }))} />
              {bank.upiQr && <button type="button" onClick={() => setBank((b) => ({ ...b, upiQr: '' }))} className="mt-1.5 text-xs font-semibold text-red-600 underline cursor-pointer">Remove QR code</button>}
            </div>
          </fieldset>

          <p className="text-xs text-slate-500">Only the last 4 digits of the account number are shown after saving. The full number is stored encrypted.</p>
          <div className="flex justify-end gap-2">
            <Btn variant="outline" onClick={() => setEditingBank(false)}>Cancel</Btn>
            <Btn type="submit" loading={busy}>Save details</Btn>
          </div>
        </form>
      </Modal>
    </>
  )
}

// The history of the wallet: money in, money out, and the state of each withdrawal
function Ledger({ tick }) {
  const [view, setView] = useState('all')
  const [page, setPage] = useState(1)
  const list = useAsync(() => (view === 'all' ? ownerAPI.walletTransactions(page) : ownerAPI.walletWithdrawals(page)), [view, page, tick])
  return (
    <>
      <div className="mb-3 flex gap-2">
        {[['all', 'All activity'], ['withdrawals', 'Withdrawals']].map(([key, label]) => (
          <button key={key} type="button" onClick={() => { setView(key); setPage(1) }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${view === key ? 'border-sky-600 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-600'}`}>{label}</button>
        ))}
      </div>
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {!list.data && list.loading && <Spinner />}
      {list.data && list.data.items.length === 0 && (
        view === 'all' ? <Empty title="No money in your wallet yet" text="Your share of each booking appears here the moment the guest pays." /> : <Empty title="No withdrawals yet" />
      )}
      {list.data && list.data.items.length > 0 && (
        <Card>
          <ul className="-my-3 divide-y divide-slate-100">
            {list.data.items.map((r) => (view === 'all' ? <TxRow key={r.id} tx={r} /> : <WithdrawalRow key={r.id} w={r} />))}
          </ul>
        </Card>
      )}
      {list.data && <Pager page={list.data.page} pages={list.data.pages} onChange={setPage} />}
    </>
  )
}

// What each booking earned, by the day it was booked
function Earnings({ tick }) {
  const [villa, setVilla] = useState('')
  const [from, setFrom] = useState(addDays(todayStr(), -89))
  const [to, setTo] = useState(todayStr())
  const [page, setPage] = useState(1)
  const villas = useAsync(() => ownerAPI.villas(), [])
  const { data: d, error, loading, reload } = useAsync(() => ownerAPI.earnings({ villa: villa || undefined, from, to, page }), [villa, from, to, page, tick])
  // Day-by-day totals for the chart come from the dashboard endpoint, for the same villa and dates
  const daily = useAsync(() => ownerAPI.dashboard({ villa: villa || undefined, from, to }), [villa, from, to, tick])
  const series = daily.data?.series || []

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end">
        <Field label="Villa" className="col-span-2 sm:col-span-1 sm:min-w-48"><Select value={villa} onChange={(e) => { setVilla(e.target.value); setPage(1) }}><option value="">All villas</option>{(villas.data || []).map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select></Field>
        <Field label="Booked from" className="min-w-0"><Input type="date" value={from} max={to} onChange={(e) => { e.target.value && setFrom(e.target.value); setPage(1) }} /></Field>
        <Field label="to" className="min-w-0"><Input type="date" value={to} min={from} onChange={(e) => { e.target.value && setTo(e.target.value); setPage(1) }} /></Field>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !d && <Spinner />}
      {d && (
        <>
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-sm font-medium text-slate-500">Your earnings in this period</p>
            <p className="text-2xl font-bold text-slate-900">{formatPaise(d.summary.earnedPaise + d.summary.upcomingPaise)}</p>
            <p className="mt-1 text-xs text-slate-500">Stays completed {formatPaise(d.summary.earnedPaise)} · Upcoming {formatPaise(d.summary.upcomingPaise)}</p>
            <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">Guests paid {formatPaise(d.summary.grossPaise)} · Platform fees {formatPaise(d.summary.commissionPaise)} (commission, platform fee and GST on the platform fee)</p>
          </section>

          <Card title="Earnings by day" className="[&>header]:py-2 [&>div]:p-3">
            {series.length === 0 ? <p className="text-sm text-slate-500">No confirmed bookings in this period yet.</p> : (
              <div className="-mb-2 -ml-2 h-36 sm:h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={series.map((s) => ({ ...s, rupees: s.earningsPaise / 100 }))} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={(v) => v.slice(5)} fontSize={11} tickLine={false} />
                    <YAxis fontSize={11} width={34} tickLine={false} axisLine={false} tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : v)} />
                    <Tooltip formatter={(v) => [`₹${Number(v).toLocaleString('en-IN')}`, 'Earnings']} labelFormatter={(l) => l} />
                    <Bar dataKey="rupees" fill="#1E5BBF" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {d.items.length === 0 ? <Empty title="No earnings in this period" /> : (
            <Card>
              <div className="-m-5 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Booking</th><th className="px-4 py-3">Stay</th><th className="px-4 py-3 text-right">Guest paid</th><th className="px-4 py-3 text-right">Platform fees</th><th className="px-4 py-3 text-right">Your earnings</th><th className="px-4 py-3">Status</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {d.items.map((r) => (
                      <tr key={r.id}>
                        <td className="px-4 py-3"><p className="font-medium">{r.code}</p><p className="text-xs text-slate-500">{r.guest} · {r.villa}</p></td>
                        <td className="px-4 py-3 text-slate-600">{dateOnly(r.checkIn)}<p className="text-xs text-slate-500">{MODE_LABEL[r.mode]}</p></td>
                        <td className="px-4 py-3 text-right">{formatPaise(r.grossPaise)}</td>
                        <td className="px-4 py-3 text-right text-slate-500">−{formatPaise(r.feesPaise)}</td>
                        <td className="px-4 py-3 text-right font-semibold">{formatPaise(r.payoutPaise)}</td>
                        <td className="px-4 py-3"><Pill>{STAY_STATUS[r.payout] || r.payout}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          <Pager page={d.page} pages={d.pages} onChange={setPage} />
        </>
      )}
    </div>
  )
}

function TxRow({ tx }) {
  const m = TX[tx.type] || { label: tx.type, sign: '', tone: 'text-slate-700', icon: Clock }
  const Icon = m.icon
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500"><Icon className="h-4 w-4" /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-900">{tx.description || m.label}</p>
        <p className="text-xs text-slate-500">{dateTime(tx.at)}{tx.cashPaise ? ` · cash collected ${formatPaise(tx.cashPaise)}` : ''}</p>
      </div>
      <p className={`shrink-0 text-sm font-semibold ${m.tone}`}>{m.sign}{formatPaise(tx.amountPaise)}</p>
    </li>
  )
}

const WITHDRAWAL_STATUS = { Requested: 'On its way', Paid: 'Sent', Rejected: 'Rejected', Cancelled: 'Cancelled' }

function WithdrawalRow({ w }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{w.code} · {formatPaise(w.amountPaise)}</p>
        <p className="text-xs text-slate-500">
          Requested {dateTime(w.requestedAt)}{w.processedAt ? ` · closed ${dateTime(w.processedAt)}` : ''}
          {w.utr ? ` · bank ref ${w.utr}` : ''}{w.status === 'Rejected' && w.note ? ` · ${w.note}` : ''}
        </p>
      </div>
      <Pill tone={w.status === 'Paid' ? 'green' : w.status === 'Requested' ? 'amber' : w.status === 'Rejected' ? 'red' : 'gray'}>{WITHDRAWAL_STATUS[w.status] || w.status}</Pill>
    </li>
  )
}

function CommissionDueBar({ cash }) {
  const limit = cash?.limitPaise || 100000
  const due = cash?.duePaise || 0
  const remaining = Math.max(0, limit - due)
  const pct = limit > 0 ? Math.min(100, Math.round((due / limit) * 100)) : 0
  const isFull = pct >= 100 || cash?.limitReached
  const isClose = pct >= 70

  const barColor = isFull || isClose
    ? 'bg-red-500'
    : pct >= 40
      ? 'bg-amber-500'
      : 'bg-emerald-500'

  const badgeColor = isFull || isClose
    ? 'bg-red-100 text-red-700'
    : pct >= 40
      ? 'bg-amber-100 text-amber-700'
      : 'bg-emerald-100 text-emerald-700'

  return (
    <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-700 flex items-center gap-1.5">
          <span className={`inline-block h-2 w-2 rounded-full ${isFull || isClose ? 'bg-red-500 animate-pulse' : pct >= 40 ? 'bg-amber-500' : 'bg-emerald-500'}`} />
          Commission Limit ({formatPaise(limit)})
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeColor}`}>
          {isFull ? 'Limit Reached (100%)' : isClose ? `Close to limit (${pct}%)` : `${pct}% used`}
        </span>
      </div>

      <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full ${barColor} transition-all duration-500 rounded-full`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
        <span>Due: <strong className={due > 0 && isClose ? 'text-red-600' : 'text-slate-800'}>{formatPaise(due)}</strong></span>
        <span>
          {isFull ? (
            <span className="font-semibold text-red-600">Limit reached! Pay dues</span>
          ) : (
            <span>{formatPaise(remaining)} remaining</span>
          )}
        </span>
      </div>
    </div>
  )
}
