import { emitToAdmins } from './emit.js'

// Tells open admin screens that a kind of record changed (new guest, new booking, a withdrawal asked for...).
// It runs after the change is saved, whoever made it. Changes that arrive together are sent as one message, and the
// message only names what changed ("bookings"), so the screen reads the fresh rows from the normal API.
const pending = new Set()
let timer = null

function flush() {
  const scopes = [...pending]
  pending.clear()
  timer = null
  emitToAdmins('admin_refresh', { scopes, at: new Date() })
}

const touch = (scope) => {
  pending.add(scope)
  if (!timer) { timer = setTimeout(flush, 300); timer.unref?.() }
}

const HOOKS = ['save', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace', 'deleteOne', 'deleteMany', 'findOneAndDelete']

export function adminLive(schema, { scope }) {
  for (const hook of HOOKS) schema.post(hook, () => touch(scope))
}
