import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { codePlugin } from '../../../utils/codePlugin.js'

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    phone: { type: String, trim: true, default: '' },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['ADMIN', 'SUB_ADMIN'], default: 'SUB_ADMIN', index: true },
    designation: { type: String, enum: ['Support', 'Finance', 'Content', 'Operations'], default: 'Support' },
    permissions: { type: [String], default: [] },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    fcmTokens: { type: [String], default: [], select: false }, // push devices signed in from the website (one Firebase token per browser)
    fcmTokenMobile: { type: [String], default: [], select: false }, // push devices signed in from the mobile app (one Firebase token per phone)
    // When this admin last opened each sidebar page (by badge key). A sidebar number counts only what is newer than that.
    badgeSeen: { type: Map, of: Date, default: {} },
    sessionVersion: { type: Number, default: 0 }, // raised on logout: every older admin token stops working
  },
  { timestamps: true }
)

adminSchema.plugin(codePlugin, { prefix: 'AD' })

adminSchema.statics.hashPassword = (plain) => bcrypt.hash(plain, 10)
adminSchema.methods.verifyPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash)
}

export default mongoose.models.HotelAdmin || mongoose.model('HotelAdmin', adminSchema, 'hotel_admin')
