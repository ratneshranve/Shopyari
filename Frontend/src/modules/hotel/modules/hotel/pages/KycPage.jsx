import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Circle, Clock, FileText, Loader2, Upload, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { uploadImage, uploadPdf, IMAGE_TYPES } from '@hotelapp/services/api/uploads.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { Link } from 'react-router-dom'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, ErrorBox, Field, Input, PageTitle, Pill, Spinner } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'
import { dateOnly } from '@hotelapp/shared/utils/booking.js'

// The two documents asked for, in the order they are shown (the admin's "Add villa" page uses the same ones)
export const SLOTS = [
  { type: 'PAN card', hint: 'A clear photo or PDF of your PAN card' },
  { type: 'Aadhaar', label: 'Aadhaar card', hint: 'A clear photo or PDF of your Aadhaar card' },
]
export const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
export const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/
export const GSTIN = /^d{2}[A-Z]{5}d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/ // the same rule the server uses
const isPdf = (url) => /\.pdf($|\?)/i.test(url || '')

// One document: shows what was uploaded and lets the partner upload or replace it
export function DocSlot({ slot, url, onChange, disabled }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const label = slot.label || slot.type

  const pick = async (file) => {
    if (!file) return
    const pdf = file.type === 'application/pdf'
    if (!pdf && !IMAGE_TYPES.includes(file.type)) return toast.error('Upload a PDF or an image (JPEG, PNG, WebP)')
    setBusy(true)
    try {
      const { url: stored } = pdf ? await uploadPdf(file) : await uploadImage(file, 'misc')
      onChange(stored)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900">{label}</p>
        {url ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Uploaded</span> : <span className="text-xs text-slate-400">Required</span>}
      </div>
      <p className="mt-0.5 text-xs text-slate-500">{slot.hint}</p>
      <div className="mt-3 flex items-center gap-3">
        <a href={url ? assetUrl(url) : undefined} target="_blank" rel="noreferrer" className={`flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50 ${url ? '' : 'pointer-events-none'}`}>
          {url ? (isPdf(url) ? <FileText className="h-7 w-7 text-sky-600" /> : <img src={assetUrl(url)} alt={label} className="h-full w-full object-cover" />) : <Upload className="h-6 w-6 text-slate-400" />}
        </a>
        <div>
          <input ref={ref} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
          {!disabled && <Btn variant="outline" size="sm" onClick={() => ref.current?.click()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {url ? 'Replace' : `Upload ${label}`}</Btn>}
          {url && <p className="mt-1.5 text-xs text-slate-500">Tap the picture to open it.</p>}
        </div>
      </div>
    </div>
  )
}

// Where the partner stands: details and documents sent, admin review, then the panel opens
export function ReviewSteps({ status, cta = false }) {
  const submitted = status !== 'Not Submitted'
  const steps = [
    { label: 'Create your account', done: true },
    { label: 'Add details, PAN & Aadhaar', done: submitted && status !== 'Rejected', hint: status === 'Rejected' ? 'Needs changes' : '' },
    { label: 'Admin reviews them', done: status === 'Verified', active: status === 'Submitted' },
    { label: 'Partner panel opens', done: status === 'Verified' },
  ]
  const tone = status === 'Rejected' ? 'border-red-200 bg-red-50' : status === 'Submitted' ? 'border-amber-200 bg-amber-50' : 'border-sky-200 bg-sky-50'
  return (
    <div className={`rounded-xl border p-5 ${tone}`}>
      <h2 className="text-lg font-bold text-slate-900">
        {status === 'Submitted' ? 'Your profile is under review' : status === 'Rejected' ? 'Your details need changes' : 'Complete your profile to get started'}
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        {status === 'Submitted' ? 'We are checking your details and documents. You will get a notification as soon as you are approved, and then your dashboard will open.'
          : status === 'Rejected' ? 'Please correct them and send them again.'
          : 'Add your details, then upload your PAN card and Aadhaar card. Your dashboard and villa listing open after an admin approves them.'}
      </p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2 text-sm">
            {s.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : s.active ? <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" /> : s.hint ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
            <span className={s.done ? 'font-medium text-slate-900' : 'text-slate-600'}>{s.label}{s.hint ? ` (${s.hint})` : ''}</span>
          </li>
        ))}
      </ol>
      {cta && status !== 'Submitted' && status !== 'Verified' && (
        <Link to="/hotel-partner/kyc" className="mt-4 inline-flex rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700">{status === 'Rejected' ? 'Fix and send again' : 'Add your details'}</Link>
      )}
    </div>
  )
}

// Step 1 of 2 / Step 2 of 2
function Stepper({ step }) {
  const items = [{ key: 'details', label: 'Your details' }, { key: 'documents', label: 'Documents' }]
  return (
    <ol className="flex items-center gap-3 text-sm">
      {items.map((it, i) => {
        const done = step === 'documents' && i === 0
        const on = it.key === step
        return (
          <li key={it.key} className="flex items-center gap-2">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${done ? 'bg-emerald-600 text-white' : on ? 'bg-sky-600 text-white' : 'bg-slate-200 text-slate-500'}`}>{done ? '✓' : i + 1}</span>
            <span className={on || done ? 'font-semibold text-slate-900' : 'text-slate-500'}>{it.label}</span>
            {i === 0 && <span className="mx-1 h-px w-8 bg-slate-300" />}
          </li>
        )
      })}
    </ol>
  )
}

const EMPTY = { panNumber: '', panName: '', gstin: '', bank: { holderName: '', accountNumber: '', ifsc: '', bankName: '', upi: '' } }

export default function KycPage() {
  const { data: p, error, loading, reload } = useAsync(() => ownerAPI.profile(), [])
  const [kyc, setKyc] = useState(EMPTY)
  const [docs, setDocs] = useState({}) // { 'PAN card': url, Aadhaar: url }
  const [step, setStep] = useState('details')
  const [busy, setBusy] = useState(false)

  // start from what is already saved (after a rejection, the partner fixes it instead of retyping)
  useEffect(() => {
    if (!p) return
    setKyc((k) => ({ ...k, panNumber: p.kyc.panNumber, panName: p.kyc.panName, gstin: p.kyc.gstin, bank: { ...k.bank, holderName: p.bank.holderName, ifsc: p.bank.ifsc, bankName: p.bank.bankName, upi: p.bank.upi } }))
    setDocs(Object.fromEntries((p.kyc.documents || []).map((d) => [d.type, d.url])))
  }, [p])

  if (loading && !p) return <Spinner />
  if (error) return <ErrorBox message={error} onRetry={reload} />

  const status = p.kyc.status
  const editable = status === 'Not Submitted' || status === 'Rejected'
  const k = (field) => (e) => setKyc((x) => ({ ...x, [field]: e.target.value }))
  const b = (field) => (e) => setKyc((x) => ({ ...x, bank: { ...x.bank, [field]: e.target.value } }))

  const toDocuments = (e) => {
    e.preventDefault()
    if (!PAN.test(kyc.panNumber)) return toast.error('Enter a valid PAN number (for example ABCDE1234F)')
    if (kyc.gstin.trim() && !GSTIN.test(kyc.gstin.trim())) return toast.error('Enter a valid 15 character GSTIN or leave it empty')
    if (!IFSC.test(kyc.bank.ifsc)) return toast.error('Enter a valid IFSC code (for example HDFC0001234)')
    if (!/^\d{9,18}$/.test(kyc.bank.accountNumber)) return toast.error('Enter a valid bank account number (9 to 18 digits)')
    setStep('documents')
    window.scrollTo({ top: 0 })
  }
  const submit = async () => {
    setBusy(true)
    try {
      await ownerAPI.submitKyc({ ...kyc, documents: SLOTS.map((s) => ({ type: s.type, url: docs[s.type] })) })
      toast.success('Submitted. Your profile is now under review.')
      setStep('details')
      reload()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setBusy(false) }
  }

  return (
    <>
      <PageTitle title="Verify your account" subtitle={`Host ID ${p.refId}`} actions={<><Link to="/hotel-partner/profile" className="text-sm font-semibold text-sky-700">Back</Link><Pill>{status === 'Submitted' ? 'Under review' : status}</Pill></>} />
      <div className="space-y-5">
        {status !== 'Verified' && <ReviewSteps status={status} />}

        {!editable && (
          <Card title={status === 'Verified' ? 'Verified' : 'Under review'}>
            {status === 'Submitted' && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Submitted on {dateOnly(p.kyc.submittedAt)}. Our team is reviewing it. You cannot change anything until we reply, and we will notify you.</p>}
            {status === 'Verified' && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Approved on {dateOnly(p.kyc.verifiedAt)}. You can now add villas. Payouts go to the account ending {p.bank.last4}.</p>}
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">PAN number</dt><dd className="font-medium">{p.kyc.panNumber}</dd></div>
              <div><dt className="text-xs text-slate-500">Name on PAN</dt><dd className="font-medium">{p.kyc.panName}</dd></div>
              {p.kyc.gstin && <div><dt className="text-xs text-slate-500">GSTIN</dt><dd className="font-medium">{p.kyc.gstin}</dd></div>}
              <div><dt className="text-xs text-slate-500">Bank account</dt><dd className="font-medium">{p.bank.holderName} · •••• {p.bank.last4}</dd></div>
            </dl>
            <ul className="mt-4 flex flex-wrap gap-2">
              {(p.kyc.documents || []).map((d) => <li key={d.url}><a href={assetUrl(d.url)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-sky-700"><FileText className="h-4 w-4" /> {d.type}</a></li>)}
            </ul>
          </Card>
        )}

        {editable && (
          <Card title={step === 'details' ? 'Step 1 of 2: your details' : 'Step 2 of 2: your documents'}>
            <div className="mb-5"><Stepper step={step} /></div>
            {status === 'Rejected' && <div className="mb-4"><ErrorBox message={`We could not approve your details: ${p.kyc.rejectReason}. Please correct them and send them again.`} /></div>}

            {step === 'details' && (
              <form onSubmit={toDocuments} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="PAN number"><Input value={kyc.panNumber} onChange={(e) => setKyc({ ...kyc, panNumber: e.target.value.toUpperCase() })} maxLength={10} required placeholder="ABCDE1234F" /></Field>
                  <Field label="Name on PAN"><Input value={kyc.panName} onChange={k('panName')} required /></Field>
                  <Field label="GSTIN (if registered)"><Input value={kyc.gstin} onChange={(e) => setKyc({ ...kyc, gstin: e.target.value.toUpperCase() })} maxLength={15} /></Field>
                  <span />
                  <Field label="Account holder name"><Input value={kyc.bank.holderName} onChange={b('holderName')} required /></Field>
                  <Field label="Bank account number" hint={p.bank.last4 ? `Saved account ends ${p.bank.last4}. Enter it again to continue.` : undefined}><Input value={kyc.bank.accountNumber} onChange={(e) => setKyc({ ...kyc, bank: { ...kyc.bank, accountNumber: e.target.value.replace(/\D/g, '') } })} inputMode="numeric" maxLength={18} required autoComplete="off" /></Field>
                  <Field label="IFSC code"><Input value={kyc.bank.ifsc} onChange={(e) => setKyc({ ...kyc, bank: { ...kyc.bank, ifsc: e.target.value.toUpperCase() } })} maxLength={11} required placeholder="HDFC0001234" /></Field>
                  <Field label="Bank name"><Input value={kyc.bank.bankName} onChange={b('bankName')} /></Field>
                  <Field label="UPI ID (optional)"><Input value={kyc.bank.upi} onChange={b('upi')} /></Field>
                </div>
                <Btn type="submit">Continue to documents</Btn>
              </form>
            )}

            {step === 'documents' && (
              <div className="space-y-4">
                <p className="text-sm text-slate-600">Upload your PAN card and your Aadhaar card. Only our verification team can see them.</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  {SLOTS.map((s) => <DocSlot key={s.type} slot={s} url={docs[s.type]} onChange={(url) => setDocs((d) => ({ ...d, [s.type]: url }))} />)}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Btn variant="outline" onClick={() => setStep('details')}>Back</Btn>
                  <Btn onClick={submit} loading={busy} disabled={SLOTS.some((s) => !docs[s.type])}>Submit for verification</Btn>
                </div>
                {SLOTS.some((s) => !docs[s.type]) && <p className="text-xs text-slate-500">Upload both documents to submit.</p>}
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  )
}
