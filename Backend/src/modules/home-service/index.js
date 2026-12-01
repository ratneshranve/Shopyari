/**
 * Home Service module (ported from Doormeets) — entry point.
 *
 * Mounted by SMSPRO at /api/v1/home-service. Everything below is relative to that base, so the
 * original Doormeets API paths (/public/categories, /users/bookings, /vendors/auth, /admin/zones …)
 * are kept 1:1 underneath it.
 *
 * Scope (phase 1): normal-service catalog, zone-wise flow, customer booking, service providers
 * (Doormeets "vendors") who do the job themselves, payments (wallet / online / cash), settlement,
 * and the admin panel for all of it. Deliberately NOT mounted yet: workers, shop owners, cities,
 * painting, consultant products, bidding, SOS, provider subscriptions / training / police
 * verification, vouchers and support tickets.
 */
const express = require('express');
const cookieParser = require('cookie-parser');
const { checkSubscription } = require('./middleware/roleMiddleware');

const r = (p) => require(`./routes/${p}`);

const createHomeServiceRouter = () => {
  const router = express.Router();
  router.use(cookieParser());

  // ─── Public (no login) ───────────────────────────────────────────────────────
  router.use('/public', r('public-routes/catalog.routes'));
  router.use('/public/promos', r('public-routes/promo.routes'));
  router.use('/public', r('public-routes/config.routes'));
  router.use('/public/banners', r('user-routes/banner.routes'));
  router.use('/public/image-boxes', r('user-routes/imageBox.routes'));
  router.use('/public/vendor-privacy-policy', r('public-routes/vendorPrivacyPolicy.routes'));

  // ─── Customer (SMSPRO user token) ────────────────────────────────────────────
  router.use('/users', r('user-routes/profile.routes'));
  router.use('/user/wallet', r('user-routes/userWallet.routes'));
  router.use('/users/bookings', r('user-routes/booking.routes'));
  router.use('/users', r('user-routes/cart.routes'));
  router.use('/users/fcm-tokens', r('user-routes/fcmToken.routes'));

  // ─── Service provider (Doormeets "vendor") ───────────────────────────────────
  router.use('/vendors/auth', r('vendor-routes/auth.routes'));
  router.use('/vendors/verification', r('vendor-routes/verification.routes'));
  router.use('/vendors', checkSubscription, r('vendor-routes/profile.routes'));
  router.use('/vendors', checkSubscription, r('vendor-routes/settings.routes'));
  router.use('/vendors', checkSubscription, r('vendor-routes/wallet.routes'));
  router.use('/vendors', r('vendor-routes/dashboard.routes'));
  router.use('/vendors', checkSubscription, r('vendor-routes/service.routes'));
  router.use('/vendors/bookings', checkSubscription, r('vendor-routes/booking.routes'));
  router.use('/vendors/fcm-tokens', checkSubscription, r('vendor-routes/fcmToken.routes'));
  router.use('/vendors/catalog', checkSubscription, r('vendor-routes/catalog.routes'));
  router.use('/vendors/categories', checkSubscription, r('vendor-routes/category.routes'));
  router.use('/vendors/category-requests', checkSubscription, r('vendor-routes/vendorCategoryRequest.routes'));
  router.use('/vendors', r('vendor-routes/vendorWallet.routes'));

  // ─── Admin (SMSPRO admin token) ──────────────────────────────────────────────
  // Profile only (role/permissions for the admin screens) — login & password stay with SMSPRO.
  {
    const { authenticate } = require('./middleware/authMiddleware');
    const { isAdmin } = require('./middleware/roleMiddleware');
    const { getProfile } = require('./controllers/adminControllers/adminAuthController');
    router.get('/admin/auth/profile', authenticate, isAdmin, getProfile);
  }
  router.use('/admin/zones', r('admin-routes/zone.routes'));
  router.use('/admin/heatmap', r('admin-routes/heatmap.routes'));
  router.use('/admin', r('admin-routes/dashboard.routes'));
  router.use('/admin', r('admin-routes/userManagement.routes'));
  router.use('/admin', r('admin-routes/vendorManagement.routes'));
  router.use('/admin', r('admin-routes/adminVendorOfflineRequest.routes'));
  router.use('/admin/vendor-dashboard', r('admin-routes/vendorDashboard.routes'));
  router.use('/admin', r('admin-routes/categoryManagement.routes'));
  router.use('/admin/professions', r('admin-routes/profession.routes'));
  router.use('/admin/subcategories', r('admin-routes/subCategoryManagement.routes'));
  router.use('/admin/category-templates', r('admin-routes/categoryTemplate.routes'));
  router.use('/admin/pricing', r('admin-routes/pricingManagement.routes'));
  router.use('/admin', r('admin-routes/brandManagement.routes'));
  router.use('/admin', r('admin-routes/serviceManagement.routes'));
  router.use('/admin/services', r('admin-routes/dynamicServiceRoutes'));
  router.use('/admin', r('admin-routes/vendorCatalogManagement.routes'));
  router.use('/admin', r('admin-routes/homePageManagement.routes'));
  router.use('/admin', r('admin-routes/bookingManagement.routes'));
  router.use('/admin', r('admin-routes/paymentManagement.routes'));
  router.use('/admin', r('admin-routes/transactionManagement.routes'));
  router.use('/admin', r('admin-routes/upload.routes'));
  router.use('/admin', r('admin-routes/settings.routes'));
  router.use('/admin', r('admin-routes/reviewManagement.routes'));
  router.use('/admin', r('admin-routes/reportManagement.routes'));
  router.use('/admin/settlements', r('admin-routes/settlementManagement.routes'));
  router.use('/admin/promos', r('admin-routes/promo.routes'));
  router.use('/admin/notifications', r('admin-routes/adminNotification.routes'));
  router.use('/admin/banners', r('admin-routes/banner.routes'));
  router.use('/admin/image-boxes', r('admin-routes/imageBox.routes'));
  router.use('/admin/vendor-privacy-policy', r('admin-routes/vendorPrivacyPolicy.routes'));
  router.use('/admin', r('admin-routes/adminVendorCategoryRequest.routes'));
  router.use('/image', r('admin-routes/image.routes'));
  router.use('/', r('admin-routes/upload.routes'));
  router.use('/commissions', r('admin-routes/commission.routes'));

  // ─── Bookings, payments, notifications ───────────────────────────────────────
  router.use('/bookings', r('booking-routes/userBooking.routes'));
  router.use('/bookings/cash', r('booking-routes/cashCollection.routes'));
  router.use('/payments', r('payment-routes/payment.routes'));
  router.use('/notifications', r('notification.routes'));

  // Unknown Home Service endpoint → JSON 404 in the module's own response shape.
  router.use((req, res) => {
    res.status(404).json({ success: false, message: 'Route not found', method: req.method, path: req.originalUrl });
  });

  // Errors thrown inside Home Service controllers → the module's own JSON error shape.
  // eslint-disable-next-line no-unused-vars
  router.use((err, req, res, next) => {
    console.error('[home-service] error:', err);
    res.status(err.status || err.statusCode || 500).json({
      success: false,
      message: err.message || 'Internal server error',
    });
  });

  return router;
};

/**
 * Data the module needs before an admin can start (idempotent, runs on every boot).
 * Phase 1 is "normal service" only, so only that catalog template is created.
 */
const ensureHomeServiceDefaults = async () => {
  // SMSPRO's connection runs with autoIndex off, so build every Home Service index here —
  // the zone 2dsphere index (point-in-zone lookups) and the unique indexes depend on it.
  const mongoose = require('mongoose');
  const fs = require('fs');
  const path = require('path');
  fs.readdirSync(path.join(__dirname, 'models'))
    .filter((f) => f.endsWith('.js'))
    .forEach((f) => require(path.join(__dirname, 'models', f)));
  const models = Object.values(mongoose.models).filter((m) => m.modelName.startsWith('HomeService'));
  for (const model of models) {
    // eslint-disable-next-line no-await-in-loop
    await model.createIndexes().catch((err) => console.error(`[home-service] index build failed for ${model.modelName}:`, err.message));
  }

  const CategoryTemplate = require('./models/CategoryTemplate');
  await CategoryTemplate.updateOne(
    { code: 'NORMAL_SERVICE' },
    { $setOnInsert: { name: 'Normal Service', code: 'NORMAL_SERVICE', schema: { fields: [] }, blocks: [] } },
    { upsert: true },
  );
};

let realtimeStarted = false;

/**
 * Attach Home Service sockets to SMSPRO's Socket.IO server and start its background schedulers.
 *
 * With a dedicated socket server the work is split: socket-server.js passes
 * `{ schedulers: false }` (connections only), and the API passes its Redis emitter with
 * `{ connections: false }` (schedulers + emits only), so the schedulers never run twice.
 */
const startHomeServiceRealtime = (rootIo, { connections = true, schedulers = true } = {}) => {
  if (realtimeStarted || !rootIo) return;
  realtimeStarted = true;
  const { initializeSocket, attachEmitter, getIO } = require('./sockets');
  if (connections) initializeSocket(rootIo);
  else attachEmitter(rootIo);
  if (!schedulers) {
    console.log('[home-service] socket handlers ready (namespace /home-service)');
    return;
  }
  const { initializeScheduler } = require('./services/bookingScheduler');
  initializeScheduler(getIO());
  const { initializeAvailabilityScheduler } = require('./services/bookingAvailabilityScheduler');
  initializeAvailabilityScheduler(getIO());
  console.log('[home-service] realtime + schedulers ready (namespace /home-service)');
  ensureHomeServiceDefaults().catch((err) => console.error('[home-service] defaults setup failed:', err.message));
};

module.exports = { createHomeServiceRouter, startHomeServiceRealtime, ensureHomeServiceDefaults };
