import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// The place the guest searches from on the Nearby tab (their position or a place they typed), remembered on this device.
// place: { lat, lng, label, source: 'gps' | 'search' } or null.
export const useMyPlace = create(
  persist(
    (set) => ({
      place: null,
      setPlace: (place) => set({ place: place && Number.isFinite(place.lat) && Number.isFinite(place.lng) ? { lat: place.lat, lng: place.lng, label: String(place.label || '').slice(0, 120), source: place.source || 'search' } : null }),
      clearPlace: () => set({ place: null }),
    }),
    { name: 'ovistays-my-place' }
  )
)
