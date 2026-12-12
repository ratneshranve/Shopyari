import mongoose from 'mongoose'

// The host's cash book. One row when the host takes cash at check-in (the platform's commission on it becomes a due) and
// one when the host pays dues online. Owner.cashWallet holds the running totals; every row has a unique key so a retry or a
// double click can never record the same event twice.
const cashTransactionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true, index: true },
    type: { type: String, enum: ['cash_collected', 'dues_paid'], required: true },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBooking' },
    bookingCode: { type: String, default: '' },
    payment: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelPayment' },
    cashPaise: { type: Number, default: 0 }, // cash taken from the guest (cash_collected)
    ownerSharePaise: { type: Number, default: 0 }, // the host's own part of that cash
    commissionPaise: { type: Number, default: 0 }, // cash_collected: the platform's part, now owed. dues_paid: the amount paid
    dueDeltaPaise: { type: Number, default: 0 }, // change in what the host owes (+ when cash is taken, - when dues are paid)
    description: { type: String, default: '' },
    key: { type: String, required: true, unique: true },
  },
  { timestamps: true }
)
cashTransactionSchema.index({ owner: 1, createdAt: -1 })

export default mongoose.models.HotelCashTransaction || mongoose.model('HotelCashTransaction', cashTransactionSchema, 'hotel_cash_transaction')
