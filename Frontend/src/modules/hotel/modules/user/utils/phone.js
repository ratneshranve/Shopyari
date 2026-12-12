// What a mobile number box keeps: digits only, 10 at most. A pasted +91 or leading 0 is dropped.
export function mobileDigits(value) {
  let digits = String(value || '').replace(/\D/g, '')
  if (digits.length > 10) digits = digits.replace(/^(91|0)/, '')
  return digits.slice(0, 10)
}
