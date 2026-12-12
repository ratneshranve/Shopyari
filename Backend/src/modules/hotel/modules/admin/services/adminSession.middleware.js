import Admin from '../models/Admin.model.js'

// A signed-in admin route also needs the account to be active and the token to belong to the current sign-in,
// so logging out (or switching the account off) stops an old token at once.
export async function requireAdminSession(req, res, next) {
  const admin = await Admin.findById(req.auth.id).select('status sessionVersion').lean()
  if (!admin || admin.status !== 'Active' || (admin.sessionVersion || 0) !== (req.auth.sv ?? 0)) {
    return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' })
  }
  next()
}
