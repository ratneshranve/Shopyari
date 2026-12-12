import React, { useEffect, useState, useRef, useMemo } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  Loader2,
  ConciergeBell,
  ShoppingCart,
  Zap,
  CarFront,
  Cog,
  QrCode,
  Network,
  ChevronDown,
  Headset,
  ShoppingBag,
  Tag,
} from "lucide-react"
import { toast } from "sonner"
import { authAPI, userAPI } from "@food/api"
import { isModuleAuthenticated, setAuthData } from "@food/utils/auth"
import {
  loadBusinessSettings,
  getCompanyName,
  getBrandLogo,
  getSupportEmail,
  getSupportPhone,
  setAppType,
} from "@common/utils/businessSettings"
import { ensureFontLoaded } from "@/shared/theme/appThemes"
import { getImageUrl } from "@/shared/utils/getImageUrl"
import {
  resolvePostLoginRedirect,
  clearPostLoginRedirect,
  rememberPostLoginRedirect,
} from "@core/utils/postLoginRedirect"
import { BagLogo, HeroBag, IndiaFlag } from "../components/LoginArt"

/* Palette of the customer login (purple + gold). */
const PURPLE = "#6D28D9"
const VIOLET = "#7C3AED"
const GOLD = "#FBBF24"
const INK = "#1E1B4B"
const INK_SOFT = "#5B5875"
const HERO_BG = "radial-gradient(120% 90% at 85% 10%, #A855F7 0%, #6D28D9 38%, #3B0C8C 72%, #2E1065 100%)"
const BUTTON_BG = "linear-gradient(90deg, #4C1D95 0%, #7C3AED 45%, #DB2777 85%, #EC4899 100%)"
const DISPLAY = "'Poppins', 'Inter', sans-serif"

/* Service tiles above the sign-in card (the design's eight). Tapping one focuses the phone field. */
const SERVICE_TILES = [
  { key: "food", moduleKey: "food", label: "Food", Icon: ConciergeBell },
  { key: "shopping", moduleKey: "quickCommerce", label: "Shopping", Icon: ShoppingCart },
  { key: "quick", moduleKey: "quickCommerce", label: "Quick", Icon: Zap, gold: true },
  { key: "rides", moduleKey: "taxi", label: "Rides", Icon: CarFront },
  { key: "services", moduleKey: "serviceProvider", label: "Services", Icon: Cog },
  { key: "qr", moduleKey: "security", label: "Madad QR", Icon: QrCode },
  { key: "mlm", label: "MLM", Icon: Network },
  { key: "more", label: "More", Icon: null },
]

/** Splits "Shopyari Bazaar" into the big first word and the gold second line. */
const splitName = (name) => {
  const words = String(name || "").trim().split(/\s+/)
  return { first: words[0] || "", rest: words.slice(1).join(" ") }
}

function FourDots({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      {[[7, 7], [17, 7], [7, 17], [17, 17]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r="4.2" fill="currentColor" />)}
    </svg>
  )
}

/* Faded icon squares floating in the hero. */
function BrandMark({ companyName, logoUrl, size }) {
  const [failed, setFailed] = useState(false)
  return logoUrl && !failed ? (
    <img src={logoUrl} alt={companyName} onError={() => setFailed(true)} className="shrink-0 rounded-2xl object-contain drop-shadow-lg" style={{ width: size, height: size }} />
  ) : (
    <BagLogo className="shrink-0 drop-shadow-lg" style={{ width: size, height: size }} />
  )
}

function Wordmark({ companyName, big }) {
  const { first, rest } = splitName(companyName)
  return (
    <div className="min-w-0">
      <h1
        className="brand-wordmark truncate font-extrabold italic leading-none tracking-tight text-white drop-shadow"
        style={{ fontFamily: DISPLAY, fontSize: big ? "clamp(26px, min(4.6dvh, 8.6vw), 38px)" : "20px" }}
      >
        {first}
      </h1>
      {rest && (
        <p
          className="brand-wordmark mt-1 flex items-center gap-2 font-extrabold italic leading-none"
          style={{ fontFamily: DISPLAY, color: GOLD, fontSize: big ? "clamp(15px, min(2.8dvh, 5.4vw), 22px)" : "13px" }}
        >
          {big && <span className="h-[3px] w-4 rounded-full" style={{ background: GOLD }} />}
          <span className="truncate">{rest}</span>
          {big && <span className="h-[3px] w-4 rounded-full" style={{ background: GOLD }} />}
        </p>
      )}
    </div>
  )
}

/** Top of the screen. `compact` (keyboard open): a slim bar, so the field stays in view above the keyboard. */
function Hero({ companyName, logoUrl, compact }) {
  if (compact) {
    return (
      <header className="relative shrink-0 overflow-hidden" style={{ background: HERO_BG }}>
        <div className="mx-auto flex w-full max-w-md items-center gap-3 px-5 pb-9 pt-[max(env(safe-area-inset-top),14px)]">
          <BrandMark companyName={companyName} logoUrl={logoUrl} size="40px" />
          <Wordmark companyName={companyName} />
        </div>
      </header>
    )
  }
  return (
    <header className="relative shrink-0 overflow-hidden" style={{ background: HERO_BG, height: "clamp(210px, 38dvh, 360px)" }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[35%] h-[70%] w-[75%] rounded-[50%] bg-[#4C1D95]/60 blur-2xl" />
        <div className="absolute -right-16 -top-10 h-[60%] w-[60%] rounded-full bg-[#C084FC]/30 blur-3xl" />
        <span className="absolute right-[8%] top-[22%] flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <ShoppingBag className="h-4 w-4 text-white/40" />
        </span>
        <span className="absolute bottom-[26%] left-[44%] flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <Tag className="h-4 w-4 text-white/40" />
        </span>
      </div>

      <div className="relative mx-auto flex h-full w-full max-w-md flex-col px-5 pt-[max(env(safe-area-inset-top),12px)]">
        <div className="flex justify-end">
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
            <ShieldCheck className="h-4 w-4 fill-white text-[#7C3AED]" />
            Safe • Secure • Trusted
          </span>
        </div>

        <div className="mt-[1.6dvh] flex items-center gap-3">
          <BrandMark companyName={companyName} logoUrl={logoUrl} size="clamp(48px, 8dvh, 72px)" />
          <Wordmark companyName={companyName} big />
        </div>

        <div className="mt-[2.4dvh] max-w-[60%]">
          <p className="font-bold italic leading-tight text-white" style={{ fontFamily: DISPLAY, fontSize: "clamp(15px, min(2.5dvh, 4.6vw), 20px)" }}>
            Everything you need,
          </p>
          <p className="font-extrabold italic leading-tight" style={{ fontFamily: DISPLAY, color: GOLD, fontSize: "clamp(18px, min(3.2dvh, 6vw), 26px)" }}>
            in one app.
          </p>
          <svg className="mt-1 h-2.5 w-[min(9.5rem,36vw)]" viewBox="0 0 160 12" fill="none" aria-hidden="true">
            <path d="M3 9 C50 2, 110 1, 157 5" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>

        <HeroBag className="pointer-events-none absolute bottom-[9%] right-[-4%] h-[58%] w-auto drop-shadow-2xl" />
      </div>
    </header>
  )
}

/** The eight services: light icon circles, no boxes. A tap focuses the phone field. */
function ServiceTiles({ tiles, onTileClick }) {
  return (
    <div className="grid grid-cols-4 gap-x-2" style={{ rowGap: "clamp(10px, 2dvh, 22px)" }}>
      {tiles.map(({ key, label, Icon, gold }) => (
        <button key={key} type="button" onClick={onTileClick} className="flex flex-col items-center gap-1.5 transition-transform active:scale-95">
          <span
            className="flex items-center justify-center rounded-full bg-white shadow-[0_8px_18px_-10px_rgba(76,29,149,0.55)] ring-1 ring-[#EDE7FF]"
            style={{ width: "clamp(42px, 6.6dvh, 56px)", height: "clamp(42px, 6.6dvh, 56px)" }}
          >
            {Icon ? (
              <Icon className="h-[46%] w-[46%]" style={{ color: gold ? "#F59E0B" : VIOLET, fill: gold ? GOLD : "none" }} strokeWidth={2.2} />
            ) : (
              <FourDots className="h-[40%] w-[40%] text-[#7C3AED]" />
            )}
          </span>
          <span className="text-[11.5px] font-semibold leading-none" style={{ color: INK }}>{label}</span>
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


  // All eight tiles, as in the design; a tap only focuses the phone field, whatever the module's state.
  const serviceTiles = SERVICE_TILES
  const phoneInputRef = useRef(null)

  // The page never scrolls: a tile tap only moves focus to the phone field.
  const focusPhoneInput = () => phoneInputRef.current?.focus({ preventScroll: true })

  const onStepOne = step === 1 && !showNameInput

  useEffect(() => { ensureFontLoaded("Poppins") }, [])

  const logoUrl = useMemo(() => {
    const raw = getBrandLogo("user")
    return raw ? getImageUrl(raw) : ""
  }, [companyName])

  const openSupport = () => {
    const phone = getSupportPhone()
    const email = getSupportEmail()
    if (phone) window.location.href = `tel:${phone}`
    else if (email) window.location.href = `mailto:${email}`
    else toast.info("Support contact will be available soon.")
  }

  /*
   * Keyboard: while a field of the sign-in panel is focused on a touch screen, the layout turns compact (slim header, no
   * services) and the page is sized to the part of the screen above the keyboard, so the field is always visible.
   */
  const sheetRef = useRef(null)
  const [typing, setTyping] = useState(false)
  const [viewport, setViewport] = useState(() => ({ height: null, top: 0 }))
  // Phones and tablets (touch screen): an on-screen keyboard will open when a field is focused.
  const isTouch = useMemo(() => typeof window !== "undefined" && (
    navigator.maxTouchPoints > 0 || "ontouchstart" in window || Boolean(window.matchMedia?.("(pointer: coarse)").matches)
  ), [])

  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    const update = () => setViewport({ height: vv.height, top: vv.offsetTop })
    update()
    vv.addEventListener("resize", update)
    vv.addEventListener("scroll", update)
    return () => {
      vv.removeEventListener("resize", update)
      vv.removeEventListener("scroll", update)
    }
  }, [])

  useEffect(() => {
    // The browser may scroll the document to reveal the field; the layout handles that itself.
    if (typing) window.scrollTo(0, 0)
  }, [typing, viewport.height])

  const onSheetFocus = (e) => {
    if (isTouch && e.target.tagName === "INPUT") setTyping(true)
  }
  const onSheetBlur = () => {
    setTimeout(() => {
      const active = document.activeElement
      if (!(active && active.tagName === "INPUT" && sheetRef.current?.contains(active))) setTyping(false)
    }, 120)
  }
  // Buttons keep the focus where it is, so tapping one never closes the keyboard and moves the layout under the finger.
  const keepFocus = (e) => { if (typing) e.preventDefault() }

  const compact = typing
  const inputH = "clamp(48px, 7dvh, 56px)"
  const screenStyle = compact && viewport.height
    ? { height: `${viewport.height}px`, transform: `translateY(${viewport.top}px)` }
    : { height: "100dvh" }

  return (
    <div className="fixed inset-x-0 top-0 flex flex-col overflow-hidden font-sans" style={{ ...screenStyle, background: HERO_BG, color: INK }}>
      <Hero companyName={companyName} logoUrl={logoUrl} compact={compact} />

      {/* ── Sign-in panel ── */}
      <section
        ref={sheetRef}
        onFocus={onSheetFocus}
        onBlur={onSheetBlur}
        className="relative z-10 -mt-7 flex min-h-0 flex-1 flex-col rounded-t-[32px] bg-[#FBF9FF] shadow-[0_-18px_40px_-24px_rgba(46,16,101,0.8)]"
      >
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-[max(env(safe-area-inset-bottom),14px)]" style={{ paddingTop: "clamp(18px, 3dvh, 30px)" }}>
          {onStepOne && !compact && (
            <div style={{ marginBottom: "clamp(14px, 3dvh, 30px)" }}>
              <ServiceTiles tiles={serviceTiles} onTileClick={focusPhoneInput} />
            </div>
          )}

          {(step === 2 || showNameInput) && (
            <button type="button" onClick={handleEditNumber} onPointerDown={keepFocus}
              className="mb-3 flex items-center gap-1 self-start text-xs font-semibold" style={{ color: INK_SOFT }}>
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          )}

          <div>
            <h2 className="whitespace-nowrap font-extrabold leading-tight" style={{ color: INK, fontSize: "clamp(18px, min(2.9dvh, 5.4vw), 23px)" }}>
              {step === 1 ? "Login or Create Account" : showNameInput ? "Create Account" : "Verify OTP"}
            </h2>
            <p className="mt-1 text-[13.5px]" style={{ color: INK_SOFT }}>
              {step === 1
                ? "Enter your mobile number to continue"
                : showNameInput
                  ? "Tell us your name to set up your profile"
                  : `Code sent to +91 ${phoneNumber}`}
            </p>
          </div>

          <form
            onSubmit={showNameInput ? handleSubmitName : step === 1 ? handleSendOTP : handleVerifyOTP}
            noValidate
            className="flex flex-col"
            style={{ marginTop: "clamp(14px, 2.6dvh, 24px)", gap: "clamp(12px, 2.2dvh, 20px)" }}
          >
            {step === 1 ? (
              <div>
                <label htmlFor="user-login-phone" className="sr-only">Mobile number</label>
                <div
                  className={`flex items-center rounded-2xl border bg-white transition-all focus-within:ring-4 ${
                    phoneError ? "border-red-400 ring-4 ring-red-100" : "border-[#E4DAFF] focus-within:border-[#A78BFA] focus-within:ring-[#EDE7FF]"
                  }`}
                  style={{ height: inputH }}
                >
                  <span className="flex items-center gap-2 pl-4 pr-3 text-[15px] font-semibold" style={{ color: INK }}>
                    <IndiaFlag className="h-4 w-6 rounded-sm shadow-sm" />
                    +91
                    <ChevronDown className="h-4 w-4 text-[#4C1D95]" />
                  </span>
                  <span className="h-6 w-px bg-[#E4DAFF]" />
                  <input
                    id="user-login-phone"
                    ref={phoneInputRef}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
                      if (phoneError) setPhoneError("")
                    }}
                    maxLength={10}
                    className="h-full min-w-0 flex-1 border-0 bg-transparent px-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#A09CB8]"
                    style={{ color: INK, caretColor: VIOLET }}
                    placeholder="Enter mobile number"
                  />
                </div>
                {phoneError && <p className="mt-1.5 pl-1 text-xs font-medium text-red-500">{phoneError}</p>}
              </div>
            ) : showNameInput ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-2xl bg-[#F3EEFF] px-4 py-2.5">
                  <span className="flex items-center gap-2 text-sm font-bold" style={{ color: INK }}>
                    <ShieldCheck className="h-4 w-4 text-emerald-600" /> +91 {phoneNumber}
                  </span>
                  <button type="button" onClick={handleEditNumber} onPointerDown={keepFocus} className="text-xs font-bold underline" style={{ color: VIOLET }}>Change</button>
                </div>
                <div className={`flex items-center rounded-2xl border bg-white px-4 transition-all focus-within:ring-4 ${
                  nameError ? "border-red-400 ring-4 ring-red-100" : "border-[#E4DAFF] focus-within:border-[#A78BFA] focus-within:ring-[#EDE7FF]"
                }`} style={{ height: inputH }}>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      if (nameError) setNameError("")
                    }}
                    className="min-w-0 flex-1 border-0 bg-transparent text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#A09CB8]"
                    style={{ color: INK, caretColor: VIOLET }}
                    placeholder="Your full name"
                  />
                </div>
                {nameError && <p className="pl-1 text-xs font-semibold text-red-500">{nameError}</p>}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex justify-between gap-3">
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
                        const val = e.target.value.replace(/\D/g, "").slice(-1)
                        if (!val) return
                        const newOtp = otp.split("")
                        newOtp[index] = val
                        const combined = newOtp.join("").slice(0, 4)
                        setOtp(combined)
                        if (index < 3 && val) document.getElementById(`otp-${index + 1}`)?.focus()
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace") {
                          if (!otp[index] && index > 0) {
                            document.getElementById(`otp-${index - 1}`)?.focus()
                          } else {
                            const newOtp = otp.split("")
                            newOtp[index] = ""
                            setOtp(newOtp.join(""))
                          }
                        }
                      }}
                      onPaste={(e) => {
                        e.preventDefault()
                        const pasteData = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4)
                        if (pasteData) {
                          setOtp(pasteData)
                          document.getElementById(`otp-${Math.min(pasteData.length, 3)}`)?.focus()
                        }
                      }}
                      className="min-w-0 flex-1 rounded-2xl border border-[#E4DAFF] bg-white text-center text-2xl font-extrabold outline-none transition-all focus:border-[#A78BFA] focus:ring-4 focus:ring-[#EDE7FF]"
                      style={{ height: "clamp(52px, 7.6dvh, 62px)", color: INK, caretColor: VIOLET }}
                      placeholder="-"
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs">
                  <button type="button" onClick={handleEditNumber} onPointerDown={keepFocus} className="font-semibold underline" style={{ color: INK_SOFT }}>
                    Change number
                  </button>
                  {resendTimer > 0 ? (
                    <span className="font-semibold" style={{ color: INK_SOFT }}>
                      Resend in <span className="font-bold" style={{ color: VIOLET }}>{formatResendTimer(resendTimer)}</span>
                    </span>
                  ) : (
                    <button type="button" onClick={handleResendOTP} onPointerDown={keepFocus} disabled={loading}
                      className="font-bold hover:underline disabled:cursor-not-allowed disabled:opacity-60" style={{ color: VIOLET }}>
                      Resend OTP
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              onPointerDown={keepFocus}
              className={`flex w-full items-center justify-center gap-3 rounded-2xl text-[17px] font-bold text-white shadow-[0_16px_30px_-14px_rgba(124,58,237,0.8)] transition-all ${
                loading ? "cursor-not-allowed opacity-70" : "hover:brightness-110 active:scale-[0.98]"
              }`}
              style={{ background: BUTTON_BG, height: inputH }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Processing…
                </>
              ) : (
                <>
                  {step === 1 ? "Get OTP" : showNameInput ? "Save & Continue" : "Verify & Continue"}
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                    <ArrowRight className="h-4 w-4" style={{ color: VIOLET }} strokeWidth={3} />
                  </span>
                </>
              )}
            </button>
          </form>

          {/* bottom: terms + help, pushed down by the free space */}
          <div className="mt-auto pt-4">
            <p className="text-center text-[11.5px] leading-snug" style={{ color: INK_SOFT }}>
              <span>
                <ShieldCheck className="mr-1 inline h-4 w-4 align-[-3px]" style={{ color: VIOLET }} />
                By continuing, you agree to our{" "}
                <Link to="/food/user/profile/terms" className="font-semibold" style={{ color: PURPLE }}>Terms of Service</Link>
                {" "}and{" "}
                <Link to="/food/user/profile/privacy" className="font-semibold" style={{ color: PURPLE }}>Privacy Policy</Link>.
              </span>
            </p>
            {!compact && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px]" style={{ color: INK_SOFT }}>
                Need help?
                <button type="button" onClick={openSupport} className="flex items-center gap-1 font-bold" style={{ color: PURPLE }}>
                  <Headset className="h-4 w-4" /> Support
                </button>
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
