import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import { adminLive } from '../core/realtime/adminLive.plugin.js'

const reviewSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser' },
    guestName: { type: String, required: true, trim: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBooking' }, // set when a guest reviews a finished stay
    hotel: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelProperty', required: true, index: true },
    hotelName: { type: String, default: '' },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['Published', 'Pending', 'Hidden'], default: 'Pending', index: true },
  },
  { timestamps: true }
)

reviewSchema.plugin(codePlugin, { prefix: 'RV' })

// One review per booking
reviewSchema.index({ booking: 1 }, { unique: true, partialFilterExpression: { booking: { $exists: true } } })

reviewSchema.plugin(adminLive, { scope: 'reviews' })
export default mongoose.models.HotelReview || mongoose.model('HotelReview', reviewSchema, 'hotel_review')
