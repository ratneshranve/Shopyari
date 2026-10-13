const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { body } = require('express-validator');
const { authenticate } = require('../../middleware/authMiddleware');
const { isAdmin } = require('../../middleware/roleMiddleware');
const { adminAsBookingVendor } = require('../../middleware/adminBookingMiddleware');
const {
  getAllBookings,
  getBookingById,
  cancelBooking,
  getBookingAnalytics,
  assignVendor,
  broadcastToZone,
  rescheduleByAdmin,
  getRescheduleSlots,
  approveCancelBooking,
  rejectCancelBooking
} = require('../../controllers/bookingControllers/adminBookingController');
const {
  getBookingById: getVendorBookingById,
  acceptBooking,
  rejectBooking,
  assignWorker,
  updateBookingStatus,
  addVendorNotes,
  startSelfJob,
  vendorReachedLocation,
  verifySelfVisit,
  completeSelfJob,
  collectSelfCash,
  collectAddonCash,
  payWorker,
  reconfirmBooking,
  cancelAcceptedBooking,
  requestCancelBooking,
  acceptReschedule,
  rejectReschedule,
  approveWorkerWork,
  rejectWorkerWork
} = require('../../controllers/bookingControllers/vendorBookingController');
const {
  createOrUpdateBill,
  getBillByBookingId
} = require('../../controllers/vendorControllers/vendorBillController');
const { getVendorWorkers } = require('../../controllers/vendorControllers/vendorWorkerController');
const {
  lookupCustomerByPhone,
  listEligibleVendorsForBooking
} = require('../../controllers/bookingControllers/adminUserBookingController');
const { getSlotAvailability } = require('../../controllers/bookingControllers/userBookingController');
const VendorServiceCatalog = require('../../models/VendorServiceCatalog');
const VendorPartsCatalog = require('../../models/VendorPartsCatalog');

const cancelBookingValidation = [
  body('cancellationReason').optional().trim()
];

const rejectBookingValidation = [
  body('reason').optional().trim()
];

const assignWorkerValidation = [
  body('workerId').custom((value) => {
    if (value === 'SELF') return true;
    if (mongoose.Types.ObjectId.isValid(value)) return true;
    throw new Error('Valid worker ID or "SELF" is required');
  })
];

const updateStatusValidation = [
  body('status').isIn(['pending', 'confirmed', 'assigned', 'visited', 'in_progress', 'work_done', 'work_done_submitted', 'completed', 'cancelled', 'rejected'])
    .withMessage('Invalid status')
];

const addNotesValidation = [
  body('notes').trim().notEmpty().withMessage('Notes are required')
];

const manage = [authenticate, isAdmin, adminAsBookingVendor];

// ── Read-only admin booking views ──────────────────────────────────────────
router.get('/bookings', authenticate, isAdmin, getAllBookings);
router.get('/bookings/analytics', authenticate, isAdmin, getBookingAnalytics);
router.get('/bookings/lookup-customer', authenticate, isAdmin, lookupCustomerByPhone);
router.get('/bookings/eligible-vendors', authenticate, isAdmin, listEligibleVendorsForBooking);
router.get('/bookings/:id', authenticate, isAdmin, getBookingById);
router.post('/bookings/:id/cancel', authenticate, isAdmin, cancelBookingValidation, cancelBooking);
router.post('/bookings/:id/assign', authenticate, isAdmin, assignVendor);
router.post('/bookings/:id/broadcast', authenticate, isAdmin, broadcastToZone);
router.post('/bookings/:id/reschedule', authenticate, isAdmin, rescheduleByAdmin);
router.get('/bookings/:id/reschedule-slots', authenticate, isAdmin, getRescheduleSlots);
router.post('/bookings/:id/approve-cancel', authenticate, isAdmin, approveCancelBooking);
router.post('/bookings/:id/reject-cancel', authenticate, isAdmin, rejectCancelBooking);

router.post(
  '/bookings/slot-availability',
  authenticate,
  isAdmin,
  getSlotAvailability
);

// ── Admin booking operations (vendor parity) ─────────────────────────────────
router.get('/bookings/catalog/services', authenticate, isAdmin, async (req, res) => {
  try {
    const services = await VendorServiceCatalog.find({ status: 'active' }).populate('categoryId', 'title').sort({ name: 1 });
    res.status(200).json({ success: true, services });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch services catalog' });
  }
});

router.get('/bookings/catalog/parts', authenticate, isAdmin, async (req, res) => {
  try {
    const parts = await VendorPartsCatalog.find({ status: 'active' }).populate('categoryId', 'title').sort({ name: 1 });
    res.status(200).json({ success: true, parts });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch parts catalog' });
  }
});

router.get('/bookings/:bookingId/bill', authenticate, isAdmin, getBillByBookingId);
router.post('/bookings/:bookingId/bill', authenticate, isAdmin, createOrUpdateBill);

router.get('/bookings/:id/manage', ...manage, getVendorBookingById);
router.get('/bookings/:id/vendor-workers', ...manage, getVendorWorkers);

router.post('/bookings/:id/accept', ...manage, acceptBooking);
router.post('/bookings/:id/reject', ...manage, rejectBookingValidation, rejectBooking);
router.post('/bookings/:id/cancel-accepted', ...manage, cancelAcceptedBooking);
router.post('/bookings/:id/request-cancel', ...manage, requestCancelBooking);
router.post('/bookings/:id/reschedule/accept', ...manage, acceptReschedule);
router.post('/bookings/:id/reschedule/reject', ...manage, rejectReschedule);
router.post('/bookings/:id/assign-worker', ...manage, assignWorkerValidation, assignWorker);
router.put('/bookings/:id/status', ...manage, updateStatusValidation, updateBookingStatus);
router.post('/bookings/:id/notes', ...manage, addNotesValidation, addVendorNotes);
router.put('/bookings/:id/reconfirm', ...manage, reconfirmBooking);

router.post('/bookings/:id/self/start', ...manage, startSelfJob);
router.post('/bookings/:id/self/reached', ...manage, vendorReachedLocation);
router.post('/bookings/:id/self/visit/verify', ...manage, verifySelfVisit);
router.post('/bookings/:id/self/complete', ...manage, completeSelfJob);
router.post('/bookings/:id/self/payment/collect', ...manage, collectSelfCash);
router.post('/bookings/:id/self/addon-payment/collect-cash', ...manage, collectAddonCash);
router.post('/bookings/:id/pay-worker', ...manage, payWorker);
router.post('/bookings/:id/approve-work', ...manage, approveWorkerWork);
router.post('/bookings/:id/reject-work', ...manage, rejectWorkerWork);

module.exports = router;
