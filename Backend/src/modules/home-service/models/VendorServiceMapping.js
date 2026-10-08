const mongoose = require('mongoose');

const vendorServiceMappingSchema = new mongoose.Schema({
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceProvider',
    required: true,
    index: true
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceCategory',
    required: true,
    index: true
  },
  subCategoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceSubCategory',
    required: true,
    index: true
  },
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceService',
    required: true,
    index: true
  },
  supportedBrandIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceBrand'
  }],
  isAvailable: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// A vendor can only map a specific service once (brands are inside the array)
vendorServiceMappingSchema.index(
  { vendorId: 1, serviceId: 1 }, 
  { unique: true }
);

module.exports = mongoose.model('HomeServiceProviderServiceMapping', vendorServiceMappingSchema, 'home_service_provider_service_mappings');
