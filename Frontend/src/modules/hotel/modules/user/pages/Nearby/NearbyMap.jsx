import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps } from '@hotelapp/shared/utils/googleMaps.js'

// Google Map of the villas near a place: the search radius, the guest's spot and a price pin for every villa.
// PRIVACY: pins are drawn at each villa's PUBLIC map point (the centre of its ~1 km circle), never at the real pin.
const BRAND = '#003B97'
const short = (price) => (price >= 100000 ? `₹${(price / 100000).toFixed(price % 100000 ? 1 : 0)}L` : price >= 1000 ? `₹${(price / 1000).toFixed(price % 1000 ? 1 : 0)}k` : `₹${price}`)

// A price bubble drawn as an SVG, so it never depends on an image file
function bubble(maps, text, active) {
  const w = Math.max(54, text.length * 8 + 18)
  const fill = active ? BRAND : '#fff'
  const ink = active ? '#fff' : BRAND
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="36"><rect x="1" y="1" rx="15" ry="15" width="${w - 2}" height="27" fill="${fill}" stroke="${BRAND}" stroke-width="2"/><text x="${w / 2}" y="19.5" font-family="Arial,sans-serif" font-size="12" font-weight="700" text-anchor="middle" fill="${ink}">${text}</text><path d="M${w / 2 - 5} 27 L${w / 2} 34 L${w / 2 + 5} 27 Z" fill="${fill}" stroke="${BRAND}" stroke-width="2"/></svg>`
  return { url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`, scaledSize: new maps.Size(w, 36), anchor: new maps.Point(w / 2, 36) }
}

export default function NearbyMap({ origin, radiusKm, villas, selectedId, onSelect, className = 'h-[420px]' }) {
  const box = useRef(null)
  const mapRef = useRef(null)
  const layers = useRef([])
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  // the map itself, once
  useEffect(() => {
    let alive = true
    loadGoogleMaps()
      .then(async (maps) => {
        if (!alive || !box.current) return
        await maps.importLibrary('maps')
        mapRef.current = new maps.Map(box.current, { center: { lat: origin.lat, lng: origin.lng }, zoom: 9, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, clickableIcons: false, gestureHandling: 'greedy' })
        setReady(true)
      })
      .catch((err) => alive && setError(err.message || 'Could not load the map.'))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // what is drawn on it: redrawn whenever the place, radius, villas or the chosen villa change
  useEffect(() => {
    const map = mapRef.current
    const maps = window.google?.maps
    if (!ready || !map || !maps) return
    layers.current.forEach((l) => l.setMap(null))
    layers.current = []
    const center = { lat: origin.lat, lng: origin.lng }
    const circle = new maps.Circle({ map, center, radius: radiusKm * 1000, strokeColor: BRAND, strokeOpacity: 0.7, strokeWeight: 1.5, fillColor: BRAND, fillOpacity: 0.05, clickable: false })
    const me = new maps.Marker({ map, position: center, title: 'Your place', zIndex: 2, icon: { path: maps.SymbolPath.CIRCLE, scale: 8, fillColor: '#2563EB', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 3 } })
    layers.current.push(circle, me)
    for (const v of villas) {
      if (!v.approxGeo) continue
      const marker = new maps.Marker({ map, position: { lat: v.approxGeo.lat, lng: v.approxGeo.lng }, title: v.name, icon: bubble(maps, v.price ? short(v.price) : 'Villa', v.id === selectedId), zIndex: v.id === selectedId ? 10 : 1 })
      marker.addListener('click', () => onSelect?.(v.id))
      layers.current.push(marker)
    }
    map.fitBounds(circle.getBounds(), 24)
  }, [ready, origin.lat, origin.lng, radiusKm, villas, selectedId, onSelect])

  if (error) return <div className={`flex items-center justify-center rounded-xl border bg-white p-6 text-center text-sm text-red-600 ${className}`} style={{ borderColor: '#DCE5F3' }}>{error}</div>
  return <div ref={box} className={`w-full rounded-xl overflow-hidden border bg-[#E5EEFF] ${className}`} style={{ borderColor: '#DCE5F3' }} />
}
