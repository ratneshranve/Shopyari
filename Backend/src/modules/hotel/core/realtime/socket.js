import { Server } from 'socket.io'
import mongoose from 'mongoose'
import { env } from '../../config/env.js'
import { resolveClaims } from '../auth/bridge.js'
import { ROLES } from '../roles/roles.js'

// Real-time push (Socket.IO). It only tells open screens that something changed; MongoDB and the REST API stay the
// source of truth, and a booking never depends on a message arriving. Clients cannot send data to the server except
// the one villa-watch request below, so a booking status or a payment result can never come from a browser.
//
// Every connection must carry a valid access token. The server alone decides the rooms a socket joins:
//   user_<id> (guest) | owner_<id> (host) | admin_<id> and admins (staff), and, on request, villa_<id> for a guest.

let io = null
export const getIo = () => io

const KIND = { [ROLES.USER]: 'user', [ROLES.HOTEL]: 'owner', [ROLES.ADMIN]: 'admin' }
export const roomFor = (kind, id) => `${kind}_${id}`

const refuse = (message) => Object.assign(new Error(message), { data: { code: message } })

// The token alone is not enough: the sign-in it belongs to must still be active (not logged out, not ended by the admin)
async function signInIsAlive(kind, claims) {
  if (claims.bridged) return true // checked by resolveClaims against the Shopyari account
  if (kind === 'admin') {
    const { default: Admin } = await import('../../modules/admin/models/Admin.model.js')
    const admin = await Admin.findById(claims.id).select('status sessionVersion').lean()
    return Boolean(admin) && admin.status === 'Active' && (admin.sessionVersion || 0) === (claims.sv ?? 0)
  }
  if (!/^[a-f\d]{24}$/i.test(String(claims.sid || ''))) return false
  const [Model, field] = kind === 'user'
    ? [(await import('../../modules/user/models/UserSession.model.js')).default, 'user']
    : [(await import('../../modules/hotel/models/OwnerSession.model.js')).default, 'owner']
  return Boolean(await Model.exists({ _id: claims.sid, [field]: claims.id, revokedAt: null, expiresAt: { $gt: new Date() } }))
}

export function initSocket(httpServer) {
  if (io) return io
  io = new Server(httpServer, {
    path: '/hotel-socket', // Shopyari's own Socket.IO uses the default /socket.io
    cors: { origin: env.corsOrigin, credentials: true },
    serveClient: false,
    maxHttpBufferSize: 1e4, // nothing large is ever expected from a browser
  })

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token
    if (!token || typeof token !== 'string') return next(refuse('unauthorized'))
    try {
      const claims = await resolveClaims(token)
      if (!claims) return next(refuse('unauthorized'))
      const kind = KIND[claims.role]
      if (!kind || !mongoose.isValidObjectId(claims.id)) return next(refuse('forbidden'))
      if (!(await signInIsAlive(kind, claims))) return next(refuse('session ended'))
      socket.data.auth = { id: String(claims.id), kind, sid: String(claims.sid || ''), exp: claims.exp }
      next()
    } catch (err) {
      next(refuse(err?.name === 'TokenExpiredError' ? 'jwt expired' : 'unauthorized'))
    }
  })

  io.on('connection', (socket) => {
    const { id, kind, sid, exp } = socket.data.auth
    socket.join(roomFor(kind, id))
    if (sid) socket.join(`sid_${sid}`)
    if (kind === 'admin') socket.join('admins')

    // A login that expires ends the connection; the app renews its token and reconnects with the new one
    const expiry = setTimeout(() => socket.disconnect(true), Math.max(1000, exp * 1000 - Date.now()))
    expiry.unref?.()
    socket.on('disconnect', () => clearTimeout(expiry))

    // A guest follows the calendar of the one villa they are booking. Nothing private travels in that room.
    socket.on('watch_villa', async (villaId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      if (kind !== 'user' || !mongoose.isValidObjectId(villaId)) return reply({ ok: false })
      try {
        const { default: Hotel } = await import('../../models/Hotel.model.js')
        if (!(await Hotel.exists({ _id: villaId, status: 'Active' }))) return reply({ ok: false })
        for (const room of socket.rooms) if (room.startsWith('villa_')) socket.leave(room)
        socket.join(roomFor('villa', String(villaId)))
        reply({ ok: true })
      } catch {
        reply({ ok: false })
      }
    })
    socket.on('unwatch_villa', () => {
      for (const room of socket.rooms) if (room.startsWith('villa_')) socket.leave(room)
    })
  })

  return io
}

// A sign-in ended (logout): its open connections close at once
export async function disconnectSession(sid) {
  try { await io?.in(`sid_${sid}`).disconnectSockets(true) } catch (err) { console.error('Realtime disconnect failed:', err.message) }
}

// All of an account's connections close, except those of one sign-in that stays (log out other devices)
export async function disconnectAccount(kind, id, exceptSid = '') {
  try {
    if (!io) return
    for (const socket of await io.in(roomFor(kind, String(id))).fetchSockets()) {
      if (!exceptSid || socket.data.auth?.sid !== String(exceptSid)) socket.disconnect(true)
    }
  } catch (err) { console.error('Realtime disconnect failed:', err.message) }
}

export function closeSocket() {
  const current = io
  io = null
  return current ? new Promise((resolve) => current.close(resolve)) : Promise.resolve()
}
