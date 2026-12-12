import { useCallback, useEffect, useState } from "react"
import PageHeader from "../components/ui/PageHeader.jsx"
import { buttonOutline } from "../components/ui/FormFields.jsx"
import { adminAPI } from "../services/adminAPI.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { useAdminRefresh } from "@hotelapp/core/realtime/useSocketEvent.js"
import { dateTime, formatPaise } from "@hotelapp/shared/utils/booking.js"

// Add-ons asked for during stays. The host takes the money in cash; Zomzo Hotel earns no commission, so this is a record only.
const TABS = [["", "All"], ["Requested", "Waiting for host"], ["Accepted", "Cash pending"], ["Collected", "Cash collected"], ["Rejected", "Declined"], ["Cancelled", "Cancelled"]]
const STATUS = Object.fromEntries(TABS.slice(1))
const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })
const HEAD = ["Booking", "Guest", "Villa / Host", "Add-on", "Amount", "Status", "Asked", "Cash taken"]

export default function AddOnOrders() {
  const [status, setStatus] = useState("")
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState("")
  const load = useCallback(() => adminAPI.addOnOrders({ status: status || undefined, page })
    .then((d) => { setData(d); setError("") })
    .catch((err) => setError(errorMessage(err))), [status, page])
  useEffect(() => { load() }, [load])
  useAdminRefresh("bookings", load)
  const sums = [["Cash collected by hosts", data?.summary.collected], ["Cash pending", data?.summary.pending], ["Waiting for host", data?.summary.waiting]]

  return (
    <div className="p-4 lg:p-6 space-y-5">
      <PageHeader title="Add-on Orders" subtitle="Add-ons chosen by guests. Hosts take the cash at the villa; no commission is charged." />
      <div className="grid gap-3 sm:grid-cols-3">
        {sums.map(([label, s]) => (
          <div key={label} className="rounded-xl border border-neutral-200 bg-white p-4">
            <p className="text-xs font-semibold uppercase text-neutral-500">{label}</p>
            <p className="mt-1 text-2xl font-bold">{formatPaise(s?.totalPaise || 0)}</p>
            <p className="text-xs text-neutral-500">{s?.count || 0} orders</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {TABS.map(([key, label]) => (
          <button key={label} type="button" aria-pressed={status === key} onClick={() => { setStatus(key); setPage(1) }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === key ? "bg-black text-white" : "border border-neutral-200 bg-white text-neutral-700"}`}>{label}</button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="rounded-xl border border-neutral-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>{HEAD.map((h) => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {data?.items.length === 0 && <tr><td colSpan={HEAD.length} className="px-4 py-12 text-center text-neutral-500">No records found</td></tr>}
              {data?.items.map((r) => (
                <tr key={r.id} className="whitespace-nowrap">
                  <td className="px-4 py-3">{r.bookingCode}</td>
                  <td className="px-4 py-3">{r.guestName}</td>
                  <td className="px-4 py-3">{r.villaName}<span className="block text-xs text-neutral-500">{[r.hostName, r.hostPhone].filter(Boolean).join(" · ")}</span></td>
                  <td className="px-4 py-3">{r.name}<span className="block text-xs text-neutral-500">{r.dates.map(dayText).join(", ")}</span></td>
                  <td className="px-4 py-3 font-semibold">{formatPaise(r.totalPaise)}<span className="block text-xs font-normal text-neutral-500">{r.gstPaise > 0 ? `incl. ${formatPaise(r.gstPaise)} GST` : ""}</span></td>
                  <td className="px-4 py-3">{STATUS[r.status]}</td>
                  <td className="px-4 py-3">{dateTime(r.createdAt)}</td>
                  <td className="px-4 py-3">{r.collectedAt ? dateTime(r.collectedAt) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && (
          <div className="flex items-center justify-between border-t border-neutral-200 px-4 py-3 text-sm text-neutral-600">
            <span>Page {data.page} of {data.pages} · {data.total} records</span>
            <div className="flex gap-2">
              <button type="button" className={buttonOutline} disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
              <button type="button" className={buttonOutline} disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
