import { useState, useEffect, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { Mail } from "lucide-react"
import { deliveryAPI } from "@food/api"
import { clearModuleAuth } from "@food/utils/auth"
import { useCompanyName } from "@food/hooks/useCompanyName"
import {
  loadBusinessSettings,
  getCachedSettings,
  getAppFavicon,
  updateBrowserFavicon,
} from "@common/utils/businessSettings"
import { BrandLogo, BrandWordmark, PhoneLoginCard } from "@common/components/auth/BrandLogin"
import { resetOnboardingClientStateForPhone } from "../../utils/signupSubmit"

export default function DeliverySignIn() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const location = useLocation()
  const phoneInputRef = useRef(null)
  const searchParams = new URLSearchParams(location.search)
  const referralCode = searchParams.get("ref") || ""

  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    const stored = sessionStorage.getItem("deliveryAuthData")
    if (stored) {
      try {
        const data = JSON.parse(stored)
        if (data.phone) {
          const phoneDigits = data.phone.replace("+91", "").trim()
          setFormData((prev) => ({ ...prev, phone: phoneDigits }))
        }
      } catch {
        /* ignore */
      }
    }
  }, [])

  useEffect(() => {
    const applyDeliveryBranding = () => {
      const deliveryFavicon = getAppFavicon("delivery")
      if (deliveryFavicon) updateBrowserFavicon(deliveryFavicon)
    }

    if (getCachedSettings()) {
      applyDeliveryBranding()
    } else {
      loadBusinessSettings().then(applyDeliveryBranding)
    }

    const handleSettingsUpdate = (event) => {
      const settings = event?.detail
      if (!settings) return
      const favicon = settings.deliveryFavicon?.url || settings.favicon?.url || ""
      if (favicon) updateBrowserFavicon(favicon)
    }

    window.addEventListener("businessSettingsUpdated", handleSettingsUpdate)
    return () => window.removeEventListener("businessSettingsUpdated", handleSettingsUpdate)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return
    const update = () => {
      const vv = window.visualViewport
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      setKeyboardInset(inset > 80 ? inset : 0)
    }
    update()
    window.visualViewport.addEventListener("resize", update)
    window.visualViewport.addEventListener("scroll", update)
    return () => {
      window.visualViewport.removeEventListener("resize", update)
      window.visualViewport.removeEventListener("scroll", update)
    }
  }, [])

  const validatePhone = (phone) => {
    if (!phone || phone.trim() === "") return "Phone number is required"
    const digitsOnly = phone.replace(/\D/g, "")
    if (digitsOnly.length < 7) return "Phone number must be at least 7 digits"
    if (digitsOnly.length !== 10) return "Phone number must be exactly 10 digits"
    return ""
  }

  const handleSendOTP = async () => {
    setError("")
    const phoneError = validatePhone(formData.phone)
    if (phoneError) {
      setError(phoneError)
      return
    }

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      setIsSending(true)
      clearModuleAuth("delivery")
      // Drop any previous account's onboarding cache before OTP for this phone
      resetOnboardingClientStateForPhone(formData.phone)
      await deliveryAPI.sendOTP(fullPhone, "login")

      sessionStorage.setItem(
        "deliveryAuthData",
        JSON.stringify({
          method: "phone",
          phone: fullPhone,
          isSignUp: false,
          purpose: "login",
          module: "delivery",
        })
      )

      if (referralCode) {
        sessionStorage.setItem("deliveryPendingReferralRef", referralCode)
      } else {
        sessionStorage.removeItem("deliveryPendingReferralRef")
      }

      navigate("/food/delivery/otp")
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to send OTP. Please try again."
      setError(message)
    } finally {
      setIsSending(false)
    }
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData({ ...formData, phone: value })
    if (error) setError(validatePhone(value))
  }

  const isValid = !validatePhone(formData.phone)

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#140b07] flex flex-col"
      style={{ paddingBottom: keyboardInset ? keyboardInset + 24 : undefined }}
    >
      {/* ── Copper glow + flowing ribbons ── */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[520px] h-[520px] rounded-full bg-[#E8732C]/25 blur-[110px]" />
        <div className="absolute bottom-[-120px] -right-20 w-[380px] h-[380px] rounded-full bg-[#C2541F]/30 blur-[100px]" />
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 400 860" preserveAspectRatio="none">
          <defs>
            <linearGradient id="dl-rib" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#F3A06A" stopOpacity="0.55" />
              <stop offset="1" stopColor="#7A2E10" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <path d="M-40 120 C 80 60, 60 260, -20 340" stroke="url(#dl-rib)" strokeWidth="38" fill="none" />
          <path d="M440 520 C 320 560, 360 720, 440 760" stroke="url(#dl-rib)" strokeWidth="44" fill="none" />
          <path d="M-20 780 C 120 700, 280 860, 420 720 L420 900 L-20 900 Z" fill="#2a160c" />
          <path d="M-20 790 C 120 710, 280 870, 420 730" stroke="#F3A06A" strokeOpacity="0.55" strokeWidth="1.5" fill="none" />
          <path d="M60 170 Q 200 80 340 170" stroke="#E8732C" strokeOpacity="0.35" strokeDasharray="2 7" fill="none" />
        </svg>
        {/* Floating message tiles */}
        <div className="absolute top-[11%] left-[7%] -rotate-12 w-12 h-12 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-center justify-center shadow-lg">
          <Mail className="w-6 h-6 text-[#F3A06A]" />
        </div>
        <div className="absolute top-[9%] right-[7%] rotate-6 w-12 h-12 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-sm flex items-center justify-center shadow-lg">
          <Mail className="w-6 h-6 text-[#F3A06A]" />
        </div>
      </div>

      {/* ── Brand ── */}
      <div className={`relative z-10 flex flex-col items-center text-center px-5 ${keyboardInset ? "pt-8 pb-5" : "pt-14 pb-8"}`}>
        <BrandLogo
          appType="delivery"
          companyName={companyName}
          className={`${keyboardInset ? "w-14 h-14" : "w-24 h-24"} drop-shadow-[0_8px_24px_rgba(232,115,44,0.55)] transition-all`}
        />
        <BrandWordmark
          name={companyName}
          className="mt-3 text-3xl"
          baseClass="text-white"
          accentClass="text-[#E8732C]"
        />
        {!keyboardInset && (
          <p className="mt-2 text-[10px] font-medium tracking-[0.35em] uppercase text-white/60">
            Business Messaging Platform
          </p>
        )}
      </div>

      {/* ── Login card ── */}
      <div className="relative z-10 flex-1 px-5">
        <div className="mx-auto w-full max-w-md delivery-animate-in">
          <PhoneLoginCard
            theme="delivery"
            subtitle="Sign in to your delivery partner account"
            phone={formData.phone}
            onPhoneChange={handlePhoneChange}
            onSubmit={handleSendOTP}
            error={error}
            loading={isSending}
            disabled={!isValid}
            inputRef={phoneInputRef}
            termsTo="/food/delivery/terms"
            privacyTo="/food/delivery/privacy"
            hideTerms={!!keyboardInset}
          />
        </div>
      </div>

      <p
        className={`relative z-10 text-center text-[11px] text-white/50 py-6 tracking-[0.3em] uppercase ${keyboardInset ? "hidden" : ""}`}
      >
        © {new Date().getFullYear()} {companyName} Partner
      </p>
    </div>
  )
}
