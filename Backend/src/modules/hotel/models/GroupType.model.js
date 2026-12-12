import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import Hotel from './Hotel.model.js'
import Booking from './Booking.model.js'

// The kinds of groups a villa can welcome (Family, Friends group, Couples...). The admin makes them; a host ticks the ones
// each villa welcomes, and a guest says which one they are when booking. Villas and bookings point to a group by name.
const groupTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40, unique: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
)

groupTypeSchema.plugin(codePlugin, { prefix: 'GT' })

const DEFAULTS = ['Family', 'Friends group', 'Couples']
const LEGACY = { family: 'Family', friends: 'Friends group', couples: 'Couples' } // the first version stored these keys

// Fills an empty list once with the usual groups, and moves anything saved under the first version's keys to the new names.
groupTypeSchema.statics.ensureDefaults = async function ensureDefaults() {
  for (const [key, name] of Object.entries(LEGACY)) {
    await Hotel.updateMany({ groupTypes: key }, { $set: { 'groupTypes.$[e]': name } }, { arrayFilters: [{ e: key }] })
    await Booking.updateMany({ groupType: key }, { $set: { groupType: name } })
  }
  if (await this.estimatedDocumentCount()) return
  for (const name of DEFAULTS) await this.create({ name }).catch((err) => { if (err.code !== 11000) throw err })
}

export default mongoose.models.HotelGroupType || mongoose.model('HotelGroupType', groupTypeSchema, 'hotel_group_type')
