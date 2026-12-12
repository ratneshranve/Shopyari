import { useEffect, useState } from "react"
import { toast } from "sonner"
import PageHeader from "../../components/ui/PageHeader.jsx"
import RefundRules from "./RefundRules.jsx"
import { buttonPrimary } from "../../components/ui/FormFields.jsx"
import { adminAPI } from "../../services/adminAPI.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"

const INPUT = "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
const NUMS = [
  ["instantHoldMinutes", "Instant booking: payment window (minutes)", "Dates are held this long while the guest pays"],
  ["ownerResponseHours", "Request to book: owner reply time (hours)", "The request expires if the owner does not answer"],
  ["payWindowMinutes", "After owner accepts: payment window (minutes)", "How long the guest has to pay"],
  ["noShowGraceHours", "No-show after the end time (hours)", "A confirmed booking never checked in becomes a no-show"],
  ["autoCheckoutGraceHours", "Auto check-out after the end time (hours)", ""],
]

const TABS = [["refund", "Refund rules"], ["timings", "Timings & tax"], ["payment", "Payment options"], ["referral", "Refer & earn"]]
const CARD = "rounded-xl border border-neutral-200 bg-white p-5"

// Fills in the defaults for settings saved before these fields existed
const withDefaults = (s) => ({
  ...s,
  partialPaymentEnabled: Boolean(s.partialPaymentEnabled),
  partialAdvancePercent: s.partialAdvancePercent ?? 50,
  cashDueLimit: s.cashDueLimit ?? 10000,
  referralEnabled: s.referralEnabled !== false,
  referrerReward: s.referrerReward ?? 100,
  refereeReward: s.refereeReward ?? 100,
})

function problemWith(s) {
  const pct = Number(s.partialAdvancePercent)
  if (s.partialPaymentEnabled && (!Number.isInteger(pct) || pct < 10 || pct > 90)) return "The advance must be a whole percent from 10 to 90"
  if (!(Number(s.cashDueLimit) >= 100)) return "The cash dues limit must be at least ₹100"
  for (const k of ["referrerReward", "refereeReward"]) {
    const n = Number(s[k])
    if (s[k] === "" || !Number.isFinite(n) || n < 0 || n > 100000) return "Referral rewards must be between ₹0 and ₹1,00,000"
  }
  return ""
}

export default function BookingRules() {
  const [s, setS] = useState(null)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState("refund")
  useEffect(() => { adminAPI.getSettings().then((d) => setS(withDefaults(d))).catch((e) => toast.error(errorMessage(e))) }, [])

  if (!s) return <div className="p-6 text-sm text-neutral-500">Loading…</div>

  const set = (k) => (e) => setS({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value })

  const save = async (e) => {
    e.preventDefault()
    const problem = problemWith(s)
    if (problem) { toast.error(problem); return }
    setSaving(true)
    try {
      const body = Object.fromEntries(NUMS.map(([k]) => [k, Number(s[k])]))
      body.partialPaymentEnabled = s.partialPaymentEnabled
      body.partialAdvancePercent = Number(s.partialAdvancePercent)
      body.cashDueLimit = Number(s.cashDueLimit)
      body.referralEnabled = s.referralEnabled
      body.referrerReward = Number(s.referrerReward)
      body.refereeReward = Number(s.refereeReward)
      const saved = await adminAPI.saveSettings(body)
      setS(withDefaults(saved))
      toast.success("Booking & refund rules saved")
    } catch (err) { toast.error(errorMessage(err)) } finally { setSaving(false) }
  }
  return (
    <div className="space-y-5 p-4 lg:p-6">
      <PageHeader title="Booking & Refund Rules" subtitle="Applies to every villa" actions={tab !== "refund" && <button form="booking-rules" className={buttonPrimary} disabled={saving}>{saving ? "Saving…" : "Save rules"}</button>} />

      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold cursor-pointer ${tab === key ? "border-black bg-black text-white" : "border-neutral-300 bg-white"}`}>{label}</button>
        ))}
      </div>

      {/* has its own Save button, so it sits outside the form below */}
      <div className={tab === "refund" ? "" : "hidden"}><RefundRules /></div>

      <form id="booking-rules" onSubmit={save} noValidate>


      <section className={tab === "timings" ? CARD : "hidden"}>
        <h2 className="mb-4 font-semibold">Timings & tax</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {NUMS.map(([k, label, hint]) => (
            <label key={k} className="block text-sm">
              <span className="mb-1 block font-medium text-neutral-700">{label}</span>
              <input type="number" min="0" step="any" value={s[k] ?? ""} onChange={set(k)} className={INPUT} />
              {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
            </label>
          ))}
        </div>
        <p className="mt-4 text-xs text-neutral-500">Commission, platform fee and GST are set in Business Setup. The same GST rate is charged to guests on the stay and applied on the fixed platform fee. No GST is charged on the commission.</p>
      </section>

      <section className={tab === "payment" ? CARD : "hidden"}>
        <h2 className="font-semibold">Payment options</h2>
        <p className="mb-4 text-sm text-neutral-500">Let guests pay part of the price when they book and the rest at check-in (online in the app, or in cash to the host).</p>
        <label className="mb-4 flex items-center gap-2 text-sm font-medium text-neutral-700">
          <input type="checkbox" checked={s.partialPaymentEnabled} onChange={set("partialPaymentEnabled")} />
          Allow partial payment
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-neutral-700">Paid online when booking (%)</span>
            <input type="number" min={10} max={90} step={1} value={s.partialAdvancePercent} onChange={set("partialAdvancePercent")} className={INPUT} />
            <span className="mt-1 block text-xs text-neutral-500">Between 10 and 90. The rest is paid at check-in. Commission comes off each payment in the same share.</span>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-neutral-700">Cash commission dues limit (₹)</span>
            <input type="number" min={100} step={1} value={s.cashDueLimit} onChange={set("cashDueLimit")} className={INPUT} />
            <span className="mt-1 block text-xs text-neutral-500">When a host owes this much commission on cash bookings, they cannot take more cash, receive new bookings or withdraw until they pay it online.</span>
          </label>
        </div>
      </section>

      <section className={tab === "referral" ? CARD : "hidden"}>
        <h2 className="font-semibold">Refer &amp; earn</h2>
        <p className="mb-4 text-sm text-neutral-500">Guests share an invite link. As soon as a friend signs up with it (and verifies their phone number), both get money in their Zomzo Hotel wallet.</p>
        <label className="mb-4 flex items-center gap-2 text-sm font-medium text-neutral-700">
          <input type="checkbox" checked={s.referralEnabled} onChange={set("referralEnabled")} />
          Enable refer &amp; earn
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-neutral-700">Reward for the guest who invites (₹)</span>
            <input type="number" min={0} max={100000} step={1} value={s.referrerReward} onChange={set("referrerReward")} className={INPUT} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-neutral-700">Reward for the friend who joins (₹)</span>
            <input type="number" min={0} max={100000} step={1} value={s.refereeReward} onChange={set("refereeReward")} className={INPUT} />
            <span className="mt-1 block text-xs text-neutral-500">Set to 0 to give no reward to that side.</span>
          </label>
        </div>
      </section>
      </form>
    </div>
  )
}
