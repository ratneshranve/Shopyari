import mongoose from 'mongoose'
import { codePlugin } from '../utils/codePlugin.js'
import Hotel from './Hotel.model.js'

// The tags a villa can wear (Private Villa, Farmhouse, Resort...). The admin makes them; a host picks one for each villa,
// and guests see it as a small tag on the villa. Villas point to their tag by name.
const propertyTypeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40, unique: true },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
  },
  { timestamps: true }
)

propertyTypeSchema.plugin(codePlugin, { prefix: 'PT' })

const DEFAULTS = ['Private Villa', 'Farmhouse', 'Resort']

// Fills an empty list once: the usual tags, plus every tag the existing villas already carry, so none of them is left without one.
propertyTypeSchema.statics.ensureDefaults = async function ensureDefaults() {
  if (await this.estimatedDocumentCount()) return
  const used = (await Hotel.distinct('propertyType')).map((n) => String(n || '').trim()).filter(Boolean)
  const names = new Map()
  for (const n of [...DEFAULTS, ...used]) if (!names.has(n.toLowerCase())) names.set(n.toLowerCase(), n)
  for (const name of names.values()) await this.create({ name }).catch((err) => { if (err.code !== 11000) throw err })
}

export default mongoose.models.HotelPropertyType || mongoose.model('HotelPropertyType', propertyTypeSchema, 'hotel_property_type')
