import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'

// What a signed-in guest saw last on a page (their bookings, their favourites), kept in memory while the app is open. Going to
// another page and back then shows it at once and refreshes it in the background, instead of a skeleton every time.
// It belongs to one sign-in: signing out, or another account signing in, clears it, so nobody ever sees someone else's list.
let owner = null
const seen = new Map()

const who = () => useAuthStore.getState().token || null
const sync = () => { const now = who(); if (now !== owner) { seen.clear(); owner = now } }
useAuthStore.subscribe(sync)

export function remember(key, value) {
  sync()
  if (owner) seen.set(key, value)
  return value
}

export function recall(key) {
  sync()
  return owner && seen.has(key) ? seen.get(key) : null
}

export const forget = (key) => seen.delete(key)
export const forgetAll = () => seen.clear()
