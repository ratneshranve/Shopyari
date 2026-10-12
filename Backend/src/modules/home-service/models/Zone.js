const mongoose = require('mongoose');

/**
 * Zone Model
 * Manages service zones for geofencing capabilities.
 * A zone is defined as a closed polygon on the map.
 */
const zoneSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide a zone name'],
    trim: true,
    unique: true
  },
  coordinates: {
    type: {
      type: String,
      enum: ['Polygon'],
      default: 'Polygon',
      required: true
    },
    // Array of rings, each ring is an array of coordinates [longitude, latitude]
    coordinates: {
      type: [[[Number]]],
      required: [true, 'Coordinates polygon is required']
    }
  },
<<<<<<< HEAD
  // Distance unit the admin works in for this zone's radius (km or miles)
  unit: {
    type: String,
    enum: ['kilometer', 'mile'],
    default: 'kilometer'
  },
  // Optional centre + radius that WIDENS the zone beyond its drawn polygon: a customer is in the
  // zone when their location is inside the polygon OR within `radius` of the centre.
  radiusEnabled: {
    type: Boolean,
    default: false,
    index: true
  },
  radius: {
    type: Number,
    default: null,
    min: 0
  },
  center: {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null }
  },
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
<<<<<<< HEAD
  // Poster customers see while the zone is "Coming Soon" (uploaded by the admin in Zone Setup)
  comingSoonImage: {
    type: String,
    trim: true,
    default: ''
  },
=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
  isComingSoon: {
    type: Boolean,
    default: false,
    index: true
  },
  // Lets an admin pause NEW orders/bookings in this zone without hiding the zone or its
  // categories from the platform — browsing stays exactly as it is. Only order/booking
  // creation is blocked, and the customer sees `pausedMessage` instead of a generic error.
  isOrderingPaused: {
    type: Boolean,
    default: false,
    index: true
  },
  pausedMessage: {
    type: String,
    trim: true,
    default: ''
  },
  displayOrder: {
    type: Number,
    default: 0
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'HomeServiceAdmin',
    default: null
  }
}, {
  timestamps: true
});

// Index the coordinates array for fast 2dsphere queries (point in polygon matching)
zoneSchema.index({ coordinates: '2dsphere' });

<<<<<<< HEAD
/** The zone's radius in kilometres (0 when the radius is off or not set up). */
zoneSchema.methods.radiusKm = function radiusKm() {
  if (!this.radiusEnabled || !(this.radius > 0)) return 0;
  return this.unit === 'mile' ? this.radius * 1.609344 : this.radius;
};

=======
>>>>>>> 66993f9bc1a8aeec4d66ee389f41c303b49812db
module.exports = mongoose.model('HomeServiceZone', zoneSchema, 'home_service_zones');
