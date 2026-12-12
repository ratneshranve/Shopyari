import { Router } from 'express5'
import { authenticate, authorize } from '../../../core/auth/auth.middleware.js'
import { ROLES } from '../../../core/roles/roles.js'
import { rateLimit } from '../../../core/security/rateLimit.js'
import { normalizePhone } from '../../user/services/otp.service.js'
import { requireOwner, requireVerifiedOwner } from '../services/session.service.js'
import { pushRouter } from '../../../core/push/push.routes.js'
import { deleteOne as deleteNotification } from '../../../core/notifications/inbox.routes.js'

import * as auth from '../controllers/auth.controller.js'
import * as profile from '../controllers/profile.controller.js'
import * as villa from '../controllers/villa.controller.js'
import * as calendar from '../controllers/calendar.controller.js'
import * as calSync from '../controllers/calendarSync.controller.js'
import * as booking from '../controllers/booking.controller.js'
import * as dash from '../controllers/dashboard.controller.js'
import * as wallet from '../controllers/wallet.controller.js'
import { handlers as chatHandlers } from '../../chat/chat.controller.js'

const router = Router()

const MINUTE = 60 * 1000
const phoneKey = (req) => `owner:${req.path}:${normalizePhone(req.body?.phone) || req.ip}`
const authIpLimit = rateLimit({ windowMs: 15 * MINUTE, max: 60, key: (req) => `owner-auth:${req.ip}`, message: 'Too many attempts. Please try again in a few minutes.' })
const otpSendLimit = rateLimit({ windowMs: 10 * MINUTE, max: 8, key: phoneKey, message: 'Too many OTP requests for this number. Please try again in a few minutes.' })
const otpVerifyLimit = rateLimit({ windowMs: 15 * MINUTE, max: 15, key: phoneKey, message: 'Too many attempts. Please try again in a few minutes.' })
const ticketLimit = rateLimit({ windowMs: 60 * MINUTE, max: 10, key: (req) => `owner-ticket:${req.auth?.id || req.ip}`, message: 'Too many requests. Please try again later.' })
const walletLimit = rateLimit({ windowMs: 60 * MINUTE, max: 20, key: (req) => `owner-wallet:${req.auth?.id || req.ip}`, message: 'Too many wallet requests. Please try again later.' })
const chatLimit = rateLimit({ windowMs: MINUTE, max: 30, key: (req) => `owner-chat:${req.auth?.id || req.ip}`, message: 'You are sending messages too fast. Please wait a moment.' })
const feedLimit = rateLimit({ windowMs: 60 * MINUTE, max: 30, key: (req) => `owner-feed:${req.auth?.id || req.ip}`, message: 'Too many calendar changes. Please try again later.' })
const syncLimit = rateLimit({ windowMs: 10 * MINUTE, max: 30, key: (req) => `owner-sync:${req.auth?.id || req.ip}`, message: 'Too many sync requests. Please try again in a few minutes.' })
const checkInLimit = rateLimit({ windowMs: 10 * MINUTE, max: 40, key: (req) => `owner-checkin:${req.auth?.id || req.ip}` })

// Public
router.post('/auth/register', authIpLimit, otpSendLimit, auth.register)
router.post('/auth/send-otp', authIpLimit, otpSendLimit, auth.sendOtp)
router.post('/auth/verify-otp', authIpLimit, otpVerifyLimit, auth.verifyOtp)
router.post('/auth/refresh', authIpLimit, auth.refresh)
router.post('/auth/logout', authIpLimit, auth.logout)

router.get('/support', profile.supportInfo)

// Everything below needs a signed-in owner whose session is still active
router.use(authenticate, authorize(ROLES.HOTEL), requireOwner)

router.get('/ping', (req, res) => res.json({ success: true, module: 'hotel' }))
router.use('/push', pushRouter('OWNER'))
router.get('/auth/me', auth.me)
router.post('/auth/logout-all', auth.logoutAll)

router.get('/profile', profile.getProfile)
router.patch('/profile', profile.updateProfile)
router.post('/kyc', profile.submitKyc)

router.get('/notifications', dash.notifications)
router.get('/notifications/unread-count', dash.unreadCount)
router.post('/notifications/read-all', dash.markAllRead)
router.post('/notifications/:id/read', dash.markRead)
router.delete('/notifications/:id', deleteNotification('OWNER'))

const chat = chatHandlers('OWNER')
router.get('/chats', chat.list)
router.get('/chats/unread-count', chat.unread)
router.get('/chats/:id', chat.get)
router.post('/chats/:id/read', chat.read)
router.post('/chats/:id/messages', chatLimit, chat.send)

router.get('/support/tickets', profile.listTickets)
router.post('/support/tickets', ticketLimit, profile.createTicket)

// Only owners an admin has verified get past this point
router.use(requireVerifiedOwner)

router.get('/dashboard', dash.stats)
router.get('/earnings', dash.earnings)
router.get('/wallet', wallet.getWallet)
router.get('/wallet/transactions', wallet.transactions)
router.get('/wallet/withdrawals', wallet.withdrawals)
router.post('/wallet/withdrawals', walletLimit, wallet.createWithdrawal)
router.post('/wallet/withdrawals/:id/cancel', walletLimit, wallet.cancel)
router.put('/wallet/bank', walletLimit, wallet.saveBank)
router.post('/wallet/dues/pay', walletLimit, wallet.payDues)
router.post('/wallet/dues/verify', walletLimit, wallet.verifyDues)
router.post('/wallet/dues/mock', walletLimit, wallet.mockDues)
router.get('/reviews', dash.reviews)
router.get('/amenities', villa.amenities)
router.get('/locations', villa.locations)
router.get('/cities', villa.cities)
router.get('/property-types', villa.propertyTypes)
router.get('/group-types', villa.groupTypes)
router.get('/add-ons', villa.addOns)
router.get('/villas', villa.list)
router.post('/villas', villa.create)
router.get('/villas/:id', villa.get)
router.patch('/villas/:id', villa.update)
router.delete('/villas/:id', villa.remove)
router.post('/villas/:id/submit', villa.submit)
router.post('/villas/:id/verification', villa.submitVerification)
router.post('/villas/:id/active', villa.setActive)

router.get('/villas/:id/calendar', calendar.getCalendar)
router.post('/villas/:id/blocks', calendar.createBlock)
router.delete('/villas/:id/blocks/:blockId', calendar.removeBlock)
router.get('/villas/:id/price-rules', calendar.listRules)
router.post('/villas/:id/price-rules', calendar.createRule)
router.patch('/villas/:id/price-rules/:ruleId', calendar.updateRule)
router.delete('/villas/:id/price-rules/:ruleId', calendar.removeRule)

// Calendar sync: import other platforms' calendars, export ours, review double bookings
router.get('/calendar-feeds', calSync.listFeeds)
router.post('/villas/:id/calendar-feeds', feedLimit, calSync.createFeed)
router.patch('/calendar-feeds/:feedId', feedLimit, calSync.patchFeed)
router.delete('/calendar-feeds/:feedId', feedLimit, calSync.removeFeed)
router.post('/calendar-feeds/:feedId/sync', syncLimit, calSync.syncFeedNow)
router.get('/villas/:id/calendar-sync/status', calSync.syncStatus)
router.get('/villas/:id/calendar-export', calSync.exportGet)
router.post('/villas/:id/calendar-export/regenerate', feedLimit, calSync.exportRegenerate)
router.delete('/villas/:id/calendar-export', feedLimit, calSync.exportRevoke)
router.get('/calendar-conflicts', calSync.listConflicts)
router.get('/calendar-conflicts/count', calSync.conflictCount)
router.post('/calendar-conflicts/:id/resolve', feedLimit, calSync.resolve)

router.get('/addon-orders', booking.addOnList)
router.get('/bookings', booking.list)
router.get('/bookings/:id', booking.get)
router.get('/bookings/:id/invoice', booking.invoice)
router.post('/bookings/:id/accept', booking.accept)
router.post('/bookings/:id/reject', booking.reject)
router.post('/bookings/:id/cancel', booking.cancel)
router.post('/bookings/:id/check-in', checkInLimit, booking.checkIn)
router.post('/bookings/:id/check-out', booking.checkOutGuest)
router.post('/bookings/:id/deposit', booking.settleBookingDeposit)
router.post('/bookings/:id/cash', booking.collectCash)
router.get('/bookings/:id/addons', booking.addOns)
router.post('/bookings/:id/addons/:addOnId/accept', booking.answerAddOn('accept'))
router.post('/bookings/:id/addons/:addOnId/reject', booking.answerAddOn('reject'))
router.post('/bookings/:id/addons/:addOnId/collected', booking.answerAddOn('collected'))

export default router
