import React, { useEffect, useState, useRef, useMemo } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Loader2,
  LayoutGrid,
  HardHat,
  QrCode,
  Home,
  CalendarClock,
  ShoppingBasket,
  Car,
  PackagePlus,
} from "lucide-react"
import { toast } from "sonner"
import { authAPI, userAPI } from "@food/api"
import { isModuleAuthenticated, setAuthData } from "@food/utils/auth"
import { loadBusinessSettings, getCompanyName, setAppType } from "@common/utils/businessSettings"
import { useEnabledModules } from "@common/hooks/useEnabledModules"
import {
  resolvePostLoginRedirect,
  clearPostLoginRedirect,
  rememberPostLoginRedirect,
} from "@core/utils/postLoginRedirect"

/* Shared app palette (same tokens as the service picker / super-app home). */
const INK = "var(--app-text, #1C1A17)"
const INK_SOFT = "var(--app-muted, #6B635A)"
const PAPER = "var(--app-bg, #FBF8F3)"
const GOLD = "var(--app-primary, #C9A04A)"
const GOLD_DEEP = "var(--app-accent, #A97E2C)"
const SERIF = "'Manrope', 'Inter', sans-serif"

/* The service tiles shown above the login card, in the order of the home screen. */
const SERVICE_TILES = [
  { moduleKey: "construction", label: "Construction", Icon: HardHat },
  { moduleKey: "security", label: "QR Security", Icon: QrCode },
  { moduleKey: "serviceProvider", label: "Home Service", Icon: Home },
  { moduleKey: "amc", label: "Annual Maintenance", Icon: CalendarClock },
  { moduleKey: "quickCommerce", label: "Food & Grocery", Icon: ShoppingBasket },
  { moduleKey: "taxi", label: "Taxi", Icon: Car },
  { moduleKey: "porter", label: "Shipping", Icon: PackagePlus },
]

/* Soft gold ribbons in the corners + the city skyline behind the hero. */
function LoginBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <svg className="absolute -top-px inset-x-0 w-full h-40" viewBox="0 0 400 160" preserveAspectRatio="none">
        <path d="M0 0 H400 V34 C300 92, 150 10, 0 78 Z" fill={GOLD} fillOpacity="0.16" />
        <path d="M0 0 H400 V14 C290 70, 150 -6, 0 56 Z" fill={GOLD_DEEP} fillOpacity="0.22" />
      </svg>
      <img
        src="/city_skyline_footer.png"
        alt=""
        className="absolute top-20 right-0 w-[320px] max-w-none opacity-[0.18] mix-blend-multiply"
      />
      <div className="absolute top-[34%] -left-24 w-64 h-64 rounded-full blur-3xl" style={{ background: "rgba(201,160,74,0.18)" }} />
      <div className="absolute bottom-[18%] -right-20 w-56 h-56 rounded-full blur-3xl" style={{ background: "rgba(201,160,74,0.16)" }} />
    </div>
  )
}

/* Logo, wordmark and the "Services" chip. */
function LoginHeader({ companyName, onServicesClick }) {
  return (
    <div className="relative z-10 w-full max-w-md mx-auto px-5 pt-6 flex items-center gap-3">
      <img
        src="/logo.jpg"
        alt={companyName || "Logo"}
        className="w-14 h-14 rounded-2xl object-cover shadow-lg ring-1 ring-black/5 flex-shrink-0"
      />
      <div className="min-w-0 flex-1">
        <h1
          className="text-[22px] font-extrabold uppercase tracking-[0.12em] leading-none truncate"
          style={{ fontFamily: SERIF, color: INK }}
        >
          {companyName || "SMSPRO"}
        </h1>
        <p className="mt-1 text-[11px] font-medium" style={{ color: INK_SOFT }}>
          Powered by SMS Pro Venture
        </p>
      </div>
      <button
        type="button"
        onClick={onServicesClick}
        className="flex items-center gap-1.5 rounded-full border bg-white/70 px-3.5 py-2 text-xs font-bold transition-colors hover:bg-white"
        style={{ borderColor: GOLD, color: INK }}
      >
        <LayoutGrid className="w-3.5 h-3.5" strokeWidth={2.5} />
        Services
      </button>
    </div>
  )
}

/* "Smart Services. Simpler Life." headline. */
function LoginHero() {
  return (
    <div className="relative z-10 w-full max-w-md mx-auto px-5 pt-7">
      <h2 className="text-[38px] leading-[1.02] font-extrabold tracking-tight" style={{ fontFamily: SERIF, color: INK }}>
        Smart Services.
        <br />
        <span style={{ color: GOLD_DEEP }}>Simpler Life.</span>
      </h2>
      <svg className="mt-2 w-40 h-3" viewBox="0 0 160 12" fill="none" aria-hidden="true">
        <path d="M2 9 C 46 1, 110 1, 158 6" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      </svg>
      <p className="mt-3 max-w-[17rem] text-sm leading-relaxed" style={{ color: INK_SOFT }}>
        All your essential services in one powerful platform.
      </p>
    </div>
  )
}

/* Tiles for the enabled modules — tapping one jumps to the sign-in card. */
function ServiceGrid({ tiles, onTileClick, gridRef }) {
  if (!tiles.length) return null
  return (
    <div ref={gridRef} className="relative z-10 w-full max-w-md mx-auto px-5 pt-6 grid grid-cols-3 gap-2.5 sm:gap-3">
      {tiles.map(({ moduleKey, label, Icon }) => (
        <button
          key={moduleKey}
          type="button"
          onClick={onTileClick}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-white/80 px-2 py-4 shadow-[0_10px_24px_-18px_rgba(28,26,23,0.55)] ring-1 ring-black/5 backdrop-blur-sm transition-transform active:scale-[0.97] hover:bg-white"
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl"
            style={{ background: "rgba(201,160,74,0.14)", color: GOLD_DEEP }}
          >
            <Icon className="h-5 w-5" strokeWidth={2} />
          </span>
          <span className="text-[11px] font-bold leading-tight text-center" style={{ color: INK }}>
            {label}
          </span>
        </button>
      ))}
    </div>
  )
}

export default function UnifiedOTPFastLogin() {
  const RESEND_COOLDOWN_SECONDS = 60
  const [phoneNumber, setPhoneNumber] = useState("")
  const [otp, setOtp] = useState("")
  const [step, setStep] = useState(1)

  // Phone OTP is the only sign-in method on this screen.
  const getIdentifier = () => phoneNumber
  const [loading, setLoading] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)
  const [showNameInput, setShowNameInput] = useState(false)
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState("")
  const [phoneError, setPhoneError] = useState("")
  const [companyName, setCompanyName] = useState(() => getCompanyName())
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        setAppType('user')
        const settings = await loadBusinessSettings()
        if (settings) {
          setCompanyName(getCompanyName())
        }
      } catch (error) {}
    }
    fetchSettings()
  }, [])
  const searchParams = new URLSearchParams(location.search)
  const referralCode = searchParams.get("ref") || ""
  
  const submitting = useRef(false)
  // Honor redirectTo, from (string|location), ?redirect=, and sessionStorage (refresh-safe).
  const redirectTo = useMemo(
    () =>
      resolvePostLoginRedirect({
        location,
        searchParams,
        defaultPath: "/portal",
      }),
    [location],
  )

  useEffect(() => {
    // Persist so a refresh on the login page still returns to the prior route.
    if (redirectTo && redirectTo !== "/portal") {
      rememberPostLoginRedirect(redirectTo)
    }
  }, [redirectTo])

  const finishLoginAndRedirect = () => {
    clearPostLoginRedirect()
    navigate(redirectTo, { replace: true })
  }

  useEffect(() => {
    if (!isModuleAuthenticated("user")) return
    finishLoginAndRedirect()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot when already auth
  }, [])

  const clearNameFlow = () => {
    setShowNameInput(false)
    setName("")
    setNameError("")
  }

  const normalizedPhone = () => {
    const digits = String(phoneNumber).replace(/\D/g, "").slice(-15)
    return digits.length >= 8 ? digits : ""
  }

  const handleSendOTP = async (e) => {
    e.preventDefault()
    const identifier = getIdentifier()
    if (!phoneNumber.trim()) {
      setPhoneError("Phone number is required")
      return
    }
    const phoneDigits = String(identifier).replace(/\D/g, "").slice(-15)
    if (phoneDigits.length < 10) {
      setPhoneError("Please enter a valid 10-digit phone number")
      return
    }

    if (submitting.current) return
    submitting.current = true
    setLoading(true)
    try {
      clearNameFlow()
      await authAPI.sendOTP(identifier, "login", null)
      setOtpSent(true)
      setOtp("")
      setStep(2)
      setResendTimer(RESEND_COOLDOWN_SECONDS)
      toast.success("OTP sent! Check your phone.")
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to send OTP."
      toast.error(msg)
    } finally {
      setLoading(false)
      submitting.current = false
    }
  }

  const handleResendOTP = async () => {
    const identifier = getIdentifier()
    if (!phoneNumber.trim()) {
      setPhoneError("Phone number is required")
      return
    }
    const phoneDigits = String(identifier).replace(/\D/g, "").slice(-15)
    if (phoneDigits.length < 10) {
      setPhoneError("Please enter a valid 10-digit phone number")
      return
    }
    if (resendTimer > 0 || submitting.current) return
    submitting.current = true
    setLoading(true)
    try {
      clearNameFlow()
      await authAPI.sendOTP(identifier, "login", null)
      setOtp("")
      setOtpSent(true)
      setResendTimer(RESEND_COOLDOWN_SECONDS)
      toast.success("Verification code resent successfully.")
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to resend OTP."
      toast.error(msg)
    } finally {
      setLoading(false)
      submitting.current = false
    }
  }

  const handleEditNumber = () => {
    setStep(1)
    setOtp("")
    setResendTimer(0)
    clearNameFlow()
  }

  const handleVerifyOTP = async (e) => {
    e.preventDefault()
    const identifier = getIdentifier()
    const otpDigits = String(otp).replace(/\D/g, "").slice(0, 4)
    if (otpDigits.length !== 4) {
      toast.error("Please enter the 4-digit OTP")
      return
    }
    if (submitting.current) return
    submitting.current = true
    setLoading(true)
    try {
      // Try to get FCM token before verifying OTP
      let fcmToken = null;
      let platform = "web";
      try {
        if (typeof window !== "undefined") {
          if (window.flutter_inappwebview) {
            platform = "mobile";
            const handlerNames = ["getFcmToken", "getFCMToken", "getPushToken", "getFirebaseToken"];
            for (const handlerName of handlerNames) {
              try {
                const t = await Promise.race([
                  window.flutter_inappwebview.callHandler(handlerName, { module: "user" }),
                  new Promise((resolve) => setTimeout(() => resolve(null), 800))
                ]);
                if (t && typeof t === "string" && t.length > 20) {
                  fcmToken = t.trim();
                  break;
                }
              } catch (e) {}
            }
          } else {
            fcmToken = localStorage.getItem("fcm_web_registered_token_user") || null;
          }
        }
      } catch (e) {
        console.warn("Failed to get FCM token during login", e);
      }

      const response = await authAPI.verifyOTP(
        identifier, 
        otpDigits, 
        "login", 
        null, 
        null, 
        "user", 
        null, 
        referralCode, 
        fcmToken, 
        platform
      )
      const data = response?.data?.data || response?.data || {}
      const accessToken = data.accessToken
      const refreshToken = data.refreshToken || null
      const user = data.user

      if (!accessToken || !user) {
        throw new Error("Invalid response from server")
      }

      const hasName =
        user.name &&
        String(user.name).trim().length > 0 &&
        String(user.name).toLowerCase() !== "null"
      const needsName = data.isNewUser === true || !hasName

      if (needsName) {
        setAuthData("user", accessToken, user, refreshToken)
        window.dispatchEvent(new Event("userAuthChanged"))
        setShowNameInput(true)
        setLoading(false)
        submitting.current = false
        return
      }

      setAuthData("user", accessToken, user, refreshToken)
      window.dispatchEvent(new Event("userAuthChanged"))
      toast.success("Login successful!")
      finishLoginAndRedirect()
    } catch (err) {
      const status = err?.response?.status
      let msg = err?.response?.data?.message || err?.response?.data?.error || err?.message || "Invalid OTP. Please try again."
      if (status === 401) {
        if (/deactivat(ed|e)/i.test(String(msg))) {
          msg = "Your account is deactivated. Please contact support."
        } else {
          msg = "Invalid or expired code, or account not active."
        }
      }
      toast.error(msg)
    } finally {
      setLoading(false)
      submitting.current = false
    }
  }

  const handleSubmitName = async (e) => {
    e.preventDefault()

    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError("Please enter your name")
      return
    }

    if (trimmedName.length < 2) {
      setNameError("Name must be at least 2 characters")
      return
    }

    if (submitting.current) return
    submitting.current = true
    setLoading(true)
    setNameError("")

    try {
      const response = await userAPI.updateProfile({ name: trimmedName })
      const updatedUser =
        response?.data?.data?.user ||
        response?.data?.user ||
        response?.data?.data ||
        response?.data
      const storedToken = localStorage.getItem("user_accessToken") || localStorage.getItem("accessToken")
      const storedRefreshToken = localStorage.getItem("user_refreshToken") || null

      if (!storedToken || !updatedUser) {
        throw new Error("Invalid response from server")
      }

      setAuthData("user", storedToken, updatedUser, storedRefreshToken)
      window.dispatchEvent(new Event("userAuthChanged"))
      clearNameFlow()
      toast.success("Profile saved successfully!")
      finishLoginAndRedirect()
    } catch (err) {
      const status = err?.response?.status
      let msg = err?.response?.data?.message || err?.response?.data?.error || err?.message || "Failed to save your name."
      if (status === 401) {
        msg = "Invalid or expired code, or account not active."
      }
      toast.error(msg)
    } finally {
      setLoading(false)
      submitting.current = false
    }
  }

  useEffect(() => {
    if (step !== 2 || resendTimer <= 0) return
    const intervalId = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(intervalId)
  }, [step, resendTimer])

  const formatResendTimer = (seconds) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
  }


  const { modules: enabledModules } = useEnabledModules()
  const serviceTiles = useMemo(
    () => SERVICE_TILES.filter((t) => enabledModules[t.moduleKey] !== false),
    [enabledModules],
  )
  const phoneInputRef = useRef(null)
  const serviceGridRef = useRef(null)

  const focusPhoneInput = () => {
    phoneInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    phoneInputRef.current?.focus({ preventScroll: true })
  }

  const scrollToServices = () => {
    serviceGridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const onStepOne = step === 1 && !showNameInput

  return (
    <div
      className="relative min-h-screen w-full overflow-hidden font-sans flex flex-col"
      style={{ background: PAPER, color: INK }}
    >
      <LoginBackdrop />

      <LoginHeader companyName={companyName} onServicesClick={onStepOne ? scrollToServices : focusPhoneInput} />

      {onStepOne && (
        <>
          <LoginHero />
          <ServiceGrid tiles={serviceTiles} onTileClick={focusPhoneInput} gridRef={serviceGridRef} />
        </>
      )}

      {/* ── Login card ── */}
      <div className="relative z-10 flex-1 w-full max-w-md mx-auto px-5 pt-7 pb-8">
        <div
          className="relative w-full rounded-[28px] bg-white/90 backdrop-blur-xl px-6 pt-8 pb-7 sm:px-8 shadow-[0_24px_60px_-24px_rgba(28,26,23,0.45)]"
          style={{ border: "1px solid rgba(201,160,74,0.45)" }}
        >
          <span
            className="absolute top-3 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full"
            style={{ background: `linear-gradient(90deg, ${GOLD}, ${GOLD_DEEP})` }}
          />

          {(step === 2 || showNameInput) && (
            <button
              type="button"
              onClick={handleEditNumber}
              className="absolute top-5 left-5 flex items-center gap-1.5 text-xs font-semibold transition-colors group"
              style={{ color: INK_SOFT }}
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" strokeWidth={2} />
              Back
            </button>
          )}

          <div className="text-center mb-7">
            <div className="flex items-center justify-center gap-3">
              <span className="h-px w-8" style={{ background: GOLD }} />
              <h2
                className="text-[26px] sm:text-[30px] font-extrabold tracking-tight leading-tight"
                style={{ fontFamily: SERIF, color: INK }}
              >
                {step === 1 ? "Welcome Back!" : showNameInput ? "Create Account" : "Verify OTP"}
              </h2>
              <span className="h-px w-8" style={{ background: GOLD }} />
            </div>
            <p className="mt-1.5 text-sm" style={{ color: INK_SOFT }}>
              {step === 1
                ? "Sign in to access all services"
                : showNameInput
                  ? "Tell us your name to set up your profile"
                  : `We sent a verification code to +91 ${phoneNumber}`}
            </p>
          </div>

          <form
            onSubmit={showNameInput ? handleSubmitName : step === 1 ? handleSendOTP : handleVerifyOTP}
            noValidate
            className="space-y-5"
          >
            {step === 1 ? (
              <div className="space-y-2">
                <label htmlFor="user-login-phone" className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_SOFT }}>
                  Mobile number <span className="text-red-500">*</span>
                </label>
                <div
                  className={`flex items-center h-14 rounded-2xl bg-white border transition-all duration-200 focus-within:ring-4 ${
                    phoneError
                      ? "border-red-400 ring-4 ring-red-100"
                      : "focus-within:ring-[rgba(201,160,74,0.18)]"
                  }`}
                  style={phoneError ? undefined : { borderColor: "rgba(201,160,74,0.45)" }}
                >
                  <span className="pl-4 pr-3 text-[15px] font-semibold" style={{ color: INK }}>+91</span>
                  <span className="w-px h-6" style={{ background: "rgba(201,160,74,0.45)" }} />
                  <input
                    id="user-login-phone"
                    ref={phoneInputRef}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    autoFocus
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
                      if (phoneError) setPhoneError("")
                    }}
                    maxLength={10}
                    className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none px-3 text-base font-semibold placeholder:font-normal placeholder:text-slate-400"
                    style={{ color: INK, caretColor: GOLD_DEEP }}
                    placeholder="10-digit number"
                  />
                </div>
                {phoneError && (
                  <p className="pl-1 text-xs font-medium text-red-500">{phoneError}</p>
                )}
              </div>
              ) : showNameInput ? (
                <div className="space-y-5">
                  {/* Unified verified block */}
                  <div className="flex items-center justify-between p-4 rounded-xl" style={{ background: "rgba(201,160,74,0.08)", border: "1px solid rgba(201,160,74,0.35)" }}>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-emerald-500/10 rounded-lg flex items-center justify-center text-emerald-600">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold tracking-wider" style={{ color: INK_SOFT }}>Verified</p>
                        <p className="text-sm font-bold" style={{ color: INK }}>
                          +91 {phoneNumber}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleEditNumber}
                      className="text-xs font-bold underline cursor-pointer transition-colors"
                      style={{ color: GOLD_DEEP }}
                    >
                      Change
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold uppercase tracking-wider" style={{ color: INK_SOFT }}>Your Full Name</label>
                    <div
                      className={`flex items-center gap-3 h-14 bg-white border rounded-2xl px-4 transition-all duration-200 focus-within:ring-4 ${
                        nameError ? "border-red-500 ring-2 ring-red-100" : "focus-within:ring-[rgba(201,160,74,0.18)]"
                      }`}
                      style={nameError ? undefined : { borderColor: "rgba(201,160,74,0.45)" }}
                    >
                      <input
                        type="text"
                        required
                        autoFocus
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value)
                          if (nameError) setNameError("")
                        }}
                        className="flex-1 bg-transparent border-0 outline-none ring-0 text-base font-semibold placeholder:text-slate-400 min-w-0"
                        style={{ color: INK, caretColor: GOLD_DEEP }}
                        placeholder="John Doe"
                      />
                    </div>
                    {nameError ? (
                      <p className="text-xs font-semibold text-red-500 animate-fade-in">{nameError}</p>
                    ) : (
                      <p className="text-[11px] text-center leading-relaxed" style={{ color: INK_SOFT }}>
                        Please enter your name so we can save it to your profile.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* OTP info block */}
                  <div className="flex items-center justify-between p-4 rounded-xl" style={{ background: "rgba(201,160,74,0.08)", border: "1px solid rgba(201,160,74,0.35)" }}>
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: "rgba(201,160,74,0.16)", color: GOLD_DEEP }}>
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold tracking-wider" style={{ color: INK_SOFT }}>Verifying</p>
                        <p className="text-sm font-bold" style={{ color: INK }}>
                          +91 {phoneNumber}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleEditNumber}
                      className="text-xs font-bold underline cursor-pointer transition-colors"
                      style={{ color: GOLD_DEEP }}
                    >
                      Change
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="flex justify-center gap-3">
                      {[0, 1, 2, 3].map((index) => (
                        <input
                          key={index}
                          id={`otp-${index}`}
                          type="tel"
                          inputMode="numeric"
                          required
                          autoFocus={index === 0}
                          value={otp[index] || ""}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, "").slice(-1);
                            if (!val) return;
                            const newOtp = otp.split("");
                            newOtp[index] = val;
                            const combined = newOtp.join("").slice(0, 4);
                            setOtp(combined);

                            // Focus next
                            if (index < 3 && val) {
                              document.getElementById(`otp-${index + 1}`)?.focus();
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Backspace") {
                              if (!otp[index] && index > 0) {
                                document.getElementById(`otp-${index - 1}`)?.focus();
                              } else {
                                const newOtp = otp.split("");
                                newOtp[index] = "";
                                setOtp(newOtp.join(""));
                              }
                            }
                          }}
                          onPaste={(e) => {
                            e.preventDefault();
                            const pasteData = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
                            if (pasteData) {
                              setOtp(pasteData);
                              document.getElementById(`otp-${Math.min(pasteData.length, 3)}`)?.focus();
                            }
                          }}
                          className="w-14 h-14 sm:w-16 sm:h-16 text-center text-2xl sm:text-3xl font-extrabold bg-white border rounded-2xl outline-none transition-all focus:ring-4 focus:ring-[rgba(201,160,74,0.18)]"
                          style={{ borderColor: "rgba(201,160,74,0.45)", color: INK, caretColor: GOLD_DEEP }}
                          placeholder="-"
                        />
                      ))}
                    </div>

                    <div className="text-center">
                      {resendTimer > 0 ? (
                        <p className="text-xs font-semibold" style={{ color: INK_SOFT }}>
                          Resend code in <span className="font-bold" style={{ color: GOLD_DEEP }}>{formatResendTimer(resendTimer)}</span>
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOTP}
                          disabled={loading}
                          className="text-xs font-bold hover:underline disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                          style={{ color: GOLD_DEEP }}
                        >
                          Resend OTP
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className={`w-full h-[54px] rounded-full flex items-center justify-center gap-2 text-white font-bold text-[16px] transition-all duration-200 shadow-[0_16px_30px_-14px_rgba(28,26,23,0.8)] ${
                  loading ? "opacity-60 cursor-not-allowed" : "hover:brightness-110 active:scale-[0.98]"
                }`}
                style={{
                  background: "linear-gradient(90deg, #262220 0%, #14110F 50%, #262220 100%)",
                  border: `1px solid ${GOLD}`,
                }}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    {step === 1 ? "Login" : showNameInput ? "Save Name & Continue" : "Verify & Continue"}
                    <ArrowRight className="w-4 h-4" strokeWidth={2.5} />
                  </>
                )}
              </button>

              <p className="text-center text-xs leading-relaxed" style={{ color: INK_SOFT }}>
                By continuing you agree to our{" "}
                <Link to="/food/user/profile/terms" className="font-semibold hover:underline" style={{ color: GOLD_DEEP }}>
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link to="/food/user/profile/privacy" className="font-semibold hover:underline" style={{ color: GOLD_DEEP }}>
                  Privacy Policy
                </Link>
              </p>
          </form>
        </div>
      </div>

      {/* ── Dark footer band ── */}
      <footer className="relative z-10 w-full" style={{ background: "linear-gradient(180deg, #1C1A17 0%, #0F0D0C 100%)" }}>
        <p className="pt-5 text-center text-[15px] leading-tight text-white/90" style={{ fontFamily: SERIF }}>
          Your Trusted Partner
          <br />
          for a <span style={{ color: GOLD }}>Better Tomorrow</span>
        </p>
        <p className="py-4 text-center text-[10px] tracking-[0.3em] uppercase text-white/45">
          © {new Date().getFullYear()} {companyName}
        </p>
      </footer>
    </div>
  )
}
