import { io } from 'socket.io-client'
import { useAuthStore } from '@hotelapp/core/auth/auth.store.js'
import { API_ORIGIN } from '@hotelapp/services/api/config.js'
import { refreshAccessToken } from '@hotelapp/services/api/axios.js'

// The one live connection of this browser tab. It tells open screens that something changed (a booking request, an
// answer, a payment, the calendar); the data itself always comes from the REST API, so nothing breaks when this is
// offline. Screens listen with subscribe() (or the useSocketEvent hook) and never open a socket of their own.

const URL = import.meta.env.VITE_SOCKET_URL || API_ORIGIN || (typeof window !== 'undefined' ? window.location.origin : '')

let socket = null
let identity = ''
let recovering = false
let wantedVilla = ''
const listeners = new Map() // event -> Set of handlers
const shown = new Set() // notification ids already put on screen, so the same news never shows twice

export const wasShown = (id) => shown.has(id)
export const markShown = (id) => {
  shown.add(id)
  if (shown.size > 200) shown.delete(shown.values().next().value)
}

export const isConnected = () => Boolean(socket?.connected)

// Handlers survive reconnects and a new login: they are kept here, not on the socket itself
export function subscribe(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set())
  listeners.get(event).add(handler)
  return () => listeners.get(event)?.delete(handler)
}

const dispatch = (event, payload) => listeners.get(event)?.forEach((fn) => { try { fn(payload) } catch (err) { console.error(err) } })

// Who the token belongs to, read from the token itself (the server checks it again on every connection)
function claimsOf(token) {
  try {
    const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(decodeURIComponent(escape(atob(body))))
  } catch {
    return null
  }
}

const expiresSoon = (token) => {
  const exp = claimsOf(token)?.exp
  return !exp || exp * 1000 - Date.now() < 10000
}

// Reconnects with a token that is still valid: a short-lived one is renewed first, like any other request
async function reconnect() {
  if (!socket || recovering) return
  recovering = true
  try {
    const { token, role, refreshToken } = useAuthStore.getState()
    if (!token) return
    if (expiresSoon(token) && (role === 'user' || role === 'admin' || (role === 'hotel' && refreshToken))) await refreshAccessToken().catch(() => {})
    if (useAuthStore.getState().token) socket?.connect()
  } catch {
    // no valid login any more: the app signs the person out through its normal rules
  } finally {
    recovering = false
  }
}

function open(token) {
  const next = io(URL, {
    path: '/hotel-socket', // the Zomzo Hotel channel on the Shopyari server
    autoConnect: false,
    // read at every (re)connect, so a renewed token is picked up
    auth: (cb) => cb({ token: useAuthStore.getState().token }),
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  })
  let first = true
  next.on('connect', () => {
    if (wantedVilla) next.emit('watch_villa', wantedVilla) // rooms are lost when the connection drops
    if (!first) dispatch('socket_reconnected') // anything missed while offline is read again
    first = false
  })
  next.on('connect_error', (err) => { if (err?.message === 'jwt expired') reconnect() })
  next.on('disconnect', (reason) => { if (reason === 'io server disconnect') reconnect() }) // the server ends an expired login
  next.onAny((event, payload) => dispatch(event, payload))
  next.connect()
  return next
}

/** Connects when someone is signed in, switches when the person changes, and closes on sign-out. */
export function syncSocket() {
  const { token } = useAuthStore.getState()
  const claims = token ? claimsOf(token) : null
  const who = claims ? `${claims.role}:${claims.id}` : ''
  if (who === identity) return
  if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null }
  identity = who
  wantedVilla = ''
  if (who) socket = open(token)
}

/** A guest follows one villa's calendar while booking it. */
export function watchVilla(villaId) {
  wantedVilla = villaId || ''
  if (socket?.connected) socket.emit(villaId ? 'watch_villa' : 'unwatch_villa', villaId)
}
