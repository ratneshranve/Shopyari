import { resolveClaims } from './bridge.js'

/**
 * Zomzo Hotel runs inside Shopyari. A request is signed in by:
 *   - a Shopyari customer token (role USER)  -> a hotel guest with the same account id
 *   - a Shopyari admin token (role ADMIN)    -> the hotel admin pages, as the main admin
 *   - a Shopyari employee token (EMPLOYEE)  -> the hotel admin pages their Shopyari role allows (bridge.js)
 *   - a Hotel Partner token (role 'hotel')   -> the owner panel (its own OTP sign-in, see modules/hotel)
 */
export async function authenticate(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ success: false, message: 'Unauthorized' })
  try {
    req.auth = await resolveClaims(token)
    if (!req.auth) return res.status(401).json({ success: false, message: 'Invalid or expired token' })
    next()
  } catch (err) {
    if (err?.status) return res.status(err.status).json({ success: false, message: err.message })
    res.status(401).json({ success: false, message: 'Invalid or expired token' })
  }
}

export const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.auth?.role)
    ? next()
    : res.status(403).json({ success: false, message: 'Forbidden' })
