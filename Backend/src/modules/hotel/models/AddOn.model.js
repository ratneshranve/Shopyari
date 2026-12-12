import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'

// The paid add-ons a villa can offer (Bonfire, Kitchen use, Cook...). The admin makes this list; a host picks the ones
// each villa offers and sets the price. A villa points to an add-on by its refId (`key`), so a rename follows it.
const addOnSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60, unique: true },
    description: { type: String, trim: true, default: '', maxlength: 200 },
    // How it is usually charged; the host can still change it for their villa
    per: { type: String, enum: ['booking', 'night'], default: 'booking' },
    // GST on this add-on, set by the admin. Empty: no GST. Add-ons never carry commission.
    gstRate: { type: Number, min: 0, max: 100, default: null },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
)

addOnSchema.plugin(codePlugin, { prefix: 'AO' })

const DEFAULTS = [
  { name: 'Bonfire', description: 'Wood and setup for an evening bonfire', per: 'booking' },
  { name: 'Kitchen use', description: 'Use of the kitchen, gas and utensils', per: 'night' },
  { name: 'Cook / chef', description: 'A cook to prepare your meals', per: 'night' },
]

// Fills an empty list once with the usual add-ons
addOnSchema.statics.ensureDefaults = async function ensureDefaults() {
  if (await this.estimatedDocumentCount()) return
  for (const d of DEFAULTS) await this.create(d).catch((err) => { if (err.code !== 11000) throw err })
}

// refId -> { name, description, per, gstRate } for the add-ons guests may still buy
addOnSchema.statics.liveByKey = async function liveByKey() {
  const rows = await this.find({ status: 'Active' }).select('refId name description per gstRate').lean()
  return new Map(rows.map((r) => [r.refId, { name: r.name, description: r.description || '', per: r.per || 'booking', gstRate: r.gstRate || 0 }]))
}

export default mongoose.models.HotelAddOn || mongoose.model('HotelAddOn', addOnSchema, 'hotel_add_on')
