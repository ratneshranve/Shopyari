import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { User, Phone, Mail, UserPlus, ChevronLeft, Gift } from 'lucide-react'
import { useAuthAssets } from '../../hooks/useAuthAssets.js'
import AuthHeroBanner from '../../components/auth/AuthHeroBanner.jsx'
import AuthLandscapePanel from '../../components/auth/AuthLandscapePanel.jsx'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { mobileDigits } from '../../utils/phone.js'

// A refer & earn link is /signup?ref=CODE. The code is kept in this browser so it is not lost if the visitor goes to the
// login page and comes back.
const REF_KEY = 'ovistays_referral_code'
const readSavedRef = () => { try { return localStorage.getItem(REF_KEY) || '' } catch { return '' } }
const saveRef = (code) => { try { code ? localStorage.setItem(REF_KEY, code) : localStorage.removeItem(REF_KEY) } catch { /* storage blocked */ } }
const rupees = (paise) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

// What has been typed is kept for this tab, so a refresh (or a visit to the terms page) does not empty the form
const FORM_KEY = 'ovistays_signup_form'
const readForm = () => { try { return JSON.parse(sessionStorage.getItem(FORM_KEY)) || {} } catch { return {} } }
const saveForm = (form) => { try { form ? sessionStorage.setItem(FORM_KEY, JSON.stringify(form)) : sessionStorage.removeItem(FORM_KEY) } catch { /* storage blocked */ } }

// The message for each field that is not filled in properly
function validate({ name, phone, email, agreeTerms }) {
  const errors = {}
  const n = name.trim()
  if (!n) errors.name = 'Please enter your full name'
  else if (n.length < 2 || n.length > 50) errors.name = 'Name must be 2 to 50 characters'
  else if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(n)) errors.name = 'Name can have letters only'
  if (!/^[6-9]\d{9}$/.test(phone)) errors.phone = 'Please enter a valid 10-digit mobile number'
  if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) errors.email = 'Please enter a valid email address'
  if (!agreeTerms) errors.agreeTerms = 'Please accept the Terms & conditions and Privacy policy to continue'
  return errors
}

export default function Signup() {
  const navigate = useNavigate()
  const { assets } = useAuthAssets()
  const [searchParams] = useSearchParams()
  const linkRef = (searchParams.get('ref') || '').trim().toUpperCase()

  const [formData, setFormData] = useState(() => {
    const kept = readForm()
    return {
      name: kept.name || '',
      phone: kept.phone || '',
      email: kept.email || '',
      agreeTerms: kept.agreeTerms === true,
      referralCode: linkRef || kept.referralCode || readSavedRef(),
    }
  })
  const [errors, setErrors] = useState({})
  useEffect(() => { saveForm(formData) }, [formData])
  const [invite, setInvite] = useState(null) // { valid, referrerName, refereeRewardPaise } for the code typed or from the link

  useEffect(() => { if (linkRef) saveRef(linkRef) }, [linkRef])

  // Check the code (after a short pause while typing) so the guest sees who invited them
  useEffect(() => {
    const code = formData.referralCode.trim()
    if (code.length < 4) { setInvite(null); return }
    const t = setTimeout(() => {
      api.get(`/user/referral/check/${encodeURIComponent(code)}`).then((r) => setInvite(r.data?.data || null)).catch(() => setInvite(null))
    }, 400)
    return () => clearTimeout(t)
  }, [formData.referralCode])

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : name === 'phone' ? mobileDigits(value) : value,
    }))
    setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  const handleSignup = async (e) => {
    e.preventDefault()
    setError('')

    const found = validate(formData)
    setErrors(found)
    if (Object.keys(found).length) return

    const cleanPhone = formData.phone
    const email = formData.email.trim()
    const referralCode = formData.referralCode.trim().toUpperCase()
    if (referralCode && invite && !invite.valid) {
      setError('This referral code is not valid. Check it or leave it empty.')
      return
    }

    setLoading(true)
    try {
      const fullPhone = `+91 ${cleanPhone}`
      const response = await api.post('/user/auth/register', {
        name: formData.name.trim(),
        phone: fullPhone,
        email: email || undefined,
        acceptTerms: true,
        referralCode: referralCode || undefined,
      })
      saveRef('')
      saveForm(null)

      // Navigate to OTP verification page
      navigate('/hotel/auth/verify-otp', {
        state: {
          phone: fullPhone,
          name: formData.name.trim(),
          demoOtp: response.data?.data?.demoOtp || '123456',
        },
      })
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-white flex flex-col lg:flex-row overflow-x-hidden">
      {/* Laptop / Desktop Landscape Showcase (Left Panel) */}
      <AuthLandscapePanel
        imageUrl={assets.authHeroBanner}
        tagline={assets.authTagline}
        subtagline={assets.authSubtagline}
        tagText={assets.tagText}
      />

      {/* Form Section (Full width on mobile, 50% width on laptop) */}
      <div className="w-full lg:w-[50%] xl:w-[48%] min-h-screen min-h-dvh bg-white flex flex-col justify-between">
        <div className="flex min-h-screen min-h-dvh flex-col">
          {/* Mobile Hero Banner (Visible only on mobile/tablet) */}
          <div className="lg:hidden">
            <AuthHeroBanner
              imageUrl={assets.authHeroBanner}
              tagline={assets.authTagline}
              subtagline={assets.authSubtagline}
              showBack={true}
              onBack={() => navigate('/hotel/auth/login')}
            />
          </div>

          {/* Form Content (Centered and Spacious on Laptop) */}
          <div className="w-full max-w-md mx-auto flex flex-1 flex-col gap-[clamp(0.75rem,2.2dvh,1.25rem)] px-[clamp(1.25rem,6vw,2rem)] pt-[clamp(0.5rem,2dvh,1rem)] lg:pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {/* Desktop Back Button & Brand Logo */}
            <div className="hidden lg:flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigate('/hotel/auth/login')}
                className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] hover:text-[#14213D] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back to Login</span>
              </button>

              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#003B97] text-white font-bold flex items-center justify-center text-xs shadow-sm">
                  O
                </div>
                <span className="font-serif-display text-lg font-bold text-[#14213D]">
                  Ovi<span className="text-[#003B97]">Stays</span>
                </span>
              </div>
            </div>

            {/* Circular Primary Badge in #003B97 */}
            <div className="auth-header-badge !w-10 !h-10 !mb-0 !shrink-0 sm:!w-[52px] sm:!h-[52px]">
              <UserPlus className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>

            {/* Header Titles */}
            <div className="text-center">
              <h2 className="app-heading">
                Create account
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                Sign up to book your dream villa and manage your stays easily.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-[#DC2626]/30 text-[#DC2626] text-xs text-center font-medium">
                {error}
              </div>
            )}

            {/* Signup Form */}
            <form onSubmit={handleSignup} noValidate className="flex flex-col gap-[clamp(0.625rem,1.8dvh,0.875rem)]">
              {/* Full name */}
              <div className="auth-input-wrapper">
                <div className="pl-3.5 text-[#64748B]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="Full name"
                  className="auth-input !py-1.5 sm:!py-[0.85rem] pl-2.5"
                  required
                />
              </div>

              {errors.name && <p className="-mt-1 text-[11.5px] font-medium text-[#DC2626]">{errors.name}</p>}

              {/* Mobile number */}
              <div className="auth-input-wrapper">
                <div className="flex items-center pl-3 pr-2 py-1.5 sm:py-2 border-r border-[#DCE5F3] text-xs font-semibold text-[#14213D] select-none">
                  <Phone className="w-3.5 h-3.5 text-[#64748B] mr-1.5" />
                  <span aria-label="Country code">+91</span>
                </div>
                <input
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="Mobile number"
                  inputMode="numeric"
                  className="auth-input !py-1.5 sm:!py-[0.85rem]"
                  required
                />
              </div>


              {errors.phone && <p className="-mt-1 text-[11.5px] font-medium text-[#DC2626]">{errors.phone}</p>}

              {/* Optional Email */}
              <div className="auth-input-wrapper">
                <div className="pl-3.5 text-[#64748B]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="Email address (Optional)"
                  className="auth-input !py-1.5 sm:!py-[0.85rem] pl-2.5"
                />
              </div>
              {errors.email && <p className="-mt-1 text-[11.5px] font-medium text-[#DC2626]">{errors.email}</p>}
              {/* Referral code (filled in from an invite link) */}
              <div className="auth-input-wrapper">
                <div className="pl-3.5 text-[#64748B]">
                  <Gift className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  name="referralCode"
                  value={formData.referralCode}
                  onChange={(e) => setFormData((prev) => ({ ...prev, referralCode: e.target.value.toUpperCase().replace(/\s/g, '') }))}
                  placeholder="Referral code (Optional)"
                  maxLength={16}
                  className="auth-input !py-1.5 sm:!py-[0.85rem] pl-2.5 uppercase"
                />
              </div>
              {invite?.valid && (
                <p className="-mt-1 text-[11.5px] font-medium text-emerald-700">
                  Invited by {invite.referrerName}.{invite.refereeRewardPaise > 0 ? ` You get ${rupees(invite.refereeRewardPaise)} in your wallet as soon as you sign up.` : ''}
                </p>
              )}
              {invite && !invite.valid && formData.referralCode.trim() && (
                <p className="-mt-1 text-[11.5px] font-medium text-[#DC2626]">This referral code is not valid.</p>
              )}

              {/* Terms and Privacy Checkbox */}
              <div className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  id="agreeTerms"
                  name="agreeTerms"
                  checked={formData.agreeTerms}
                  onChange={handleChange}
                  className="mt-0.5 w-4 h-4 rounded text-[#003B97] focus:ring-[#003B97] accent-[#003B97] cursor-pointer"
                />
                <label
                  htmlFor="agreeTerms"
                  className="text-[11.5px] text-[#64748B] leading-tight select-none cursor-pointer"
                >
                  I agree to the{' '}
                  <Link to="/hotel/terms" onClick={(e) => e.stopPropagation()} className="font-medium text-[#14213D] underline underline-offset-2">
                    Terms &amp; conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/hotel/privacy-policy" onClick={(e) => e.stopPropagation()} className="font-medium text-[#14213D] underline underline-offset-2">
                    Privacy policy
                  </Link>
                </label>
              </div>

              {errors.agreeTerms && <p className="-mt-1 text-[11.5px] font-medium text-[#DC2626]">{errors.agreeTerms}</p>}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="btn-luxury-primary !py-2.5 sm:!py-[0.95rem]"
              >
                <span>{loading ? 'Creating account...' : 'Create account'}</span>
              </button>
            </form>

            {/* Link to Sign in */}
            <p className="text-center text-xs text-[#64748B]">
              Already have an account?{' '}
              <Link
                to="/hotel/auth/login"
                className="font-semibold text-[#003B97] hover:text-[#1E5BBF] transition-colors ml-1"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
