import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import { adminLive } from '../core/realtime/adminLive.plugin.js'

export const WITHDRAWAL_STATUSES = ['Requested', 'Paid', 'Rejected', 'Cancelled']

// An owner asks to take money out of the wallet; the admin pays it by hand and marks it Paid.
// The bank details are copied onto the request, so changing the account later never redirects an old request.
const withdrawalSchema = new mongoose.Schema(
  {
    // Who asked: a host (kind 'owner') or a guest (kind 'user'). The admin pays both the same way, by hand.
    kind: { type: String, enum: ['owner', 'user'], default: 'owner', index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelOwner', index: true, required() { return this.kind !== 'user' } },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelUser', index: true, required() { return this.kind === 'user' } },
    ownerName: { type: String, default: '' },
    amountPaise: { type: Number, required: true, min: 1, validate: { validator: Number.isInteger, message: 'Amounts must be whole paise' } },
    status: { type: String, enum: WITHDRAWAL_STATUSES, default: 'Requested', index: true },
    bank: {
      holderName: { type: String, default: '' },
      bankName: { type: String, default: '' },
      ifsc: { type: String, default: '' },
      last4: { type: String, default: '' },
      upi: { type: String, default: '' },
      upiQr: { type: String, default: '' },
      accountNumberEnc: { type: String, default: '', select: false },
    },
    requestedAt: { type: Date, default: Date.now },
    processedAt: Date,
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'HotelAdmin' },
    utr: { type: String, trim: true, default: '' }, // the bank's reference number for the transfer
    note: { type: String, default: '' }, // the admin's note, or the reason for a rejection
  },
  { timestamps: true }
)

withdrawalSchema.index({ owner: 1, createdAt: -1 })
withdrawalSchema.index({ user: 1, createdAt: -1 })
withdrawalSchema.plugin(codePlugin, { prefix: 'WD' })

withdrawalSchema.plugin(adminLive, { scope: 'withdrawals' })
export default mongoose.models.HotelWithdrawal || mongoose.model('HotelWithdrawal', withdrawalSchema, 'hotel_withdrawal')
