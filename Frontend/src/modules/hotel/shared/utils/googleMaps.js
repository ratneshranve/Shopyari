// Google Maps for the Nearby tab: the Maps JavaScript API, Places (search a place) and Geocoding (an address to a point).
// The key is VITE_GOOGLE_MAPS_API_KEY; restrict it to this website's address in Google Cloud. The script is only loaded on
// the pages that need a map or a place search, never for everybody.

const KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY
export const hasMapsKey = () => Boolean(KEY)

let loading = null
let authFailed = false
if (typeof window !== 'undefined') window.gm_authFailure = () => { authFailed = true } // Google calls this when the key is refused

export const mapsKeyRefused = () => authFailed

/** Loads Google Maps once and gives back `google.maps`. Rejects with a readable message when it cannot. */
export function loadGoogleMaps() {
  if (!KEY) return Promise.reject(new Error('Maps are not set up yet (no Google Maps key).'))
  if (typeof window === 'undefined') return Promise.reject(new Error('Maps need a browser.'))
  if (window.google?.maps?.importLibrary) return Promise.resolve(window.google.maps)
  if (loading) return loading
  loading = new Promise((resolve, reject) => {
    window.__ovistaysMapsReady = () => resolve(window.google.maps)
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(KEY)}&v=weekly&loading=async&language=en&region=IN&callback=__ovistaysMapsReady`
    s.async = true
    s.onerror = () => { loading = null; reject(new Error('Could not load Google Maps. Check your connection.')) }
    document.head.appendChild(s)
  })
  return loading
}

const label = (parts) => parts.filter(Boolean).join(', ')

/**
 * Suggestions for what the guest typed, restricted to India. Each suggestion has `pick()` which returns { lat, lng, label }.
 * Uses the Places API (New); the caller falls back to geocodeText() when this fails (for example the API is not enabled).
 */
export async function searchPlaces(input, sessionToken) {
  const maps = await loadGoogleMaps()
  const { AutocompleteSuggestion } = await maps.importLibrary('places')
  const { suggestions = [] } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input, includedRegionCodes: ['in'], language: 'en', ...(sessionToken ? { sessionToken } : {}) })
  return suggestions.filter((s) => s.placePrediction).slice(0, 6).map((s) => {
    const p = s.placePrediction
    const main = p.mainText?.text || p.text?.text || ''
    const secondary = p.secondaryText?.text || ''
    return {
      id: p.placeId,
      main,
      secondary,
      pick: async () => {
        const place = p.toPlace()
        await place.fetchFields({ fields: ['location', 'displayName', 'formattedAddress'] })
        return { lat: place.location.lat(), lng: place.location.lng(), label: label([main, secondary]) || place.formattedAddress || '' }
      },
    }
  })
}

/** A new session token groups the keystrokes and the final pick into one billed search. */
export async function newSessionToken() {
  const maps = await loadGoogleMaps()
  const { AutocompleteSessionToken } = await maps.importLibrary('places')
  return new AutocompleteSessionToken()
}

/** An address or place name to a point (Geocoding API). Null when Google finds nothing. */
export async function geocodeText(text) {
  const maps = await loadGoogleMaps()
  const { Geocoder } = await maps.importLibrary('geocoding')
  const res = await new Geocoder().geocode({ address: text, region: 'in', componentRestrictions: { country: 'IN' } })
  const hit = res.results?.[0]
  if (!hit) return null
  return { lat: hit.geometry.location.lat(), lng: hit.geometry.location.lng(), label: hit.formatted_address || text }
}

/**
 * The address parts of a point, to fill a form: { address, locality, city, state, pincode, country }.
 * Google first; OpenStreetMap when there is no key or Google refuses. Null when neither can tell.
 */
export async function addressAt(lat, lng) {
  if (hasMapsKey() && !authFailed) {
    try {
      const maps = await loadGoogleMaps()
      const { Geocoder } = await maps.importLibrary('geocoding')
      const hit = (await new Geocoder().geocode({ location: { lat, lng } })).results?.[0]
      if (hit) {
        const pick = (...types) => types.map((t) => hit.address_components.find((c) => c.types.includes(t))?.long_name).find(Boolean) || ''
        return {
          address: hit.formatted_address || '',
          locality: pick('sublocality_level_1', 'sublocality', 'neighborhood'),
          city: pick('locality', 'administrative_area_level_3', 'administrative_area_level_2'),
          state: pick('administrative_area_level_1'),
          pincode: pick('postal_code'),
          country: pick('country'),
        }
      }
    } catch { /* fall through to OpenStreetMap */ }
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } })
    const data = await res.json()
    const a = data.address
    if (!a) return null
    return {
      address: data.display_name || '',
      locality: a.suburb || a.neighbourhood || a.quarter || '',
      city: a.city || a.town || a.village || a.county || a.state_district || '',
      state: a.state || '',
      pincode: String(a.postcode || '').replace(/\s/g, ''),
      country: a.country || '',
    }
  } catch {
    return null
  }
}

/** A short readable name for a point ("Vijay Nagar, Indore"), or '' when Google cannot tell. */
export async function reverseGeocode(lat, lng) {
  try {
    const maps = await loadGoogleMaps()
    const { Geocoder } = await maps.importLibrary('geocoding')
    const res = await new Geocoder().geocode({ location: { lat, lng } })
    const comps = res.results?.[0]?.address_components || []
    const pick = (type) => comps.find((c) => c.types.includes(type))?.long_name
    return label([pick('sublocality_level_1') || pick('sublocality') || pick('neighborhood'), pick('locality') || pick('administrative_area_level_2')]) || res.results?.[0]?.formatted_address || ''
  } catch {
    return ''
  }
}
