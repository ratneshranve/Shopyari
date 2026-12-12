import mongoose from 'mongoose'

// A named lease so a background job runs on one server at a time (several PM2 instances share one database).
const leaseSchema = new mongoose.Schema(
  { name: { type: String, required: true, unique: true }, holder: { type: String, default: '' }, expiresAt: { type: Date, required: true } },
  { timestamps: false }
)

export default mongoose.models.HotelJobLease || mongoose.model('HotelJobLease', leaseSchema, 'hotel_job_lease')
