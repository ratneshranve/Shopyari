import { useEffect, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { ChefHat, Store, TrendingUp } from "lucide-react"
import { restaurantAPI } from "@food/api"
import { useCompanyName } from "@food/hooks/useCompanyName"
import { loadBusinessSettings, getRestaurantLoginBanner } from "@common/utils/businessSettings"
import loginBg from "@food/assets/restaurant/restaurant_login_bg.png"
import { BrandLogo, BrandWordmark, PhoneLoginCard } from "@common/components/auth/BrandLogin"
import BackToVendorAppsButton from "@common/components/BackToVendorAppsButton"

const DEFAULT_COUNTRY_CODE = "+91"

export default function RestaurantLogin() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const phoneInputRef = useRef(null)

  const [bannerUrl, setBannerUrl] = useState(() => {
    const b = getRestaurantLoginBanner()
    return b?.url && b?.active ? b.url : loginBg
  })
  const [formData, setFormData] = useState(() => {
    const saved = sessionStorage.getItem("restaurantLoginPhone")
    return { phone: saved || "", countryCode: DEFAULT_COUNTRY_CODE }
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  /* ── Settings ── */
  useEffect(() => {
    const load = async () => {
      try {
        await loadBusinessSettings()
        const b = getRestaurantLoginBanner()
        setBannerUrl(b?.url && b?.active ? b.url : loginBg)
      } catch {}
    }
    load()
    const handler = async () => { await load() }
    window.addEventListener("businessSettingsUpdated", handler)
    return () => window.removeEventListener("businessSettingsUpdated", handler)
  }, [])

  /* ── Keyboard inset (Flutter WebView safe) ── */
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
    if (!phone?.trim()) return "Phone number is required"
    const d = phone.replace(/\D/g, "")
    if (d.length !== 10) return "Enter a valid 10-digit mobile number"
    if (!["6", "7", "8", "9"].includes(d[0])) return "Invalid Indian mobile number"
    return ""
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData((p) => ({ ...p, phone: value }))
    sessionStorage.setItem("restaurantLoginPhone", value)
    if (error) setError(validatePhone(value))
  }

  const handleSendOTP = async () => {
    const phoneError = validatePhone(formData.phone)
    setError(phoneError)
    if (phoneError) return

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()
    try {
      setIsSending(true)
      await restaurantAPI.sendOTP(fullPhone, "login")
      sessionStorage.setItem("restaurantAuthData", JSON.stringify({ method: "phone", phone: fullPhone, isSignUp: false, module: "restaurant" }))
      navigate("/food/restaurant/otp")
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || "Failed to send OTP. Please try again.")
    } finally {
      setIsSending(false)
    }
  }

  const isValid = !validatePhone(formData.phone)

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden bg-[#FFF1F1] flex flex-col"
      style={{ paddingBottom: keyboardInset ? `${keyboardInset}px` : undefined }}
    >
      {!keyboardInset && <BackToVendorAppsButton />}

      {/* ── Hero image (admin banner or default kitchen photo) ── */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[62vh] min-h-[380px]">
        <img src={bannerUrl} alt="" className="w-full h-full object-cover object-right" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#FFF1F1] via-[#FFF1F1]/85 to-[#FFF1F1]/10" />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#FFF1F1] to-transparent" />
      </div>
      {/* Bottom red wave */}
      <svg aria-hidden="true" className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-40" viewBox="0 0 400 160" preserveAspectRatio="none">
        <path d="M0 90 C 110 40, 250 150, 400 70 L400 160 L0 160 Z" fill="#D7141F" fillOpacity="0.9" />
        <path d="M0 115 C 130 70, 260 165, 400 105 L400 160 L0 160 Z" fill="#A50E17" />
      </svg>

      {/* ── Hero copy ── */}
      <div className={`relative z-10 w-full max-w-md mx-auto px-6 ${keyboardInset ? "pt-6 pb-4" : "pt-16 pb-8"}`}>
        <div className="flex flex-col items-start">
          <BrandLogo appType="restaurant" companyName={companyName} className="w-14 h-14" />
          <BrandWordmark name={companyName} className="mt-1 text-lg" accentClass="text-[#D7141F]" />
        </div>

        {!keyboardInset && (
          <>
            <h2 className="mt-6 text-[34px] leading-[1.05] font-extrabold tracking-tight text-slate-900">
              Grow Your
              <br />
              <span className="text-[#D7141F]">Restaurant</span>
              <br />
              with Us
            </h2>
            <p className="mt-3 max-w-[15rem] text-sm text-slate-600 leading-relaxed">
              Manage orders, menu and business — all in one place
            </p>
            <div className="mt-5 flex gap-2.5">
              {[Store, ChefHat, TrendingUp].map((Icon, i) => (
                <span key={i} className="w-10 h-10 rounded-full bg-white shadow-md flex items-center justify-center">
                  <Icon className="w-5 h-5 text-[#D7141F]" />
                </span>
              ))}
            </div>
          </>
        )}
      </div>

      {/* ── Login card ── */}
      <div className="relative z-10 flex-1 w-full max-w-md mx-auto px-5">
        <PhoneLoginCard
          theme="restaurant"
          subtitle="Sign in to your restaurant partner account"
          phone={formData.phone}
          onPhoneChange={handlePhoneChange}
          onSubmit={handleSendOTP}
          error={error}
          loading={isSending}
          disabled={!isValid}
          inputRef={phoneInputRef}
          termsTo="/food/restaurant/terms"
          privacyTo="/food/restaurant/privacy"
          hideTerms={!!keyboardInset}
          showTopBar
        />
      </div>

      <p className={`relative z-10 text-center text-[11px] text-white/80 py-5 tracking-[0.3em] uppercase ${keyboardInset ? "hidden" : ""}`}>
        © {new Date().getFullYear()} {companyName}
      </p>
    </div>
  )
}
