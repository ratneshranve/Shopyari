import crypto from 'crypto'
import { env } from '../config/env.js'

// The public map shows a circle of PUBLIC_RADIUS_M, not the villa. The circle's centre is moved away from the real spot
// by a distance and direction that come from a keyed hash of the villa id: the same villa always gets the same circle
// (so the map does not wobble between visits), and nobody without the server secret can work out where the real spot is.
// The real spot is always inside the circle, between MIN and MAX of the radius away from its centre.
export const PUBLIC_RADIUS_M = 1000
const MIN_SHIFT = 0.2
const MAX_SHIFT = 0.7
const M_PER_DEG_LAT = 111320

const unit = (bytes, at) => bytes.readUInt32BE(at) / 0x100000000

/** { lat, lng, radiusM } for the public map, or null when the villa has no pin. Never returns the real coordinates. */
export function approximateGeo(hotelId, geo) {
  const [lng, lat] = geo?.coordinates || []
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const h = crypto.createHmac('sha256', String(env.locationSecret)).update(String(hotelId)).digest()
  const distance = (MIN_SHIFT + (MAX_SHIFT - MIN_SHIFT) * unit(h, 0)) * PUBLIC_RADIUS_M
  const angle = 2 * Math.PI * unit(h, 4)
  const dLat = (distance * Math.cos(angle)) / M_PER_DEG_LAT
  const dLng = (distance * Math.sin(angle)) / (M_PER_DEG_LAT * Math.max(Math.cos((lat * Math.PI) / 180), 0.01))
  const round = (n) => Math.round(n * 1e4) / 1e4
  return { lat: round(lat + dLat), lng: round(lng + dLng), radiusM: PUBLIC_RADIUS_M }
}

/** What a stranger may see of a villa's place: area names only, never the street address or pincode. */
export const publicPlace = (h) => [...new Set([h.locality, h.city, h.state].filter(Boolean))].join(', ') || h.city || ''

/** What a guest with a paid, confirmed booking may see: the full address, the exact pin and a directions link. */
export function exactPlace(h) {
  const [lng, lat] = h.geo?.coordinates || []
  const pinned = Number.isFinite(lat) && Number.isFinite(lng)
  const address = [h.address, h.locality, h.city, h.state, h.pincode].filter(Boolean).join(', ')
  return {
    address,
    geo: pinned ? { lat, lng } : null,
    // opens turn-by-turn directions to the pin; without a pin it falls back to the owner's map link, then to the address
    directionsUrl: pinned
      ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
      : h.mapUrl || (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : ''),
  }
}
