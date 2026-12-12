import AppBrandLogo from "@/modules/common/components/BrandLogo";
import { useId } from "react"
import { Link } from "react-router-dom"
import { ChevronRight, Loader2, AlertCircle, Bike, Heart, Leaf, MapPin } from "lucide-react"

/**
 * Shared building blocks for the branded phone-OTP login screens
 * (user, restaurant and delivery apps). Each app picks a theme and
 * supplies its own hero/background around <PhoneLoginCard />.
 */

export const LOGIN_THEMES = {
  delivery: {
    accent: "text-[#E8732C]",
    link: "text-[#E8732C]",
    focus: "focus-within:border-[#E8732C] focus-within:ring-[#E8732C]/15",
    caret: "caret-[#E8732C]",
    button: "bg-gradient-to-r from-[#F08A3E] via-[#E06A26] to-[#B9471A] shadow-[0_12px_28px_-10px_rgba(224,106,38,0.75)]",
    bar: "from-[#F08A3E] to-[#B9471A]",
  },
  user: {
    accent: "text-[#F2542D]",
    link: "text-[#F2542D]",
    focus: "focus-within:border-[#F7782F] focus-within:ring-[#F7782F]/15",
    caret: "caret-[#F2542D]",
    button: "bg-gradient-to-r from-[#FFA23A] via-[#F7782F] to-[#F2542D] shadow-[0_12px_28px_-10px_rgba(242,84,45,0.7)]",
    bar: "from-[#FFA23A] to-[#F2542D]",
  },
  restaurant: {
    accent: "text-[#D7141F]",
    link: "text-[#D7141F]",
    focus: "focus-within:border-[#D7141F] focus-within:ring-[#D7141F]/15",
    caret: "caret-[#D7141F]",
    button: "bg-gradient-to-r from-[#E8242C] via-[#D7141F] to-[#A50E17] shadow-[0_12px_28px_-10px_rgba(215,20,31,0.7)]",
    bar: "from-[#E8242C] to-[#A50E17]",
  },
}

/** "SMS" + accented "PRO" style wordmark; accents a trailing "pro" if present. */
export function BrandWordmark({ name = "", className = "", baseClass = "text-slate-900", accentClass }) {
  const match = /^(.*?)(pro)$/i.exec(name.trim())
  return (
    <span className={`brand-wordmark font-extrabold tracking-[0.12em] uppercase ${className}`}>
      {match ? (
        <>
          <span className={baseClass}>{match[1]}</span>
          <span className={accentClass}>{match[2]}</span>
        </>
      ) : (
        <span className={baseClass}>{name}</span>
      )}
    </span>
  )
}

/** The app logo set in the developer panel (Logo), shown as a rounded app-icon tile. */
export function BrandLogo({ companyName, appType = "user", className = "w-16 h-16" }) {
  return (
    <AppBrandLogo
      appType={appType}
      alt={companyName}
      className={`${className} rounded-2xl shadow-lg ring-1 ring-black/5`}
      imgClassName="object-cover"
    />
  )
}

/** Warm food-themed background used by the customer (user) login screens. */
export function UserLoginBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute -top-14 -right-16 w-[230px] h-[230px] sm:w-[320px] sm:h-[320px] rounded-full overflow-hidden ring-8 ring-white/70 shadow-2xl">
        <img src="/food/paneer_tikka_masala.png" alt="" className="w-full h-full object-cover scale-125" />
      </div>
      <div className="absolute top-[44%] -left-16 w-36 h-36 sm:w-44 sm:h-44 rounded-full overflow-hidden ring-[6px] ring-white/70 shadow-xl">
        <img src="/food/chicken_biryani_deluxe.png" alt="" className="w-full h-full object-cover scale-125" />
      </div>
      <div className="absolute top-[30%] right-[-60px] w-56 h-56 rounded-full bg-[#FFD9A8]/50 blur-2xl" />
      <span className="absolute top-[24%] left-[56%] w-3.5 h-3.5 rounded-full bg-[#F2542D] shadow" />
      <Leaf className="absolute top-[12%] left-[52%] w-5 h-5 text-green-600/80 -rotate-12" />
      <Leaf className="absolute top-[21%] right-[24%] w-6 h-6 text-green-600/80 rotate-45" />
      <Heart className="absolute top-[24%] right-[8%] w-5 h-5 text-[#F2542D]/80" />
      <Leaf className="absolute top-[58%] right-[5%] w-5 h-5 text-green-600/70 rotate-12" />
      <MapPin className="absolute bottom-[20%] right-[8%] w-7 h-7 text-[#F2542D] fill-[#F2542D]/20" />
      <img
        src="/city_skyline_footer.png"
        alt=""
        className="absolute bottom-4 left-1/2 -translate-x-1/2 w-[620px] max-w-none opacity-25 mix-blend-multiply"
      />
      <svg className="absolute bottom-0 inset-x-0 w-full h-28" viewBox="0 0 400 120" preserveAspectRatio="none">
        <path d="M0 60 C 120 15, 260 115, 400 45 L400 120 L0 120 Z" fill="#FFA23A" fillOpacity="0.8" />
        <path d="M0 88 C 140 50, 270 125, 400 78 L400 120 L0 120 Z" fill="#F7782F" />
      </svg>
      <div className="absolute bottom-9 right-6 w-14 h-14 rounded-full bg-white shadow-lg flex items-center justify-center">
        <Bike className="w-7 h-7 text-[#F2542D]" />
      </div>
    </div>
  )
}

/** Logo, wordmark and "Good Food Brighter Days" headline for customer login. */
export function UserLoginHero({ companyName, compact = false }) {
  return (
    <div className={`relative z-10 w-full max-w-md mx-auto px-6 ${compact ? "pt-8 pb-5" : "pt-10 pb-7"}`}>
      <div className="flex flex-col items-start">
        <BrandLogo companyName={companyName} className="w-14 h-14" />
        <BrandWordmark name={companyName} className="mt-1 text-lg" accentClass="text-[#F2542D]" />
      </div>
      {!compact && (
        <>
          <h2 className="mt-6 text-[34px] leading-[1.05] font-extrabold tracking-tight text-slate-900">
            Good Food
            <br />
            <span className="italic text-[#F2542D]">Brighter</span> Days
          </h2>
          <p className="mt-3 max-w-[15rem] text-sm text-slate-600 leading-relaxed">
            Order your favorite food from top restaurants near you
          </p>
        </>
      )}
    </div>
  )
}

export function PhoneLoginCard({
  theme = "user",
  subtitle,
  phone,
  onPhoneChange,
  onSubmit,
  error,
  loading,
  disabled,
  inputRef,
  termsTo,
  privacyTo,
  hideTerms = false,
  showTopBar = false,
  className = "",
}) {
  const t = LOGIN_THEMES[theme] || LOGIN_THEMES.user
  const inputId = useId()

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!disabled && !loading) onSubmit?.()
  }

  return (
    <div
      className={`relative w-full rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/70 shadow-[0_24px_60px_-20px_rgba(60,20,0,0.35)] px-6 pt-8 pb-7 sm:px-8 ${className}`}
    >
      {showTopBar && (
        <span className={`absolute top-3 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-gradient-to-r ${t.bar}`} />
      )}

      <div className="text-center mb-7">
        <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-slate-900 leading-tight">
          Welcome <span className={t.accent}>back</span>
        </h1>
        {subtitle && <p className="mt-1.5 text-sm text-slate-500">{subtitle}</p>}
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="space-y-2">
          <label htmlFor={inputId} className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            Mobile number <span className="text-red-500">*</span>
          </label>
          <div
            className={`flex items-center h-14 rounded-2xl bg-white border transition-all duration-200 focus-within:ring-4 ${
              error ? "border-red-400 ring-4 ring-red-100" : `border-slate-200 ${t.focus}`
            }`}
          >
            <span className="pl-4 pr-3 text-[15px] font-semibold text-slate-700">+91</span>
            <span className="w-px h-6 bg-slate-200" />
            <input
              id={inputId}
              ref={inputRef}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              enterKeyHint="done"
              maxLength={10}
              placeholder="10-digit number"
              value={phone}
              onChange={onPhoneChange}
              aria-invalid={error ? "true" : "false"}
              className={`flex-1 min-w-0 h-full bg-transparent border-0 outline-none px-3 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 ${t.caret}`}
            />
          </div>
          {error && (
            <p className="flex items-center gap-1.5 pl-1 text-xs font-medium text-red-500">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              {error}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={disabled || loading}
          className={`w-full h-[52px] rounded-2xl flex items-center justify-center gap-2 text-white font-semibold text-[15px] transition-all duration-200 ${t.button} ${
            disabled || loading ? "opacity-60 cursor-not-allowed" : "hover:brightness-105 active:scale-[0.98]"
          }`}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Sending OTP…
            </>
          ) : (
            <>
              Continue
              <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
            </>
          )}
        </button>

        {!hideTerms && (
          <p className="text-center text-xs text-slate-500 leading-relaxed">
            By continuing you agree to our{" "}
            <Link to={termsTo} className={`${t.link} font-semibold hover:underline`}>
              Terms &amp; Conditions
            </Link>{" "}
            and{" "}
            <Link to={privacyTo} className={`${t.link} font-semibold hover:underline`}>
              Privacy Policy
            </Link>
          </p>
        )}
      </form>
    </div>
  )
}
