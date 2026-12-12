import Admin from '../models/Admin.model.js'

export const requirePermission = (...required) => async (req, res, next) => {
  try {
    const admin = await Admin.findById(req.auth.id).select('role permissions status').lean()
    if (!admin || admin.status !== 'Active') {
      return res.status(401).json({ success: false, message: 'Admin account not active' })
    }
    // Super admin has full access
    if (admin.role === 'ADMIN') return next()

    const perms = admin.permissions || []
    if (perms.includes('*')) return next()

    const hasAccess = required.some((p) => perms.includes(p))
    if (hasAccess) return next()

    return res.status(403).json({ success: false, message: `Access denied: '${required.join(' or ')}' permission required` })
  } catch (err) {
    next(err)
  }
}
