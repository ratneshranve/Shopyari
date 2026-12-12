import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import BackToClose from './BackToClose.jsx'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Check, Crosshair, ExternalLink, Loader2, Maximize2, MapPin as PinIcon, Minimize2, Search, Trash2 } from 'lucide-react'
import { addressAt, geocodeText, hasMapsKey, loadGoogleMaps, newSessionToken, searchPlaces } from '@hotelapp/shared/utils/googleMaps.js'

// Free maps with no API key: Leaflet draws the map, Esri's street map supplies the tiles (OpenStreetMap is the backup
// when Esri cannot be reached), and Nominatim finds addresses. For heavy traffic or a paid product, check each
// provider's usage terms and switch the tile address below to a plan of your own.
const INDIA = [22.5, 79]
const TILES = [
  { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attribution: 'Tiles &copy; Esri &mdash; Source: Esri, HERE, Garmin, OpenStreetMap contributors' },
  { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
]
const valid = (p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && !(Number(p.lat) === 0 && Number(p.lng) === 0)
const round = (n) => Math.round(Number(n) * 1e6) / 1e6

// A link that opens this exact spot in Google Maps
export const googleMapsLink = (p) => `https://www.google.com/maps/search/?api=1&query=${round(p.lat)},${round(p.lng)}`

const PIN_SVG = '<svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg"><path d="M17 1C8.7 1 2 7.6 2 15.8 2 26.6 17 43 17 43s15-16.4 15-27.2C32 7.6 25.3 1 17 1z" fill="#003B97" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="5.5" fill="#fff"/></svg>'

// The pin is drawn as an SVG, so it never depends on an image file loading
const PIN = L.divIcon({
  className: '',
  iconSize: [34, 44],
  iconAnchor: [17, 44],
  html: PIN_SVG,
})

const googlePinIcon = (maps) => ({
  url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(PIN_SVG)}`,
  scaledSize: new maps.Size(34, 44),
  anchor: new maps.Point(17, 44),
})

// Adds the street map; if its server does not answer, the OpenStreetMap one takes over
function addBaseMap(map) {
  let at = 0
  let layer = null
  const use = (i) => {
    if (layer) map.removeLayer(layer)
    layer = L.tileLayer(TILES[i].url, { maxZoom: 19, attribution: TILES[i].attribution }).addTo(map)
    let misses = 0
    layer.on('tileerror', () => { misses += 1; if (misses >= 3 && at < TILES.length - 1) { at += 1; use(at) } })
  }
  use(0)
}

// One read-only map. Uses real Google Maps when configured, and falls back to Leaflet otherwise.
// With radiusM it shows an approximate area (a circle, no pin, and no zooming in close); without it, the exact pin.
function MapBox({ lat, lng, radiusM, className, wheel = false }) {
  const box = useRef(null)
  useEffect(() => {
    if (!box.current || !valid({ lat, lng })) return undefined
    let alive = true
    let clean = () => {}

    const initLeaflet = () => {
      if (!box.current) return
      const map = L.map(box.current, { scrollWheelZoom: wheel, dragging: true, touchZoom: true, doubleClickZoom: true, tap: false, minZoom: 8, ...(radiusM ? { maxZoom: 16 } : {}) })
      if (!wheel) {
        map.on('click', () => map.scrollWheelZoom.enable())
        map.on('mouseout', () => map.scrollWheelZoom.disable())
      }
      map.setView([lat, lng], radiusM ? 14 : 15)
      addBaseMap(map)
      if (radiusM) {
        const area = L.circle([lat, lng], { radius: radiusM, color: '#003B97', weight: 2, fillColor: '#003B97', fillOpacity: 0.18 }).addTo(map)
        map.fitBounds(area.getBounds(), { padding: [12, 12] })
      } else {
        L.marker([lat, lng], { icon: PIN }).addTo(map)
      }
      const watch = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => map.invalidateSize()) : null
      watch?.observe(box.current)
      clean = () => { watch?.disconnect(); map.remove() }
    }

    if (hasMapsKey()) {
      loadGoogleMaps()
        .then(async (maps) => {
          if (!alive || !box.current) return
          await maps.importLibrary('maps')
          const center = { lat: Number(lat), lng: Number(lng) }
          const map = new maps.Map(box.current, {
            center,
            zoom: radiusM ? 14 : 15,
            minZoom: 8,
            ...(radiusM ? { maxZoom: 16 } : {}),
            mapTypeControl: !radiusM,
            streetViewControl: false,
            fullscreenControl: false,
            gestureHandling: wheel ? 'greedy' : 'cooperative',
          })
          if (radiusM) {
            const area = new maps.Circle({ map, center, radius: radiusM, strokeColor: '#003B97', strokeWeight: 2, fillColor: '#003B97', fillOpacity: 0.18, clickable: false })
            map.fitBounds(area.getBounds(), 12)
          } else {
            new maps.Marker({ map, position: center, icon: googlePinIcon(maps) })
          }
          clean = () => { maps.event.clearInstanceListeners(map) }
        })
        .catch(() => { if (alive) initLeaflet() })
    } else {
      initLeaflet()
    }

    return () => { alive = false; clean() }
  }, [lat, lng, radiusM, wheel])
  return <div ref={box} className={className} />
}

const roundBtn = 'absolute flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-800 shadow-md hover:bg-slate-50 cursor-pointer'

// The guest's map, with a full screen button (like Airbnb). Full screen is a second map drawn straight into the page body, so
// no part of the page can sit over it or clip it; the page behind does not scroll, and Esc or the button closes it.
export function MapView({ lat, lng, radiusM = 0, className = 'h-56', expandable = true }) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!full) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = before }
  }, [full])
  if (!valid({ lat, lng })) return null
  return (
    <div className={`relative w-full ${className}`}>
      <MapBox lat={lat} lng={lng} radiusM={radiusM} className="h-full w-full overflow-hidden rounded-xl border border-slate-200 z-0" />
      {expandable && (
        <button type="button" onClick={() => setFull(true)} aria-label="Open full screen map" className={`${roundBtn} z-10 right-2 top-2`}><Maximize2 className="h-4 w-4" /></button>
      )}
      {full && createPortal(
        <div className="fixed inset-0 z-[3000] bg-white">
          <BackToClose onClose={() => setFull(false)} />
          <MapBox lat={lat} lng={lng} radiusM={radiusM} wheel className="h-full w-full" />
          <button type="button" onClick={() => setFull(false)} aria-label="Close full screen map" className={`${roundBtn} z-[1100] right-3 top-3`}><Minimize2 className="h-4 w-4" /></button>
        </div>,
        document.body
      )}
    </div>
  )
}

// The owner places the villa's pin: tap the map, drag the pin, search an address, or use the phone's location.
// value and onChange use { lat, lng }, or null when there is no pin.
// onAddress (optional) is given the address of a place that was searched for, or of the phone's location.
export function MapPinPicker({ value, onChange, onAddress, disabled = false }) {
  const box = useRef(null)
  const searchBox = useRef(null)
  const map = useRef(null)
  const marker = useRef(null)
  const mode = useRef('leaflet')
  const token = useRef(null)
  const onChangeRef = useRef(onChange)
  const lookup = useRef(0)
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [full, setFull] = useState(false)
  onChangeRef.current = onChange

  const place = (lat, lng, zoom) => {
    const rLat = round(lat)
    const rLng = round(lng)
    if (!map.current) return
    if (mode.current === 'google' && window.google?.maps) {
      const maps = window.google.maps
      const pos = { lat: rLat, lng: rLng }
      if (!marker.current) {
        marker.current = new maps.Marker({ map: map.current, position: pos, draggable: !disabled, icon: googlePinIcon(maps) })
        marker.current.addListener('dragend', () => { const p = marker.current.getPosition(); onChangeRef.current({ lat: round(p.lat()), lng: round(p.lng()) }) })
      } else marker.current.setPosition(pos)
      if (zoom) { map.current.setCenter(pos); map.current.setZoom(zoom) }
      return
    }
    const at = [rLat, rLng]
    if (!marker.current) {
      marker.current = L.marker(at, { icon: PIN, draggable: !disabled }).addTo(map.current)
      marker.current.on('dragend', () => { const p = marker.current.getLatLng(); onChangeRef.current({ lat: round(p.lat), lng: round(p.lng) }) })
    } else marker.current.setLatLng(at)
    if (zoom) map.current.setView(at, zoom)
  }

  const resizeMap = () => {
    if (!map.current) return
    if (mode.current === 'google') window.google?.maps?.event?.trigger(map.current, 'resize')
    else map.current.invalidateSize?.()
  }

  // Google Places autocomplete — debounced, fires when query changes
  useEffect(() => {
    const q = query.trim()
    if (disabled || q.length < 3 || !hasMapsKey()) { setOptions([]); return undefined }
    let alive = true
    const t = setTimeout(async () => {
      try {
        token.current ||= await newSessionToken()
        const list = await searchPlaces(q, token.current)
        if (alive) setOptions(list)
      } catch { if (alive) setOptions([]) }
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [query, disabled])

  // close dropdown when clicking outside the search box
  useEffect(() => {
    const close = (e) => { if (searchBox.current && !searchBox.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  // Full-screen map: lock body scroll, listen to ESC, resize map
  useEffect(() => {
    if (!full) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setFull(false) }
    window.addEventListener('keydown', onKey)
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t1 = setTimeout(resizeMap, 60)
    const t2 = setTimeout(resizeMap, 250)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = before
      clearTimeout(t1)
      clearTimeout(t2)
      setTimeout(resizeMap, 60)
    }
  }, [full])

  // build the map once (Google Maps when configured, Leaflet fallback otherwise)
  useEffect(() => {
    let alive = true
    let clean = () => {}

    const initLeaflet = () => {
      if (!box.current) return
      mode.current = 'leaflet'
      const m = L.map(box.current, { scrollWheelZoom: false }).setView(valid(value) ? [value.lat, value.lng] : INDIA, valid(value) ? 15 : 4)
      addBaseMap(m)
      map.current = m
      if (valid(value)) place(value.lat, value.lng)
      m.on('click', (e) => { if (disabled) return; place(e.latlng.lat, e.latlng.lng); onChangeRef.current({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }) })
      const watch = new ResizeObserver(() => m.invalidateSize())
      watch.observe(box.current)
      clean = () => { watch.disconnect(); m.remove(); map.current = null; marker.current = null }
    }

    if (hasMapsKey()) {
      loadGoogleMaps()
        .then(async (maps) => {
          if (!alive || !box.current) return
          await maps.importLibrary('maps')
          mode.current = 'google'
          const m = new maps.Map(box.current, {
            center: valid(value) ? { lat: Number(value.lat), lng: Number(value.lng) } : { lat: INDIA[0], lng: INDIA[1] },
            zoom: valid(value) ? 15 : 5,
            mapTypeControl: true,
            streetViewControl: false,
            fullscreenControl: false,
            clickableIcons: false,
            gestureHandling: 'greedy',
          })
          map.current = m
          if (valid(value)) place(value.lat, value.lng)
          m.addListener('click', (e) => {
            if (disabled) return
            const lat = e.latLng.lat()
            const lng = e.latLng.lng()
            place(lat, lng)
            onChangeRef.current({ lat: round(lat), lng: round(lng) })
          })
          clean = () => { maps.event.clearInstanceListeners(m); map.current = null; marker.current = null }
        })
        .catch(() => { if (alive) initLeaflet() })
    } else {
      initLeaflet()
    }

    return () => { alive = false; clean() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // the saved pin arrives after the form loads, or is removed
  useEffect(() => {
    if (!map.current) return
    if (valid(value)) {
      const cur = mode.current === 'google' ? marker.current?.getPosition() : marker.current?.getLatLng()
      const curLat = typeof cur?.lat === 'function' ? cur.lat() : cur?.lat
      const curLng = typeof cur?.lng === 'function' ? cur.lng() : cur?.lng
      if (curLat == null || round(curLat) !== round(value.lat) || round(curLng) !== round(value.lng)) place(value.lat, value.lng, 15)
    } else if (marker.current) {
      if (mode.current === 'google') marker.current.setMap(null)
      else marker.current.remove()
      marker.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng])

  // only the answer for the latest place counts
  const fillAddress = async (lat, lng) => {
    if (!onAddress) return
    const mine = ++lookup.current
    const found = await addressAt(round(lat), round(lng))
    if (mine !== lookup.current) return
    if (found) onAddress(found)
    else setNote('The pin is set, but its address could not be read. Please type it in.')
  }

  // shared helper: drop a pin and update parent
  const applyHit = (lat, lng, label) => {
    place(lat, lng, 16)
    onChange({ lat: round(lat), lng: round(lng) })
    if (label) setQuery(label)
    setOptions([])
    setOpen(false)
    setNote('')
    token.current = null
    fillAddress(lat, lng)
  }

  // pick an autocomplete suggestion (needs an extra geocode call to resolve lat/lng)
  const pickOption = async (option) => {
    setBusy('search'); setNote('')
    try {
      const hit = await option.pick()
      applyHit(hit.lat, hit.lng, hit.label)
    } catch { setNote('Could not read that place. Try another or tap the map.') }
    finally { setBusy('') }
  }

  const search = async (e) => {
    e?.preventDefault?.()
    const q = query.trim()
    if (!q) return
    // if a suggestion is showing, pick the first one
    if (options.length > 0) return pickOption(options[0])
    setBusy('search'); setNote('')
    try {
      if (hasMapsKey()) {
        try {
          const list = await searchPlaces(q)
          if (list[0]) { const hit = await list[0].pick(); applyHit(hit.lat, hit.lng, hit.label); return }
          const geo = await geocodeText(q)
          if (geo) { applyHit(geo.lat, geo.lng, geo.label); return }
          setNote('Nothing found. Try a nearby landmark or tap the map.'); return
        } catch { /* fall through to Nominatim */ }
      }
      // Nominatim fallback
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } })
      const hit = (await res.json())[0]
      if (!hit) setNote('Nothing found. Try a nearby landmark or tap the map.')
      else applyHit(hit.lat, hit.lon)
    } catch {
      setNote('Search is not available right now. Tap the map to place the pin.')
    } finally { setBusy('') }
  }

  const locate = () => {
    if (!navigator.geolocation) return setNote('This device cannot share its location.')
    setBusy('locate'); setNote('')
    navigator.geolocation.getCurrentPosition(
      (pos) => { place(pos.coords.latitude, pos.coords.longitude, 17); onChange({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude) }); setBusy(''); fillAddress(pos.coords.latitude, pos.coords.longitude) },
      () => { setNote('Could not get your location. Allow location access, or tap the map.'); setBusy('') },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const btn = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer'
  return (
    <div className={full ? 'fixed inset-0 z-[3000] flex flex-col gap-2.5 bg-white p-3 sm:p-5' : 'space-y-2.5'}>
      {full && (
        <>
          <BackToClose onClose={() => setFull(false)} />
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <div className="flex items-center gap-2">
            <PinIcon className="h-5 w-5 text-sky-600" />
            <span className="text-sm sm:text-base font-semibold text-slate-900">Pin Your Villa On The Map</span>
          </div>
          <button
            type="button"
            onClick={() => setFull(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 cursor-pointer"
          >
            <Check className="h-4 w-4" /> Done
          </button>
        </div>
        </>
      )}

      {!disabled && (
        <div ref={searchBox} className="relative">
          <div className="flex gap-2">
            <input
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(e) } }}
              placeholder="Search your villa's area or landmark"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-300 focus:border-sky-500"
            />
            <button type="button" onClick={search} className={btn} disabled={busy === 'search'}>
              {busy === 'search' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
            </button>
          </div>
          {open && options.length > 0 && (
            <ul className="absolute left-0 right-0 top-full z-[1200] mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
              {options.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => pickOption(o)} className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 cursor-pointer flex items-start gap-2.5">
                    <PinIcon className="h-4 w-4 mt-0.5 shrink-0 text-sky-600" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">{o.main}</span>
                      {o.secondary && <span className="block truncate text-xs text-slate-500">{o.secondary}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className={`relative w-full ${full ? 'flex-1 min-h-[320px]' : 'h-72'}`}>
        <div ref={box} className="relative z-0 h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100" />
        <button
          type="button"
          onClick={() => setFull(!full)}
          title={full ? 'Close Full Screen Map' : 'Open Full Screen Map'}
          aria-label={full ? 'Close Full Screen Map' : 'Open Full Screen Map'}
          className={`${roundBtn} z-10 right-2 top-2`}
        >
          {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {!disabled && <button type="button" className={btn} onClick={locate} disabled={busy === 'locate'}>{busy === 'locate' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />} Use My Location</button>}
        {!disabled && valid(value) && <button type="button" className={`${btn} !text-red-600`} onClick={() => onChange(null)}><Trash2 className="h-4 w-4" /> Remove Pin</button>}
        <button type="button" className={btn} onClick={() => setFull(!full)}>
          {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          {full ? 'Exit Full Screen' : 'Full Map'}
        </button>
        {valid(value) && (
          <a
            href={googleMapsLink(value)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btn} !text-sky-600`}
            title="Open in Google Maps"
          >
            <ExternalLink className="h-4 w-4" /> Google Maps
          </a>
        )}
        <span className="flex items-center gap-1 text-xs text-slate-500"><PinIcon className="h-3.5 w-3.5" />{valid(value) ? `Pinned At ${round(value.lat)}, ${round(value.lng)}` : 'Tap The Map To Drop Your Pin, Then Drag It To Fine-Tune.'}</span>
      </div>
      {note && <p className="text-xs text-amber-700">{note}</p>}
    </div>
  )
}
