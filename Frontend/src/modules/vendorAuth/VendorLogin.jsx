import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, BadgeCheck, Briefcase, ChevronDown, Headset, Loader2, ShieldCheck, Store, TrendingUp, X } from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@core/context/AuthContext"
import { useEnabledModules } from "@common/hooks/useEnabledModules"
import {
  getBrandLogo,
  getCompanyName,
  getSupportEmail,
  getSupportPhone,
  loadBusinessSettings,
} from "@common/utils/businessSettings"
import { ensureFontLoaded } from "@/shared/theme/appThemes"
import { getImageUrl } from "@/shared/utils/getImageUrl"
import { BagLogo, IndiaFlag } from "@/modules/auth/components/LoginArt"
import { VENDOR_ROLES, findVendorRole } from "./vendorRoles"

/* Shopyari Vendors palette: deep teal business tone with the brand gold. */
const TEAL = "#0F766E"
const TEAL_BRIGHT = "#14B8A6"
const GOLD = "#FBBF24"
const INK = "#0B2B2A"
const INK_SOFT = "#4F6664"
const HERO_BG = "radial-gradient(120% 90% at 85% 10%, #2DD4BF 0%, #0F766E 40%, #0B4F4A 72%, #062F2C 100%)"
const BUTTON_BG = "linear-gradient(90deg, #064E3B 0%, #0F766E 45%, #0EA5A4 85%, #14B8A6 100%)"
const DISPLAY = "'Poppins', 'Inter', sans-serif"
const RESEND_SECONDS = 60
// Remembers the last automatic "already signed in" redirect, so a dashboard that bounces back cannot cause a loop
const AUTO_OPEN_KEY = "vendorLoginAutoOpen"
const BOUNCE_MS = 15_000

const splitName = (name) => {
  const words = String(name || "").trim().split(/\s+/)
  return { first: words[0] || "", rest: words.slice(1).join(" ") }
}

function BrandMark({ companyName, logoUrl, size }) {
  const [failed, setFailed] = useState(false)
  return logoUrl && !failed ? (
    <img src={logoUrl} alt={companyName} onError={() => setFailed(true)} className="shrink-0 rounded-2xl object-contain drop-shadow-lg" style={{ width: size, height: size }} />
  ) : (
    <BagLogo className="shrink-0 drop-shadow-lg" style={{ width: size, height: size }} />
  )
}

/** "Shopyari" with a gold "Vendors" tag under it */
function Wordmark({ companyName, big }) {
  const { first } = splitName(companyName)
  return (
    <div className="min-w-0">
      <h1 className="brand-wordmark truncate font-extrabold italic leading-none tracking-tight text-white drop-shadow"
        style={{ fontFamily: DISPLAY, fontSize: big ? "clamp(26px, min(4.6dvh, 8.6vw), 38px)" : "20px" }}>
        {first || "Shopyari"}
      </h1>
      <p className="mt-1 flex items-center gap-2 font-extrabold italic leading-none"
        style={{ fontFamily: DISPLAY, color: GOLD, fontSize: big ? "clamp(15px, min(2.8dvh, 5.4vw), 22px)" : "13px" }}>
        {big && <span className="h-[3px] w-4 rounded-full" style={{ background: GOLD }} />}
        <span className="truncate">Vendors</span>
        {big && <span className="h-[3px] w-4 rounded-full" style={{ background: GOLD }} />}
      </p>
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
    <header className="relative shrink-0 overflow-hidden" style={{ background: HERO_BG, height: "clamp(190px, 33dvh, 330px)" }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-[35%] h-[70%] w-[75%] rounded-[50%] bg-[#064E3B]/60 blur-2xl" />
        <div className="absolute -right-16 -top-10 h-[60%] w-[60%] rounded-full bg-[#5EEAD4]/25 blur-3xl" />
        <span className="absolute right-[8%] top-[24%] flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <TrendingUp className="h-4 w-4 text-white/45" />
        </span>
        <span className="absolute bottom-[26%] left-[46%] flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
          <Briefcase className="h-4 w-4 text-white/45" />
        </span>
        <Store className="absolute bottom-[8%] right-[2%] h-[48%] w-auto text-white/15" strokeWidth={1.2} />
      </div>

      <div className="relative mx-auto flex h-full w-full max-w-md flex-col px-5 pt-[max(env(safe-area-inset-top),12px)]">
        <div className="flex justify-end">
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-white/20 backdrop-blur-md">
            <BadgeCheck className="h-4 w-4 fill-white text-[#0F766E]" />
            Partner Portal
          </span>
        </div>

        <div className="mt-[1.6dvh] flex items-center gap-3">
          <BrandMark companyName={companyName} logoUrl={logoUrl} size="clamp(48px, 8dvh, 72px)" />
          <Wordmark companyName={companyName} big />
        </div>

        <div className="mt-[2.2dvh] max-w-[64%]">
          <p className="font-bold italic leading-tight text-white" style={{ fontFamily: DISPLAY, fontSize: "clamp(15px, min(2.5dvh, 4.6vw), 20px)" }}>
            Grow your business,
          </p>
          <p className="font-extrabold italic leading-tight" style={{ fontFamily: DISPLAY, color: GOLD, fontSize: "clamp(18px, min(3.2dvh, 6vw), 26px)" }}>
            all in one place.
          </p>
          <svg className="mt-1 h-2.5 w-[min(9.5rem,36vw)]" viewBox="0 0 160 12" fill="none" aria-hidden="true">
            <path d="M3 9 C50 2, 110 1, 157 5" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </header>
  )
}

/** Business types in one row: one tap picks the role this login is for. */
function RolePicker({ roles, value, onPick, error }) {
  return (
    <div>
      <p className="mb-2 text-[12px] font-bold uppercase tracking-wider" style={{ color: error ? "#DC2626" : INK_SOFT }}>
        {error ? "Choose your business type" : "I am a"}
      </p>
      <div className={`grid ${roles.length > 4 ? "gap-1" : "gap-1.5"}`} style={{ gridTemplateColumns: `repeat(${roles.length || 1}, minmax(0, 1fr))` }} role="radiogroup" aria-label="Business type">
        {roles.map((role) => {
          const active = role.key === value
          const Icon = role.icon
          return (
            <button
              key={role.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onPick(role.key)}
              title={`${role.label} · ${role.module}`}
              className={`flex min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-0.5 text-center transition-all active:scale-95 ${
                active ? "border-[#0F766E] bg-[#ECFDF9] shadow-[0_10px_22px_-14px_rgba(15,118,110,0.9)]" : "border-[#D5E9E6] bg-white"
              }`}
              style={{ height: "clamp(64px, 9.5dvh, 80px)" }}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${active ? "bg-[#0F766E] text-white" : "bg-[#ECFDF9] text-[#0F766E]"}`}>
                <Icon className="h-4 w-4" strokeWidth={2.3} />
              </span>
              <span className={`w-full truncate font-bold leading-none ${roles.length > 4 ? "text-[9.5px] tracking-tight" : "text-[11px]"}`} style={{ color: INK }}>{role.short || role.label}</span>
            </button>
          )
        })}
      </div>
      {value && (() => {
        const chosen = roles.find((r) => r.key === value)
        return chosen ? (
          <p className="mt-1.5 text-center text-[11.5px] font-semibold" style={{ color: TEAL }}>
            {chosen.label} · {chosen.module}
          </p>
        ) : null
      })()}
    </div>
  )
}

/** Same pop-up the module's own login showed for a rejected application. */
function RejectedSheet({ rejected, actions, onAction, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="relative bg-gradient-to-br from-red-500 to-rose-600 px-6 py-7 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20">
            <X className="h-7 w-7" strokeWidth={2.5} />
          </div>
          <h3 className="text-lg font-bold">Application Rejected</h3>
          <p className="mt-1 text-xs text-white/80">Our review team has rejected your application.</p>
        </div>
        <div className="space-y-1.5 p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">Reason</p>
          <div className="whitespace-pre-wrap rounded-2xl border border-gray-100 bg-gray-50 p-4 text-sm leading-relaxed text-gray-700">
            {rejected.reason || "No reason provided"}
          </div>
        </div>
        <div className="flex flex-col gap-2.5 px-5 pb-5">
          {actions.map((a) => (
            <button key={a.label} type="button" onClick={() => onAction(a)}
              className={`h-12 w-full rounded-2xl text-sm font-semibold transition-all active:scale-[0.98] ${
                a.primary ? "bg-red-500 text-white hover:bg-red-600" : "border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              }`}>
              {a.label}
            </button>
          ))}
          <button type="button" onClick={onClose} className="h-11 w-full rounded-2xl bg-gray-50 text-sm font-medium text-gray-500 hover:bg-gray-100">
            Cancel / Go Back
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Shopyari Vendors sign-in (/vendor/login): business type -> mobile number -> OTP. Registered partners land on their
 * dashboard; new numbers go to that module's onboarding. Each module's own rules apply (see vendorRoles.js).
 */
export default function VendorLogin() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const { login } = useAuth()
  const { modules } = useEnabledModules()

  const roles = useMemo(() => VENDOR_ROLES.filter((r) => modules?.[r.moduleKey] !== false), [modules])
  const [roleKey, setRoleKey] = useState(() => findVendorRole(params.get("role"))?.key || "")
  // A role whose module is switched off (Global Settings > Modules) is not offered, but the choice is kept so it comes
  // back as soon as the module list loads with it on
  const role = roles.some((r) => r.key === roleKey) ? findVendorRole(roleKey) : null

  const [step, setStep] = useState("phone")
  const [phone, setPhone] = useState(() => String(location.state?.phone || "").replace(/\D/g, "").slice(-10))
  const [otp, setOtp] = useState("")
  const [sent, setSent] = useState(null)
  const [loading, setLoading] = useState(false)
  const [phoneError, setPhoneError] = useState("")
  const [roleError, setRoleError] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)
  const [rejected, setRejected] = useState(null)
  const [companyName, setCompanyName] = useState(() => getCompanyName())
  const phoneRef = useRef(null)
  const otpRef = useRef(null)
  const submittedOtp = useRef("")

  useEffect(() => { ensureFontLoaded("Poppins") }, [])
  useEffect(() => {
    loadBusinessSettings().then(() => setCompanyName(getCompanyName())).catch(() => {})
  }, [])
  const logoUrl = useMemo(() => {
    const raw = getBrandLogo("user")
    return raw ? getImageUrl(raw) : ""
  }, [companyName])

  const go = ({ to, state, toast: message }) => {
    if (message) toast.success(message)
    navigate(to, { replace: true, state })
  }

  // Already signed in to the chosen business: straight to its dashboard. If that dashboard sends the vendor straight
  // back here (its session is no longer accepted), stay on this page instead of going round in a loop.
  useEffect(() => {
    if (!role) return
    const home = role.session?.()
    if (!home) return
    let last = null
    try { last = JSON.parse(sessionStorage.getItem(AUTO_OPEN_KEY) || "null") } catch { /* none */ }
    if (last?.role === role.key && Date.now() - last.at < BOUNCE_MS) {
      try { sessionStorage.removeItem(AUTO_OPEN_KEY) } catch { /* storage unavailable */ }
      return
    }
    try { sessionStorage.setItem(AUTO_OPEN_KEY, JSON.stringify({ role: role.key, at: Date.now() })) } catch { /* storage unavailable */ }
    navigate(home, { replace: true })
  }, [role, navigate])

  useEffect(() => {
    if (resendTimer <= 0) return undefined
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendTimer])

  const pickRole = (key) => {
    setRoleKey(key)
    setRoleError(false)
    const next = new URLSearchParams(params)
    next.set("role", key)
    setParams(next, { replace: true })
    phoneRef.current?.focus({ preventScroll: true })
  }

  const validatePhone = (value) => {
    if (value.length !== 10) return "Enter a valid 10-digit mobile number"
    if (!/^[6-9]/.test(value)) return "Enter a valid Indian mobile number"
    return ""
  }

  const sendOtp = async (e) => {
    e?.preventDefault()
    if (!role) { setRoleError(true); return }
    const problem = validatePhone(phone)
    setPhoneError(problem)
    if (problem) return
    setLoading(true)
    try {
      const result = await role.send(phone, { login })
      if (result?.go) { go(result.go); return }
      setSent(result || {})
      setOtp("")
      submittedOtp.current = ""
      setStep("otp")
      setResendTimer(RESEND_SECONDS)
      toast.success(result?.hint || "OTP sent to your mobile number")
      setTimeout(() => otpRef.current?.focus(), 80)
    } catch (err) {
      toast.error(err.message || "Failed to send OTP")
    } finally {
      setLoading(false)
    }
  }

  const verifyOtp = async (e, code = otp) => {
    e?.preventDefault()
    if (code.length < 4) { toast.error("Enter the OTP you received"); return }
    if (loading) return
    submittedOtp.current = code
    setLoading(true)
    try {
      const result = await role.verify(phone, code, { login }, sent)
      if (result?.rejected) { setRejected(result.rejected); return }
      if (result?.go) go(result.go)
    } catch (err) {
      toast.error(err.message || "Invalid OTP. Please try again.")
      setOtp("")
      otpRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  // Test OTPs are 4 digits; real SMS OTPs are 4 (most modules) or 6 (Home Services, Hotel). Submit once complete.
  const onOtpChange = (value) => {
    const digits = value.replace(/\D/g, "").slice(0, 6)
    setOtp(digits)
    const testCode = sent?.hint?.match(/\d{4,6}/)?.[0]
    const expected = testCode ? testCode.length : role?.key === "homeService" || role?.key === "hotel" ? 6 : 4
    if (digits.length === expected && digits !== submittedOtp.current) verifyOtp(null, digits)
  }

  const backToPhone = () => {
    setStep("phone")
    setOtp("")
    setSent(null)
  }

  const openSupport = () => {
    const supportPhone = getSupportPhone()
    const email = getSupportEmail()
    if (supportPhone) window.location.href = `tel:${supportPhone}`
    else if (email) window.location.href = `mailto:${email}`
    else toast.info("Support contact will be available soon.")
  }

  /* Keyboard: compact layout above the on-screen keyboard (same as the customer login). */
  const sheetRef = useRef(null)
  const [typing, setTyping] = useState(false)
  const [viewport, setViewport] = useState(() => ({ height: null, top: 0 }))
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
  useEffect(() => { if (typing) window.scrollTo(0, 0) }, [typing, viewport.height])
  const onSheetFocus = (e) => { if (isTouch && e.target.tagName === "INPUT") setTyping(true) }
  const onSheetBlur = () => {
    setTimeout(() => {
      const active = document.activeElement
      if (!(active && active.tagName === "INPUT" && sheetRef.current?.contains(active))) setTyping(false)
    }, 120)
  }
  const keepFocus = (e) => { if (typing) e.preventDefault() }

  const compact = typing
  const inputH = "clamp(48px, 7dvh, 56px)"
  const screenStyle = compact && viewport.height
    ? { height: `${viewport.height}px`, transform: `translateY(${viewport.top}px)` }
    : { height: "100dvh" }

  return (
    <div className="fixed inset-x-0 top-0 flex flex-col overflow-hidden font-sans" style={{ ...screenStyle, background: HERO_BG, color: INK }}>
      <Hero companyName={companyName} logoUrl={logoUrl} compact={compact} />

      <section
        ref={sheetRef}
        onFocus={onSheetFocus}
        onBlur={onSheetBlur}
        className="relative z-10 -mt-7 flex min-h-0 flex-1 flex-col rounded-t-[32px] bg-[#F7FBFA] shadow-[0_-18px_40px_-24px_rgba(6,47,44,0.8)]"
      >
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-[max(env(safe-area-inset-bottom),14px)]" style={{ paddingTop: "clamp(16px, 2.6dvh, 28px)" }}>
          {step === "otp" && (
            <button type="button" onClick={backToPhone} onPointerDown={keepFocus}
              className="mb-3 flex items-center gap-1 self-start text-xs font-semibold" style={{ color: INK_SOFT }}>
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
          )}

          <div>
            <h2 className="font-extrabold leading-tight" style={{ color: INK, fontSize: "clamp(18px, min(2.9dvh, 5.4vw), 23px)" }}>
              {step === "phone" ? "Partner Login" : "Verify OTP"}
            </h2>
            <p className="mt-1 text-[13.5px]" style={{ color: INK_SOFT }}>
              {step === "phone"
                ? "Choose your business and enter your mobile number"
                : `${role?.label} · code sent to +91 ${phone}`}
            </p>
          </div>

          <form onSubmit={step === "phone" ? sendOtp : verifyOtp} noValidate className="flex flex-col"
            style={{ marginTop: "clamp(12px, 2.2dvh, 22px)", gap: "clamp(12px, 2dvh, 18px)" }}>
            {step === "phone" ? (
              <>
                {!compact && <RolePicker roles={roles} value={role?.key || ""} onPick={pickRole} error={roleError} />}
                {compact && role && (
                  <span className="flex items-center gap-2 self-start rounded-full bg-[#ECFDF9] px-3 py-1 text-xs font-bold" style={{ color: TEAL }}>
                    <role.icon className="h-3.5 w-3.5" /> {role.label}
                  </span>
                )}
                <div>
                  <label htmlFor="vendor-login-phone" className="sr-only">Mobile number</label>
                  <div
                    className={`flex items-center rounded-2xl border bg-white transition-all focus-within:ring-4 ${
                      phoneError ? "border-red-400 ring-4 ring-red-100" : "border-[#CFE5E1] focus-within:border-[#2DD4BF] focus-within:ring-[#DDF6F1]"
                    }`}
                    style={{ height: inputH }}
                  >
                    <span className="flex items-center gap-2 pl-4 pr-3 text-[15px] font-semibold" style={{ color: INK }}>
                      <IndiaFlag className="h-4 w-6 rounded-sm shadow-sm" />
                      +91
                      <ChevronDown className="h-4 w-4 text-[#0F766E]" />
                    </span>
                    <span className="h-6 w-px bg-[#CFE5E1]" />
                    <input
                      id="vendor-login-phone"
                      ref={phoneRef}
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                        if (phoneError) setPhoneError("")
                      }}
                      maxLength={10}
                      className="h-full min-w-0 flex-1 border-0 bg-transparent px-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-[#93A9A6]"
                      style={{ color: INK, caretColor: TEAL }}
                      placeholder="Enter mobile number"
                    />
                  </div>
                  {phoneError && <p className="mt-1.5 pl-1 text-xs font-medium text-red-500">{phoneError}</p>}
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <label htmlFor="vendor-login-otp" className="sr-only">OTP</label>
                <input
                  id="vendor-login-otp"
                  ref={otpRef}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={otp}
                  onChange={(e) => onOtpChange(e.target.value)}
                  maxLength={6}
                  className="w-full rounded-2xl border border-[#CFE5E1] bg-white text-center text-2xl font-extrabold tracking-[0.6em] outline-none transition-all placeholder:tracking-[0.4em] placeholder:text-[#B9CCC9] focus:border-[#2DD4BF] focus:ring-4 focus:ring-[#DDF6F1]"
                  style={{ height: "clamp(54px, 7.8dvh, 64px)", color: INK, caretColor: TEAL }}
                  placeholder="••••"
                />
                {sent?.hint && (
                  <p className="text-center text-xs font-semibold" style={{ color: TEAL }}>{sent.hint}</p>
                )}
                <div className="flex items-center justify-between text-xs">
                  <button type="button" onClick={backToPhone} onPointerDown={keepFocus} className="font-semibold underline" style={{ color: INK_SOFT }}>
                    Change number
                  </button>
                  {resendTimer > 0 ? (
                    <span className="font-semibold" style={{ color: INK_SOFT }}>
                      Resend in <span className="font-bold" style={{ color: TEAL }}>{resendTimer}s</span>
                    </span>
                  ) : (
                    <button type="button" onClick={() => sendOtp()} onPointerDown={keepFocus} disabled={loading}
                      className="font-bold hover:underline disabled:opacity-60" style={{ color: TEAL }}>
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
              className={`flex w-full items-center justify-center gap-3 rounded-2xl text-[17px] font-bold text-white shadow-[0_16px_30px_-14px_rgba(15,118,110,0.85)] transition-all ${
                loading ? "cursor-not-allowed opacity-70" : "hover:brightness-110 active:scale-[0.98]"
              }`}
              style={{ background: BUTTON_BG, height: inputH }}
            >
              {loading ? (
                <><Loader2 className="h-5 w-5 animate-spin" /> Processing…</>
              ) : (
                <>
                  {step === "phone" ? "Get OTP" : "Verify & Continue"}
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
                    <ArrowRight className="h-4 w-4" style={{ color: TEAL }} strokeWidth={3} />
                  </span>
                </>
              )}
            </button>
          </form>

          <div className="mt-auto pt-4">
            <p className="text-center text-[11.5px] leading-snug" style={{ color: INK_SOFT }}>
              <ShieldCheck className="mr-1 inline h-4 w-4 align-[-3px]" style={{ color: TEAL_BRIGHT }} />
              New partners are taken to registration after the OTP. By continuing, you agree to our{" "}
              <Link to="/profile/terms" className="font-semibold" style={{ color: TEAL }}>Terms</Link>
              {" "}and{" "}
              <Link to="/profile/privacy" className="font-semibold" style={{ color: TEAL }}>Privacy Policy</Link>.
            </p>
            {!compact && (
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[13px]" style={{ color: INK_SOFT }}>
                Need help?
                <button type="button" onClick={openSupport} className="flex items-center gap-1 font-bold" style={{ color: TEAL }}>
                  <Headset className="h-4 w-4" /> Support
                </button>
              </p>
            )}
          </div>
        </div>
      </section>

      {rejected && role?.rejectedActions && (
        <RejectedSheet
          rejected={rejected}
          actions={role.rejectedActions(rejected, { login })}
          onAction={(action) => {
            const next = action.run()
            setRejected(null)
            if (next?.restart) { backToPhone(); setPhone(""); toast.info("Enter the mobile number for the new application") }
            else if (next) go(next)
          }}
          onClose={() => setRejected(null)}
        />
      )}
    </div>
  )
}
