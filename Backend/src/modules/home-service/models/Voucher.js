const mongoose = require('mongoose');

const voucherSchema = new mongoose.Schema({
  code: {
    type: String,
    required: [true, 'Voucher code is required'],
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  type: {
    type: String,
    enum: ['wallet', 'service_discount', 'all_discount'],
    required: [true, 'Voucher type is required']
  },
  value: {
    type: Number,
    required: [true, 'Voucher value is required'],
    min: [0, 'Voucher value cannot be negative']
  },
  discountType: {
    type: String,
    enum: ['percentage', 'flat'],
    default: null
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceService',
    default: null
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCategory',
    default: null
  },
  maxDiscountQty: {
    type: Number,
    default: null
  },
  minOrderValue: {
    type: Number,
    default: 0
  },
  expiryDate: {
    type: Date,
    required: [true, 'Expiry date is required']
  },
  usageLimit: {
    type: Number,
    default: null
  },
  usageCount: {
    type: Number,
    default: 0
  },
  oneTimePerUser: {
    type: Boolean,
    default: true
  },
  redeemedBy: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HomeServiceCustomer'
    },
    redeemedAt: {
      type: Date,
      default: Date.now
    }
  }],
  isActive: {
    type: Boolean,
    default: true,
    index: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('HomeServiceVoucher', voucherSchema, 'home_service_vouchers');
