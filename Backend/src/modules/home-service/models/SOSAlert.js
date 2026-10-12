const mongoose = require('mongoose');

const sosAlertSchema = new mongoose.Schema({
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
  userType: {
    type: String,
    enum: ['user', 'vendor', 'worker'],
    default: 'user'
  },
  lat: {
    type: Number,
    default: null
  },
  lng: {
    type: Number,
    default: null
  },
  status: {
    type: String,
    enum: ['pending', 'resolved'],
    default: 'pending',
    index: true
  },
  notes: {
    type: String,
    default: ''
  },
  resolvedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

module.exports = mongoose.model('HomeServiceSOSAlert', sosAlertSchema, 'home_service_sos_alerts');
