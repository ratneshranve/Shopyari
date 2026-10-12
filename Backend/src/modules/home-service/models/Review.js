const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceBooking',
    required: true,
    unique: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCustomer',
    required: true,
    index: true
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceService',
    required: true,
    index: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceProvider',
    required: true,
    index: true
  },
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceWorker',
    index: true
  },
  // Copied from the related Booking.zoneId at creation time, so a Zone Admin's review views
  // can be scoped without joining back to Booking.
  zoneId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceZone',
    default: null,
    index: true
  },
  rating: {
    type: Number,
    required: true,
    min: 1,
    max: 5
  },
  review: {
    type: String,
    trim: true
  },
  images: [{
    type: String // Cloudinary URLs
  }],
  isVerified: {
    type: Boolean,
    default: true
  },
  helpfulCount: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['active', 'hidden', 'deleted'],
    default: 'active'
  }
}, {
  timestamps: true
});

// Index for faster aggregation
reviewSchema.index({ vendorId: 1, rating: -1 });
reviewSchema.index({ serviceId: 1, rating: -1 });

module.exports = mongoose.model('HomeServiceReview', reviewSchema, 'home_service_reviews');
