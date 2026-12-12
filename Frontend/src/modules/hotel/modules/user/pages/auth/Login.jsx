import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BedDouble, Tag, ShieldCheck, ArrowRight } from 'lucide-react'
import { useAuthAssets } from '../../hooks/useAuthAssets.js'
import AuthHeroBanner from '../../components/auth/AuthHeroBanner.jsx'
import AuthLandscapePanel from '../../components/auth/AuthLandscapePanel.jsx'
import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { mobileDigits } from '../../utils/phone.js'

export default function Login() {
  const navigate = useNavigate()
  const { assets } = useAuthAssets()

  const [phone, setPhone] = useState('')
  const COUNTRY_CODE = '+91' // numbers are Indian; no choice is shown, the same code is used on signup
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSendOtp = async (e) => {
    e?.preventDefault()
    setError('')

    const cleanPhone = mobileDigits(phone)
    if (cleanPhone.length !== 10) {
      setError('Please enter a valid 10-digit mobile number')
      return
    }

    setLoading(true)
    try {
      const fullPhone = `${COUNTRY_CODE} ${cleanPhone}`
      const response = await api.post('/user/auth/send-otp', {
        phone: fullPhone,
      })

      // Navigate to verify OTP page with state
      navigate('/hotel/auth/verify-otp', {
        state: {
          phone: fullPhone,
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
    <div className="min-h-dvh w-full bg-white flex flex-col lg:flex-row overflow-x-hidden">
      {/* Laptop / Desktop Landscape Showcase (Left Panel) */}
      <AuthLandscapePanel
        imageUrl={assets.authHeroBanner}
        tagline={assets.authTagline}
        subtagline={assets.authSubtagline}
        tagText={assets.tagText}
      />

      {/* Form Section (Full width on mobile, 50% width on laptop) */}
      <div className="w-full min-w-0 lg:w-[50%] xl:w-[48%] min-h-dvh bg-white flex flex-col lg:justify-center">
        <div>
          {/* Mobile Hero Banner with Organic Wavy Curve (Visible only on mobile/tablet) */}
          <div className="lg:hidden">
            <AuthHeroBanner
              imageUrl={assets.authHeroBanner}
              tagline={assets.authTagline}
              subtagline={assets.authSubtagline}
            />

            {/* Mobile 3 Value Proposition Cards */}
            <div className="grid grid-cols-3 gap-2 px-[clamp(0.75rem,4vw,1.25rem)] py-[clamp(0.75rem,2.2dvh,1rem)] border-b border-[#DCE5F3]">
              <div className="flex flex-col items-center text-center min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#E5EEFF] flex items-center justify-center text-[#003B97] mb-1.5 shadow-xs">
                  <BedDouble className="w-4 h-4" />
                </div>
                <span className="text-[clamp(10px,3vw,12px)] font-semibold text-[#14213D] leading-tight">
                  Wide selection
                </span>
                <span className="text-[clamp(10px,2.8vw,11px)] text-[#64748B] mt-0.5 leading-tight">
                  1000+ villas to choose from
                </span>
              </div>

              <div className="flex flex-col items-center text-center min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#E5EEFF] flex items-center justify-center text-[#003B97] mb-1.5 shadow-xs">
                  <Tag className="w-4 h-4" />
                </div>
                <span className="text-[clamp(10px,3vw,12px)] font-semibold text-[#14213D] leading-tight">
                  Best price
                </span>
                <span className="text-[clamp(10px,2.8vw,11px)] text-[#64748B] mt-0.5 leading-tight">
                  Guaranteed deals
                </span>
              </div>

              <div className="flex flex-col items-center text-center min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#E5EEFF] flex items-center justify-center text-[#003B97] mb-1.5 shadow-xs">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <span className="text-[clamp(10px,3vw,12px)] font-semibold text-[#14213D] leading-tight">
                  Secure booking
                </span>
                <span className="text-[clamp(10px,2.8vw,11px)] text-[#64748B] mt-0.5 leading-tight">
                  Data always safe
                </span>
              </div>
            </div>
          </div>

          {/* Form Content (Centered and Spacious on Laptop) */}
          <div className="w-full max-w-md mx-auto px-[clamp(1.25rem,6vw,2rem)] pt-[clamp(1rem,3dvh,1.5rem)] lg:pt-16 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {/* Desktop Brand Logo indicator */}
            <div className="hidden lg:flex items-center gap-2 mb-8">
              <div className="w-8 h-8 rounded-lg bg-[#003B97] text-white font-bold flex items-center justify-center text-sm shadow-md shadow-[#003B97]/30">
                O
              </div>
              <span className="font-serif-display text-xl font-bold text-[#14213D]">
                Ovi<span className="text-[#003B97]">Stays</span>
              </span>
            </div>

            {/* Heading */}
            <div className="text-center lg:text-left mb-4">
              <h2 className="app-heading">
                Welcome back!
              </h2>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                Login or create your account using your mobile number
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-[#DC2626]/30 text-[#DC2626] text-xs text-center font-medium">
                {error}
              </div>
            )}

            {/* Mobile number Input Form */}
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="auth-input-wrapper">

                {/* Input */}
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(mobileDigits(e.target.value))}
                  placeholder="Enter mobile number"
                  inputMode="numeric"
                  className="auth-input"
                  required
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={loading}
                className="btn-luxury-primary"
              >
                <span>{loading ? 'Sending OTP...' : 'Send OTP'}</span>
                {!loading && <ArrowRight className="w-4 h-4 ml-1" />}
              </button>
            </form>

            {/* Link only */}
            <div className="mt-3 text-center lg:text-left">
              <p className="text-xs text-[#64748B]">
                Don't have an account?{' '}
                <Link
                  to="/hotel/auth/signup"
                  className="font-semibold text-[#003B97] hover:text-[#1E5BBF] transition-colors ml-1"
                >
                  Sign up
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
