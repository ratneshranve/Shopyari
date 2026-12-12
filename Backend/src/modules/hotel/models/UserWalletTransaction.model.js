import mongoose from 'mongoose'

export const USER_WALLET_TX_TYPES = ['refund_credit', 'booking_payment', 'payment_release', 'withdrawal_hold', 'withdrawal_release', 'withdrawal_paid', 'referral_credit']

// The guest wallet's ledger, same idea as the host's WalletTransaction: a row is written once and never edited, and `key`
// makes each event happen only once even if it is retried. availableDeltaPaise moves the balance the guest can spend or
// withdraw; reservedDeltaPaise moves the amount set aside for a withdrawal that is waiting for the admin.
const schema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', required: true, index: true },
    type: { type: String, enum: USER_WALLET_TX_TYPES, required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    availableDeltaPaise: { type: Number, default: 0 },
    reservedDeltaPaise: { type: Number, default: 0 },
    description: { type: String, default: '' },
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelBooking' },
    bookingCode: { type: String, default: '' },
    withdrawal: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelWithdrawal' },
    key: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

schema.index({ key: 1 }, { unique: true, sparse: true })
schema.index({ user: 1, createdAt: -1 })

export default mongoose.models.HotelUserWalletTransaction || mongoose.model('HotelUserWalletTransaction', schema, 'hotel_user_wallet_transaction')
