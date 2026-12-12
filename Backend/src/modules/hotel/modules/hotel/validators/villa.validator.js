import mongoose from 'mongoose'
import { badRequest } from '../../../utils/httpError.js'
import { IMAGE_PATH_PATTERN } from '../../../utils/uploadPaths.js'
import { HIGHLIGHT_ICONS } from '../../../models/Hotel.model.js'
import { isTimeStr, isValidTz, toMinutes } from '../../../utils/time.js'

// Cleans what an owner sends for a villa. Only known fields get through, numbers are range-checked and
// prices must be whole paise. Returns a plain object of fields to set (only the ones that were sent).

const MAX_PAISE = 1_000_000_000 // Rs 1 crore
const text = (v, max, label, { required = false, min = 0 } = {}) => {
  const s = String(v ?? '').trim()
  if (required && !s) throw badRequest(`${label} is required`)
  if (s && s.length < min) throw badRequest(`${label} must be at least ${min} characters`)
  if (s.length > max) throw badRequest(`${label} can be at most ${max} characters`)
  return s
}
const int = (v, label, min, max) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${label} must be a whole number from ${min} to ${max}`)
  return n
}
const paise = (v, label) => int(v ?? 0, label, 0, MAX_PAISE)
const pct = (v, label) => {
  const n = Number(v ?? 0)
  if (!Number.isFinite(n) || n < 0 || n > 90) throw badRequest(`${label} must be between 0 and 90`)
  return n
}
const time = (v, label) => {
  if (!isTimeStr(v)) throw badRequest(`${label} must look like 14:30`)
  return v
}
const image = (v, label) => {
  const s = String(v ?? '').trim()
  if (s && !IMAGE_PATH_PATTERN.test(s)) throw badRequest(`${label} must be an uploaded image`)
  return s
}

function modes(input, current = {}) {
  const out = {}
  if (input.night) {
    const n = input.night
    const minNights = int(n.minNights ?? 1, 'Minimum nights', 1, 365)
    const maxNights = int(n.maxNights ?? 30, 'Maximum nights', 1, 365)
    if (minNights > maxNights) throw badRequest('Minimum nights cannot be more than maximum nights')
    out.night = { enabled: Boolean(n.enabled), minNights, maxNights }
  }
  for (const key of ['weekly', 'monthly']) {
    if (!input[key]) continue
    const w = input[key]
    const label = key === 'weekly' ? 'Weekly' : 'Monthly'
    const minNights = int(w.minNights ?? (key === 'weekly' ? 7 : 28), `${label} minimum nights`, 1, 365)
    const maxNights = int(w.maxNights ?? 365, `${label} maximum nights`, 1, 365)
    if (minNights > maxNights) throw badRequest(`${label} minimum nights cannot be more than maximum nights`)
    out[key] = { enabled: Boolean(w.enabled), minNights, maxNights, pricePerNightPaise: paise(w.pricePerNightPaise, `${label} price per night`) }
    if (out[key].enabled && !out[key].pricePerNightPaise) throw badRequest(`Set a price per night for ${label}`)
  }
  return out
}

export function cleanVilla(b = {}) {
  const set = {}
  const has = (k) => b[k] !== undefined

  if (has('name')) set.name = text(b.name, 80, 'Villa name', { required: true, min: 3 })
  if (has('description')) set.description = text(b.description, 2000, 'Description')
  if (has('propertyType')) set.propertyType = text(b.propertyType, 40, 'Property type') || 'Private Villa'
  if (has('address')) set.address = text(b.address, 250, 'Address')
  if (has('locality')) set.locality = text(b.locality, 80, 'Locality')
  // "jaipur  city" and "Jaipur City" become one spelling, so guests find every villa of a city together
  if (has('city')) set.city = text(b.city, 60, 'City', { required: true }).replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s-])(\S)/g, (m, a, c) => a + c.toUpperCase())
  if (has('state')) set.state = text(b.state, 60, 'State')
  if (has('country')) set.country = text(b.country, 60, 'Country') || 'India'
  if (has('pincode')) {
    const p = text(b.pincode, 10, 'Pincode')
    if (p && !/^\d{4,10}$/.test(p)) throw badRequest('Pincode must be 4 to 10 digits')
    set.pincode = p
  }
  if (has('landmarks')) {
    if (!Array.isArray(b.landmarks) || b.landmarks.length > 8) throw badRequest('Add at most 8 nearby places')
    set.landmarks = [...new Set(b.landmarks.map((l) => text(l, 60, 'Nearby place')).filter(Boolean))]
  }
  if (has('checkInInstructions')) set.checkInInstructions = text(b.checkInInstructions, 500, 'Check-in instructions')
  if (has('parkingInfo')) set.parkingInfo = text(b.parkingInfo, 200, 'Parking information')
  if (has('mapUrl')) {
    const m = text(b.mapUrl, 500, 'Map link')
    if (m && !/^https:\/\/\S+$/.test(m)) throw badRequest('Map link must be an https URL')
    set.mapUrl = m
  }
  if (has('videoUrl')) {
    const v = text(b.videoUrl, 500, 'Video link')
    if (v && !/^(\/uploads\/\S+|https:\/\/\S+)$/.test(v)) throw badRequest('Video must be an uploaded file or an https link')
    set.videoUrl = v
  }
  // the host's private self-declaration video (only the Zomzo Hotel team sees it)
  if (has('hostVideo')) {
    const v = text(b.hostVideo, 500, 'Host video')
    if (v && !/^(\/uploads\/[\w./-]+|https:\/\/\S+)$/.test(v)) throw badRequest('The host video must be an uploaded file. Please upload it again.')
    set.hostVideo = v
  }
  // up to 3 short facts shown under the villa name (for example "Free WiFi")
  if (has('highlights')) {
    if (!Array.isArray(b.highlights) || b.highlights.length > 3) throw badRequest('Add at most 3 highlights')
    set.highlights = b.highlights
      .map((h) => ({ icon: HIGHLIGHT_ICONS.includes(h?.icon) ? h.icon : 'bed', title: text(h?.title, 30, 'Highlight title'), subtitle: text(h?.subtitle, 30, 'Highlight text') }))
      .filter((h) => h.title)
  }
  // the rooms and spaces inside the villa, for information only
  if (has('spaces')) {
    if (!Array.isArray(b.spaces) || b.spaces.length > 20) throw badRequest('Add at most 20 rooms or spaces')
    set.spaces = b.spaces
      .map((x) => ({ name: text(x?.name, 40, 'Room name'), details: text(x?.details, 120, 'Room details'), image: image(x?.image, 'Room photo') }))
      .filter((x) => x.name)
  }
  // property papers: one to five files (PDF or picture) that prove the owner may list this property
  if (has('propertyPapers')) {
    if (!Array.isArray(b.propertyPapers) || b.propertyPapers.length > 5) throw badRequest('Upload at most 5 property papers')
    set.propertyPapers = b.propertyPapers.map((p) => {
      const url = String(p?.url ?? '').trim()
      if (!/^(\/uploads\/[\w./-]+|https:\/\/\S+)$/.test(url)) throw badRequest('A property paper link is not valid. Please upload it again.')
      return { name: text(p?.name, 60, 'Paper name') || 'Property paper', url }
    })
  }
  // electricity bill: one to three files (PDF or picture) that show the villa's address and connection
  if (has('electricityBills')) {
    if (!Array.isArray(b.electricityBills) || b.electricityBills.length > 3) throw badRequest('Upload at most 3 electricity bills')
    set.electricityBills = b.electricityBills.map((p) => {
      const url = String(p?.url ?? '').trim()
      if (!/^(\/uploads\/[\w./-]+|https:\/\/\S+)$/.test(url)) throw badRequest('An electricity bill link is not valid. Please upload it again.')
      return { name: text(p?.name, 60, 'Bill name') || 'Electricity bill', url }
    })
  }
  if (b.geo !== undefined) {
    if (b.geo === null || b.geo.lat === '' || b.geo.lat === null) {
      set.geo = undefined
    } else {
      const lat = Number(b.geo.lat)
      const lng = Number(b.geo.lng)
      if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) throw badRequest('The map pin location is not valid')
      set.geo = { type: 'Point', coordinates: [lng, lat] }
    }
  }
  if (has('coverImage')) set.coverImage = image(b.coverImage, 'Cover photo')
  if (has('gallery')) {
    if (!Array.isArray(b.gallery) || b.gallery.length > 60) throw badRequest('Add at most 60 photos')
    set.gallery = b.gallery.map((g) => ({ url: image(g?.url, 'Photo'), category: text(g?.category, 30, 'Photo category') || 'Exterior' })).filter((g) => g.url)
  }
  if (has('bedrooms')) set.bedrooms = int(b.bedrooms, 'Bedrooms', 0, 50)
  if (has('beds')) set.beds = int(b.beds, 'Beds', 0, 100)
  if (has('bathrooms')) set.bathrooms = int(b.bathrooms, 'Bathrooms', 0, 50)
  if (has('maxGuests')) set.maxGuests = int(b.maxGuests, 'Maximum guests', 0, 200)
  if (has('amenities')) {
    if (!Array.isArray(b.amenities) || b.amenities.length > 80 || !b.amenities.every((a) => mongoose.isValidObjectId(a))) throw badRequest('Amenities are not valid')
    set.amenities = [...new Set(b.amenities.map(String))]
  }
  if (has('houseRules')) {
    if (!Array.isArray(b.houseRules) || b.houseRules.length > 20) throw badRequest('Add at most 20 house rules')
    set.houseRules = b.houseRules.map((r) => text(r, 150, 'House rule')).filter(Boolean)
  }
  // which kinds of groups the villa welcomes; the controller checks the names against the admin's Group Types
  if (has('groupTypes')) {
    if (!Array.isArray(b.groupTypes) || b.groupTypes.length > 20) throw badRequest('Choose the groups from the list')
    set.groupTypes = [...new Set(b.groupTypes.map((g) => text(g, 40, 'Group type')).filter(Boolean))]
  }
  if (has('checkInTime')) {
    set.checkInTime = time(b.checkInTime, 'Check-in time')
  }
  if (has('checkOutTime')) {
    set.checkOutTime = time(b.checkOutTime, 'Check-out time')
    // the guest leaves in the morning of the last day: from 12:00 AM up to 12:00 PM
    if (toMinutes(set.checkOutTime) > 12 * 60) throw badRequest('Check-out is on the last morning, up to 12:00 PM')
  }
  if (has('timezone')) {
    if (!isValidTz(b.timezone)) throw badRequest('Time zone is not valid')
    set.timezone = b.timezone
  }
  if (has('confirmationMode')) {
    if (!['instant', 'request'].includes(b.confirmationMode)) throw badRequest('Choose instant booking or request to book')
    set.confirmationMode = b.confirmationMode
  }
  if (has('allowSameDay')) set.allowSameDay = Boolean(b.allowSameDay)
  if (has('maxAdvanceDays')) set.maxAdvanceDays = int(b.maxAdvanceDays, 'Advance booking window', 1, 730)

  if (b.pricing) {
    const p = b.pricing
    set.pricing = {
      basePricePaise: paise(p.basePricePaise, 'Nightly price'),
      weekendPricePaise: paise(p.weekendPricePaise, 'Weekend price'),
      cleaningFeePaise: paise(p.cleaningFeePaise, 'Cleaning fee'),
      securityDepositPaise: paise(p.securityDepositPaise, 'Security deposit'),
    }
  }
  if (has('securityDepositNote')) set.securityDepositNote = text(b.securityDepositNote, 200, 'Security deposit note')
  if (has('mealNote')) set.mealNote = text(b.mealNote, 500, 'Meal package policy')
  // paid extras such as a bonfire or kitchen use; the key is made from the name, so a guest's choice stays stable
  if (has('extras')) {
    if (!Array.isArray(b.extras) || b.extras.length > 10) throw badRequest('Add at most 10 extras')
    const seen = new Set()
    // each add-on is one the admin made (its `key` is the add-on's code); the controller checks the key and fills in the name
    set.extras = b.extras.map((x) => {
      const key = text(x?.key, 40, 'Add-on', { required: true })
      if (seen.has(key)) throw badRequest('An add-on is added twice')
      seen.add(key)
      const meal = x?.type === 'meal' // the host's own package: they name it
      const label = meal ? text(x?.name, 80, 'Meal package name', { required: true }) : String(x?.name || 'This add-on')
      const per = meal ? 'night' : String(x?.per || 'booking')
      if (!['booking', 'night'].includes(per)) throw badRequest(`Choose how "${label}" is charged: per booking or per day`)
      const pricePaise = paise(x?.pricePaise, `Price of ${label}`)
      // meal packages: a child's price and the menu files (one PDF, or up to 5 photos)
      const childPricePaise = paise(x?.childPricePaise || 0, `Child price of ${label}`)
      const menu = (Array.isArray(x?.menu) ? x.menu : []).map((u) => String(u || '').trim())
      if (menu.some((u) => !/^(\/uploads\/[\w./-]+|https:\/\/\S+)$/.test(u))) throw badRequest('A menu link is not valid. Please upload it again.')
      const pdfs = menu.filter((u) => /\.pdf($|\?)/i.test(u)).length
      if (menu.length > 5 || (pdfs && menu.length > 1)) throw badRequest(`The menu of ${label} can be one PDF or up to 5 photos`)
      return { key, name: label, description: text(x?.description, 200, 'Add-on details'), pricePaise, per, optional: true, childPricePaise, menu,
        type: meal ? 'meal' : 'addon', diet: meal ? (['Non-veg', 'Both'].includes(x?.diet) ? x.diet : 'Veg') : undefined }
    })
  }
  if (b.bookingModes) set.bookingModes = modes(b.bookingModes)
  return set
}

// What is still missing before a villa can be sent for approval (empty = ready)
export function missingForSubmit(v) {
  const missing = []
  if (!v.name || v.name.length < 3) missing.push('villa name')
  if ((v.description || '').length < 30) missing.push('a description of at least 30 characters')
  if (!v.state) missing.push('state')
  if (!v.city) missing.push('city')
  if (!v.address) missing.push('full address')
  if (!v.coverImage) missing.push('cover photo')
  if (!(v.propertyPapers || []).length) missing.push('a property paper (proof that you own or may list the property)')
  if (!(v.electricityBills || []).length) missing.push('the electricity bill of the villa')
  if ((v.gallery || []).length < 5) missing.push('at least 5 gallery photos')
  if (!(v.bedrooms >= 1)) missing.push('number of bedrooms')
  if (!(v.bathrooms >= 1)) missing.push('number of bathrooms')
  if (!(v.maxGuests >= 1)) missing.push('maximum guests')
  if (!(v.groupTypes || []).length) missing.push('the groups you welcome (for example family or couples)')
  const m = v.bookingModes || {}
  const priced = [
    m.night?.enabled && v.pricing?.basePricePaise > 0,
    m.weekly?.enabled && m.weekly.pricePerNightPaise > 0,
    m.monthly?.enabled && m.monthly.pricePerNightPaise > 0,
  ].some(Boolean)
  if (!priced) missing.push('at least one booking type with a price')
  return missing
}
