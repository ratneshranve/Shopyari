import { useCallback, useEffect, useState } from "react"
import { Eye, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import PageHeader from "../components/ui/PageHeader.jsx"
import StatusBadge from "../components/ui/StatusBadge.jsx"
import Modal from "../components/ui/Modal.jsx"
import { buttonPrimary, buttonOutline } from "../components/ui/FormFields.jsx"
import { adminAPI } from "../services/adminAPI.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { assetUrl } from "@hotelapp/services/api/config.js"
import { useAdminRefresh } from "@hotelapp/core/realtime/useSocketEvent.js"

const STATUSES = ["Requested", "Paid", "Rejected", "Cancelled"]
const INPUT = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black/20"
const money = (paise) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
// What the host asked to be paid to: a bank account, a UPI ID, a UPI QR picture, or a mix
const hasBank = (b) => Boolean(b.holderName && b.last4)
const payTo = (b) => (hasBank(b) ? `${b.holderName}, ${b.bankName || "bank"} •••• ${b.last4}` : b.upi ? `UPI ${b.upi}` : "UPI QR code")
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "-")

// Hosts ask to withdraw from their wallet; the admin pays the transfer by hand and records it here.
export default function Withdrawals() {
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState("Requested")
  const [search, setSearch] = useState("")
  const [q, setQ] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [bank, setBank] = useState(null) // { row, details }
  const [paying, setPaying] = useState(null)
  const [rejecting, setRejecting] = useState(null)
  const [utr, setUtr] = useState("")
  const [note, setNote] = useState("")
  const [reason, setReason] = useState("")
  const [saving, setSaving] = useState(false)
  const [minimum, setMinimum] = useState('') // the smallest withdrawal a host may ask for, in rupees
  const [savingMin, setSavingMin] = useState(false)

  useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1) }, 300); return () => clearTimeout(t) }, [search])

  useEffect(() => { adminAPI.getSettings().then((s) => setMinimum(String(s.minWithdrawal ?? 500))).catch(() => {}) }, [])
  const saveMinimum = async (e) => {
    e.preventDefault()
    setSavingMin(true)
    try {
      const saved = await adminAPI.saveSettings({ minWithdrawal: Number(minimum) })
      setMinimum(String(saved.minWithdrawal))
      toast.success('Minimum withdrawal saved')
    } catch (err) { toast.error(errorMessage(err)) } finally { setSavingMin(false) }
  }

  const load = useCallback(async () => {
    setLoading(true); setError("")
    try { setData(await adminAPI.withdrawals({ page, status: status || undefined, search: q || undefined })) } catch (err) { setError(errorMessage(err)) } finally { setLoading(false) }
  }, [page, status, q])
  useEffect(() => { load() }, [load])
  useAdminRefresh('withdrawals', load)

  const viewBank = async (row) => {
    setBank({ row, details: null })
    try { setBank({ row, details: await adminAPI.withdrawalBank(row.id) }) } catch (err) { toast.error(errorMessage(err)); setBank(null) }
  }
  const submit = (action, body, close) => async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      await action(body)
      toast.success("Saved")
      close(); setUtr(""); setNote(""); setReason(""); load()
    } catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }

  return (
    <div className="space-y-5 p-4 lg:p-6">
      <PageHeader title="Withdrawal Requests" subtitle="Hosts (earnings) and guests (refund wallet) ask to take money out. Pay the transfer, then mark it paid here." />

      <form onSubmit={saveMinimum} className="flex flex-wrap items-end gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div>
          <label htmlFor="min-withdrawal" className="mb-1 block text-sm font-medium text-neutral-700">Minimum withdrawal (₹)</label>
          <input id="min-withdrawal" type="number" min="1" step="1" value={minimum} onChange={(e) => setMinimum(e.target.value)} className={`${INPUT} w-40`} required />
        </div>
        <button type="submit" className={buttonPrimary} disabled={savingMin || !minimum}>{savingMin ? "Saving..." : "Save"}</button>
        <p className="text-xs text-neutral-500">Hosts cannot ask for less than this. It applies to new requests straight away.</p>
      </form>

      {data?.waiting?.count > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <b>{data.waiting.count}</b> request{data.waiting.count > 1 ? "s are" : " is"} waiting for payment, <b>{money(data.waiting.amountPaise)}</b> in all.
        </div>
      )}

      <div className="rounded-xl border border-neutral-200 bg-white">
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-200 p-4">
          <div className="relative min-w-[200px] max-w-sm flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search host, code or reference..." className={`${INPUT} pl-9`} />
          </div>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm" aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="ml-auto flex items-center gap-2 text-sm text-neutral-500">{loading && <Loader2 className="h-4 w-4 animate-spin" />} {data?.total ?? 0} records</span>
        </div>

        {error && <div role="alert" className="m-4 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button onClick={load} className="font-semibold underline">Retry</button></div>}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
              <tr>{["Code", "Requested by", "Amount", "Bank account", "Requested", "Status", "Actions"].map((h) => <th key={h} className="whitespace-nowrap px-4 py-3 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {data && data.items.length === 0 && !loading && <tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">No withdrawal requests</td></tr>}
              {data?.items.map((r) => (
                <tr key={r.id} className="hover:bg-neutral-50">
                  <td className="whitespace-nowrap px-4 py-3 font-medium">{r.code}</td>
                  <td className="px-4 py-3"><p className="font-medium text-neutral-900">{r.owner.name || "-"} <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${r.kind === "guest" ? "bg-sky-50 text-sky-700" : "bg-neutral-100 text-neutral-600"}`}>{r.kind === "guest" ? "Guest" : "Host"}</span></p><p className="text-xs text-neutral-500">{r.owner.phone}</p></td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold">{money(r.amountPaise)}</td>
                  <td className="px-4 py-3">
                    {hasBank(r.bank) ? <><p>{r.bank.holderName}</p><p className="text-xs text-neutral-500">{r.bank.bankName || "Bank"} •••• {r.bank.last4} · {r.bank.ifsc}</p></> : <p>UPI payout</p>}
                    {(r.bank.upi || r.bank.upiQr) && <p className="text-xs text-neutral-500">{r.bank.upi ? `UPI ${r.bank.upi}` : "UPI QR code"}{r.bank.upiQr && r.bank.upi ? " + QR" : ""}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-600">{when(r.requestedAt)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={r.status} />
                    {r.utr && <p className="mt-1 text-xs text-neutral-500">Ref {r.utr}</p>}
                    {r.status === "Rejected" && r.note && <p className="mt-1 max-w-[200px] truncate text-xs text-neutral-500" title={r.note}>{r.note}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      <button onClick={() => viewBank(r)} className="rounded p-1.5 text-neutral-600 hover:bg-neutral-100" title="View bank details"><Eye className="h-4 w-4" /></button>
                      {r.status === "Requested" && (
                        <>
                          <button onClick={() => { setUtr(""); setNote(""); setPaying(r) }} className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">Mark paid</button>
                          <button onClick={() => { setReason(""); setRejecting(r) }} className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100">Reject</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600">
          <span>Page {data?.page || 1} of {data?.pages || 1}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage(page - 1)} className={`${buttonOutline} !px-3 !py-1.5`}>Previous</button>
            <button disabled={!data || page >= data.pages} onClick={() => setPage(page + 1)} className={`${buttonOutline} !px-3 !py-1.5`}>Next</button>
          </div>
        </div>
      </div>

      <Modal open={!!bank} title="Bank details" onClose={() => setBank(null)}>
        {bank && (
          <div className="space-y-4 text-sm">
            <p className="text-neutral-600">{bank.row.code} · {money(bank.row.amountPaise)} to {bank.row.owner.name}</p>
            {!bank.details ? <p className="flex items-center gap-2 text-neutral-500"><Loader2 className="h-4 w-4 animate-spin" /> Opening…</p> : (
              <div className="space-y-4">
                {bank.details.accountNumber && (
                  <dl className="grid grid-cols-3 gap-y-3">
                    <dt className="text-neutral-500">Account holder</dt><dd className="col-span-2 font-medium">{bank.details.holderName}</dd>
                    <dt className="text-neutral-500">Bank</dt><dd className="col-span-2 font-medium">{bank.details.bankName || "-"}</dd>
                    <dt className="text-neutral-500">Account number</dt><dd className="col-span-2 font-mono font-semibold tracking-wide">{bank.details.accountNumber}</dd>
                    <dt className="text-neutral-500">IFSC</dt><dd className="col-span-2 font-mono font-medium">{bank.details.ifsc}</dd>
                    {bank.details.fullNumberSaved === false && (
                      <dd className="col-span-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">The full account number was not saved with this request, so only the last 4 digits can be shown. {bank.details.upi || bank.details.upiQr ? "You can pay to the UPI below instead. " : ""}Otherwise reject this request and ask the host to re-enter the account number in their Wallet, then request again.</dd>
                    )}
                  </dl>
                )}
                {bank.details.upi && (
                  <dl className="grid grid-cols-3 gap-y-3">
                    <dt className="text-neutral-500">UPI ID</dt><dd className="col-span-2 font-mono font-semibold">{bank.details.upi}</dd>
                  </dl>
                )}
                {bank.details.upiQr && (
                  <div>
                    <p className="mb-1.5 text-neutral-500">UPI QR code (scan it with your payment app)</p>
                    <a href={assetUrl(bank.details.upiQr)} target="_blank" rel="noreferrer"><img src={assetUrl(bank.details.upiQr)} alt="UPI QR code" className="mx-auto max-h-72 rounded-lg border border-neutral-200" /></a>
                  </div>
                )}
                {!bank.details.accountNumber && !bank.details.upi && !bank.details.upiQr && <p className="text-neutral-500">No payout details were saved with this request.</p>}
              </div>
            )}
            <p className="text-xs text-neutral-500">Each time these details are opened, it is written to the audit log.</p>
          </div>
        )}
      </Modal>

      <Modal open={!!paying} title="Mark as paid" onClose={() => setPaying(null)}>
        {paying && (
          <form onSubmit={submit((b) => adminAPI.payWithdrawal(paying.id, b), { utr, note }, () => setPaying(null))} className="space-y-4">
            <p className="text-sm text-neutral-600">Confirm that you sent <b>{money(paying.amountPaise)}</b> to {payTo(paying.bank)}. It will be taken out of {paying.owner.name}&apos;s wallet.</p>
            <div>
              <label className="mb-1 block text-sm font-medium">Bank reference / UTR number <span className="text-red-500">*</span></label>
              <input value={utr} onChange={(e) => setUtr(e.target.value)} className={INPUT} required minLength={4} maxLength={40} placeholder="e.g. UTR26012345678" autoFocus />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium">Note (optional)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} maxLength={300} placeholder="e.g. Sent by NEFT" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={buttonOutline} onClick={() => setPaying(null)}>Cancel</button>
              <button type="submit" className={buttonPrimary} disabled={saving}>{saving ? "Saving..." : "Yes, it is paid"}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!rejecting} title="Reject withdrawal" onClose={() => setRejecting(null)}>
        {rejecting && (
          <form onSubmit={submit((b) => adminAPI.rejectWithdrawal(rejecting.id, b), { reason }, () => setRejecting(null))} className="space-y-4">
            <p className="text-sm text-neutral-600">The {money(rejecting.amountPaise)} goes back to {rejecting.owner.name}&apos;s wallet, and they are told why.</p>
            <div>
              <label className="mb-1 block text-sm font-medium">Reason <span className="text-red-500">*</span></label>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} className={INPUT} rows={3} required minLength={3} maxLength={300} placeholder="e.g. The account name does not match your KYC" autoFocus />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={buttonOutline} onClick={() => setRejecting(null)}>Cancel</button>
              <button type="submit" className={buttonPrimary} disabled={saving}>{saving ? "Saving..." : "Reject request"}</button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
