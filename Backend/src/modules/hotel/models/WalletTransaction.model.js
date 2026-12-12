import mongoose from 'mongoose'

export const WALLET_TX_TYPES = ['booking_credit', 'refund_debit', 'withdrawal_hold', 'withdrawal_release', 'withdrawal_paid']

// The wallet's ledger. A row is written once and never edited or deleted, so every rupee that came in or went out can be
// traced. availableDeltaPaise moves the withdrawable balance, reservedDeltaPaise moves the amount set aside for a
// withdrawal request that is waiting for the admin. `key` makes each event happen only once, even if it is retried.
const walletTransactionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', required: true, index: true },
    type: { type: String, enum: WALLET_TX_TYPES, required: true },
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

walletTransactionSchema.index({ key: 1 }, { unique: true, sparse: true })
walletTransactionSchema.index({ owner: 1, createdAt: -1 })

export default mongoose.models.HotelWalletTransaction || mongoose.model('HotelWalletTransaction', walletTransactionSchema, 'hotel_wallet_transaction')
