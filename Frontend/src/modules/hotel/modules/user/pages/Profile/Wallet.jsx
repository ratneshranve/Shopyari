import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Wallet as WalletIcon } from 'lucide-react'
import { toast } from 'sonner'
import api from '@hotelapp/services/api/axios.js'
import { formatPaise, dateTime } from '@hotelapp/shared/utils/booking.js'
import { C } from '../../components/home/homeUi.jsx'
import { AccountShell, Field, card, cardBorder, errorText, inputCls, primaryBtn } from '../../components/account/AccountUi.jsx'

// The guest's Zomzo Hotel wallet: refunds of cancelled bookings land here. The balance can pay for a booking, or be withdrawn.
const TYPE_LABEL = {
  refund_credit: 'Refund received',
  booking_payment: 'Paid for a booking',
  payment_release: 'Returned (payment not completed)',
  withdrawal_hold: 'Withdrawal requested',
  withdrawal_release: 'Withdrawal returned',
  withdrawal_paid: 'Withdrawal paid',
  referral_credit: 'Referral reward',
}
const STATUS_TONE = { Requested: 'bg-amber-50 text-amber-700', Paid: 'bg-emerald-50 text-emerald-700', Rejected: 'bg-red-50 text-red-700', Cancelled: 'bg-gray-100 text-gray-600' }
const EMPTY_FORM = { amount: '', holderName: '', accountNumber: '', ifsc: '', upi: '' }

export default function Wallet() {
  const [wallet, setWallet] = useState(null)
  const [tx, setTx] = useState({ items: [], page: 1, pages: 1 })
  const [withdrawals, setWithdrawals] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [method, setMethod] = useState('upi')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (page = 1) => {
    try {
      const [w, t, wd] = await Promise.all([api.get('/user/wallet'), api.get('/user/wallet/transactions', { params: { page } }), api.get('/user/wallet/withdrawals')])
      setWallet(w.data.data)
      setTx((old) => ({ ...t.data.data, items: page > 1 ? [...old.items, ...t.data.data.items] : t.data.data.items }))
      setWithdrawals(wd.data.data.items)
    } catch (err) {
      setError(errorText(err))
    }
  }, [])
  useEffect(() => { load() }, [load])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const body = { amount: Number(form.amount), ...(method === 'upi' ? { upi: form.upi } : { holderName: form.holderName, accountNumber: form.accountNumber, ifsc: form.ifsc }) }
      const res = await api.post('/user/wallet/withdrawals', body)
      toast.success(res.data.message)
      setForm(EMPTY_FORM)
      setOpen(false)
      await load()
    } catch (err) {
      toast.error(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async (id) => {
    try {
      const res = await api.post(`/user/wallet/withdrawals/${id}/cancel`)
      toast.success(res.data.message)
      await load()
    } catch (err) {
      toast.error(errorText(err))
    }
  }

  const min = wallet?.minWithdrawalPaise || 0
  const canWithdraw = wallet && !wallet.openWithdrawal && wallet.availablePaise >= min

  return (
    <AccountShell title="My wallet">
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}

      <section className={`${card} p-5`} style={cardBorder}>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: '#E5EEFF', color: C.primaryDark }}><WalletIcon className="h-5 w-5" /></span>
          <div>
            <p className="text-xs" style={{ color: C.muted }}>Available balance</p>
            <p className="text-2xl font-bold" style={{ color: C.primaryDark }}>{wallet ? formatPaise(wallet.availablePaise) : '…'}</p>
          </div>
        </div>
        <p className="text-xs mt-3" style={{ color: C.muted }}>
          Refunds of cancelled bookings are added here. Use the balance when you pay for your next booking, or withdraw it to your bank account or UPI.
        </p>
        {wallet?.reservedPaise > 0 && <p className="text-xs mt-2 font-semibold text-amber-700">{formatPaise(wallet.reservedPaise)} is set aside for a withdrawal waiting for payment.</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link to="/hotel/villas" className={`${primaryBtn} inline-flex items-center`} style={{ background: C.primaryDark }}>Book a stay</Link>
          <button type="button" disabled={!canWithdraw} onClick={() => setOpen((o) => !o)} className="rounded-full border px-7 py-2.5 text-sm font-semibold disabled:opacity-50 cursor-pointer" style={cardBorder}>Withdraw</button>
        </div>
        {wallet && !wallet.openWithdrawal && wallet.availablePaise < min && <p className="text-xs mt-2" style={{ color: C.muted }}>You can withdraw once your balance is at least {formatPaise(min)}.</p>}
      </section>

      {open && canWithdraw && (
        <form onSubmit={submit} className={`${card} p-5 mt-4 space-y-4`} style={cardBorder}>
          <h2 className="text-base font-bold">Withdraw money</h2>
          <Field label="Amount (₹)" hint={`Between ${formatPaise(min)} and ${formatPaise(wallet.availablePaise)}`}>
            <input type="number" min={min / 100} max={wallet.availablePaise / 100} step="1" required className={inputCls} style={cardBorder} value={form.amount} onChange={set('amount')} />
          </Field>
          <div className="flex gap-2" role="radiogroup" aria-label="Receive money by">
            {[['upi', 'UPI ID'], ['bank', 'Bank account']].map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={method === k} onClick={() => setMethod(k)} className="rounded-xl border px-4 py-2 text-sm font-semibold cursor-pointer" style={method === k ? { background: C.primaryDark, color: '#fff', borderColor: C.primaryDark } : cardBorder}>{l}</button>
            ))}
          </div>
          {method === 'upi' ? (
            <Field label="UPI ID" hint="For example name@bank"><input required className={inputCls} style={cardBorder} value={form.upi} onChange={set('upi')} autoComplete="off" /></Field>
          ) : (
            <>
              <Field label="Account holder name"><input required className={inputCls} style={cardBorder} value={form.holderName} onChange={set('holderName')} /></Field>
              <Field label="Account number"><input required inputMode="numeric" className={inputCls} style={cardBorder} value={form.accountNumber} onChange={set('accountNumber')} autoComplete="off" /></Field>
              <Field label="IFSC code"><input required className={`${inputCls} uppercase`} style={cardBorder} value={form.ifsc} onChange={set('ifsc')} maxLength={11} autoComplete="off" /></Field>
            </>
          )}
          <button type="submit" disabled={busy} className={primaryBtn} style={{ background: C.primaryDark }}>{busy ? 'Please wait…' : 'Request withdrawal'}</button>
          <p className="text-xs" style={{ color: C.muted }}>The amount is set aside now. We send it to your account and let you know.</p>
        </form>
      )}

      {withdrawals.length > 0 && (
        <section className={`${card} p-5 mt-4`} style={cardBorder}>
          <h2 className="text-base font-bold mb-3">Withdrawals</h2>
          <ul className="divide-y divide-[#E8EEF9]">
            {withdrawals.map((w) => (
              <li key={w.id} className="py-3 flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{formatPaise(w.amountPaise)} <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[w.status] || ''}`}>{w.status}</span></p>
                  <p className="text-xs" style={{ color: C.muted }}>{w.code} · {dateTime(w.requestedAt)}{w.utr ? ` · Ref ${w.utr}` : ''}{w.status === 'Rejected' && w.note ? ` · ${w.note}` : ''}</p>
                </div>
                {w.status === 'Requested' && <button type="button" onClick={() => cancel(w.id)} className="text-xs font-semibold underline cursor-pointer" style={{ color: C.primaryDark }}>Cancel</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${card} p-5 mt-4`} style={cardBorder}>
        <h2 className="text-base font-bold mb-3">History</h2>
        {tx.items.length === 0 ? <p className="text-sm" style={{ color: C.muted }}>No wallet activity yet.</p> : (
          <ul className="divide-y divide-[#E8EEF9]">
            {tx.items.map((t) => {
              const delta = t.availableDeltaPaise || -(t.reservedDeltaPaise || 0)
              const up = t.availableDeltaPaise > 0
              return (
                <li key={t.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${up ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{up ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</span>
                    <div className="min-w-0">
                      <p className="font-semibold">{TYPE_LABEL[t.type] || t.type}</p>
                      <p className="text-xs truncate" style={{ color: C.muted }}>{t.description}{t.bookingCode ? '' : ''} · {dateTime(t.at)}</p>
                    </div>
                  </div>
                  <span className={`shrink-0 font-semibold ${up ? 'text-emerald-700' : ''}`}>{t.availableDeltaPaise === 0 ? formatPaise(t.amountPaise) : `${up ? '+' : '−'}${formatPaise(Math.abs(delta))}`}</span>
                </li>
              )
            })}
          </ul>
        )}
        {tx.page < tx.pages && <button type="button" onClick={() => load(tx.page + 1)} className="mt-3 text-sm font-semibold underline cursor-pointer" style={{ color: C.primaryDark }}>Show more</button>}
      </section>
    </AccountShell>
  )
}
