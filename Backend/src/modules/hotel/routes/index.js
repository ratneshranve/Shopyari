import { Router } from 'express5'
import adminRoutes from '../modules/admin/routes/index.js'
import userRoutes from '../modules/user/routes/index.js'
import hotelRoutes from '../modules/hotel/routes/index.js'
import paymentRoutes from '../core/payments/payments.routes.js'
import uploadRoutes from '../core/uploads/upload.routes.js'
import settingsRoutes from '../core/settings/settings.routes.js'
import pagesRoutes from '../core/pages/pages.routes.js'
import Settings from '../models/Settings.model.js'
import { currentPolicy, publicPolicy } from '../modules/user/services/refund.policy.js'
import calendarExportRoutes from '../core/calendarSync/export.routes.js'
import { rateLimit } from '../core/security/rateLimit.js'

const router = Router()

// Broad guard against floods; the login routes have tighter limits of their own
router.use(rateLimit({ windowMs: 60 * 1000, max: 600 }))

router.get('/health', (req, res) => res.json({ success: true, status: 'ok' }))
router.use('/admin', adminRoutes)
router.use('/user', userRoutes)
router.use('/hotel', hotelRoutes)
router.use('/payments', paymentRoutes)
router.use('/calendar-sync', calendarExportRoutes) // public, secret-token iCal export
router.use('/uploads', uploadRoutes)
router.use('/settings', settingsRoutes)
// The admin's refund rules as guests see them (shown on the Refund Policy page)
router.get('/refund-policy', async (req, res) => res.json({ success: true, data: publicPolicy(currentPolicy(await Settings.get())) }))
router.use('/pages', pagesRoutes)

export default router
