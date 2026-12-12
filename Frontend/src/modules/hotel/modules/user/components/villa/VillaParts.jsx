import RefundPolicy, { refundSummary } from '@hotelapp/shared/components/RefundPolicy.jsx'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  FileText, Link2, Loader2, MessageCircle,
  Bath, BedDouble, CalendarX, Camera, Check, ClipboardList, ChevronLeft, ChevronRight, ChevronDown, Clock, ConciergeBell, CookingPot, CreditCard,
  Dumbbell, Heart, MapPin, Play, Share2, ShieldCheck, Snowflake, Sparkles, Star, Tv, Users, Utensils, Waves, Wifi, ParkingSquare, X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { C } from '../home/homeUi.jsx'
import { useWishlist } from '@hotelapp/core/wishlist/wishlist.store.js'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { MapView } from '@hotelapp/shared/components/MapPin.jsx'
import BackToClose from '@hotelapp/shared/components/BackToClose.jsx'
import { buildVillaPdf } from '@hotelapp/shared/utils/villaPdf.js'
import { pdfName, shareFile } from '@hotelapp/shared/utils/shareFile.js'
import { setPostLoginPath } from '@hotelapp/core/auth/welcome.js'
import { formatPrice } from '../../data/homeData.js'
import { CalendarXIcon, ClipboardIcon, DoorIcon, ShieldIcon } from './Icons3D.jsx'

const card = 'bg-white rounded-2xl border shadow-[0_6px_20px_rgba(0, 59, 151,0.06)]'
const cardBorder = { borderColor: '#DCE5F3' }

const HIGHLIGHT_ICONS = { bed: BedDouble, bath: Bath, guests: Users, wifi: Wifi, parking: ParkingSquare, pool: Waves, ac: Snowflake, kitchen: CookingPot }

// Amenity names are free text, so the icon is picked by a keyword in the name
const AMENITY_ICONS = [
  [/pool|swim/i, Waves], [/restaurant|dining|food|breakfast/i, Utensils], [/wi-?fi|internet/i, Wifi],
  [/park/i, ParkingSquare], [/room service|concierge/i, ConciergeBell], [/\bac\b|air/i, Snowflake],
  [/gym|fitness/i, Dumbbell], [/tv|television/i, Tv], [/kitchen|cook/i, CookingPot],
]
const amenityIcon = (name) => (AMENITY_ICONS.find(([re]) => re.test(name)) || [null, Sparkles])[1]

// ---------- Header actions ----------
export function CircleButton({ children, label, onClick, className = '' }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className={`w-10 h-10 rounded-full bg-white/95 shadow flex items-center justify-center cursor-pointer hover:bg-white transition-colors ${className}`} style={{ color: C.ink }}>
      {children}
    </button>
  )
}

export function WishButton({ id }) {
  const on = useWishlist((s) => s.ids.includes(id))
  const toggle = useWishlist((s) => s.toggle)
  const navigate = useNavigate()
  const signedIn = useAuthStore((s) => Boolean(s.token))
  const onClick = () => {
    if (!signedIn) {
      setPostLoginPath(window.location.pathname + window.location.search)
      navigate('/hotel/auth/login')
      return
    }
    toggle(id)
  }
  return (
    <CircleButton label={on ? 'Remove from favourites' : 'Add to favourites'} onClick={onClick}>
      <Heart className="w-5 h-5" fill={on ? C.primaryDark : 'none'} stroke={on ? C.primaryDark : 'currentColor'} />
    </CircleButton>
  )
}

// Share the villa as a link, or as a PDF. On a phone the PDF goes straight to the share sheet (so the guest picks WhatsApp
// and a contact); on a computer it downloads and a WhatsApp button opens for the link. No WhatsApp API is used.
export function ShareButton({ title, villa }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const pageUrl = window.location.href
  // the link people share is a small server page that gives WhatsApp the photo, title and price, then opens the villa
  const url = villa?.id ? `${window.location.origin}/share/villas/${villa.id}` : pageUrl
  const flash = (text, ms = 2500) => { setNote(text); setTimeout(() => setNote(''), ms) }

  const shareLink = async () => {
    setOpen(false)
    try {
      if (navigator.share) await navigator.share({ title, url })
      else {
        await navigator.clipboard.writeText(url)
        flash('Link copied', 1800)
      }
    } catch { /* the guest closed the share sheet */ }
  }

  const sharePdf = async () => {
    if (!villa || busy) return
    setBusy(true)
    setNote('Making the PDF...')
    try {
      const blob = await buildVillaPdf(villa, pageUrl)
      const result = await shareFile(blob, pdfName(title), { title, text: `${title} ${url}` })
      if (result === 'downloaded') setNote('PDF saved. Attach it in WhatsApp.')
      else { setNote(''); setOpen(false) }
    } catch {
      flash('Could not make the PDF. Please try again.', 3500)
    } finally {
      setBusy(false)
    }
  }

  const item = 'flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium hover:bg-slate-50 cursor-pointer disabled:opacity-60'
  return (
    <span className="relative">
      <CircleButton label="Share" onClick={() => setOpen((o) => !o)}><Share2 className="w-5 h-5" /></CircleButton>
      {open && <button type="button" aria-label="Close share menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />}
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border bg-white shadow-lg" style={cardBorder}>
          <button type="button" role="menuitem" className={item} onClick={shareLink}><Link2 className="h-4 w-4" style={{ color: C.primaryDark }} /> Share link</button>
          {villa && <button type="button" role="menuitem" className={item} onClick={sharePdf} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" style={{ color: C.primaryDark }} /> : <FileText className="h-4 w-4" style={{ color: C.primaryDark }} />} Share as PDF</button>}
          <a role="menuitem" href={`https://wa.me/?text=${encodeURIComponent(`${title}
${url}`)}`} target="_blank" rel="noreferrer" className={item} onClick={() => setOpen(false)}><MessageCircle className="h-4 w-4 text-green-600" /> WhatsApp (link)</a>
        </div>
      )}
      {note && <span role="status" className="absolute right-0 top-12 z-50 whitespace-nowrap rounded-lg bg-black/80 px-2.5 py-1 text-xs text-white">{note}{note.startsWith('PDF saved') && <a href={`https://wa.me/?text=${encodeURIComponent(`${title}
${url}`)}`} target="_blank" rel="noreferrer" className="ml-2 font-semibold underline">Open WhatsApp</a>}</span>}
    </span>
  )
}

// ---------- Photos ----------
export function Lightbox({ photos, start, onClose }) {
  const [i, setI] = useState(start)
  const next = useCallback(() => setI((x) => (x + 1) % photos.length), [photos.length])
  const prev = useCallback(() => setI((x) => (x - 1 + photos.length) % photos.length), [photos.length])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = overflow }
  }, [next, prev, onClose])

  return (
    <div className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <img src={photos[i].url} alt={photos[i].category} className="max-h-full max-w-full object-contain" />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-11 right-4 md:top-5 md:right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
      {photos.length > 1 && (
        <>
          <button type="button" onClick={prev} aria-label="Previous photo" className="absolute left-3 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"><ChevronLeft className="w-5 h-5" /></button>
          <button type="button" onClick={next} aria-label="Next photo" className="absolute right-3 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"><ChevronRight className="w-5 h-5" /></button>
        </>
      )}
      <span className="absolute bottom-5 rounded-full bg-black/50 px-3 py-1 text-sm text-white">{i + 1} / {photos.length} · {photos[i].category}</span>
    </div>
  )
}

export function VideoModal({ src, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Villa video">
      <video src={src} controls autoPlay playsInline className="max-h-full max-w-full rounded-xl" />
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-11 right-4 md:top-5 md:right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"><X className="w-5 h-5" /></button>
    </div>
  )
}

// Main photo with a counter, and a row of thumbnails that picks it
export function PhotoHeader({ photos, active, onActive, onOpen, overlay }) {
  const main = photos[active] || photos[0]
  return (
    <div>
      <div className="relative h-[320px] md:h-[420px] lg:h-[460px] md:rounded-3xl overflow-hidden bg-[#E5EEFF]">
        {main && (
          <button type="button" onClick={() => onOpen(active)} aria-label="Open photo" className="absolute inset-0 w-full h-full cursor-zoom-in">
            <img src={main.url} alt={main.category} className="w-full h-full object-cover" />
          </button>
        )}
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/35 to-transparent pointer-events-none" />
        {overlay}
        {photos.length > 0 && (
          <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
            <Camera className="w-3.5 h-3.5" /> {active + 1}/{photos.length}
          </span>
        )}
      </div>
      {photos.length > 1 && (
        <div className="flex gap-2.5 overflow-x-auto px-4 md:px-0 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {photos.map((p, i) => (
            <button key={`${p.url}-${i}`} type="button" onClick={() => onActive(i)} aria-label={`Photo ${i + 1}`}
              className={`shrink-0 w-[62px] h-[62px] md:w-20 md:h-20 rounded-xl overflow-hidden cursor-pointer border-2 transition-colors ${i === active ? '' : 'border-transparent opacity-80'}`}
              style={i === active ? { borderColor: C.primaryDark } : undefined}>
              <img src={p.url} alt="" loading="lazy" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ---------- Title and quick facts ----------
export function Rating({ value, count }) {
  if (!value) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-sm font-bold" style={{ background: C.peach, color: C.ink }}>
      <Star className="w-3.5 h-3.5" fill="#F4B942" stroke="#F4B942" /> {value}
      {count > 0 && <span className="text-xs font-normal" style={{ color: C.muted }}>({count} {count === 1 ? 'review' : 'reviews'})</span>}
    </span>
  )
}

export function Highlights({ items }) {
  if (!items.length) return null
  return (
    <div className={`${card} grid divide-x py-4`} style={{ ...cardBorder, gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((h, i) => {
        const Icon = HIGHLIGHT_ICONS[h.icon] || BedDouble
        return (
          <div key={i} className="flex flex-col items-center text-center px-2" style={{ borderColor: '#DCE5F3' }}>
            <Icon className="w-6 h-6 mb-1.5" style={{ color: C.primaryDark }} />
            <p className="text-sm font-bold" style={{ color: C.ink }}>{h.title}</p>
            {h.subtitle && <p className="text-[11px]" style={{ color: C.muted }}>{h.subtitle}</p>}
          </div>
        )
      })}
    </div>
  )
}

// ---------- About ----------
export function About({ villa, onPlay }) {
  const [open, setOpen] = useState(false)
  const long = villa.description.length > 220
  return (
    <section>
      <h2 className="app-heading mb-2">About this property</h2>
      <div className="flex gap-4">
        <div className="flex-1 min-w-0">
          {villa.description ? (
            <p className={`text-sm lg:text-base leading-relaxed whitespace-pre-line ${open ? '' : 'line-clamp-6'}`} style={{ color: C.muted }}>{villa.description}</p>
          ) : (
            <p className="text-sm" style={{ color: C.muted }}>No description yet.</p>
          )}
          {long && (
            <button type="button" onClick={() => setOpen(!open)} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold cursor-pointer" style={{ color: C.primaryDark }}>
              {open ? 'Show less' : 'Read more'} <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
        {villa.video && villa.photos[0] && (
          <button type="button" onClick={onPlay} aria-label="Play villa video" className="relative shrink-0 w-[96px] h-[96px] lg:w-36 lg:h-36 rounded-xl overflow-hidden cursor-pointer">
            <img src={villa.photos[0].url} alt="" className="w-full h-full object-cover" />
            <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
              <span className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center"><Play className="w-4 h-4" fill="#fff" /></span>
            </span>
          </button>
        )}
      </div>
    </section>
  )
}

export function Amenities({ items }) {
  if (!items.length) return null
  return (
    <section>
      <h2 className="app-heading mb-3">Amenities</h2>
      <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:flex-wrap gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((a) => {
          const Icon = amenityIcon(a.name)
          return (
            <div key={a.id} className={`${card} shrink-0 w-[84px] md:w-28 py-3 px-1.5 flex flex-col items-center gap-1.5 text-center`} style={cardBorder}>
              <Icon className="w-6 h-6" style={{ color: C.primaryDark }} />
              <span className="text-[11px] md:text-xs leading-tight font-medium" style={{ color: C.ink }}>{a.name}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// Rooms and spaces of the villa, for information only (the whole villa is booked together)
export function Spaces({ items }) {
  if (!items.length) return null
  return (
    <section>
      <h2 className="app-heading mb-3">Inside the Villa</h2>
      <div className="-mx-4 px-4 md:mx-0 md:px-0 flex md:grid md:grid-cols-2 gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((s, i) => (
          <div key={i} className={`${card} shrink-0 w-[260px] md:w-auto p-3 flex gap-3`} style={cardBorder}>
            {s.image && <img src={s.image} alt={s.name} loading="lazy" className="w-20 h-20 rounded-xl object-cover shrink-0" />}
            <div className="min-w-0">
              <h3 className="font-serif-display text-base font-semibold" style={{ color: C.ink }}>{s.name}</h3>
              {s.details && <p className="text-xs mt-1 leading-snug" style={{ color: C.muted }}>{s.details}</p>}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const to12 = (hhmm) => {
  const [h, m] = String(hhmm || '').split(':').map(Number)
  return Number.isFinite(h) ? `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` : ''
}
const firstSentence = (text) => String(text || '').split(/(?<=\.)\s/)[0]

// A centred modal for the full text behind a "Things to know" row
// full: covers the whole screen like a page of its own, instead of a small box in the middle
function InfoSheet({ title, onClose, children, full = false }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before }
  }, [onClose])
  if (full) {
    return createPortal(
      <div role="dialog" aria-modal="true" aria-label={title} className="safe-top fixed inset-0 z-[3000] overflow-y-auto bg-white">
        <BackToClose onClose={onClose} />
        <div className="mx-auto w-full max-w-4xl px-4 pb-10 md:px-6">
          <div className="sticky top-0 z-10 flex items-center gap-2 bg-white py-3">
            <button type="button" onClick={onClose} aria-label="Back" className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full cursor-pointer hover:bg-[#F0F5FF]"><ChevronLeft className="h-5 w-5" /></button>
            <h3 className="text-xl font-semibold" style={{ color: C.ink }}>{title}</h3>
          </div>
          {children}
        </div>
      </div>,
      document.body
    )
  }
  return createPortal(
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <BackToClose onClose={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xl font-semibold" style={{ color: C.ink }}>{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full cursor-pointer hover:bg-[#F0F5FF]"><X className="h-5 w-5" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body
  )
}

// Things to know before booking (like Airbnb): check-in and check-out at a glance, and a row for each of the house rules,
// the security deposit and the cancellation policy that opens the full text.
export function ThingsToKnow({ policies, houseRules, availability = null }) {
  const [open, setOpen] = useState('')
  const rules = houseRules || []
  const rows = [
    (policies.checkIn || policies.checkOut) && {
      id: 'times', icon: DoorIcon, title: policies.checkIn ? `Check in after ${to12(policies.checkIn)}` : '',
      lines: [policies.checkOut && `Check out before ${to12(policies.checkOut)}`],
    },
    rules.length > 0 && { id: 'rules', icon: ClipboardIcon, title: 'House rules', lines: [`${rules.length} rule${rules.length > 1 ? 's' : ''} to follow for a smooth stay.`] },
    policies.securityDeposit && { id: 'deposit', icon: ShieldIcon, title: 'Security deposit', lines: [firstSentence(policies.securityDeposit), 'You give it to the host at check-in.'] },
    policies.cancellation && { id: 'cancel', icon: CalendarXIcon, title: 'Cancellation policy', lines: [policies.refund ? refundSummary(policies.refund) : firstSentence(policies.cancellation), 'Review the full policy for details.'] },
  ].filter(Boolean)
  if (!rows.length) return null
  return (
    <section>
      <h2 className="app-heading mb-3">Things to know</h2>
      <div className="space-y-5">
        {rows.map((r) => {
          const inner = (
            <>
              <r.icon size={28} />
              <div className="min-w-0 flex-1 text-left">
                {r.title && <p className="text-[15px] font-semibold" style={{ color: C.ink }}>{r.title}</p>}
                {r.lines.filter(Boolean).map((l) => <p key={l} className="text-sm" style={{ color: C.muted }}>{l}</p>)}
              </div>
            </>
          )
          return r.id === 'times'
            ? <div key={r.id} className="space-y-5"><div className="flex gap-3">{inner}</div>{availability}</div>
            : <button key={r.id} type="button" onClick={() => setOpen(r.id)} className="flex w-full gap-3 cursor-pointer">{inner}<ChevronRight className="mt-1 h-5 w-5 shrink-0" style={{ color: C.muted }} /></button>
        })}
      </div>
      {open === 'rules' && (
        <InfoSheet title="House rules" onClose={() => setOpen('')}>
          <ul className="list-disc space-y-2 pl-5 text-[15px]" style={{ color: C.ink }}>{rules.map((r) => <li key={r}>{r}</li>)}</ul>
        </InfoSheet>
      )}
      {open === 'deposit' && (
        <InfoSheet title="Security deposit" onClose={() => setOpen('')}>
          <p className="text-[15px] leading-relaxed" style={{ color: C.ink }}>{policies.securityDeposit}</p>
        </InfoSheet>
      )}
      {open === 'cancel' && (
        <InfoSheet full title="Cancellation policy" onClose={() => setOpen('')}>
          {policies.refund ? <RefundPolicy policy={policies.refund} /> : <p className="text-[15px] leading-relaxed" style={{ color: C.ink }}>{policies.cancellation}</p>}
          {policies.payment && <p className="mt-3 text-[15px] leading-relaxed" style={{ color: C.ink }}><b>Payment: </b>{policies.payment}</p>}
        </InfoSheet>
      )}
    </section>
  )
}

// Before booking only an approximate area is shown. The exact place is given on the guest's confirmed booking.
export function Location({ villa }) {
  const approx = villa.approxGeo && Number.isFinite(villa.approxGeo.lat) && Number.isFinite(villa.approxGeo.lng) ? villa.approxGeo : null
  return (
    <section>
      <div className={`${card} p-4 space-y-3`} style={cardBorder}>
        <div className="flex gap-2.5 min-w-0">
          <MapPin className="w-5 h-5 shrink-0 mt-0.5" style={{ color: C.primaryDark }} />
          <div className="min-w-0">
            <p className="font-serif-display text-base font-semibold" style={{ color: C.ink }}>Where you'll be</p>
            <p className="text-xs mt-0.5" style={{ color: C.muted }}>{villa.location}</p>
          </div>
        </div>
        {approx
          ? <MapView lat={approx.lat} lng={approx.lng} radiusM={approx.radiusM} className="h-72 lg:h-96" />
          : <p className="rounded-xl p-3 text-xs" style={{ background: C.cream, color: C.muted }}>The map for this villa is not available yet.</p>}
        <p className="flex items-start gap-2 rounded-xl p-3 text-xs" style={{ background: C.cream, color: C.muted }}>
          <ShieldCheck className="w-4 h-4 shrink-0 mt-px" style={{ color: C.primaryDark }} />
          Exact location will be shared after booking confirmation.
        </p>
      </div>
    </section>
  )
}

// ---------- Gallery tab ----------
export function GalleryTab({ photos, onOpen }) {
  const [category, setCategory] = useState('All')
  const categories = useMemo(() => {
    const counts = {}
    for (const p of photos) counts[p.category] = (counts[p.category] || 0) + 1
    return Object.entries(counts)
  }, [photos])
  const shown = photos.map((p, index) => ({ ...p, index })).filter((p) => category === 'All' || p.category === category)

  if (!photos.length) return <p className="text-sm" style={{ color: C.muted }}>No photos yet.</p>
  const chip = (active) => `shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${active ? 'text-white' : 'bg-white'}`
  return (
    <section>
      <h2 className="app-heading mb-3">
        Photo Gallery <span className="text-sm font-sans font-normal" style={{ color: C.muted }}>({photos.length} {photos.length === 1 ? 'Photo' : 'Photos'})</span>
      </h2>
      <div className="-mx-4 px-4 md:mx-0 md:px-0 flex gap-2 overflow-x-auto mb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" onClick={() => setCategory('All')} className={chip(category === 'All')} style={category === 'All' ? { background: C.primaryDark, borderColor: C.primaryDark } : { borderColor: '#DCE5F3', color: C.ink }}>All ({photos.length})</button>
        {categories.map(([name, n]) => (
          <button key={name} type="button" onClick={() => setCategory(name)} className={chip(category === name)} style={category === name ? { background: C.primaryDark, borderColor: C.primaryDark } : { borderColor: '#DCE5F3', color: C.ink }}>{name} ({n})</button>
        ))}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {shown.map((p) => (
          <button key={`${p.url}-${p.index}`} type="button" onClick={() => onOpen(p.index)} className="relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer group">
            <img src={p.url} alt={p.category} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
            <span className="absolute left-2 bottom-2 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">{p.category}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

// ---------- Reviews tab ----------
const stars = (n, size = 'w-3.5 h-3.5') => (
  <span className="flex gap-0.5" aria-label={`${n} out of 5`}>
    {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={size} fill={i <= Math.round(n) ? '#F4B942' : 'none'} stroke={i <= Math.round(n) ? '#F4B942' : '#CBD5E1'} />)}
  </span>
)

const initials = (name) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()
const ago = (date) => {
  const days = Math.floor((Date.now() - new Date(date).getTime()) / 86400000)
  if (days < 1) return 'Today'
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`
  if (days < 30) return `${Math.floor(days / 7)} week${days >= 14 ? 's' : ''} ago`
  if (days < 365) return `${Math.floor(days / 30)} month${days >= 60 ? 's' : ''} ago`
  return new Date(date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
}

export function ReviewsTab({ reviews }) {
  if (!reviews.count) {
    return (
      <section>
        <h2 className="app-heading mb-2">Guest reviews</h2>
        <p className="text-sm" style={{ color: C.muted }}>No reviews yet.</p>
      </section>
    )
  }
  return (
    <section>
      <h2 className="app-heading">Guest reviews</h2>
      <p className="text-sm mb-4" style={{ color: C.muted }}>What guests say about this villa</p>

      <div className={`${card} p-4 flex items-center gap-5`} style={cardBorder}>
        <div className="text-center shrink-0">
          <p className="font-serif-display text-4xl font-bold" style={{ color: C.ink }}>{reviews.average}</p>
          {stars(reviews.average, 'w-4 h-4')}
          <p className="text-xs mt-1" style={{ color: C.muted }}>{reviews.count} {reviews.count === 1 ? 'review' : 'reviews'}</p>
        </div>
        <div className="flex-1 space-y-1.5">
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="flex items-center gap-2 text-xs" style={{ color: C.muted }}>
              <span className="w-3">{n}</span>
              <span className="flex-1 h-2 rounded-full overflow-hidden" style={{ background: C.peach }}>
                <span className="block h-full rounded-full" style={{ width: `${(reviews.distribution[n] / reviews.count) * 100}%`, background: C.primary }} />
              </span>
              <span className="w-6 text-right">{reviews.distribution[n]}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {reviews.items.map((r) => (
          <article key={r.id} className={`${card} p-4`} style={cardBorder}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: C.peach, color: C.primaryDark }}>{initials(r.name)}</span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate" style={{ color: C.ink }}>
                    {r.name}
                    {r.verified && <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 align-middle"><Check className="w-3 h-3" /> Verified stay</span>}
                  </p>
                  <p className="text-xs" style={{ color: C.muted }}>{ago(r.date)}</p>
                </div>
              </div>
              {stars(r.rating)}
            </div>
            {r.comment && <p className="mt-3 text-sm leading-relaxed" style={{ color: C.ink }}>{r.comment}</p>}
          </article>
        ))}
      </div>
    </section>
  )
}

// ---------- Booking bar ----------
export function PriceBlock({ price, className = '', note = 'Total price for the whole villa' }) {
  return (
    <div className={className}>
      <p className="text-lg lg:text-3xl font-bold leading-none whitespace-nowrap" style={{ color: C.ink }}>
        {formatPrice(price)} <span className="text-xs lg:text-sm font-normal" style={{ color: C.muted }}>/ night</span>
      </p>
      <p className="text-[10px] lg:text-[11px] mt-1" style={{ color: C.muted }}>{note}</p>
    </div>
  )
}
