import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Eye, X } from 'lucide-react'
import { toast } from 'sonner'
import { assetUrl } from '@hotelapp/services/api/config.js'
import { formatPaise } from '@hotelapp/shared/utils/booking.js'
import { downloadFile, pdfName } from '@hotelapp/shared/utils/shareFile.js'
import BackToClose from '@hotelapp/shared/components/BackToClose.jsx'
import { C } from '../home/homeUi.jsx'

// The food the villa offers, to read only: nothing here is booked or charged on Zomzo Hotel.
const price = (paise) => (paise ? formatPaise(paise) : 'Free')
const line = { borderColor: '#DCE5F3' }

// the veg (green) or non-veg (red) mark; a package with both shows the two
function Mark({ veg }) {
  const color = veg ? '#15803d' : '#b91c1c'
  return (
    <span role="img" aria-label={veg ? 'Veg' : 'Non-veg'} title={veg ? 'Veg' : 'Non-veg'} className="flex h-4 w-4 shrink-0 items-center justify-center border-2" style={{ borderColor: color }}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
    </span>
  )
}
const DietMarks = ({ diet }) => (
  <span className="mt-0.5 flex shrink-0 gap-1">
    {diet !== 'Non-veg' && <Mark veg />}
    {(diet === 'Non-veg' || diet === 'Both') && <Mark />}
  </span>
)

// One menu file: open it, or save it to the device. The file is fetched first, because a link to another server
// cannot be made to download by itself.
function MenuFile({ url, title, label }) {
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try {
      const res = await fetch(assetUrl(url))
      if (!res.ok) throw new Error('blocked')
      const ext = url.split('?')[0].match(/.(pdf|jpe?g|png|webp)$/i)?.[1]?.toLowerCase() || 'pdf'
      await downloadFile(await res.blob(), pdfName(title, 'menu').replace(/pdf$/, ext))
    } catch {
      toast.error('The menu could not be downloaded. Please try again.')
    } finally { setBusy(false) }
  }
  const button = 'flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60'
  return (
    <div className="flex gap-2">
      <a href={assetUrl(url)} target="_blank" rel="noreferrer" className={button} style={{ ...line, color: C.primaryDark }}><Eye className="h-3.5 w-3.5" /> View {label}</a>
      <button type="button" onClick={save} disabled={busy} className={button} style={{ ...line, color: C.primaryDark }}><Download className="h-3.5 w-3.5" /> {busy ? 'Downloading…' : `Download ${label}`}</button>
    </div>
  )
}

// A sheet from the bottom on a phone, a box in the middle on a desktop
function Details({ meals, note, first, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.getElementById(`meal-${first}`)?.scrollIntoView({ block: 'nearest' })
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before }
  }, [first, onClose])
  return createPortal(
    <div className="fixed inset-0 z-[3000] flex items-end justify-center bg-black/50 md:items-center md:p-6" onClick={onClose}>
      <BackToClose onClose={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Meal packages" onClick={(e) => e.stopPropagation()} className="flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl md:rounded-3xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 text-white" style={{ background: C.primaryDark }}>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-white/70">Dining</p>
            <h3 className="text-xl font-semibold">Meal packages</h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 cursor-pointer"><X className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 space-y-3 overflow-y-auto p-4" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 2rem)' }}>
          {note && <p className="whitespace-pre-line text-sm" style={{ color: C.muted }}>{note}</p>}
          {meals.map((x) => {
            const menu = x.menu || []
            return (
              <article key={x.key} id={`meal-${x.key}`} className="rounded-2xl border p-4" style={line}>
                <div className="flex items-start justify-between gap-3">
                  <h4 className="font-semibold">{x.name}</h4>
                  <DietMarks diet={x.diet} />
                </div>
                {x.description && <p className="mt-2 text-sm" style={{ color: C.muted }}>{x.description}</p>}
                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-dashed pt-3" style={line}>
                  <p><span className="block text-[11px] font-semibold uppercase" style={{ color: C.muted }}>Adult</span><b>{price(x.pricePaise)}</b></p>
                  <p><span className="block text-[11px] font-semibold uppercase" style={{ color: C.muted }}>Child</span><b>{price(x.childPricePaise)}</b></p>
                </div>
                {menu.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {menu.map((u, i) => <MenuFile key={u} url={u} title={`${x.name} menu${menu.length > 1 ? ` ${i + 1}` : ''}`} label={menu.length > 1 ? `menu ${i + 1}` : 'menu'} />)}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </div>
    </div>,
    document.body
  )
}

export default function MealPackages({ meals = [], note = '' }) {
  const [open, setOpen] = useState('') // the key of the package whose "View details" was pressed
  if (!meals.length) return null
  return (
    <section className="space-y-3">
      <h2 className="app-heading--compact">Meal packages</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {meals.map((x) => (
          <button key={x.key} type="button" onClick={() => setOpen(x.key)} className="flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 text-left cursor-pointer hover:shadow-md" style={line}>
            <span className="flex w-full items-start justify-between gap-3">
              <span className="text-sm font-semibold">{x.name}</span>
              <DietMarks diet={x.diet} />
            </span>
            <span className="text-xs font-semibold underline" style={{ color: C.primaryDark }}>View details</span>
          </button>
        ))}
      </div>
      {open && <Details meals={meals} note={note} first={open} onClose={() => setOpen('')} />}
    </section>
  )
}
