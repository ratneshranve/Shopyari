// The finished Home page answer is kept for a short while (see user/controllers/home.controller.js). Anything that can change what
// the Home page shows calls forgetHome(), so the next guest gets a fresh one at once instead of waiting for the time limit.
export const HOME_TTL_MS = 30 * 1000
let state = { at: 0, data: null, pending: null }
export const homeCache = () => state
export const setHomeCache = (next) => { state = next }
export const forgetHome = () => { state = { at: 0, data: null, pending: null } }
