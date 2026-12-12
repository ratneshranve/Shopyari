import { useEffect, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { adminAPI } from "../../services/adminAPI.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { buttonOutline, buttonPrimary } from "../../components/ui/FormFields.jsx"
import RefundPolicy from "@hotelapp/shared/components/RefundPolicy.jsx"

const INPUT = "rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"

function Remove({ onClick, label }) {
  return <button type="button" onClick={onClick} aria-label={label} className="rounded-lg p-2 text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="h-4 w-4" /></button>
}

// Admin > Booking & Refund Rules: the rules that decide how much a guest gets back, and what guests are shown
export default function RefundRules() {
  const [p, setP] = useState(null)
  const [preview, setPreview] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)

  const take = ({ preview: shown, ...policy }) => { setP(policy); setPreview(shown); setDirty(false) }
  useEffect(() => { adminAPI.getRefundPolicy().then(take).catch((e) => toast.error(errorMessage(e))) }, [])

  if (!p) return <div className="rounded-xl border border-neutral-200 bg-white p-5 text-sm text-neutral-500">Loading refund rules…</div>

  const change = (key, list) => { setP({ ...p, [key]: list }); setDirty(true) }
  const setAt = (key, i, patch) => change(key, p[key].map((x, j) => (j === i ? (typeof x === "string" ? patch : { ...x, ...patch }) : x)))
  const removeAt = (key, i) => change(key, p[key].filter((_, j) => j !== i))
  const add = (key, item) => change(key, [...p[key], item])

  const save = async () => {
    setSaving(true)
    try {
      take(await adminAPI.saveRefundPolicy(p))
      toast.success("Refund rules saved")
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setSaving(false) }
  }

  return (
    <section className="space-y-6 rounded-xl border border-neutral-200 bg-white p-5">
      <div>
        <h2 className="font-semibold">Refund when a guest cancels</h2>
        <p className="text-sm text-slate-600">Refunds go to the guest's wallet, as a percentage of the amount paid. Changes apply to bookings made after you save. If a host or admin cancels, the guest always gets 100%.</p>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Refund slabs</h3>
        {p.slabs.map((s, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <span>Cancelled at least</span>
            <input type="number" min="0" value={s.value} onChange={(e) => setAt("slabs", i, { value: e.target.value })} className={`${INPUT} w-24`} aria-label="Time before check-in" />
            <select value={s.unit} onChange={(e) => setAt("slabs", i, { unit: e.target.value })} className={INPUT} aria-label="Days or hours">
              <option value="days">days</option>
              <option value="hours">hours</option>
            </select>
            <span>before check-in: refund</span>
            <input type="number" min="0" max="100" value={s.percent} onChange={(e) => setAt("slabs", i, { percent: e.target.value })} className={`${INPUT} w-24`} aria-label="Refund percent" />
            <span>%</span>
            <Remove label="Remove slab" onClick={() => removeAt("slabs", i)} />
          </div>
        ))}
        <p className="text-xs text-neutral-500">Later than the smallest slab, there is no refund. With no slabs, bookings are non-refundable.</p>
        <button type="button" className={buttonOutline} onClick={() => add("slabs", { value: "", unit: "days", percent: "" })}><Plus className="h-4 w-4" /> Add slab</button>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Peak / blackout dates (no refund)</h3>
        <p className="text-xs text-neutral-500">A stay with any night in these dates is non-refundable.</p>
        {p.blackouts.map((b, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <input value={b.name} onChange={(e) => setAt("blackouts", i, { name: e.target.value })} placeholder="e.g. Diwali" maxLength={60} className={`${INPUT} w-44`} aria-label="Name" />
            <input type="date" value={b.from} onChange={(e) => setAt("blackouts", i, { from: e.target.value })} className={INPUT} aria-label="From date" />
            <span>to</span>
            <input type="date" value={b.to} onChange={(e) => setAt("blackouts", i, { to: e.target.value })} className={INPUT} aria-label="To date" />
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={b.yearly} onChange={(e) => setAt("blackouts", i, { yearly: e.target.checked })} /> Every year</label>
            <Remove label="Remove dates" onClick={() => removeAt("blackouts", i)} />
          </div>
        ))}
        <button type="button" className={buttonOutline} onClick={() => add("blackouts", { name: "", from: "", to: "", yearly: false })}><Plus className="h-4 w-4" /> Add dates</button>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">Notes shown to guests</h3>
        <p className="text-xs text-neutral-500">Only for display, for example "Taxes and fees are non-refundable". They do not change the amount refunded.</p>
        {p.notes.map((n, i) => (
          <div key={i} className="flex items-center gap-2">
            <input value={n} onChange={(e) => setAt("notes", i, e.target.value)} maxLength={200} className={`${INPUT} w-full`} aria-label="Note" />
            <Remove label="Remove note" onClick={() => removeAt("notes", i)} />
          </div>
        ))}
        <button type="button" className={buttonOutline} onClick={() => add("notes", "")}><Plus className="h-4 w-4" /> Add note</button>
      </div>

      <div className="space-y-2">
        <h3 className="font-semibold">What guests see{dirty && <span className="ml-2 text-xs font-semibold text-amber-600">Save to update</span>}</h3>
        <RefundPolicy policy={preview} />
      </div>

      <button type="button" className={buttonPrimary} onClick={save} disabled={saving || !dirty}>{saving ? "Saving…" : "Save refund rules"}</button>
    </section>
  )
}
