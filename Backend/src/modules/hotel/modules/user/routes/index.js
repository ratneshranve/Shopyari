import { Router } from 'express5'
import { authenticate, authorize } from '../../../core/auth/auth.middleware.js'
import { ROLES } from '../../../core/roles/roles.js'
import { rateLimit } from '../../../core/security/rateLimit.js'
import { normalizePhone } from '../services/otp.service.js'
import { requireActiveSession } from '../services/session.service.js'
import { pushRouter } from '../../../core/push/push.routes.js'
import { deleteOne as deleteNotification } from '../../../core/notifications/inbox.routes.js'

import * as auth from '../controllers/auth.controller.js'
import * as home from '../controllers/home.controller.js'
import * as villa from '../controllers/villa.controller.js'
import * as search from '../controllers/search.controller.js'
import * as profile from '../controllers/profile.controller.js'
import * as activity from '../controllers/activity.controller.js'
import * as booking from '../controllers/booking.controller.js'
import * as wallet from '../controllers/wallet.controller.js'
import * as referral from '../controllers/referral.controller.js'
import { handlers as chatHandlers, startForVilla } from '../../chat/chat.controller.js'

const router = Router()

// Login endpoints are limited per IP, and OTP requests / attempts per phone number as well
const MINUTE = 60 * 1000
const phoneKey = (req) => `${req.path}:${normalizePhone(req.body?.phone) || req.ip}`
const authIpLimit = rateLimit({ windowMs: 15 * MINUTE, max: 60, message: 'Too many attempts. Please try again in a few minutes.' })
const otpSendLimit = rateLimit({ windowMs: 10 * MINUTE, max: 8, key: phoneKey, message: 'Too many OTP requests for this number. Please try again in a few minutes.' })
const otpVerifyLimit = rateLimit({ windowMs: 15 * MINUTE, max: 15, key: phoneKey, message: 'Too many attempts. Please try again in a few minutes.' })
const quoteLimit = rateLimit({ windowMs: MINUTE, max: 60 })
const chatLimit = rateLimit({ windowMs: MINUTE, max: 30, key: (req) => 'chat:' + (req.auth?.id || req.ip), message: 'You are sending messages too fast. Please wait a moment.' })
const bookingLimit = rateLimit({ windowMs: 10 * MINUTE, max: 30, key: (req) => 'booking:' + (req.auth?.id || req.ip), message: 'Too many booking attempts. Please try again in a few minutes.' })

// Public routes
router.get('/auth/config', auth.getAuthConfig)
// Guests sign in with their Shopyari account; these Zomzo Hotel sign-in endpoints are not used
const shopyariSignIn = (req, res) => res.status(410).json({ success: false, message: 'Sign in with your Shopyari account' })
router.post('/auth/send-otp', shopyariSignIn)
router.post('/auth/verify-otp', shopyariSignIn)
router.post('/auth/register', shopyariSignIn)
router.post('/auth/refresh', shopyariSignIn)
router.post('/auth/logout', (req, res) => res.json({ success: true }))

router.get('/home', home.getHome)
router.get('/villas', search.searchVillas)
router.get('/villas/filters', search.villaFilters)
router.get('/villas/nearby', quoteLimit, search.nearbyVillas)
router.get('/villas/:id', villa.getVilla)
router.get('/villas/:id/availability', booking.villaAvailability)
router.post('/bookings/quote', quoteLimit, booking.quote)
router.post('/bookings/coupon-check', quoteLimit, booking.couponCheck)
router.get('/search/suggestions', search.suggestions)
router.get('/destinations', search.destinations)
router.get('/offers', search.offers)
router.get('/support', activity.supportInfo)
router.get('/referral/check/:code', quoteLimit, referral.checkCode)

// Signed-in guest routes (the token must belong to a session that is still active)
const guest = [authenticate, authorize(ROLES.USER), requireActiveSession]

router.use('/push', ...guest, pushRouter('USER'))
router.get('/auth/me', ...guest, auth.me)
router.get('/auth/sessions', ...guest, auth.sessions)
router.delete('/auth/sessions/:sessionId', ...guest, auth.revokeSession)
router.post('/auth/logout-all', ...guest, auth.logoutAll)

const chat = chatHandlers('USER')
router.get('/chats', ...guest, chat.list)
router.get('/chats/unread-count', ...guest, chat.unread)
router.post('/villas/:id/chat', ...guest, startForVilla)
router.get('/chats/:id', ...guest, chat.get)
router.post('/chats/:id/read', ...guest, chat.read)
router.post('/chats/:id/messages', ...guest, chatLimit, chat.send)

router.get('/profile', ...guest, profile.getProfile)
router.patch('/profile', ...guest, profile.updateProfile)
router.get('/profile/billing', ...guest, profile.getBilling)
router.put('/profile/billing', ...guest, profile.updateBilling)
router.get('/profile/preferences', ...guest, profile.getPreferences)
router.put('/profile/preferences', ...guest, profile.updatePreferences)
router.delete('/account', ...guest, profile.deleteAccount)

router.get('/guests', ...guest, profile.listGuests)
router.post('/guests', ...guest, profile.addGuest)
router.put('/guests/:guestId', ...guest, profile.updateGuest)
router.delete('/guests/:guestId', ...guest, profile.removeGuest)

router.get('/wishlist', ...guest, profile.getWishlist)
router.put('/wishlist/:villaId', ...guest, profile.addToWishlist)
router.delete('/wishlist/:villaId', ...guest, profile.removeFromWishlist)

router.get('/notifications', ...guest, activity.listNotifications)
router.get('/notifications/unread-count', ...guest, activity.unreadCount)
router.post('/notifications/read-all', ...guest, activity.markAllNotificationsRead)
router.post('/notifications/:id/read', ...guest, activity.markNotificationRead)
router.delete('/notifications/:id', ...guest, deleteNotification('USER'))

router.get('/support/tickets', ...guest, activity.listTickets)
router.post('/support/tickets', ...guest, activity.createTicket)

router.get('/bookings', ...guest, booking.list)
router.post('/bookings', ...guest, bookingLimit, booking.create)
router.get('/bookings/:id', ...guest, booking.getOne)
router.get('/bookings/:id/invoice', ...guest, booking.invoice)
router.post('/bookings/:id/cancel', ...guest, booking.cancel)
router.get('/bookings/:id/addons', ...guest, booking.addOns)
router.post('/bookings/:id/addons', ...guest, bookingLimit, booking.requestExtra)
router.post('/bookings/:id/addons/:addOnId/cancel', ...guest, booking.cancelExtra)
router.get('/referral', ...guest, referral.summary)
router.get('/wallet', ...guest, wallet.getWallet)
router.get('/wallet/transactions', ...guest, wallet.transactions)
router.get('/wallet/withdrawals', ...guest, wallet.withdrawals)
router.post('/wallet/withdrawals', ...guest, bookingLimit, wallet.createWithdrawal)
router.post('/wallet/withdrawals/:id/cancel', ...guest, bookingLimit, wallet.cancelWithdrawal)
router.post('/bookings/:id/pay', ...guest, bookingLimit, booking.pay)
router.post('/bookings/:id/pay-balance', ...guest, bookingLimit, booking.payBalance)
router.post('/bookings/:id/payment/verify', ...guest, bookingLimit, booking.verifyPayment)
router.post('/bookings/:id/payment/mock', ...guest, bookingLimit, booking.mockPayment)
router.post('/bookings/:bookingId/review', ...guest, activity.createReview)
router.get('/reviews', ...guest, activity.listMyReviews)
router.delete('/reviews/:id', ...guest, activity.deleteMyReview)

router.get('/ping', ...guest, (req, res) => {
  res.json({ success: true, module: 'user' })
})

export default router
