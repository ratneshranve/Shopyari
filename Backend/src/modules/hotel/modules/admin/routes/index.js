import { Router } from 'express5'
import { authenticate, authorize } from '../../../core/auth/auth.middleware.js'
import { ROLES } from '../../../core/roles/roles.js'
import { createResourceRouter } from '../services/resource.factory.js'
import { resources } from '../services/resources.config.js'
import * as auth from '../controllers/auth.controller.js'
import * as settings from '../controllers/settings.controller.js'
import { getDashboardStats } from '../controllers/dashboard.controller.js'
import * as reports from '../controllers/reports.controller.js'
import * as broadcast from '../controllers/broadcast.controller.js'
import * as pages from '../controllers/pages.controller.js'
import * as home from '../controllers/home.controller.js'
import * as hotelDetails from '../controllers/hotelDetails.controller.js'
import * as market from '../controllers/marketplace.controller.js'
import ownerAssist from './ownerAssist.routes.js'
import * as refundPolicy from '../controllers/refundPolicy.controller.js'
import { addOnOrders } from '../../user/services/addonRequest.service.js'
import * as verification from '../controllers/verification.controller.js'
import * as withdrawals from '../controllers/withdrawals.controller.js'
import * as commission from '../controllers/commission.controller.js'
import { badges, markSeen } from '../controllers/badges.controller.js'
import * as calendarConflicts from '../controllers/calendarConflicts.controller.js'
import { pushRouter } from '../../../core/push/push.routes.js'
import { inboxRouter } from '../../../core/notifications/inbox.routes.js'
import { requireSuperAdmin } from '../services/superAdmin.middleware.js'
import { requireAdminSession } from '../services/adminSession.middleware.js'
import { requirePermission } from '../services/permission.middleware.js'

const router = Router()

// Each CMS page has its own permission, e.g. 'about' -> 'pages_social_media.about'
const requirePagePermission = (req, res, next) => {
  const base = String(req.params.key).split('_')[0].replace(/[^a-z]/gi, '') // 'terms_hotel' -> 'terms'
  return requirePermission(`pages_social_media.${base}`)(req, res, next)
}

// Public
// Admins sign in with their Shopyari admin account
router.post('/auth/login', (req, res) => res.status(410).json({ success: false, message: 'Sign in with your Shopyari account' }))

// Everything below needs a valid admin token
router.use(authenticate, authorize(ROLES.ADMIN), requireAdminSession)

router.get('/ping', (req, res) => res.json({ success: true, module: 'admin' }))
router.get('/auth/me', auth.me)
router.post('/auth/logout', auth.logout)
router.use('/push', pushRouter('ADMIN'))
router.use('/notifications', inboxRouter('ADMIN'))
router.patch('/auth/profile', auth.updateProfile)
router.post('/auth/change-password', auth.changePassword)

router.get('/dashboard/stats', getDashboardStats)
router.get('/badges', badges)
router.post('/badges/seen', markSeen)

// Settings & System
router.get('/settings', requirePermission('system_settings.business'), settings.getSettings)
router.put('/settings', requirePermission('system_settings.business'), settings.updateSettings)
router.get('/settings/toggles', requirePermission('system_settings.partner_signups'), settings.getToggles)
router.patch('/settings/toggles', requirePermission('system_settings.partner_signups'), settings.updateToggles)
router.get('/broadcasts/recipients', requirePermission('system_settings.broadcast'), broadcast.recipients)
router.get('/broadcasts', requirePermission('system_settings.broadcast'), broadcast.list)
router.post('/broadcasts', requirePermission('system_settings.broadcast'), broadcast.create)
router.delete('/broadcasts/:id', requirePermission('system_settings.broadcast'), broadcast.remove)

// Pages & CMS
router.get('/auth-pages', requirePermission('home_management.auth_pages'), settings.getAuthPages)
router.put('/auth-pages', requirePermission('home_management.auth_pages'), settings.updateAuthPages)
router.get('/home-page', requirePermission('home_management.home_page'), home.getHomePage)
router.put('/home-page', requirePermission('home_management.home_page'), home.updateHomePage)
// Add-ons asked for during stays (paid to the host in cash, no commission)
router.get('/addon-orders', requirePermission('bookings'), async (req, res) => res.json({ success: true, data: await addOnOrders({ status: req.query.status, page: req.query.page }) }))
router.get('/refund-policy', requirePermission('system_settings.booking_rules'), refundPolicy.getRefundPolicy)
router.put('/refund-policy', requirePermission('system_settings.booking_rules'), refundPolicy.saveRefundPolicy)
router.get('/pages/:key', requirePagePermission, pages.getAdminPage)
router.put('/pages/:key', requirePagePermission, pages.updateAdminPage)

// Villas & Partners
router.use(ownerAssist) // before /owners/:id, so /owners/lookup is not read as an owner id
router.get('/hotels/:id/details', requirePermission('villas.approvals', 'villas.all'), hotelDetails.getDetails)
router.put('/hotels/:id/details', requirePermission('villas.approvals', 'villas.all'), hotelDetails.updateDetails)
router.get('/hotels/:id/listing', requirePermission('villas.approvals', 'villas.all'), market.listingInfo)
router.post('/hotels/:id/listing', requirePermission('villas.approvals', 'villas.all'), market.reviewListing)
router.get('/verifications', requirePermission('villas.approvals', 'villas.all'), verification.list)
router.post('/verifications/:id', requirePermission('villas.approvals', 'villas.all'), verification.review)
router.get('/owners', requirePermission('villas.owners'), market.listOwners)
router.get('/owners/:id', requirePermission('villas.owners'), market.getOwner)
router.post('/owners/:id/kyc', requirePermission('villas.owners'), market.reviewKyc)
router.patch('/owners/:id/status', requirePermission('villas.owners'), market.setOwnerStatus)

// Bookings
router.post('/bookings/:id/cancel', requirePermission('bookings'), market.cancelAsAdmin)
router.get('/calendar-conflicts', requirePermission('bookings'), calendarConflicts.list)
router.post('/calendar-conflicts/:id/resolve', requirePermission('bookings'), calendarConflicts.resolve)
router.get('/bookings/:id/payments', requirePermission('bookings'), market.bookingPayments)

// Reports
router.get('/reports/daily-sales', requirePermission('reports.overview'), reports.dailySales)
router.get('/reports/transactions', requirePermission('reports.transactions'), reports.transactions)
router.get('/reports/bookings', requirePermission('reports.bookings'), reports.bookings)
router.get('/reports/tax', requirePermission('reports.transactions'), reports.tax)
router.get('/reports/tax/:hotelId', requirePermission('reports.transactions'), reports.taxDetail)
router.get('/reports/admin-earnings', requirePermission('reports.transactions'), reports.adminEarnings)
router.get('/reports/cancellations', requirePermission('reports.cancellations'), reports.cancellations)
router.get('/reports/hotels', requirePermission('reports.partners'), reports.hotelPerformance)
router.get('/reports/hotel-payouts', requirePermission('reports.partners'), reports.hotelPayouts)
router.get('/reports/customers', requirePermission('reports.customers'), reports.topCustomers)
router.get('/reports/feedback', requirePermission('reports.customers'), reports.feedback)

// Transactions & Withdrawals
router.get('/commission', requirePermission('reports.commission'), commission.overview)
router.get('/withdrawals', requirePermission('transactions.withdrawals'), withdrawals.list)
router.get('/withdrawals/:id/bank', requirePermission('transactions.withdrawals'), withdrawals.revealBank)
router.post('/withdrawals/:id/paid', requirePermission('transactions.withdrawals'), withdrawals.markPaid)
router.post('/withdrawals/:id/reject', requirePermission('transactions.withdrawals'), withdrawals.reject)

router.get('/audit-logs', requireSuperAdmin, market.auditLogs)

// Developer tools: super admin only
// Environment, upload storage and data tools live in Shopyari's developer panel, not here

// Sub-admins: Super admin only
router.post('/sub-admins/:id/reset-password', requireSuperAdmin, auth.resetSubAdminPassword)
router.use('/sub-admins', requireSuperAdmin)

const RESOURCE_PERMISSIONS = {
  bookings: ['bookings'],
  hotels: ['villas.approvals', 'villas.all'],
  amenities: ['villas.amenities'],
  locations: ['villas.locations'],
  'property-types': ['villas.property_types'],
  'group-types': ['villas.group_types'],
  'add-ons': ['villas.add_ons'],
  customers: ['customers.customers'],
  reviews: ['customers.reviews'],
  coupons: ['promotions.coupons'],
  banners: ['promotions.banners'],
  payments: ['transactions.payments'],
  'support-tickets': ['support.tickets'],
  'chat-flags': ['support.tickets'],
}

for (const [segment, config] of Object.entries(resources)) {
  const perm = RESOURCE_PERMISSIONS[segment]
  if (perm) {
    router.use(`/${segment}`, requirePermission(...perm), createResourceRouter(config))
  } else {
    router.use(`/${segment}`, createResourceRouter(config))
  }
}

export default router
