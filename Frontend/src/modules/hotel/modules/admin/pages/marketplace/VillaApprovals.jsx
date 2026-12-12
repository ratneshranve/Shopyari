import { useCallback, useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { Loader2, Plus } from "lucide-react"
import { toast } from "sonner"
import PageHeader from "../../components/ui/PageHeader.jsx"
import StatusBadge from "../../components/ui/StatusBadge.jsx"
import Modal from "../../components/ui/Modal.jsx"
import { buttonOutline, buttonPrimary } from "../../components/ui/FormFields.jsx"
import { adminAPI } from "../../services/adminAPI.js"
import { useAuthStore } from "@hotelapp/core/auth/auth.store.js"
import { useAdminAccess } from "@hotelapp/core/auth/adminAccess.store.js"
import { hasPermission } from "../../constants/permissions.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { assetUrl } from "@hotelapp/services/api/config.js"
import { useAdminRefresh } from "@hotelapp/core/realtime/useSocketEvent.js"
import VillaFullDetails from "./VillaFullDetails.jsx"

const BADGE_TAB = "Badge requests"
const STATUSES = ["Pending Approval", BADGE_TAB, "Approved", "Rejected", "Suspended", "Inactive", "Draft"]

const rupees = (paise) => (paise > 0 ? `₹${(paise / 100).toLocaleString("en-IN")}` : "-")

// All three booking plans with the host's prices, so they can be checked before approving
function Plans({ villa }) {
  const modes = villa.bookingModes || {}
  const pricing = villa.pricing || {}
  const plans = [
    ["Per night", modes.night, pricing.basePricePaise],
    ["Weekly", modes.weekly, modes.weekly?.pricePerNightPaise],
    ["Monthly", modes.monthly, modes.monthly?.pricePerNightPaise],
  ]
  return (
    <div>
      <p className="mb-1.5 font-semibold text-neutral-800">Booking plans</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {plans.map(([label, mode, price]) => (
          <div key={label} className={`rounded-lg border border-neutral-200 p-3 ${mode?.enabled ? "" : "bg-neutral-50 text-neutral-400"}`}>
            <p className="font-semibold">{label}</p>
            {mode?.enabled ? (
              <>
                <p className="text-neutral-800">{rupees(price)} per night</p>
                <p className="text-xs text-neutral-500">{mode.minNights} to {mode.maxNights} nights</p>
              </>
            ) : <p>Not offered</p>}
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-neutral-500">Sat &amp; Sun night: {pricing.weekendPricePaise > 0 ? rupees(pricing.weekendPricePaise) : "same as per night"} · Cleaning fee: {rupees(pricing.cleaningFeePaise)} · Security deposit: {rupees(pricing.securityDepositPaise)}</p>
    </div>
  )
}

function ReviewModal({ villa, onClose, onChanged }) {
  const [info, setInfo] = useState(null)
  const [reason, setReason] = useState("")
  const [cancelBookings, setCancelBookings] = useState(false)
  const [badgeReason, setBadgeReason] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => { adminAPI.listingInfo(villa._id).then(setInfo).catch((e) => toast.error(errorMessage(e))) }, [villa._id])

  const act = async (action) => {
    setBusy(true)
    try {
      const r = await adminAPI.reviewListing(villa._id, { action, reason, cancelBookings: action === "suspend" && cancelBookings })
      toast.success(r.cancelledBookings ? `Done. ${r.cancelledBookings} booking(s) cancelled and refunded.` : "Done")
      onChanged(); onClose()
    } catch (e) { toast.error(errorMessage(e)); setBusy(false) }
  }
  const badge = async (action) => {
    setBusy(true)
    try {
      await adminAPI.reviewVerification(villa._id, { action, reason: badgeReason })
      toast.success(action === "approve" ? "Verified. The badge is live." : "Sent back to the host.")
      onChanged(); onClose()
    } catch (e) { toast.error(errorMessage(e)); setBusy(false) }
  }
  const s = villa.listingStatus
  return (
    <Modal open title={`${villa.refId} · ${villa.name}`} onClose={onClose} wide>
      <div className="space-y-4 text-sm">
        <div className="flex gap-4">
          <div className="h-28 w-40 shrink-0 overflow-hidden rounded-lg bg-neutral-100">{villa.coverImage && <img src={assetUrl(villa.coverImage)} alt="" className="h-full w-full object-cover" />}</div>
          <div className="space-y-1">
            <p><StatusBadge value={s} /> <span className="text-neutral-500">{villa.city}{villa.state ? `, ${villa.state}` : ""}</span></p>
            <p className="text-neutral-600">{villa.bedrooms} bed · {villa.bathrooms} bath · up to {villa.maxGuests} guests · {villa.confirmationMode === "request" ? "Request to book" : "Instant"}</p>
            <p className="text-neutral-600">Photos: {(villa.gallery || []).length} · From ₹{Number(villa.startingPrice || 0).toLocaleString("en-IN")}</p>
            {info?.owner && <p className="text-neutral-600">Owner: {info.owner.name} ({info.owner.refId}, {info.owner.phone}) · KYC {info.owner.kyc?.status}</p>}
            <Link to={`/admin/hotel/hotels/${villa._id}/details`} className="text-blue-600 underline">Open full details editor</Link>
          </div>
        </div>
        <Plans villa={villa} />
        <VillaFullDetails villa={villa} />
        <div>
          <p className="mb-1.5 font-semibold text-neutral-800">Property papers</p>
          {(villa.propertyPapers || []).length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-2 text-amber-800">No property paper was uploaded for this villa.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {villa.propertyPapers.map((p) => (
                <li key={p.url}><a href={assetUrl(p.url)} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg border border-neutral-200 px-3 py-1.5 text-blue-600 hover:bg-neutral-50">{p.name || "Property paper"}</a></li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-1.5 font-semibold text-neutral-800">Electricity bill</p>
          {(villa.electricityBills || []).length === 0 ? (
            <p className="rounded-lg bg-amber-50 p-2 text-amber-800">No electricity bill was uploaded for this villa.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {villa.electricityBills.map((p) => (
                <li key={p.url}><a href={assetUrl(p.url)} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-lg border border-neutral-200 px-3 py-1.5 text-blue-600 hover:bg-neutral-50">{p.name || "Electricity bill"}</a></li>
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-2 rounded-lg border border-neutral-200 p-3">
          <p className="font-semibold text-neutral-800">Verified badge {villa.verification?.status && villa.verification.status !== "None" && <StatusBadge value={villa.verification.status} />}</p>
          <p className="text-xs text-neutral-500">The host sends a video, an electricity bill and a property paper. Approve to show the Verified badge to guests.</p>
          {villa.hostVideo ? <video src={assetUrl(villa.hostVideo)} controls preload="metadata" className="max-h-72 w-full rounded-lg border border-neutral-200 bg-black" /> : <p className="rounded-lg bg-amber-50 p-2 text-amber-800">No self-declaration video was uploaded.</p>}
          {villa.hostVideo && <p className="text-xs text-neutral-500">Check that the host says their name, the name and address of the villa, and that they own or run it.</p>}
          {villa.verification?.status === "Rejected" && villa.verification.rejectionReason && <p className="rounded-lg bg-red-50 p-2 text-red-700">Badge request rejected: {villa.verification.rejectionReason}</p>}
          {villa.verification?.status === "Pending" && (
            <>
              <textarea value={badgeReason} onChange={(e) => setBadgeReason(e.target.value)} placeholder="Reason (required to reject the badge request): what should the host fix?" rows={2} className="w-full rounded-lg border border-neutral-300 p-2" />
              <div className="flex flex-wrap gap-2">
                <button className={buttonPrimary} disabled={busy || !villa.hostVideo || !(villa.propertyPapers || []).length || !(villa.electricityBills || []).length} onClick={() => badge("approve")}>Approve and give the Verified badge</button>
                <button className={`${buttonOutline} !text-red-600`} disabled={busy || !badgeReason.trim()} onClick={() => badge("reject")}>Reject the badge request</button>
              </div>
            </>
          )}
        </div>
        {info && <p className="text-neutral-500">{info.liveBookings} live booking(s) on this villa.</p>}
        {villa.rejectionReason && <p className="rounded-lg bg-red-50 p-2 text-red-700">Last note: {villa.rejectionReason}</p>}
        {info?.history?.length > 0 && <details><summary className="cursor-pointer font-semibold">History</summary><ul className="mt-1 space-y-0.5 text-xs text-neutral-600">{info.history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString("en-IN")} · {h.action}{h.note ? ` · ${h.note}` : ""}</li>)}</ul></details>}
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required to reject or suspend)" rows={2} className="w-full rounded-lg border border-neutral-300 p-2" />
        {s !== "Suspended" && <label className="flex items-center gap-2 text-xs text-neutral-600"><input type="checkbox" checked={cancelBookings} onChange={(e) => setCancelBookings(e.target.checked)} /> When suspending, also cancel future bookings and refund guests in full</label>}
        <div className="flex flex-wrap gap-2">
          {s === "Pending Approval" && <button className={buttonPrimary} disabled={busy} onClick={() => act("approve")}>Approve</button>}
          {s === "Pending Approval" && <button className={`${buttonOutline} !text-red-600`} disabled={busy || !reason.trim()} onClick={() => act("reject")}>Reject</button>}
          {s === "Suspended" && <button className={buttonPrimary} disabled={busy} onClick={() => act("reinstate")}>Reinstate</button>}
          {s !== "Suspended" && <button className={`${buttonOutline} !text-red-600`} disabled={busy || !reason.trim()} onClick={() => act("suspend")}>Suspend</button>}
        </div>
      </div>
    </Modal>
  )
}

export default function VillaApprovals() {
  const shopyariUser = useAuthStore((s) => s.user)
  const user = useAdminAccess((s) => s.me) || shopyariUser
  const canAdd = hasPermission(user, "villas.owners")
  const [status, setStatus] = useState("Pending Approval")
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(null)

  const load = useCallback(() => {
    setLoading(true)
    adminAPI.list("hotels", { limit: 100 })
      .then((d) => setItems(d.items.filter((h) => h.ownerId && (status === BADGE_TAB ? h.verification?.status === "Pending" : (h.listingStatus || "Approved") === status))))
      .catch((e) => toast.error(errorMessage(e)))
      .finally(() => setLoading(false))
  }, [status])
  useEffect(() => { load() }, [load])
  useAdminRefresh('hotels', load)

  return (
    <div className="space-y-5 p-4 lg:p-6">
      <PageHeader title="Villa Approvals" subtitle="Villas submitted by owners. Only approved villas appear to guests."
        actions={canAdd && <Link to="/admin/hotel/hotels/add" className={buttonPrimary}><Plus className="h-4 w-4" /> Add Villa</Link>} />
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => <button key={s} onClick={() => setStatus(s)} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${status === s ? "border-black bg-black text-white" : "border-neutral-300 bg-white"}`}>{s}</button>)}
        {loading && <Loader2 className="h-4 w-4 animate-spin self-center" />}
      </div>
      <div className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-neutral-500"><tr><th className="px-4 py-3">ID</th><th className="px-4 py-3">Villa</th><th className="px-4 py-3">City</th><th className="px-4 py-3">Owner</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Badge</th><th className="px-4 py-3" /></tr></thead>
          <tbody className="divide-y divide-neutral-100">
            {!loading && items.length === 0 && <tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">No villas with status "{status}"</td></tr>}
            {items.map((v) => (
              <tr key={v._id} className="hover:bg-neutral-50">
                <td className="px-4 py-3 text-neutral-500">{v.refId}</td><td className="px-4 py-3 font-medium">{v.name}</td><td className="px-4 py-3">{v.city}</td><td className="px-4 py-3">{v.owner}</td>
                <td className="px-4 py-3"><StatusBadge value={v.listingStatus} /></td>
                <td className="px-4 py-3">{v.verification?.status && v.verification.status !== "None" ? <StatusBadge value={v.verification.status} /> : <span className="text-neutral-400">-</span>}</td>
                <td className="px-4 py-3 text-right"><button className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-semibold hover:bg-neutral-200" onClick={() => setOpen(v)}>{status === "Pending Approval" || status === BADGE_TAB ? "Review" : "Manage"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && <ReviewModal villa={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  )
}
