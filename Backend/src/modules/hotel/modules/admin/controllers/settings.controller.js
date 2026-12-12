import Settings from '../../../models/Settings.model.js'
import { badRequest } from '../../../utils/httpError.js'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TEXT_FIELDS = ['companyName', 'email', 'phoneCountryCode', 'phoneNumber', 'address', 'state', 'pincode', 'region', 'gstin', 'supportEmail', 'supportPhone', 'supportArattai', 'supportHours']
const NUMBER_FIELDS = ['commissionRate', 'platformFee', 'gstRate', 'instantHoldMinutes', 'ownerResponseHours', 'payWindowMinutes', 'noShowGraceHours', 'autoCheckoutGraceHours', 'minWithdrawal', 'guestRefundPercent', 'partialAdvancePercent', 'cashDueLimit', 'referrerReward', 'refereeReward']
const FILE_FIELDS = ['logo', 'userLogo', 'hotelLogo', 'favicon', 'termsAndConditionsPdf']

// Shape sent to the admin form: everything, with files as { url, publicId }
const adminView = (s) => {
  const { __v, ...rest } = s.toObject()
  return rest
}

function validate(body) {
  const text = (k) => String(body[k] ?? '').trim()
  if (body.companyName !== undefined && text('companyName') && (text('companyName').length < 2 || text('companyName').length > 50)) {
    throw badRequest('Company name must be between 2 and 50 characters')
  }
  if (body.email !== undefined && text('email') && !EMAIL.test(text('email'))) throw badRequest('Invalid email address')
  if (body.phoneNumber !== undefined && text('phoneNumber') && !/^\d{7,15}$/.test(text('phoneNumber'))) {
    throw badRequest('Invalid phone number (7-15 digits required)')
  }
  if (body.pincode !== undefined && text('pincode') && !/^\d{4,10}$/.test(text('pincode'))) {
    throw badRequest('Invalid pincode (4-10 digits required)')
  }
  if (body.supportEmail !== undefined && text('supportEmail') && !EMAIL.test(text('supportEmail'))) {
    throw badRequest('Invalid support email address')
  }
  if (body.supportPhone !== undefined && text('supportPhone') && !/^\d{7,15}$/.test(text('supportPhone'))) {
    throw badRequest('Invalid support phone number (7-15 digits required)')
  }
  if (body.supportArattai !== undefined && text('supportArattai') && !/^\d{10}$/.test(text('supportArattai'))) {
    throw badRequest('Arattai number must be exactly 10 digits')
  }
  if (body.partialAdvancePercent !== undefined) {
    const n = Number(body.partialAdvancePercent)
    if (!Number.isInteger(n) || n < 10 || n > 90) throw badRequest('The advance must be a whole percent from 10 to 90')
  }
  if (body.cashDueLimit !== undefined) {
    const n = Number(body.cashDueLimit)
    if (!Number.isFinite(n) || n < 100) throw badRequest('The cash dues limit must be at least ₹100')
  }
  for (const k of ['referrerReward', 'refereeReward']) {
    if (body[k] === undefined) continue
    const n = Number(body[k])
    if (!Number.isFinite(n) || n < 0 || n > 100000) throw badRequest('Referral rewards must be between ₹0 and ₹1,00,000')
  }
  if (body.referralEnabled !== undefined && typeof body.referralEnabled !== 'boolean') throw badRequest('referralEnabled must be true or false')
  if (body.partialPaymentEnabled !== undefined && typeof body.partialPaymentEnabled !== 'boolean') throw badRequest('partialPaymentEnabled must be true or false')
  if (body.gstin !== undefined && text('gstin') && !/^[0-9A-Za-z]{15}$/.test(text('gstin'))) {
    throw badRequest('GSTIN must be 15 letters or digits')
  }
}


// Only partner sign-ups are switched here (Hotel Settings > Partner Sign-ups). In Shopyari, Global Settings > Modules
// turns the whole hotel module on/off and guests sign up with their Shopyari account, so maintenanceMode and
// userRegistration stay at their stored values (off / on).
const TOGGLE_FLAGS = ['hotelRegistration']
const toggleView = (s) => ({
  maintenanceMode: s.maintenanceMode,
  userRegistration: s.userRegistration,
  hotelRegistration: s.hotelRegistration,
})

export async function getToggles(req, res) {
  res.json({ success: true, data: toggleView(await Settings.get()) })
}

// PATCH /api/admin/settings/toggles  - any subset of the toggles, saved immediately
export async function updateToggles(req, res) {
  const body = req.body || {}
  const s = await Settings.get()
  let changed = 0

  for (const flag of TOGGLE_FLAGS) {
    if (body[flag] === undefined) continue
    // Strict: "false" (a string) must not silently count as true
    if (typeof body[flag] !== 'boolean') throw badRequest(`${flag} must be true or false`)
    s[flag] = body[flag]
    changed++
  }
  if (!changed) throw badRequest('Nothing to update')

  await s.save()
  res.json({ success: true, message: 'Toggle settings updated', data: toggleView(s) })
}
const FIELDS = ['companyName', 'email', 'phone', 'address', 'currency', 'commissionRate', 'platformFee', 'gstRate', 'authAssets']

export async function getSettings(req, res) {
  res.json({ success: true, data: adminView(await Settings.get()) })
}

export async function updateSettings(req, res) {
  const body = req.body || {}
  validate(body)

  const s = await Settings.get()
  for (const key of TEXT_FIELDS) {
    if (body[key] === undefined) continue
    // Keep the model default/company branding when an optional form is saved blank.
    if (key === 'companyName' && !String(body[key]).trim()) continue
    s[key] = body[key]
  }
  for (const key of NUMBER_FIELDS) if (body[key] !== undefined) s[key] = body[key]
  if (body.currency !== undefined) s.currency = body.currency
  if (body.partialPaymentEnabled !== undefined) s.partialPaymentEnabled = body.partialPaymentEnabled
  if (body.referralEnabled !== undefined) s.referralEnabled = body.referralEnabled

  // Files arrive as { url } (already uploaded through /api/uploads) or as a plain URL string
  for (const key of FILE_FIELDS) {
    if (body[key] === undefined) continue
    const url = typeof body[key] === 'string' ? body[key] : body[key]?.url
    const publicId = typeof body[key] === 'object' ? body[key]?.publicId : ''
    s[key] = { url: String(url ?? '').trim(), publicId: publicId || '' }
  }

  await s.save()
  res.json({ success: true, message: 'Business settings saved', data: adminView(s) })
}

// Images and texts shown on the user Welcome, Login, Signup and OTP pages
const AUTH_PAGE_FIELDS = [
  'welcomeTravelerImage', 'welcomeCard1', 'welcomeCard2', 'welcomeCard3', 'authHeroBanner',
  'tagText', 'authTagline', 'authSubtagline', 'welcomeTitle', 'welcomeSubtitle',
]

export async function getAuthPages(req, res) {
  const s = await Settings.get()
  const saved = s.authAssets?.toObject?.() || s.authAssets || {}
  res.json({ success: true, data: Object.fromEntries(AUTH_PAGE_FIELDS.map((k) => [k, saved[k] ?? ''])) })
}

export async function updateAuthPages(req, res) {
  const body = req.body || {}
  const s = await Settings.get()
  for (const key of AUTH_PAGE_FIELDS) {
    if (body[key] === undefined) continue
    const value = String(body[key] ?? '').trim()
    if (value.length > 500) throw badRequest(`${key} is too long (max 500 characters)`)
    s.authAssets[key] = value
  }
  await s.save()
  res.json({ success: true, message: 'Auth pages updated', data: Object.fromEntries(AUTH_PAGE_FIELDS.map((k) => [k, s.authAssets[k] ?? ''])) })
}
