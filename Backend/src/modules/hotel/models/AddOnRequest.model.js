import mongoose from 'mongoose'

// An add-on, chosen while booking or asked for after check-in. The guest pays the host in cash, so it is a record only: it never counts in the
// booking amount, revenue, commission, wallets or dues.
//   Requested -> Accepted (cash pending) -> Collected
//   Requested -> Rejected (host) | Cancelled (guest, check-out or the booking ending)
// A booking request cannot be accepted while one of these is still Requested.
const paise = { type: Number, default: 0, min: 0 }
const addOnRequestSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBooking', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', required: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true },
    key: { type: String, required: true },
    name: { type: String, required: true },
    per: { type: String, enum: ['booking', 'night'], default: 'booking' },
    qty: { type: Number, default: 1 },
    dates: [String],
    unitPaise: paise,
    amountPaise: paise,
    gstRate: { type: Number, default: 0 },
    gstPaise: paise,
    totalPaise: paise, // what the guest hands the host
    status: { type: String, enum: ['Requested', 'Accepted', 'Collected', 'Rejected', 'Cancelled'], default: 'Requested' },
    atBooking: { type: Boolean, default: false }, // chosen while booking
    respondedAt: Date,
    collectedAt: Date,
  },
  { timestamps: true }
)

export default mongoose.models.HotelAddOnRequest || mongoose.model('HotelAddOnRequest', addOnRequestSchema, 'hotel_add_on_request')
