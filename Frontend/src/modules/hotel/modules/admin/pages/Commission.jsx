import { useCallback, useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import PageHeader from "../components/ui/PageHeader.jsx"
import { adminAPI } from "../services/adminAPI.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { useAdminRefresh } from "@hotelapp/core/realtime/useSocketEvent.js"

const money = (paise) => `₹${((paise || 0) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "-")

function Card({ label, value, sub, tone }) {
  const color = tone === "warn" ? "text-amber-600" : tone === "good" ? "text-emerald-700" : "text-neutral-900"
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>}
    </div>
  )
}

// One section of the page; only the section whose tab is selected is shown
function Table({ id, active, title, hint, head, rows, empty, rightFrom = head?.length - 2 }) {
  if (id !== active) return null
  return (
    <section className="rounded-xl border border-neutral-200 bg-white">
      <div className="border-b border-neutral-200 p-4">
        <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-neutral-500">{hint}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500">
            <tr>{head.map((h, i) => <th key={h} className={`px-4 py-2 font-medium ${i >= rightFrom ?"text-right" : ""}`}>{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.length === 0 ? <tr><td colSpan={head.length} className="px-4 py-8 text-center text-neutral-500">{empty}</td></tr> : rows}
          </tbody>
        </table>
      </div>
    </section>
  )
}

// The platform's commission: what has been received, what waits for the stay to start, and what hosts owe on cash bookings.
export default function Commission() {
  const [d, setD] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [villa, setVilla] = useState("") // empty = all villas
  const [villas, setVillas] = useState([])
  const [tab, setTab] = useState("hosts") // which section is shown

  const load = useCallback(async () => {
    setLoading(true); setError("")
    try {
      const res = await adminAPI.commission(villa ? { villa } : undefined)
      setD(res)
      setVillas((prev) => (res.villas?.length ? res.villas : prev))
    } catch (err) { setError(errorMessage(err)) } finally { setLoading(false) }
  }, [villa])
  useEffect(() => { load() }, [load])
  useAdminRefresh(["bookings", "payments", "owners"], load)

  const s = d?.summary
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <PageHeader title="Commission & Cash" subtitle="Commission is Zomzo Hotel's part of each payment (commission, fee and GST). Cash bookings are taken by the host, so the host pays that part online as dues." actions={(
        <>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-neutral-400" />}
          <select value={villa} onChange={(e) => setVilla(e.target.value)} aria-label="Filter by villa" className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm max-w-[16rem]">
            <option value="">All villas</option>
            {villas.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? ` (${v.city})` : ""}</option>)}
          </select>
        </>
      )} />
      {d?.villa && <p className="rounded-lg bg-sky-50 px-4 py-2 text-sm text-sky-800">Showing <b>{d.villa.name}</b> only. Commission dues are paid per host, so a host's payments are applied to their oldest cash bookings first. <button type="button" onClick={() => setVilla("")} className="font-semibold underline">Show all villas</button></p>}
      {error && <div role="alert" className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button onClick={load} className="font-semibold underline">Retry</button></div>}

      {s && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card label="Total commission" value={money(s.totalCommissionPaise)} sub="Earned on all paid bookings" />
            <Card label="Commission received" value={money(s.commissionReceivedPaise)} sub="In Zomzo Hotel's hands" tone="good" />
            <Card label="Online pending settlement" value={money(s.onlinePendingSettlementPaise)} sub="Online payments of stays not started yet" />
            <Card label="Cash commission outstanding" value={money(s.cashOutstandingPaise)} sub="Hosts owe this on cash bookings" tone={s.cashOutstandingPaise ? "warn" : undefined} />
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card label="Online collections" value={money(d.collections.onlinePaise)} sub="Paid to Zomzo Hotel through the app" />
            <Card label="Cash collections" value={money(d.collections.cashPaise)} sub="Taken by hosts at check-in (record only)" />
            <Card label="Cash dues limit" value={money(d.limitPaise)} sub="Per host. Set in Business Setup" />
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg border border-neutral-200 bg-neutral-50 p-1" role="tablist">
            {[["hosts", "Hosts and their cash", d.owners.length], ["pending", "Commission still to pay", d.pendingBookings.length], ["history", "Settlement history", d.settlements.length]].map(([key, label, n]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${tab === key ? "bg-blue-600 text-white shadow-sm" : "text-neutral-600 hover:bg-white hover:text-neutral-900"}`}>
                {label} <span className={tab === key ? "text-white/70" : "text-neutral-400"}>({n})</span>
              </button>
            ))}
          </div>

          <Table active={tab}
            id="hosts" title="Hosts and their cash" hint="Who collected cash, what they owe and what they have paid. A host at the limit cannot take cash, receive new bookings or withdraw."
            head={["Host", "Cash collected", "Commission paid", "Commission due"]} rightFrom={1}
            empty="No host has taken cash yet."
            rows={d.owners.map((o) => (
              <tr key={o.id}>
                <td className="px-4 py-2.5"><p className="font-medium text-neutral-900">{o.name}</p><p className="text-xs text-neutral-500">{o.code} · {o.phone}</p></td>
                <td className="px-4 py-2.5 text-right">{money(o.cashCollectedPaise)}</td>
                <td className="px-4 py-2.5 text-right text-emerald-700">{money(o.paidPaise)}</td>
                <td className="px-4 py-2.5 text-right">
                  <span className={o.duePaise ? "font-semibold text-amber-600" : ""}>{money(o.duePaise)}</span>
                  {o.limitReached && <span className="ml-2 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Limit reached</span>}
                </td>
              </tr>
            ))}
          />

          <Table active={tab}
            id="pending" title="Cash bookings with commission still to pay" hint="What a host has paid covers their oldest cash bookings first."
            head={["Booking", "Host", "Cash taken", "Commission pending"]}
            empty="Nothing is pending. All cash commission has been paid."
            rows={d.pendingBookings.map((b) => (
              <tr key={b.bookingId}>
                <td className="px-4 py-2.5"><p className="font-medium text-neutral-900">{b.code}</p><p className="text-xs text-neutral-500">{b.villa} · {when(b.at)}</p></td>
                <td className="px-4 py-2.5">{b.owner}</td>
                <td className="px-4 py-2.5 text-right">{money(b.cashPaise)}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-amber-600">{money(b.pendingPaise)}</td>
              </tr>
            ))}
          />

          <Table active={tab}
            id="history" title="Settlement history" hint="Commission dues hosts have paid online."
            head={["Host", "Paid on", "Amount"]}
            empty="No dues have been paid yet."
            rows={d.settlements.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2.5 font-medium text-neutral-900">{t.owner || "-"}</td>
                <td className="px-4 py-2.5 text-right text-neutral-600">{when(t.at)}</td>
                <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">{money(t.amountPaise)}</td>
              </tr>
            ))}
          />
        </>
      )}
    </div>
  )
}
