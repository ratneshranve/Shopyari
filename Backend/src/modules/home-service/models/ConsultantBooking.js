const mongoose = require('mongoose');

const consultantBookingSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCustomer',
    required: true,
    index: true
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCategory',
    required: true,
    index: true
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceService',
    required: true,
    index: true
  },
  uploadedImages: [{
    type: String
  }],
  description: {
    type: String,
    trim: true
  },
  consultationFee: {
    type: Number,
    required: true,
    default: 0
  },
  slot: {
    type: String,
    required: true
  },
  assignedConsultant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceProvider',
    default: null,
    index: true
  },
  status: {
    type: String,
    enum: ['Pending', 'Assigned', 'Consultation Completed', 'Quotation Sent', 'Approved', 'Rejected'],
    default: 'Pending',
    index: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('HomeServiceConsultantBooking', consultantBookingSchema, 'home_service_consultant_bookings');
