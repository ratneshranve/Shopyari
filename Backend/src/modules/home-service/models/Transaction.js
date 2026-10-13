const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCustomer',
    default: null
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceProvider',
    default: null
  },
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceWorker',
    default: null
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceBooking',
    default: null
  },
  shopOwnerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceShopOwner',
    default: null
  },
  // Zone this transaction belongs to — copied from the related Booking.zoneId (or the vendor's
  // zone for vendor-initiated transactions with no booking, e.g. withdrawals) at creation time,
  // so a Zone Admin's payment/finance views can be scoped without joining back to Booking.
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceZone',
    default: null,
    index: true
  },
  type: {
    type: String,
    enum: ['credit', 'debit', 'refund', 'withdrawal', 'commission', 'cash_collected', 'settlement', 'worker_payment', 'earnings_credit', 'tds_deduction', 'payment', 'platform_fee', 'convenience_fee', 'gst', 'penalty', 'cash_collection', 'online_collection', 'shop_referral_earned', 'booking_acceptance'],
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'completed', 'failed', 'cancelled'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['wallet', 'razorpay', 'cash', 'bank_transfer', 'system', 'other', 'hand_to_hand', 'online', 'cash collected', 'Qr online'],
    default: 'wallet'
  },
  description: {
    type: String,
    required: true
  },
  referenceId: {
    type: String,  // Payment gateway reference
    default: null
  },
  referenceType: {
    type: String,
    default: null
  },
  balanceBefore: {
    type: Number,
    default: 0
  },
  balanceAfter: {
    type: Number,
    default: 0
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});

// Index for faster queries
transactionSchema.index({ userId: 1, createdAt: -1 });
transactionSchema.index({ vendorId: 1, createdAt: -1 });
transactionSchema.index({ workerId: 1, createdAt: -1 });
transactionSchema.index({ shopOwnerId: 1, createdAt: -1 });
transactionSchema.index({ bookingId: 1 });
transactionSchema.index({ vendorId: 1, type: 1, status: 1 });
transactionSchema.index({ type: 1, status: 1 });

module.exports = mongoose.model('HomeServiceTransaction', transactionSchema, 'home_service_transactions');
