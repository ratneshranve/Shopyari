import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { FileText } from "lucide-react"
import { toast } from "sonner"
import { errorMessage } from "@hotelapp/services/api/axios.js"
import { assetUrl } from "@hotelapp/services/api/config.js"
import { adminAPI } from "../../services/adminAPI.js"
import { villaForOwnerAPI } from "../../services/villaForOwnerAPI.js"
import { useAsync } from "@hotelapp/modules/hotel/components/useAsync.js"
import { Btn, Card, ErrorBox, Field, Input, PageTitle, Pill, Spinner } from "@hotelapp/modules/hotel/components/ui.jsx"
import { DocSlot, IFSC, PAN, SLOTS } from "@hotelapp/modules/hotel/pages/KycPage.jsx"
import VillaForm from "@hotelapp/modules/hotel/pages/VillaForm.jsx"

// Admin "Add villa", in the same order as an owner: owner account, then KYC (approved right here), then the villa.
// The chosen owner and villa are kept in the address (?owner=…&villa=…), so a refresh does not lose the place.
const LIST = "/admin/hotels/approvals"
const FOOTER = "sticky bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur"
const digits = (v) => v.replace(/\D/g, "").slice(0, 10)

function OwnerStep({ onOwner }) {
  const [phone, setPhone] = useState("")
  const [found, setFound] = useState(undefined) // undefined: not searched; null: new number
  const [form, setForm] = useState({ name: "", email: "", businessName: "", careTakerName: "", careTakerPhone: "", line: "", city: "", state: "", pincode: "" })
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const set = (k, clean = (v) => v) => (e) => setForm((f) => ({ ...f, [k]: clean(e.target.value) }))

  const run = async (fn) => {
    setBusy(true)
    try { await fn() } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }
  const search = (e) => {
    e.preventDefault()
    if (phone.length !== 10) return toast.error("Enter a 10-digit mobile number")
    run(async () => setFound(await adminAPI.lookupOwner(phone)))
  }
  const create = () => run(async () => {
    const { line, city, state, pincode, ...rest } = form
    const owner = await adminAPI.createOwner({ ...rest, phone, address: { line, city, state, pincode } })
    toast.success("Owner added. They can log in to the owner panel with this number.")
    onOwner(owner.id)
  })

  return (
    <div className="space-y-5">
      <Card title="Step 1: villa owner">
        <form onSubmit={search} className="flex flex-wrap items-end gap-3">
          <Field label="Owner's mobile number" className="w-full sm:w-72">
            <Input value={phone} onChange={(e) => { setPhone(digits(e.target.value)); setFound(undefined); setConfirming(false) }} inputMode="numeric" placeholder="10-digit number" />
          </Field>
          <Btn type="submit" loading={busy && found === undefined}>Continue</Btn>
        </form>
        {found && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 p-4">
            <p className="text-sm text-slate-700">This number is already registered to <b>{found.name}</b> ({found.refId}). KYC: {found.kycStatus}.</p>
            <Btn onClick={() => onOwner(found.id)}>Use this owner</Btn>
          </div>
        )}
      </Card>

      {found === null && (
        <Card title="New owner">
          <form onSubmit={(e) => { e.preventDefault(); setConfirming(true) }} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Owner name"><Input value={form.name} onChange={set("name")} minLength={2} maxLength={80} required /></Field>
              <Field label="Email (optional)"><Input type="email" value={form.email} onChange={set("email")} /></Field>
              <Field label="Caretaker name"><Input value={form.careTakerName} onChange={set("careTakerName")} required /></Field>
              <Field label="Caretaker mobile number"><Input value={form.careTakerPhone} onChange={set("careTakerPhone", digits)} inputMode="numeric" required /></Field>
              <Field label="Business name (optional)"><Input value={form.businessName} onChange={set("businessName")} maxLength={100} /></Field>
              <Field label="Address (optional)"><Input value={form.line} onChange={set("line")} maxLength={200} /></Field>
              <Field label="City (optional)"><Input value={form.city} onChange={set("city")} maxLength={60} /></Field>
              <Field label="State (optional)"><Input value={form.state} onChange={set("state")} maxLength={60} /></Field>
              <Field label="Pincode (optional)"><Input value={form.pincode} onChange={set("pincode", digits)} inputMode="numeric" /></Field>
            </div>
            {!confirming && <Btn type="submit">Add owner</Btn>}
          </form>
          {confirming && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="text-sm text-amber-900">Please check the number: <b className="text-lg">{phone}</b>. Whoever has this number can log in to this owner account.</p>
              <div className="mt-3 flex gap-2">
                <Btn variant="outline" onClick={() => setConfirming(false)}>Change</Btn>
                <Btn onClick={create} loading={busy}>Number is correct, save owner</Btn>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  )
}

const EMPTY_KYC = { panNumber: "", panName: "", gstin: "", bank: { holderName: "", accountNumber: "", ifsc: "", bankName: "", upi: "" } }

// Same fields and checks as the owner's own KYC page
function KycForm({ ownerId, saved, onSent }) {
  const [kyc, setKyc] = useState(() => ({
    ...EMPTY_KYC, panNumber: saved.kyc.panNumber || "", panName: saved.kyc.panName || "", gstin: saved.kyc.gstin || "",
    bank: { ...EMPTY_KYC.bank, holderName: saved.bank.holderName || "", ifsc: saved.bank.ifsc || "", bankName: saved.bank.bankName || "", upi: saved.bank.upi || "" },
  }))
  const [docs, setDocs] = useState(() => Object.fromEntries((saved.kyc.documents || []).map((d) => [d.type, d.url])))
  const [busy, setBusy] = useState(false)
  const k = (field, clean = (v) => v) => (e) => setKyc((x) => ({ ...x, [field]: clean(e.target.value) }))
  const b = (field, clean = (v) => v) => (e) => setKyc((x) => ({ ...x, bank: { ...x.bank, [field]: clean(e.target.value) } }))
  const upper = (v) => v.toUpperCase()

  const submit = async (e) => {
    e.preventDefault()
    if (!PAN.test(kyc.panNumber)) return toast.error("Enter a valid PAN number (for example ABCDE1234F)")
    if (!IFSC.test(kyc.bank.ifsc)) return toast.error("Enter a valid IFSC code (for example HDFC0001234)")
    if (!/^\d{9,18}$/.test(kyc.bank.accountNumber)) return toast.error("Enter a valid bank account number (9 to 18 digits)")
    if (SLOTS.some((s) => !docs[s.type])) return toast.error("Upload both the PAN card and the Aadhaar card")
    setBusy(true)
    try {
      await adminAPI.submitOwnerKyc(ownerId, { ...kyc, documents: SLOTS.map((s) => ({ type: s.type, url: docs[s.type] })) })
      toast.success("KYC uploaded. Check it and approve.")
      onSent()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setBusy(false) }
  }

  return (
    <Card title="Step 2: owner's KYC">
      {saved.kyc.status === "Rejected" && <div className="mb-4"><ErrorBox message={`Rejected earlier: ${saved.kyc.rejectReason}`} /></div>}
      <form onSubmit={submit} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="PAN number"><Input value={kyc.panNumber} onChange={k("panNumber", upper)} maxLength={10} required placeholder="ABCDE1234F" /></Field>
          <Field label="Name on PAN"><Input value={kyc.panName} onChange={k("panName")} required /></Field>
          <Field label="GSTIN (if registered)"><Input value={kyc.gstin} onChange={k("gstin", upper)} maxLength={15} /></Field>
          <span />
          <Field label="Account holder name"><Input value={kyc.bank.holderName} onChange={b("holderName")} required /></Field>
          <Field label="Bank account number"><Input value={kyc.bank.accountNumber} onChange={b("accountNumber", (v) => v.replace(/\D/g, ""))} inputMode="numeric" maxLength={18} required autoComplete="off" /></Field>
          <Field label="IFSC code"><Input value={kyc.bank.ifsc} onChange={b("ifsc", upper)} maxLength={11} required placeholder="HDFC0001234" /></Field>
          <Field label="Bank name"><Input value={kyc.bank.bankName} onChange={b("bankName")} /></Field>
          <Field label="UPI ID (optional)"><Input value={kyc.bank.upi} onChange={b("upi")} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {SLOTS.map((s) => <DocSlot key={s.type} slot={s} url={docs[s.type]} onChange={(url) => setDocs((d) => ({ ...d, [s.type]: url }))} />)}
        </div>
        <Btn type="submit" loading={busy}>Upload KYC</Btn>
      </form>
    </Card>
  )
}

function KycReview({ owner, onApproved }) {
  const [busy, setBusy] = useState(false)
  const approve = async () => {
    setBusy(true)
    try {
      await adminAPI.reviewKyc(owner.id, { action: "verify" })
      toast.success("KYC approved")
      onApproved()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setBusy(false) }
  }
  return (
    <Card title="Step 2: approve KYC">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-xs text-slate-500">PAN number</dt><dd className="font-medium">{owner.kyc.panNumber}</dd></div>
        <div><dt className="text-xs text-slate-500">Name on PAN</dt><dd className="font-medium">{owner.kyc.panName}</dd></div>
        {owner.kyc.gstin && <div><dt className="text-xs text-slate-500">GSTIN</dt><dd className="font-medium">{owner.kyc.gstin}</dd></div>}
        <div><dt className="text-xs text-slate-500">Bank account</dt><dd className="font-medium">{owner.bank.holderName} · •••• {owner.bank.last4} · {owner.bank.ifsc}</dd></div>
      </dl>
      <ul className="mt-4 flex flex-wrap gap-2">
        {(owner.kyc.documents || []).map((d) => <li key={d.url}><a href={assetUrl(d.url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-sky-700"><FileText className="h-4 w-4" /> {d.type}</a></li>)}
      </ul>
      <Btn className="mt-5" onClick={approve} loading={busy}>Approve KYC</Btn>
    </Card>
  )
}

function VillaStep({ owner, villaId, onVilla }) {
  const api = useMemo(() => villaForOwnerAPI(owner.id), [owner.id])
  // An existing unfinished villa can be continued instead of starting another one
  const unfinished = (owner.villaList || []).filter((v) => ["Draft", "Rejected"].includes(v.listingStatus))
  return (
    <>
      {!villaId && unfinished.length > 0 && (
        <Card title="Unfinished villas of this owner" className="mb-5">
          <ul className="space-y-2">
            {unfinished.map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-3 text-sm">
                <span><b>{v.name}</b> · {v.city} <Pill>{v.listingStatus}</Pill></span>
                <Btn variant="outline" size="sm" onClick={() => onVilla(v.id)}>Continue</Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <VillaForm
        key={owner.id}
        api={api}
        villaId={villaId}
        listPath={LIST}
        submitLabel="Approve & publish"
        submittedMessage="Villa published"
        footerClassName={FOOTER}
        // could not publish (something required is missing): stay on this villa so it can be completed
        stayAfter={(saved, { andSubmit, submitted }) => {
          if (!andSubmit || submitted) return false
          if (!villaId) onVilla(saved.id)
          return true
        }}
      />
    </>
  )
}

export default function AddVilla() {
  const [params, setParams] = useSearchParams()
  const ownerId = params.get("owner")
  const villaId = params.get("villa") || ""
  const owner = useAsync(() => (ownerId ? adminAPI.getOwner(ownerId) : Promise.resolve(null)), [ownerId])
  const status = owner.data?.kyc.status
  // the saved KYC (for filling the form again after a rejection) comes from the owner's profile
  const profile = useAsync(() => (ownerId && ["Not Submitted", "Rejected"].includes(status) ? adminAPI.ownerProfile(ownerId) : Promise.resolve(null)), [ownerId, status])
  const o = owner.data?.id === ownerId ? owner.data : null

  let body
  if (!ownerId) body = <OwnerStep onOwner={(id) => setParams({ owner: id })} />
  else if (owner.error) body = <ErrorBox message={owner.error} onRetry={owner.reload} />
  else if (!o) body = <Spinner />
  else if (o.status !== "Active") body = <ErrorBox message={`This owner is ${o.status.toLowerCase()}. Make them active on the Owners page first.`} />
  else if (status === "Submitted") body = <KycReview owner={o} onApproved={owner.reload} />
  else if (status !== "Verified") {
    body = profile.error ? <ErrorBox message={profile.error} onRetry={profile.reload} />
      : profile.data ? <KycForm key={o.id} ownerId={o.id} saved={profile.data} onSent={owner.reload} /> : <Spinner />
  } else body = <VillaStep owner={o} villaId={villaId} onVilla={(id) => setParams({ owner: o.id, villa: id }, { replace: true })} />

  return (
    <div className="p-4 lg:p-6">
      <PageTitle
        title="Add Villa"
        subtitle={o ? `Owner: ${o.name} · ${o.phone}` : "Choose the owner, complete KYC, then add the villa."}
        actions={<>
          {ownerId && <Btn variant="outline" size="sm" onClick={() => setParams({})}>Change owner</Btn>}
          <Link to={LIST} className="text-sm font-semibold text-sky-700">Back to villas</Link>
        </>}
      />
      {body}
    </div>
  )
}
