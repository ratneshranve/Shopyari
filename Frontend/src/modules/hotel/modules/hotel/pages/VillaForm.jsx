import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@hotelapp/services/api/axios.js'
import { confirmDialog } from '@hotelapp/shared/utils/confirm.js'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { uploadImageWithRetry, uploadPdf, shrinkImage, IMAGE_TYPES, MAX_IMAGE_MB } from '@hotelapp/services/api/uploads.js'
import { useAsync } from '../components/useAsync.js'
import { Btn, Card, ErrorBox, Field, Input, PageTitle, Pill, Select, Spinner, Tabs, Textarea, TimeInput } from '../components/ui.jsx'
import { ownerAPI } from '../services/ownerAPI.js'
import { MapPinPicker } from '@hotelapp/shared/components/MapPin.jsx'
import { AboutVideo, HighlightsEditor, HostVideo, PapersEditor, SpacesEditor, VerificationStatus } from '../components/VillaExtras.jsx'
import { toPaise, toRupees } from '@hotelapp/shared/utils/booking.js'
import { villaProblem } from '../utils/villaProblems.js'

// The form is long, so it is shown one section at a time
const SECTIONS = [
  { key: 'basics', label: 'Basics' },
  { key: 'location', label: 'Location' },
  { key: 'photos', label: 'Photos' },
  { key: 'rooms', label: 'Rooms' },
  { key: 'details', label: 'Details' },
  { key: 'booking', label: 'Booking' },
  { key: 'addons', label: 'Add-ons' },
  { key: 'rules', label: 'Rules' },
  { key: 'papers', label: 'Papers' },
]

// A stay can start at any time of the day (even 12 AM) and ends on the last morning, by 12 PM at the latest
const NIGHT_IN_FROM = '00:00'
const NIGHT_OUT_FROM = '00:00'
const NIGHT_OUT_TO = '12:00'

// No stay can be longer than the days the calendar is open: every maximum is brought down to fit
const fitStays = (modes, days) => {
  const limit = Number(days)
  if (!limit) return modes
  const out = { ...modes }
  for (const k of ['night', 'weekly', 'monthly']) if (out[k] && out[k].maxNights > limit) out[k] = { ...out[k], maxNights: limit }
  return out
}

const EMPTY = {
  name: '', description: '', propertyType: 'Private Villa', address: '', locality: '', city: '', state: '', country: 'India', pincode: '', mapUrl: '', geo: null,
  coverImage: '', gallery: [], highlights: [], spaces: [], videoUrl: '', hostVideo: '', verification: { status: 'None', canSubmit: false, missing: [] }, propertyPapers: [], electricityBills: [], bedrooms: 1, beds: 1, bathrooms: 1, maxGuests: 4, groupTypes: [], amenities: [], houseRules: [], checkInInstructions: '', parkingInfo: '', approxGeo: null,
  checkInTime: '12:00', checkOutTime: '11:00', allowSameDay: true, timezone: 'Asia/Kolkata', confirmationMode: 'instant', maxAdvanceDays: 365,
  pricing: { basePricePaise: 0, weekendPricePaise: 0, cleaningFeePaise: 0, securityDepositPaise: 0 }, securityDepositNote: '', extras: [], mealNote: '',
  bookingModes: {
    night: { enabled: true, minNights: 1, maxNights: 30 },
    weekly: { enabled: false, minNights: 7, maxNights: 365, pricePerNightPaise: 0 },
    monthly: { enabled: false, minNights: 28, maxNights: 365, pricePerNightPaise: 0 },
  },
}
const PHOTO_CATEGORIES = ['Exterior', 'Living', 'Bedroom', 'Bathroom', 'Kitchen', 'Pool', 'Garden', 'Other']

// Rupee input that stores whole paise in the form
function Money({ value, onChange, ...rest }) {
  return <Input type="number" min="0" step="1" inputMode="numeric" value={toRupees(value)} onChange={(e) => onChange(toPaise(e.target.value))} {...rest} />
}

// Paid add-ons (bonfire, kitchen use, cook...). The admin makes the list; the host picks the ones this villa offers and sets the price.
const PER_LABEL = { booking: 'per booking (once)', night: 'per day (for every day of the stay)' }
function ExtrasEditor({ value, catalog, note, onNote, onChange, disabled }) {
  const [view, setView] = useState('addon')
  const [openKey, setOpenKey] = useState('') // the one whose details are open; the others show only their name
  const set = (key, patch) => onChange(value.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const create = (item) => { setOpenKey(item.key); onChange([...value, item]) }
  const add = (a) => create({ key: a.key, type: 'addon', name: a.name, description: '', pricePaise: 0, per: a.per || 'booking', optional: true })
  const createMeal = () => create({ key: `MP-${Date.now().toString(36)}`, type: 'meal', name: '', description: '', diet: 'Veg', pricePaise: 0, childPricePaise: 0, menu: [], per: 'night', optional: true })
  const food = view === 'meal'
  const shown = value.filter((x) => (x.type === 'meal') === food)
  const left = catalog.filter((a) => !value.some((x) => x.key === a.key))
  const nameOf = (x) => x.name || 'New meal package'
  const remove = async (x) => {
    if (await confirmDialog(`Delete "${nameOf(x)}"? It is removed once you save the villa.`, { title: 'Delete?', confirmText: 'Delete' })) onChange(value.filter((v) => v.key !== x.key))
  }
  const canAdd = !disabled && value.length < 10
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1" role="tablist">
        {[['addon', 'Add-ons'], ['meal', 'Food']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`rounded-md py-2 text-sm font-semibold cursor-pointer ${view === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>{l}</button>
        ))}
      </div>
      {canAdd && food && <Btn variant="outline" onClick={createMeal}>+ Create meal package</Btn>}
      {canAdd && !food && left.length > 0 && <div className="flex flex-wrap gap-2">{left.map((a) => <Btn key={a.key} variant="outline" onClick={() => add(a)}>+ {a.name}</Btn>)}</div>}
      {food && (
        <Field label="Meal policy (shown to guests)">
          <Textarea rows={3} value={note} onChange={(e) => onNote(e.target.value)} maxLength={500} placeholder="e.g. Prices are per person, per day. Child: 5 to 12 years. Order one day before." disabled={disabled} />
        </Field>
      )}
      {shown.length === 0 && <p className="text-sm text-slate-500">{food ? 'No meal packages yet.' : 'No add-ons yet.'}</p>}
      {shown.map((x) => {
        const open = openKey === x.key
        const toggle = () => setOpenKey(open ? '' : x.key)
        return (
          <div key={x.key} className="rounded-lg border border-slate-200 p-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <button type="button" aria-expanded={open} onClick={toggle} className="min-w-0 flex-1 text-left font-semibold text-slate-900 cursor-pointer">{nameOf(x)}</button>
              <button type="button" onClick={toggle} className="text-sm font-semibold text-sky-700 cursor-pointer">{open ? 'Close' : disabled ? 'View' : 'Edit'}</button>
              {!disabled && <button type="button" onClick={() => remove(x)} className="text-sm font-semibold text-red-600 cursor-pointer">Delete</button>}
            </div>
            {open && (food ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Package name"><Input value={x.name} onChange={(e) => set(x.key, { name: e.target.value })} maxLength={80} placeholder="e.g. Breakfast + Dinner" disabled={disabled} /></Field>
                  <Field label="Veg / Non-veg"><Select value={x.diet || 'Veg'} onChange={(e) => set(x.key, { diet: e.target.value })} disabled={disabled}><option>Veg</option><option>Non-veg</option><option value="Both">Veg + Non-veg (both)</option></Select></Field>
                </div>
                <Field label="What is included (shown to guests)"><Input value={x.description} onChange={(e) => set(x.key, { description: e.target.value })} maxLength={200} placeholder="e.g. 2 starters, dinner and breakfast" disabled={disabled} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Adult price (₹)"><Money value={x.pricePaise} onChange={(v) => set(x.key, { pricePaise: v })} disabled={disabled} /></Field>
                  <Field label="Child price (₹)" hint="Both ₹0 = free."><Money value={x.childPricePaise || 0} onChange={(v) => set(x.key, { childPricePaise: v })} disabled={disabled} /></Field>
                </div>
                <MenuEditor value={x.menu || []} onChange={(menu) => set(x.key, { menu })} disabled={disabled} />
              </>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Price (₹)"><Money value={x.pricePaise} onChange={(v) => set(x.key, { pricePaise: v })} disabled={disabled} /></Field>
                  <Field label="Charged"><Select value={x.per} onChange={(e) => set(x.key, { per: e.target.value })} disabled={disabled}>{Object.entries(PER_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                </div>
                <Field label="Details (shown to guests)"><Input value={x.description} onChange={(e) => set(x.key, { description: e.target.value })} maxLength={200} placeholder="e.g. Wood and setup included, 2 hours" disabled={disabled} /></Field>
              </>
            ))}
          </div>
        )
      })}
      {!disabled && !food && catalog.length === 0 && <p className="text-xs text-slate-500">No add-ons are available yet. They are added by the Zomzo Hotel team.</p>}
    </div>
  )
}

// The menu of a meal package: one PDF, or up to 5 photos
function MenuEditor({ value, onChange, disabled }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const isPdf = (u) => /\.pdf($|\?)/i.test(u)
  const add = async (files) => {
    const pdf = files.find((f) => f.type === 'application/pdf')
    if (pdf ? files.length > 1 || value.length : value.some(isPdf) || value.length + files.length > 5) return toast.error('A menu can be one PDF or up to 5 photos')
    setBusy(true)
    try {
      const urls = []
      for (const file of files) urls.push((file === pdf ? await uploadPdf(file) : await uploadImageWithRetry(await shrinkImage(file), 'misc')).url)
      onChange([...value, ...urls])
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setBusy(false) }
  }
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-700">Menu (one PDF, or up to 5 photos)</p>
      <div className="flex flex-wrap gap-2">
        {value.map((u, i) => (
          <span key={u} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
            <a href={assetUrl(u)} target="_blank" rel="noreferrer" className="font-semibold text-sky-700 underline">{isPdf(u) ? 'Menu PDF' : `Menu photo ${i + 1}`}</a>
            {!disabled && <button type="button" onClick={() => onChange(value.filter((v) => v !== u))} aria-label="Remove menu file" className="font-semibold text-red-600 cursor-pointer">×</button>}
          </span>
        ))}
      </div>
      <input ref={ref} type="file" accept={[...IMAGE_TYPES, 'application/pdf'].join(',')} multiple className="sr-only" onChange={(e) => { add([...e.target.files]); e.target.value = '' }} />
      {!disabled && value.length < 5 && !value.some(isPdf) && <Btn variant="outline" onClick={() => ref.current?.click()} disabled={busy}>{busy ? 'Uploading…' : 'Upload menu'}</Btn>}
    </div>
  )
}

function PhotoUploader({ cover, gallery, onCover, onGallery }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(0)

  const [dragging, setDragging] = useState(false)

  // Several photos at once: two upload together, and they land in the gallery in the order they were chosen.
  const upload = async (files) => {
    const ok = files.filter((file) => {
      if (!IMAGE_TYPES.includes(file.type)) { toast.error(`${file.name}: only JPEG, PNG, WebP and GIF images are allowed`); return false }
      return true
    })
    if (!ok.length) return
    setBusy((n) => n + ok.length)
    const urls = new Array(ok.length).fill(null)
    let next = 0
    const worker = async () => {
      while (next < ok.length) {
        const i = next++
        try {
          const file = await shrinkImage(ok[i]) // smaller and fully read before sending, so a slow phone network does not drop it
          if (file.size > MAX_IMAGE_MB * 1024 * 1024) throw new Error(`larger than ${MAX_IMAGE_MB} MB`)
          urls[i] = (await uploadImageWithRetry(file, 'hotel')).url
        } catch (err) { toast.error(`${ok[i].name}: ${errorMessage(err)}`) }
        setBusy((n) => n - 1)
      }
    }
    await Promise.all(Array.from({ length: Math.min(2, ok.length) }, worker))
    const done = urls.filter(Boolean)
    if (!done.length) return
    onGallery((g) => [...g, ...done.map((url) => ({ url, category: 'Exterior' }))])
    if (!cover) onCover(done[0])
    if (done.length > 1) toast.success(`${done.length} photos added`)
  }

  return (
    <div className="space-y-3">
      <input ref={ref} type="file" accept={IMAGE_TYPES.join(',')} multiple className="sr-only" onChange={(e) => { upload([...e.target.files]); e.target.value = '' }} />
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); upload([...e.dataTransfer.files]) }}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-4 text-center ${dragging ? 'border-sky-500 bg-sky-50' : 'border-slate-200'}`}
      >
        <Btn variant="outline" onClick={() => ref.current?.click()} disabled={busy > 0}>{busy > 0 ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />} {busy > 0 ? `Uploading ${busy} photo${busy > 1 ? 's' : ''}…` : 'Add photos'}</Btn>
        {/* a computer: Ctrl / Shift and drag; a phone (touch): press and hold one photo, then tap the others */}
        <p className="text-xs text-slate-500 [@media(pointer:coarse)]:hidden">Select many photos at once (hold Ctrl or Shift), or drag them here.</p>
        <p className="hidden text-xs text-slate-500 [@media(pointer:coarse)]:block">Press and hold one photo, then tap the others to add many at once.</p>
      </div>
      <p className="text-xs text-slate-500">Add at least 5 photos. Choose one as the cover photo.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {gallery.map((g, i) => (
          <div key={g.url} className="overflow-hidden rounded-lg border border-slate-200">
            <div className="relative aspect-[4/3] bg-slate-100">
              <img src={assetUrl(g.url)} alt="" className="h-full w-full object-cover" loading="lazy" />
              <button type="button" aria-label="Remove photo" onClick={() => { onGallery((list) => list.filter((_, j) => j !== i)); if (cover === g.url) onCover('') }} className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-red-600 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
              {cover === g.url && <span className="absolute left-1.5 top-1.5 rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">COVER</span>}
            </div>
            <div className="space-y-1.5 p-1.5">
              <div className="flex items-center gap-1">
                <Select
                  value={PHOTO_CATEGORIES.includes(g.category) ? g.category : 'Other'}
                  onChange={(e) => onGallery((list) => list.map((x, j) => {
                    if (j !== i) return x
                    if (e.target.value === 'Other') return { ...x, category: PHOTO_CATEGORIES.includes(x.category) ? 'Other' : x.category }
                    return { ...x, category: e.target.value }
                  }))}
                  className="!py-1 text-xs"
                  aria-label="Photo category"
                >
                  {PHOTO_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </Select>
                {cover !== g.url && <button type="button" onClick={() => onCover(g.url)} className="shrink-0 text-xs font-semibold text-sky-700 cursor-pointer">Cover</button>}
              </div>
              {(!g.category || g.category === 'Other' || !PHOTO_CATEGORIES.includes(g.category)) && (
                <Input
                  value={PHOTO_CATEGORIES.includes(g.category) ? '' : g.category || ''}
                  onChange={(e) => onGallery((list) => list.map((x, j) => (j === i ? { ...x, category: e.target.value || 'Other' } : x)))}
                  placeholder="Enter photo category"
                  maxLength={30}
                  aria-label="Custom photo category"
                  className="!py-1 text-xs"
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

const OWNER_FOOTER = 'keyboard-hide fixed inset-x-0 bottom-[calc(3.75rem+max(env(safe-area-inset-bottom,0px),0.5rem))] z-30 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-64'

// The owner panel uses the defaults. The admin's "Add villa" page passes its own API (acting for that owner), villa id,
// page to go back to, wording and footer position, so both use this one form.
export default function VillaForm({
  api = ownerAPI, villaId, listPath = '/hotel/villas', submitLabel = 'Save & submit', submittedMessage = 'Saved and sent for approval',
  footerClassName = OWNER_FOOTER, stayAfter,
}) {
  const params = useParams()
  const id = villaId === undefined ? params.id : villaId
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [rule, setRule] = useState('')
  const [dirty, setDirty] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const location = useLocation()
  const [tab, setTab] = useState(location.state?.problem?.tab || 'basics')
  // the field the server complained about: its page is opened, then it is scrolled to and marked
  const [problem, setProblem] = useState(location.state?.problem || null)

  const loaded = useAsync(async () => (isNew ? null : api.villa(id)), [id])
  const amenities = useAsync(() => api.amenities(), [])
  const states = useAsync(() => api.locations(), [])
  const types = useAsync(() => api.propertyTypes(), [])
  const groups = useAsync(() => api.groupTypes(), [])
  const addOnList = useAsync(() => api.addOns(), [])
  // the admin's active groups, plus any the villa already has that the admin has since switched off
  const groupChoices = [...new Set([...(groups.data || []).map((g) => g.name), ...(form.groupTypes || [])])]
  // cities other villas already use in the chosen state, offered as suggestions while typing
  const cityHints = useAsync(() => (form.state ? api.cities(form.state) : Promise.resolve([])), [form.state])
  const villa = loaded.data

  useEffect(() => {
    if (!villa) return
    // Booking types a villa has not set up yet fall back to the defaults
    setForm({ ...EMPTY, ...villa, bookingModes: fitStays({ ...EMPTY.bookingModes, ...villa.bookingModes }, villa.maxAdvanceDays ?? EMPTY.maxAdvanceDays) })
  }, [villa])
  useEffect(() => {
    if (!dirty) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const ready = isNew || Boolean(villa)
  useEffect(() => {
    if (!problem || !ready) return undefined
    let mark
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-field="${problem.field}"]`)
      if (!el) return
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el.querySelector('input:not([type=file]):not([type=checkbox]), textarea, select')?.focus({ preventScroll: true })
      mark = el
      el.classList.add('rounded-lg', 'ring-2', 'ring-red-400', 'ring-offset-4')
    }, 100)
    const clear = () => mark?.classList.remove('rounded-lg', 'ring-2', 'ring-red-400', 'ring-offset-4')
    const off = setTimeout(clear, 5000)
    return () => { clearTimeout(t); clearTimeout(off); clear() }
  }, [problem, ready])

  const showProblem = (found) => {
    if (!found) return
    setTab(found.tab)
    setProblem({ ...found })
  }

  const edit = (patch) => { setForm((f) => ({ ...f, ...patch })); setDirty(true) }
  const editIn = (key, patch) => edit({ [key]: { ...form[key], ...patch } })
  const editMode = (mode, patch) => edit({ bookingModes: fitStays({ ...form.bookingModes, [mode]: { ...form.bookingModes[mode], ...patch } }, form.maxAdvanceDays) })
  const num = (k) => (e) => edit({ [k]: e.target.value === '' ? '' : Number(e.target.value) })
  const txt = (k) => (e) => edit({ [k]: e.target.value })
  // The calendar is open for this many days, so no stay can be longer than that: every maximum is brought down to fit
  const setAhead = (value) => {
    const days = value === '' ? '' : Number(value)
    edit({ maxAdvanceDays: days, bookingModes: fitStays(form.bookingModes, days) })
  }

  const fillAddress = (found) => {
    const state = (states.data || []).find((s) => s.state.toLowerCase() === found.state.toLowerCase())?.state
    // a place in a state the admin has not added: nothing is filled
    if (found.state && states.data && !state) {
      toast.error(`${found.state} is not in the Zomzo Hotel list of states yet, so the address was not filled. Please ask our team to add it.`)
      return
    }
    setForm((f) => ({
      ...f,
      address: found.address.slice(0, 250),
      locality: found.locality.slice(0, 80),
      city: found.city.slice(0, 60),
      state: state || f.state,
      pincode: /^\d{4,10}$/.test(found.pincode) ? found.pincode : '',
      country: found.country || f.country,
    }))
    setDirty(true)
  }

  // Asks the Zomzo Hotel team for the Verified badge (the video, the bill and the paper must already be saved)
  const sendForVerification = async () => {
    setVerifying(true)
    try {
      const saved = await api.submitVerification(id)
      setForm((f) => ({ ...f, verification: saved.verification }))
      toast.success('Sent for verification. We will check it shortly.')
    } catch (err) {
      toast.error(errorMessage(err))
    } finally { setVerifying(false) }
  }

  const save = async (andSubmit = false) => {
    setSaving(true)
    try {
      const body = { ...form }
      delete body.id; delete body.refId; delete body.listingStatus; delete body.rejectionReason; delete body.submittedAt; delete body.approvedAt; delete body.isPublic; delete body.createdAt; delete body.updatedAt; delete body.rating
      const saved = isNew ? await api.createVilla(body) : await api.saveVilla(id, body)
      setDirty(false)
      let submitted = false
      let found = null
      if (andSubmit) {
        try {
          await api.submitVilla(saved.id)
          submitted = true
          toast.success(submittedMessage)
        } catch (err) {
          const message = errorMessage(err)
          found = villaProblem(message)
          toast.error(found ? `Saved as a draft. ${message}` : message)
        }
      } else toast.success('Villa saved')
      const stayed = (isNew || andSubmit) && stayAfter?.(saved, { andSubmit, submitted })
      if (found) {
        // stay on the villa and show what is wrong; a new villa moves to its own address, so saving again updates it
        setForm({ ...EMPTY, ...saved })
        showProblem(found)
        if (isNew && !stayed) navigate(`${listPath}/${saved.id}`, { replace: true, state: { problem: found } })
      } else if ((isNew || andSubmit) && !stayed) navigate(listPath)
      else setForm({ ...EMPTY, ...saved })
    } catch (err) {
      const message = errorMessage(err)
      toast.error(message)
      showProblem(villaProblem(message))
    } finally {
      setSaving(false)
    }
  }

  if (loaded.loading && !isNew && !villa) return <Spinner />
  if (loaded.error) return <ErrorBox message={loaded.error} onRetry={loaded.reload} />

  const m = form.bookingModes
  const at = SECTIONS.findIndex((s) => s.key === tab)
  const goTo = (i) => { setTab(SECTIONS[i].key); window.scrollTo({ top: 0 }) }
  const sec = (k) => (tab === k ? 'space-y-5' : 'hidden')
  const locked = form.listingStatus === 'Suspended'
  const offer = (mode, text) => <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={m[mode].enabled} onChange={(e) => editMode(mode, { enabled: e.target.checked })} /> {text}</label>
  const toggleAmenity = (aid) => edit({ amenities: form.amenities.includes(aid) ? form.amenities.filter((a) => a !== aid) : [...form.amenities, aid] })
  const addRule = () => { if (rule.trim()) { edit({ houseRules: [...form.houseRules, rule.trim()] }); setRule('') } }

  return (
    <>
      <PageTitle title={isNew ? 'Add a villa' : form.name || 'Edit villa'} subtitle={isNew ? 'Start with the basics. You can save a draft and finish later.' : undefined}
        actions={!isNew && <Pill>{form.listingStatus || 'Draft'}</Pill>} />
      {locked && <div className="mb-4"><ErrorBox message="This villa is suspended. Please contact support to change it." /></div>}
      {form.listingStatus === 'Rejected' && form.rejectionReason && <div className="mb-4"><ErrorBox message={`Not approved: ${form.rejectionReason}. Fix this and submit again.`} /></div>}

      <Tabs tabs={SECTIONS} value={tab} onChange={setTab} />

      <fieldset disabled={locked} className="pt-5">
        <div className={sec('basics')}>
          <Card title="Basics">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-field="name" label="Villa name" className="sm:col-span-2"><Input value={form.name} onChange={txt('name')} maxLength={80} required /></Field>
              <Field data-field="propertyType" label="Property type" hint="The tag guests see on your villa, like Farmhouse or Resort.">
                <Select value={form.propertyType} onChange={txt('propertyType')} required>
                  {/* a villa keeps the tag it already has, even if the admin later hides it */}
                  {form.propertyType && !(types.data || []).some((t) => t.name === form.propertyType) && <option value={form.propertyType}>{form.propertyType}</option>}
                  {(types.data || []).map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
                </Select>
              </Field>
              <Field data-field="description" label="Description" className="sm:col-span-2" hint={`${form.description.length}/2000. Tell guests what makes it special (at least 30 characters).`}><Textarea rows={5} value={form.description} onChange={txt('description')} maxLength={2000} /></Field>
            </div>
          </Card>

        </div>

        <div className={sec('location')}>
          <Card title="Location">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-field="address" label="Full address" className="sm:col-span-2"><Input value={form.address} onChange={txt('address')} maxLength={250} /></Field>
              <Field data-field="locality" label="Locality / area"><Input value={form.locality} onChange={txt('locality')} maxLength={80} /></Field>
              <Field data-field="state" label="State" hint={states.data?.length === 0 ? 'No states are available yet. Please ask the Zomzo Hotel team to add yours.' : 'Only states added by Zomzo Hotel can be chosen.'}>
                <Select value={form.state} required onChange={(e) => edit({ state: e.target.value })}>
                  <option value="">Select state…</option>
                  {/* a villa saved before this list changed keeps its own state */}
                  {form.state && !(states.data || []).some((x) => x.state === form.state) && <option value={form.state}>{form.state}</option>}
                  {(states.data || []).map((s) => <option key={s.state} value={s.state}>{s.state}</option>)}
              </Select>
              </Field>
              <Field data-field="city" label="City" hint="The city or town of your villa, inside the state.">
                <Input value={form.city} list="villa-cities" required maxLength={60} placeholder="e.g. Jaipur" onChange={txt('city')} />
                <datalist id="villa-cities">{(cityHints.data || []).map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
                  <Field label="Country"><Input value={form.country} onChange={txt('country')} maxLength={60} /></Field>
                  <Field data-field="pincode" label="Pincode"><Input value={form.pincode} onChange={txt('pincode')} inputMode="numeric" maxLength={10} /></Field>
                  <div data-field="geo" className="sm:col-span-2">
                    <p className="mb-1 text-sm font-medium text-slate-700">Pin your villa on the map</p>
                    <p className="mb-2 text-xs text-slate-500">Search your place or use your location, and the address fields are filled for you. This exact spot is private. Only a guest with a confirmed, paid booking sees it. Everyone else sees an approximate area.</p>
                    <MapPinPicker value={form.geo} onChange={(geo) => setForm((f) => { setDirty(true); return { ...f, geo } })} onAddress={fillAddress} disabled={locked} />
                  </div>
                  <Field label="Check-in instructions" className="sm:col-span-2" hint="Private. Shown to a guest only after their booking is confirmed. For example how to find the gate, key or lockbox."><Textarea rows={3} value={form.checkInInstructions} onChange={txt('checkInInstructions')} maxLength={500} disabled={locked} /></Field>
                  <Field label="Parking information" className="sm:col-span-2" hint="Private. Shown after booking is confirmed."><Input value={form.parkingInfo} onChange={txt('parkingInfo')} maxLength={200} disabled={locked} /></Field>
                  <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800 sm:col-span-2">Before a booking, guests see only the area around your pin (about 1 km). The exact pin and your full address are shared after the booking is confirmed.</p>
                </div>
              </Card>

            </div>

            <div className={sec('photos')} data-field="photos">
              <Card title="Photos"><PhotoUploader cover={form.coverImage} gallery={form.gallery} onCover={(u) => edit({ coverImage: u })} onGallery={(fn) => setForm((f) => { setDirty(true); return { ...f, gallery: typeof fn === 'function' ? fn(f.gallery) : fn } })} /></Card>

            </div>

            <div className={sec('rooms')}>
              <Card title="Rooms and capacity">
                <div className="grid gap-4 sm:grid-cols-4">
                  <Field data-field="bedrooms" label="Bedrooms"><Input type="number" min="0" value={form.bedrooms} onChange={num('bedrooms')} /></Field>
                  <Field label="Beds"><Input type="number" min="0" value={form.beds} onChange={num('beds')} /></Field>
                  <Field data-field="bathrooms" label="Bathrooms"><Input type="number" min="0" value={form.bathrooms} onChange={num('bathrooms')} /></Field>
                  <Field data-field="maxGuests" label="Max guests"><Input type="number" min="1" value={form.maxGuests} onChange={num('maxGuests')} /></Field>
                </div>
                <div data-field="groupTypes" className="mt-5">
                  <p className="mb-1 text-sm font-medium text-slate-700">Who can book this villa?</p>
                  <p className="mb-2 text-xs text-slate-500">Choose at least one. Guests tell you at booking time whether they are a family, a friends group or a couple, and can only book if you welcome that group.</p>
                  <div className="flex flex-wrap gap-2">
                    {groupChoices.map((g) => {
                      const on = form.groupTypes.includes(g)
                      return (
                        <button key={g} type="button" disabled={locked} aria-pressed={on}
                          onClick={() => edit({ groupTypes: on ? form.groupTypes.filter((x) => x !== g) : [...form.groupTypes, g] })}
                          className={`rounded-full border px-3 py-1.5 text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${on ? 'border-sky-600 bg-sky-50 font-semibold text-sky-700' : 'border-slate-300 text-slate-600'}`}>{g}</button>
                      )
                    })}
                    {groups.data?.length === 0 && !groupChoices.length && <p className="text-sm text-slate-500">No group types have been set up yet.</p>}
                  </div>
                </div>
                <div className="mt-5">
                  <p className="mb-2 text-sm font-medium text-slate-700">Amenities and facilities</p>
                  <div className="flex flex-wrap gap-2">
                    {(amenities.data || []).map((a) => (
                      <button key={a.id} type="button" onClick={() => toggleAmenity(a.id)} aria-pressed={form.amenities.includes(a.id)}
                        className={`rounded-full border px-3 py-1.5 text-sm cursor-pointer ${form.amenities.includes(a.id) ? 'border-sky-600 bg-sky-50 font-semibold text-sky-700' : 'border-slate-300 text-slate-600'}`}>{a.name}</button>
                    ))}
                    {amenities.data?.length === 0 && <p className="text-sm text-slate-500">No amenities have been set up yet.</p>}
                  </div>
                </div>
              </Card>

            </div>

            <div className={sec('details')} data-field="details">
              <Card title="Highlights">
                <p className="mb-3 text-sm text-slate-500">Up to 3 short facts guests see under the villa name, like 4 BHK or Free WiFi.</p>
                <HighlightsEditor value={form.highlights} disabled={locked} onChange={(highlights) => edit({ highlights })} />
              </Card>
              <Card title="Inside the villa">
                <p className="mb-3 text-sm text-slate-500">The rooms and spaces, for information only. The whole villa is booked together, so there is no price per room.</p>
                <SpacesEditor value={form.spaces} disabled={locked} onChange={(spaces) => edit({ spaces })} />
              </Card>
              <Card title="About video">
                <p className="mb-3 text-sm text-slate-500">Optional. A short clip of the villa (MP4, WebM or MOV, up to 50 MB).</p>
                <AboutVideo value={form.videoUrl} onChange={(videoUrl) => edit({ videoUrl })} />
              </Card>
            </div>

            <div className={sec('booking')} data-field="booking">
              <Card title="How guests can book">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Confirmation" hint="Instant: confirmed as soon as the guest pays. Request: you accept first, then the guest pays.">
                    <Select value={form.confirmationMode} onChange={txt('confirmationMode')}><option value="instant">Instant booking</option><option value="request">Request to book (I approve each one)</option></Select>
                  </Field>
                  <Field label="Show availability up to (days ahead)">
                    <Input type="number" min="1" max="730" value={form.maxAdvanceDays} onChange={(e) => setAhead(e.target.value)} />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[[30, '1 month'], [90, '3 months'], [180, '6 months'], [365, '1 year']].map(([days, label]) => (
                        <button key={days} type="button" onClick={() => setAhead(days)} className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${Number(form.maxAdvanceDays) === days ? 'border-sky-600 bg-sky-50 text-sky-700' : 'border-slate-300 text-slate-600'}`}>{label}</button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">Guests see your calendar, and can book, only up to this many days ahead. Nights you block on the Calendar page show as taken. The longest stay of every booking type is also kept within these days.</p>
                  </Field>
                </div>
                <p className="mt-4 text-xs text-slate-500">All booking types share one calendar: a night, a weekly and a monthly stay can never overlap.</p>
              </Card>

              <Card title="Night" action={<label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={m.night.enabled} onChange={(e) => editMode('night', { enabled: e.target.checked })} /> Offer night stays</label>}>
                {m.night.enabled && <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Price per night (₹)"><Money value={form.pricing.basePricePaise} onChange={(v) => editIn('pricing', { basePricePaise: v })} /></Field>
                  <Field label="Sat & Sun night price (₹)" hint="Leave empty to use the normal price."><Money value={form.pricing.weekendPricePaise} onChange={(v) => editIn('pricing', { weekendPricePaise: v })} /></Field>
                  <Field label="Cleaning fee (₹)" hint="Charged once per booking."><Money value={form.pricing.cleaningFeePaise} onChange={(v) => editIn('pricing', { cleaningFeePaise: v })} /></Field>
                  <Field label="Minimum nights"><Input type="number" min="1" value={m.night.minNights} onChange={(e) => editMode('night', { minNights: Number(e.target.value) })} /></Field>
                  <Field label="Maximum nights" hint={`Cannot be more than your calendar days (${form.maxAdvanceDays}).`}><Input type="number" min="1" max={form.maxAdvanceDays || 730} value={m.night.maxNights} onChange={(e) => editMode('night', { maxNights: Number(e.target.value) })} /></Field>
                  <Field label="Check-in time" hint="The earliest a guest can arrive, any time from 12 AM. Guests pick their own arrival from this time to 11:45 PM."><TimeInput min={NIGHT_IN_FROM} max="23:55" value={form.checkInTime} onChange={txt('checkInTime')} /></Field>
                  <Field label="Check-out time" hint="The latest a guest can leave on the last morning, up to 12 PM. Guests can leave earlier."><TimeInput min={NIGHT_OUT_FROM} max={NIGHT_OUT_TO} value={form.checkOutTime} onChange={txt('checkOutTime')} /></Field>
                  <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" className="mt-1" checked={form.allowSameDay} onChange={(e) => edit({ allowSameDay: e.target.checked })} /><span><b>Allow same-day bookings</b><span className="block text-xs text-slate-500">If a guest books tonight after your check-in time has passed, their stay starts from the moment they book and still ends at your normal check-out time. No extra time is given. Same-day arrival must be before midnight.</span></span></label>
                </div>}
              </Card>

              <Card title="Weekly" action={offer('weekly', 'Offer weekly stays')}>
                {m.weekly.enabled && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Price per night (₹)" hint="Charged for every night of a weekly stay."><Money value={m.weekly.pricePerNightPaise} onChange={(v) => editMode('weekly', { pricePerNightPaise: v })} /></Field>
                    <Field label="Minimum nights" hint="Guests pick any dates from the calendar, at least this many nights."><Input type="number" min="1" value={m.weekly.minNights} onChange={(e) => editMode('weekly', { minNights: Number(e.target.value) })} /></Field>
                    <Field label="Maximum nights" hint={`Cannot be more than your calendar days (${form.maxAdvanceDays}).`}><Input type="number" min="1" max={form.maxAdvanceDays || 730} value={m.weekly.maxNights} onChange={(e) => editMode('weekly', { maxNights: Number(e.target.value) })} /></Field>
                  </div>
                )}
              </Card>

              <Card title="Monthly" action={offer('monthly', 'Offer monthly stays')}>
                {m.monthly.enabled && (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label="Price per night (₹)" hint="Charged for every night of a monthly stay."><Money value={m.monthly.pricePerNightPaise} onChange={(v) => editMode('monthly', { pricePerNightPaise: v })} /></Field>
                    <Field label="Minimum nights" hint="Guests pick any dates from the calendar, at least this many nights."><Input type="number" min="1" value={m.monthly.minNights} onChange={(e) => editMode('monthly', { minNights: Number(e.target.value) })} /></Field>
                    <Field label="Maximum nights" hint={`Cannot be more than your calendar days (${form.maxAdvanceDays}).`}><Input type="number" min="1" max={form.maxAdvanceDays || 730} value={m.monthly.maxNights} onChange={(e) => editMode('monthly', { maxNights: Number(e.target.value) })} /></Field>
                  </div>
                )}
              </Card>

              <Card title="Security deposit">
                <p className="mb-3 text-sm text-slate-500">Optional. A refundable amount the guest hands to you at check-in, to cover any loss or breakage. It is not paid on Zomzo Hotel: guests see it when they book, you collect it at check-in, and you return it at check-out (less anything damaged).</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Deposit amount (₹)" hint="Leave empty for no deposit."><Money value={form.pricing.securityDepositPaise} onChange={(v) => editIn('pricing', { securityDepositPaise: v })} disabled={locked} /></Field>
                  <Field label="What it covers" hint="Shown to guests, for example: damage to furniture, appliances or linen."><Input value={form.securityDepositNote} onChange={txt('securityDepositNote')} maxLength={200} disabled={locked} /></Field>
                </div>
              </Card>
            </div>

            <div className={sec('addons')} data-field="addons">
              <Card title="Add-ons (bonfire, kitchen, cook…)">
                <ExtrasEditor value={form.extras || []} note={form.mealNote || ''} onNote={(mealNote) => edit({ mealNote })} catalog={addOnList.data || []} disabled={locked} onChange={(next) => edit({ extras: next })} />
              </Card>
            </div>

            <div className={sec('rules')} data-field="rules">
              <Card title="House rules and cancellation">
                <ul className="mb-3 space-y-1.5">
                  {form.houseRules.map((r, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">{r}<button type="button" aria-label="Remove rule" onClick={() => edit({ houseRules: form.houseRules.filter((_, j) => j !== i) })} className="text-red-600 cursor-pointer"><X className="w-4 h-4" /></button></li>
                  ))}
                </ul>
                <div className="flex gap-2">
                  <Input value={rule} onChange={(e) => setRule(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRule() } }} placeholder="e.g. No loud music after 10 pm" maxLength={150} />
                  <Btn variant="outline" onClick={addRule}>Add</Btn>
                </div>
                <p className="mt-4 rounded-lg bg-sky-50 p-3 text-sm text-sky-800">Refunds follow Zomzo Hotel' platform cancellation policy, which guests see before they pay. If you cancel a confirmed booking, the guest is refunded in full.</p>
              </Card>
            </div>
            <div className={sec('papers')}>
              <Card title="Verified badge">
                <VerificationStatus verification={form.verification} form={form} dirty={dirty} isNew={isNew} busy={verifying} onSubmit={sendForVerification} />
              </Card>
              <Card title="Host self-declaration video">
                <HostVideo value={form.hostVideo} disabled={locked} onChange={(url) => edit({ hostVideo: url })} />
                <p className="mt-3 text-xs text-slate-500">Private. Only the Zomzo Hotel team sees this video, to check that you own or run this villa.</p>
              </Card>
              <div data-field="propertyPapers"><Card title="Property papers">
                <p className="mb-3 text-sm text-slate-500">Upload a paper that shows you own the property or may list it, like the sale deed, a property tax receipt or a lease. You can add up to 5 files (PDF or photo). Only the Zomzo Hotel team sees them, to approve your villa.</p>
                <PapersEditor value={form.propertyPapers} disabled={locked} onChange={(next) => { setForm((f) => ({ ...f, propertyPapers: typeof next === 'function' ? next(f.propertyPapers) : next })); setDirty(true) }} />
              </Card></div>
              <div data-field="electricityBills"><Card title="Electricity bill">
                <p className="mb-3 text-sm text-slate-500">Upload a recent electricity bill of this villa (PDF or photo, up to 3 files). It shows the villa's address and that the property is in use. Only the Zomzo Hotel team sees it, to approve your villa.</p>
                <PapersEditor max={3} defaultName="Electricity bill" noun="bill" namePlaceholder="e.g. October 2026 bill" emptyText="No bill uploaded yet. You need one before you can send the villa for approval."
                  value={form.electricityBills} disabled={locked} onChange={(next) => { setForm((f) => ({ ...f, electricityBills: typeof next === 'function' ? next(f.electricityBills) : next })); setDirty(true) }} />
              </Card></div>
            </div>
          </fieldset>

          {/* outside the fieldset, so a locked villa can still be paged through */}
          <div className="flex items-center justify-between gap-3 pb-24 pt-5">
            {at > 0 ? <Btn variant="outline" onClick={() => goTo(at - 1)}>Back</Btn> : <span />}
            <span className="text-xs text-slate-500">Step {at + 1} of {SECTIONS.length}</span>
            {at < SECTIONS.length - 1 ? <Btn onClick={() => goTo(at + 1)}>Next</Btn> : <span />}
          </div>

          <div className={footerClassName}>
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <span className="text-xs text-slate-500">{dirty ? 'You have unsaved changes' : 'All changes saved'}</span>
              <div className="flex gap-2">
                <Btn variant="outline" onClick={() => navigate(listPath)}>Exit</Btn>
                <Btn variant="outline" loading={saving} onClick={() => save(false)} disabled={locked}>Save {isNew ? 'draft' : 'changes'}</Btn>
                {at === SECTIONS.length - 1 && (isNew || ['Draft', 'Rejected'].includes(form.listingStatus)) && <Btn loading={saving} onClick={() => save(true)} disabled={locked}>{submitLabel}</Btn>}
              </div>
            </div>
          </div>
        </>
        )
}
