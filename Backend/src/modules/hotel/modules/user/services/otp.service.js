import crypto from 'crypto'
import { env } from '../../../config/env.js'
import { HttpError } from '../../../utils/httpError.js'

export const OTP_TTL_MS = 10 * 60 * 1000 // the DLT-approved SMS says "valid for 10 minutes"
export const OTP_RESEND_COOLDOWN_MS = 30 * 1000
export const OTP_MAX_ATTEMPTS = 5

// Demo mode (default): every number gets this fixed code and no SMS is sent.
// Real mode (OTP_MODE=real): random code per request, delivered through sendSms().
// Shopyari's one test OTP (same as every other module)
const DEMO_OTP = String(process.env.DEFAULT_OTP || '1234').trim()
export const isRealOtp = () => env.otpMode === 'real'

// "+91 98765-43210" -> "+919876543210", so one number maps to one account
export function normalizePhone(value) {
  const raw = String(value || '').trim()
  const digits = raw.replace(/\D/g, '')
  return raw.startsWith('+') ? `+${digits}` : digits
}

export const isValidPhone = (phone) => phone.replace(/\D/g, '').length >= 10

// Test accounts (OTP_TEST_NUMBERS, comma separated, last 10 digits): they always use the test OTP and no SMS is sent, even in real mode
export function isTestNumber(phone) {
  const last10 = (v) => String(v || '').replace(/\D/g, '').slice(-10)
  const mine = last10(phone)
  return mine.length === 10 && String(process.env.OTP_TEST_NUMBERS || '').split(',').some((n) => last10(n) === mine)
}

export const generateOtp = (phone) => (isRealOtp() && !isTestNumber(phone) ? String(crypto.randomInt(100000, 1000000)) : DEMO_OTP)

// Only the hash is stored, never the code itself
export const hashOtp = (otp) => crypto.createHmac('sha256', env.jwtAccessSecret).update(String(otp)).digest('hex')

export function otpMatches(otp, storedHash) {
  const a = Buffer.from(hashOtp(otp))
  const b = Buffer.from(String(storedHash || ''))
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// ---- SMS (SMSIndiaHub, DLT) -------------------------------------------------------------------------------
// Read at send time, so values saved from the admin panel (Env managements) apply without a restart.
const smsConfig = () => ({
  url: process.env.SMS_API_URL || 'https://cloud.smsindiahub.in/api/mt/SendSMS',
  apiKey: process.env.SMS_API_KEY || '',
  senderId: process.env.SMS_SENDER_ID || '',
  peId: process.env.SMS_PE_ID || '',
  templateId: process.env.SMS_DLT_TEMPLATE_ID || '',
  channel: process.env.SMS_CHANNEL || 'Trans',
  route: process.env.SMS_ROUTE || '',
  brand: process.env.SMS_BRAND_NAME || 'Zomzo Hotel',
  poweredBy: process.env.SMS_POWERED_BY || 'BGADPL',
})

// "Welcome to ##Field##, powered by ##Field##. Your OTP for registration ##Field##. ..." exactly as approved on DLT
export function otpSmsText(otp, c = smsConfig()) {
  return `Welcome to ${c.brand}, powered by ${c.poweredBy}. Your OTP for registration ${otp}. This OTP is valid for ${OTP_TTL_MS / 60000} minutes. Please do not share it with anyone.${c.senderId}`
}

// Indian mobile numbers go out with the 91 country code: "+91 98765-43210" -> "919876543210"
export function smsNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits
}

// Only called in real mode (OTP_MODE=real). The user sees a plain message; the real reason is logged.
export async function sendSms(phone, otp) {
  const c = smsConfig()
  const failed = (why) => {
    console.error(`[sms] OTP to ***${String(phone).slice(-4)} not sent: ${why}`)
    return new HttpError(502, 'We could not send the OTP right now. Please try again in a moment.')
  }
  if (!c.apiKey || !c.senderId || !c.templateId) throw failed('SMS_API_KEY, SMS_SENDER_ID and SMS_DLT_TEMPLATE_ID must be set')

  const params = new URLSearchParams({
    APIKey: c.apiKey, senderid: c.senderId, channel: c.channel, DCS: '0', flashsms: '0',
    number: smsNumber(phone), text: otpSmsText(otp, c), DLTTemplateId: c.templateId,
  })
  if (c.peId) params.set('PEID', c.peId)
  if (c.route) params.set('route', c.route)

  let body
  try {
    const res = await fetch(`${c.url}?${params}`, { signal: AbortSignal.timeout(10000) })
    body = await res.json().catch(() => null)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
  } catch (err) {
    throw failed(err.message)
  }
  // SMSIndiaHub answers { ErrorCode: "000", ErrorMessage: "Done", ... } when the message is accepted
  if (!body || String(body.ErrorCode) !== '000') throw failed(`provider said ${body?.ErrorCode ?? '?'} ${body?.ErrorMessage ?? ''}`.trim())
}
