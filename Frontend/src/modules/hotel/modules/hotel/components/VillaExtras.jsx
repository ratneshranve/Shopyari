import { useRef, useState } from 'react'
import { CheckCircle2, Circle, FileText, Loader2, Plus, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { uploadImage, uploadPdf, uploadVideo, IMAGE_TYPES, MAX_VIDEO_MB, VIDEO_TYPES } from '@hotelapp/services/api/uploads.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import ImageUpload from '@hotelapp/shared/components/ImageUpload.jsx'
import { VideoUpload } from '@hotelapp/modules/admin/components/ui/EditorKit.jsx'
import { Btn, Field, Input, Select } from './ui.jsx'

// Extra villa details a partner can fill in: highlights, the rooms inside, an about video, and the property papers.

export const HIGHLIGHT_ICONS = [
  { value: 'bed', label: 'Bed' }, { value: 'bath', label: 'Bathroom' }, { value: 'guests', label: 'Guests' },
  { value: 'wifi', label: 'WiFi' }, { value: 'parking', label: 'Parking' }, { value: 'pool', label: 'Pool' },
  { value: 'ac', label: 'AC' }, { value: 'kitchen', label: 'Kitchen' },
]

const Row = ({ onRemove, disabled, children }) => (
  <div className="relative rounded-lg border border-slate-200 p-3 pr-10">
    {children}
    {!disabled && <button type="button" aria-label="Remove" onClick={onRemove} className="absolute right-2.5 top-2.5 text-red-600 cursor-pointer"><Trash2 className="h-4 w-4" /></button>}
  </div>
)

// Up to 3 short facts shown in a card under the villa name
export function HighlightsEditor({ value, onChange, disabled }) {
  const set = (i, patch) => onChange(value.map((h, j) => (j === i ? { ...h, ...patch } : h)))
  return (
    <div className="space-y-3">
      {value.map((h, i) => (
        <Row key={i} disabled={disabled} onRemove={() => onChange(value.filter((_, j) => j !== i))}>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Icon"><Select value={h.icon || 'bed'} onChange={(e) => set(i, { icon: e.target.value })}>{HIGHLIGHT_ICONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select></Field>
            <Field label="Title"><Input value={h.title} maxLength={30} placeholder="Free WiFi" onChange={(e) => set(i, { title: e.target.value })} /></Field>
            <Field label="Small text"><Input value={h.subtitle} maxLength={30} placeholder="Available" onChange={(e) => set(i, { subtitle: e.target.value })} /></Field>
          </div>
        </Row>
      ))}
      {value.length === 0 && <p className="text-sm text-slate-500">None added. Guests will see your bedrooms, guests and bathrooms instead.</p>}
      {!disabled && value.length < 3 && <Btn variant="outline" size="sm" onClick={() => onChange([...value, { icon: 'bed', title: '', subtitle: '' }])}><Plus className="h-4 w-4" /> Add highlight</Btn>}
    </div>
  )
}

// The rooms and spaces inside the villa, for information only
export function SpacesEditor({ value, onChange, disabled }) {
  const set = (i, patch) => onChange(value.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  return (
    <div className="space-y-3">
      {value.map((s, i) => (
        <Row key={i} disabled={disabled} onRemove={() => onChange(value.filter((_, j) => j !== i))}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><Input value={s.name} maxLength={40} placeholder="Master Bedroom" onChange={(e) => set(i, { name: e.target.value })} /></Field>
            <Field label="Details"><Input value={s.details} maxLength={120} placeholder="1 King bed · 350 sq.ft · AC" onChange={(e) => set(i, { details: e.target.value })} /></Field>
            <div className="sm:col-span-2"><p className="mb-1 text-sm font-medium text-slate-700">Photo</p><ImageUpload id={`space-${i}`} value={s.image} preset="room" buttonLabel="Upload image" onChange={(image) => set(i, { image })} /></div>
          </div>
        </Row>
      ))}
      {value.length === 0 && <p className="text-sm text-slate-500">Optional. Add the bedrooms, living room or other spaces, so guests can see what is inside.</p>}
      {!disabled && value.length < 20 && <Btn variant="outline" size="sm" onClick={() => onChange([...value, { name: '', details: '', image: '' }])}><Plus className="h-4 w-4" /> Add room or space</Btn>}
    </div>
  )
}

export const AboutVideo = ({ value, onChange }) => <VideoUpload value={value} onChange={onChange} />

const isPdf = (url) => /\.pdf($|\?)/i.test(url || '')

// One to five files that prove the partner owns the property or may list it. Only the Zomzo Hotel team sees them.
export function PapersEditor({ value, onChange, disabled, max = 5, defaultName = 'Property paper', noun = 'paper', namePlaceholder = 'e.g. Sale deed', emptyText = 'No paper uploaded yet. You need at least one before you can send the villa for approval.' }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)

  const pick = async (files) => {
    for (const file of files) {
      if (value.length >= max) { toast.error(`You can upload up to ${max} ${noun}s`); break }
      const pdf = file.type === 'application/pdf'
      if (!pdf && !IMAGE_TYPES.includes(file.type)) { toast.error(`${file.name}: upload a PDF or an image (JPEG, PNG, WebP)`); continue }
      setBusy(true)
      try {
        const { url } = pdf ? await uploadPdf(file) : await uploadImage(file, 'misc')
        onChange((list) => [...list, { name: defaultName, url }])
      } catch (err) {
        toast.error(`${file.name}: ${errorMessage(err)}`)
      } finally {
        setBusy(false)
      }
    }
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {value.map((p, i) => (
          <li key={p.url} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2.5">
            <a href={assetUrl(p.url)} target="_blank" rel="noreferrer" className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-50">
              {isPdf(p.url) ? <FileText className="h-6 w-6 text-sky-600" /> : <img src={assetUrl(p.url)} alt="" className="h-full w-full object-cover" />}
            </a>
            <div className="min-w-0 flex-1">
              <Input value={p.name} maxLength={60} disabled={disabled} aria-label={`${noun} name`} placeholder={namePlaceholder} onChange={(e) => onChange((list) => list.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <a href={assetUrl(p.url)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-sky-700">Open file</a>
            </div>
            {!disabled && <button type="button" aria-label={`Remove ${noun}`} onClick={() => onChange((list) => list.filter((_, j) => j !== i))} className="shrink-0 text-red-600 cursor-pointer"><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
        {value.length === 0 && <li className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">{emptyText}</li>}
      </ul>
      {!disabled && value.length < max && (
        <>
          <input ref={ref} type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { pick([...(e.target.files || [])]); e.target.value = '' }} />
          <Btn variant="outline" onClick={() => ref.current?.click()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload {defaultName.toLowerCase()}</Btn>
        </>
      )}
    </div>
  )
}

// The host's private self-declaration video: a short clip of the host saying who they are and that they own or run the villa.
// It is uploaded at once; only the Zomzo Hotel team sees it, to give the Verified badge.
export function HostVideo({ value, onChange, disabled }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!VIDEO_TYPES.includes(file.type)) return toast.error('Only MP4, WebM and MOV videos are allowed')
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) return toast.error(`The video must be ${MAX_VIDEO_MB} MB or smaller`)
    setBusy(true)
    try {
      const { url } = await uploadVideo(file)
      onChange(url)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-500">
        <li>Say your name and the name and address of the villa.</li>
        <li>Say that you own the villa or run it for the owner.</li>
        <li>Show the villa from the outside, if you can. Up to {MAX_VIDEO_MB} MB (MP4, WebM or MOV).</li>
      </ul>
      {value ? (
        <video src={assetUrl(value)} controls preload="metadata" className="max-h-72 w-full rounded-lg border border-slate-200 bg-black sm:w-auto" />
      ) : (
        <p className="rounded-lg border border-dashed border-amber-300 bg-amber-50 p-3 text-sm text-amber-800">No video yet. You need it to get the Verified badge.</p>
      )}
      <input ref={ref} type="file" accept={VIDEO_TYPES.join(',')} onChange={pick} className="sr-only" />
      {!disabled && (
        <div className="flex flex-wrap gap-2">
          <Btn variant="outline" onClick={() => ref.current?.click()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {value ? 'Replace video' : 'Upload video'}</Btn>
          {value && !busy && <Btn variant="ghost" onClick={() => onChange('')}><Trash2 className="h-4 w-4" /> Remove</Btn>}
        </div>
      )}
    </div>
  )
}

// What the host has, what is still missing, and where the request stands
export function VerificationStatus({ verification, form, dirty, busy, onSubmit, isNew }) {
  const v = verification || { status: 'None' }
  const items = [
    ['Self-declaration video', Boolean(form.hostVideo)],
    ['Electricity bill', (form.electricityBills || []).length > 0],
    ['Property paper', (form.propertyPapers || []).length > 0],
  ]
  const text = {
    None: 'Add all three below, then send them to the Zomzo Hotel team. Guests trust verified villas more and book faster.',
    Pending: 'Your proofs are with the Zomzo Hotel team. We will check them shortly. Please do not change them until then.',
    Verified: 'Your villa shows the Verified badge to guests. If you change the video, the bill or the paper, the badge goes away until we check the new one.',
    Rejected: `We could not verify your villa${v.rejectionReason ? `: ${v.rejectionReason}` : '.'} Fix it below and send it again.`,
  }[v.status]
  const tone = { None: 'border-slate-200 bg-white', Pending: 'border-amber-200 bg-amber-50', Verified: 'border-emerald-200 bg-emerald-50', Rejected: 'border-red-200 bg-red-50' }[v.status]
  return (
    <div className={`rounded-xl border p-4 ${tone}`}>
      <div className="flex items-start gap-3">
        <ShieldCheck className={`mt-0.5 h-8 w-8 shrink-0 ${v.status === 'Verified' ? 'text-emerald-600' : 'text-slate-400'}`} />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{v.status === 'Verified' ? 'Verified' : v.status === 'Pending' ? 'Waiting for review' : v.status === 'Rejected' ? 'Needs changes' : 'Get the Verified badge'}</p>
          <p className="mt-0.5 text-sm text-slate-600">{text}</p>
          <ul className="mt-3 space-y-1.5">
            {items.map(([label, ok]) => (
              <li key={label} className="flex items-center gap-2 text-sm">
                {ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Circle className="h-4 w-4 text-slate-300" />}
                <span className={ok ? 'text-slate-800' : 'text-slate-500'}>{label}</span>
              </li>
            ))}
          </ul>
          {['None', 'Rejected'].includes(v.status) && (
            <div className="mt-3">
              <Btn onClick={onSubmit} loading={busy} disabled={isNew || dirty || !v.canSubmit}>Send for verification</Btn>
              {isNew ? <p className="mt-1.5 text-xs text-slate-500">Save the villa first.</p> : dirty ? <p className="mt-1.5 text-xs text-slate-500">Save your changes first, then send.</p> : !v.canSubmit && <p className="mt-1.5 text-xs text-slate-500">Add all three to send.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
