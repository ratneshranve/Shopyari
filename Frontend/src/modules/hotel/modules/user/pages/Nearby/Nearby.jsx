import Select from '../../components/common/Select.jsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Crosshair, List, Loader2, Map as MapIcon, MapPin, Navigation, Search, SlidersHorizontal, X } from 'lucide-react'
import api from '@hotelapp/services/api/axios.js'
import { useMyPlace } from '@hotelapp/core/location/location.store.js'
import { geocodeText, hasMapsKey, newSessionToken, reverseGeocode, searchPlaces } from '@hotelapp/shared/utils/googleMaps.js'
import { C } from '../../components/home/homeUi.jsx'
import { EmptyState, ErrorNote, PageShell, Skeletons } from '../../components/common/PageParts.jsx'
import { VillaListCard } from '../Search/VillaSearch.jsx'
import NearbyMap from './NearbyMap.jsx'

// The Nearby tab: villas within a distance of the guest's position or of a place they search (Google Maps), nearest first.
const RADII = [10, 25, 50, 100, 200]
const DEFAULT_RADIUS = 50
const SORTS = [
  { value: 'distance', label: 'Nearest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
]
const PAGE = 12
const border = { borderColor: '#DCE5F3' }
const fieldCls = 'w-full rounded-xl border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#003B97]/40 focus:border-[#003B97]'

// The place box: type to search (Google suggestions), or use the phone's position
function PlaceBar({ place, onPlace }) {
  const [text, setText] = useState('')
  const [options, setOptions] = useState([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const token = useRef(null)
  const box = useRef(null)

  // suggestions while typing; if the Places API is not available the Search button still finds the place by address
  useEffect(() => {
    const q = text.trim()
    if (q.length < 3 || !hasMapsKey()) { setOptions([]); return undefined }
    let alive = true
    const t = setTimeout(async () => {
      try {
        token.current ||= await newSessionToken()
        const list = await searchPlaces(q, token.current)
        if (alive) setOptions(list)
      } catch {
        if (alive) setOptions([])
      }
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [text])

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const choose = (p) => { onPlace({ ...p, source: 'search' }); setText(''); setOptions([]); setOpen(false); setNote(''); token.current = null }

  const pick = async (option) => {
    setBusy(true)
    try { choose(await option.pick()) } catch { setNote('Could not read that place. Please try another.') } finally { setBusy(false) }
  }

  const submit = async (e) => {
    e.preventDefault()
    const q = text.trim()
    if (!q) return
    if (options[0]) return pick(options[0])
    if (!hasMapsKey()) return setNote('Search is not set up yet. Use your current location instead.')
    setBusy(true)
    setNote('')
    try {
      const hit = await geocodeText(q)
      if (hit) choose(hit)
      else setNote(`We could not find "${q}". Try a nearby landmark or area.`)
    } catch {
      setNote('Could not search right now. Please use your current location.')
    } finally { setBusy(false) }
  }

  const locate = () => {
    if (!navigator.geolocation) return setNote('This device cannot share its location. Search for a place instead.')
    setBusy(true)
    setNote('')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords
        onPlace({ lat, lng, label: 'Your current location', source: 'gps' })
        setBusy(false)
        const name = await reverseGeocode(lat, lng) // the name arrives a moment later
        if (name) onPlace({ lat, lng, label: name, source: 'gps' })
      },
      (err) => {
        setBusy(false)
        setNote(err.code === 1 ? 'Location permission is off. Allow it in your browser or phone settings, or search for a place.' : 'Could not find your location. Search for a place instead.')
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    )
  }

  return (
    <div className="bg-white rounded-2xl border p-3.5 sm:p-4 space-y-3" style={border} ref={box}>
      {place && (
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm min-w-0"><MapPin className="w-4 h-4 shrink-0" style={{ color: C.primaryDark }} /><span className="truncate"><span style={{ color: C.muted }}>Near </span><b>{place.label || 'your place'}</b></span></p>
          <button type="button" onClick={() => onPlace(null)} className="shrink-0 text-xs font-semibold underline cursor-pointer" style={{ color: C.primaryDark }}>Clear</button>
        </div>
      )}
      <form onSubmit={submit} className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: C.muted }} />
            <input value={text} onChange={(e) => { setText(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} placeholder="Search a place, e.g. Regal Square, Indore" className={`${fieldCls} pl-9`} style={border} aria-label="Search a place" autoComplete="off" />
            {text && <button type="button" aria-label="Clear" onClick={() => { setText(''); setOptions([]) }} className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"><X className="w-4 h-4" style={{ color: C.muted }} /></button>}
          </div>
          <button type="submit" disabled={busy || !text.trim()} className="shrink-0 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer" style={{ background: C.primaryDark }}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Search'}</button>
        </div>
        {open && options.length > 0 && (
          <ul role="listbox" className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl border bg-white shadow-lg overflow-hidden" style={border}>
            {options.map((o) => (
              <li key={o.id}>
                <button type="button" role="option" onClick={() => pick(o)} className="w-full text-left px-3.5 py-2.5 hover:bg-[#F0F5FF] cursor-pointer flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: C.muted }} />
                  <span className="min-w-0"><span className="block text-sm font-semibold truncate">{o.main}</span>{o.secondary && <span className="block text-xs truncate" style={{ color: C.muted }}>{o.secondary}</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>
      <button type="button" onClick={locate} disabled={busy} className="flex items-center gap-2 text-sm font-semibold cursor-pointer disabled:opacity-60" style={{ color: C.primaryDark }}><Crosshair className="w-4 h-4" /> Use my current location</button>
      {note && <p role="alert" className="text-xs text-red-600">{note}</p>}
    </div>
  )
}

// How far to look: quick choices and a slider
function RadiusPicker({ value, onChange }) {
  return (
    <div className="bg-white rounded-2xl border p-3.5 sm:p-4" style={border}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">Search within</p>
        <p className="text-sm font-bold" style={{ color: C.primaryDark }}>{value} km</p>
      </div>
      <input type="range" min="5" max="200" step="5" value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Distance in kilometres" className="w-full mt-2 accent-[#003B97]" />
      <div className="flex flex-wrap gap-2 mt-2" role="radiogroup" aria-label="Distance">
        {RADII.map((r) => (
          <button key={r} type="button" role="radio" aria-checked={value === r} onClick={() => onChange(r)} className="rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer" style={value === r ? { background: C.primaryDark, color: '#fff', borderColor: C.primaryDark } : border}>{r} km</button>
        ))}
      </div>
    </div>
  )
}

// More ways to narrow the villas: guests, budget, rating and bedrooms (0 or '' means any)
const NO_FILTERS = { guests: 0, maxPrice: 0, rating: 0, bedrooms: 0 }
const PRICES = [[0, 'Any budget'], [5000, 'Up to ₹5,000'], [10000, 'Up to ₹10,000'], [20000, 'Up to ₹20,000'], [50000, 'Up to ₹50,000']]
const RATINGS = [[0, 'Any rating'], [3, '3+ stars'], [4, '4+ stars'], [4.5, '4.5+ stars']]
const BEDS = [[0, 'Any bedrooms'], [1, '1+ bedrooms'], [2, '2+ bedrooms'], [3, '3+ bedrooms'], [4, '4+ bedrooms']]

function FilterPanel({ value, onChange }) {
  const set = (k) => (e) => onChange({ ...value, [k]: Number(e.target.value) })
  const active = Object.values(value).some(Boolean)
  const sel = 'w-full rounded-xl border bg-white px-3 py-2 text-xs font-semibold outline-none'
  return (
    <div className="bg-white rounded-2xl border p-3.5 sm:p-4" style={border}>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal className="w-4 h-4" /> Filters</p>
        {active && <button type="button" onClick={() => onChange(NO_FILTERS)} className="text-xs font-semibold underline cursor-pointer" style={{ color: C.primaryDark }}>Reset</button>}
      </div>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <label className="block"><span className="sr-only">Guests</span>
          <Select aria-label="Guests" value={value.guests} onChange={set('guests')} className={sel} style={border}>
            <option value={0}>Any guests</option>
            {[2, 4, 6, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}+ guests</option>)}
          </Select>
        </label>
        <label className="block"><span className="sr-only">Budget</span>
          <Select aria-label="Budget" value={value.maxPrice} onChange={set('maxPrice')} className={sel} style={border}>{PRICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </label>
        <label className="block"><span className="sr-only">Rating</span>
          <Select aria-label="Rating" value={value.rating} onChange={set('rating')} className={sel} style={border}>{RATINGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </label>
        <label className="block"><span className="sr-only">Bedrooms</span>
          <Select aria-label="Bedrooms" value={value.bedrooms} onChange={set('bedrooms')} className={sel} style={border}>{BEDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </label>
      </div>
    </div>
  )
}

export default function Nearby() {
  const place = useMyPlace((s) => s.place)
  const setPlace = useMyPlace((s) => s.setPlace)
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS)
  const [radiusApplied, setRadiusApplied] = useState(DEFAULT_RADIUS)
  const [sort, setSort] = useState('distance')
  const [filters, setFilters] = useState(NO_FILTERS)
  const [view, setView] = useState('list')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [selectedId, setSelectedId] = useState('')

  // the slider fetches once the guest stops moving it
  useEffect(() => {
    const t = setTimeout(() => setRadiusApplied(radiusKm), 350)
    return () => clearTimeout(t)
  }, [radiusKm])

  useEffect(() => {
    if (!place) { setData(null); return undefined }
    let alive = true
    setLoading(true)
    setError(false)
    const extra = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
    api.get('/user/villas/nearby', { params: { lat: place.lat, lng: place.lng, radiusKm: radiusApplied, sort, limit: 100, ...extra } })
      .then((res) => { if (alive) { setData(res.data.data); setShown(PAGE); setSelectedId('') } })
      .catch(() => alive && setError(true))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [place, radiusApplied, sort, filters])

  const items = data?.items || []
  const selected = useMemo(() => items.find((v) => v.id === selectedId), [items, selectedId])
  const onSelect = useCallback((id) => setSelectedId(id), [])
  const subtitle = !place ? 'Find villas close to you' : data ? `${data.total} ${data.total === 1 ? 'villa' : 'villas'} within ${radiusApplied} km` : 'Searching...'

  return (
    <PageShell title="Villas near you" subtitle={subtitle}>
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[360px_1fr] items-start">
        <div className="space-y-3 sm:space-y-4 lg:sticky lg:top-24">
          <PlaceBar place={place} onPlace={setPlace} />
          <RadiusPicker value={radiusKm} onChange={setRadiusKm} />
          <FilterPanel value={filters} onChange={setFilters} />
        </div>

        <div className="min-w-0">
          {!place && (
            <EmptyState icon={Navigation} title="Where are you?" text="Use your current location or search a place, then pick how far you want to look. We will show the villas around it." />
          )}

          {place && (
            <>
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="inline-flex rounded-full border bg-white p-0.5" style={border} role="tablist" aria-label="Show as">
                  {[['list', 'List', List], ['map', 'Map', MapIcon]].map(([k, l, Icon]) => (
                    <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className="flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer" style={view === k ? { background: C.primaryDark, color: '#fff' } : { color: C.muted }}><Icon className="w-3.5 h-3.5" />{l}</button>
                  ))}
                </div>
                <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort by" className="rounded-xl border bg-white px-3 py-2 text-xs font-semibold outline-none" style={border}>
                  {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </Select>
              </div>

              {error && <ErrorNote />}
              {loading && !data && <Skeletons count={4} className="h-[116px] sm:h-[300px]" grid="grid gap-3 sm:gap-5 sm:grid-cols-2" />}

              {data && items.length === 0 && !loading && (
                <div className="mt-8 flex flex-col items-center text-center">
                  <EmptyState icon={MapPin} title={`No villas within ${radiusApplied} km`} text={Object.values(filters).some(Boolean) ? 'Try removing a filter or searching a wider distance.' : data.nearestKm ? `The nearest villa is about ${data.nearestKm} km away.` : 'We have no villas near this place yet.'} />
                  {data.nearestKm && data.nearestKm <= 500 && <button type="button" onClick={() => { const r = Math.min(200, Math.max(5, Math.ceil(data.nearestKm / 5) * 5)); setRadiusKm(r) }} className="mt-4 rounded-full px-6 py-2.5 text-sm font-semibold text-white cursor-pointer" style={{ background: C.primaryDark }}>Search within {Math.min(200, Math.ceil(data.nearestKm / 5) * 5)} km</button>}
                </div>
              )}

              {data && items.length > 0 && view === 'list' && (
                <>
                  <div className={`grid gap-3 sm:gap-5 sm:grid-cols-2 xl:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
                    {items.slice(0, shown).map((v) => <VillaListCard key={v.id} villa={v} distanceKm={v.distanceKm} />)}
                  </div>
                  {shown < items.length && <div className="mt-6 text-center"><button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-full border bg-white px-6 py-2.5 text-sm font-semibold cursor-pointer" style={border}>Show more</button></div>}
                </>
              )}

              {data && items.length > 0 && view === 'map' && (
                <div className="space-y-3">
                  <NearbyMap origin={place} radiusKm={radiusApplied} villas={items} selectedId={selectedId} onSelect={onSelect} className="h-[55vh] min-h-[360px]" />
                  {selected ? <VillaListCard villa={selected} distanceKm={selected.distanceKm} /> : <p className="text-center text-xs" style={{ color: C.muted }}>Tap a price on the map to see the villa.</p>}
                  <p className="text-center text-[11px]" style={{ color: C.muted }}>Pins show the villa&apos;s area. The exact address is shared after you book.</p>
                </div>
              )}

              {data && items.length > 0 && data.total > items.length && <p className="mt-4 text-center text-xs" style={{ color: C.muted }}>Showing the nearest {items.length}. Narrow the distance to see fewer.</p>}
            </>
          )}
        </div>
      </div>
      {place && <p className="mt-6 text-center text-[11px]" style={{ color: C.muted }}><Link to="/hotel/villas" className="underline">Search all villas</Link> by city, dates or price.</p>}
    </PageShell>
  )
}
