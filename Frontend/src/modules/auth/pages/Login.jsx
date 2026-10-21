import React, { useEffect, useState, useRef, useMemo } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, ChevronRight, ShieldCheck, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { authAPI, userAPI } from "@food/api"
import { isModuleAuthenticated, setAuthData } from "@food/utils/auth"
import { loadBusinessSettings, getCompanyName, setAppType } from "@common/utils/businessSettings"
import { UserLoginBackdrop, UserLoginHero } from "@common/components/auth/BrandLogin"
import {
  resolvePostLoginRedirect,
  clearPostLoginRedirect,
  rememberPostLoginRedirect,
} from "@core/utils/postLoginRedirect"

export default function UnifiedOTPFastLogin() {
  const RESEND_COOLDOWN_SECONDS = 60
  const [loginType, setLoginType] = useState("phone") // "phone" | "email"
  const [phoneNumber, setPhoneNumber] = useState("")
  const [emailAddress, setEmailAddress] = useState("")
  const [otp, setOtp] = useState("")
  const [step, setStep] = useState(1)

  const getIdentifier = () => {
    return loginType === "email" ? emailAddress.trim().toLowerCase() : phoneNumber;
  }
  const [loading, setLoading] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [resendTimer, setResendTimer] = useState(0)
  const [showNameInput, setShowNameInput] = useState(false)
  const [name, setName] = useState("")
  const [nameError, setNameError] = useState("")
  const [phoneError, setPhoneError] = useState("")
  const [emailError, setEmailError] = useState("")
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
    if (loginType === "email") {
      if (!emailAddress.trim()) {
        setEmailError("Email address is required")
        return
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(identifier)) {
        setEmailError("Please enter a valid email address")
        return
      }
    } else {
      if (!phoneNumber.trim()) {
        setPhoneError("Phone number is required")
        return
      }
      const phoneDigits = String(identifier).replace(/\D/g, "").slice(-15)
      if (phoneDigits.length < 10) {
        setPhoneError("Please enter a valid 10-digit phone number")
        return
      }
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
      toast.success(loginType === "email" ? "Verification code sent to your email!" : "OTP sent! Check your phone.")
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
    if (loginType === "email") {
      if (!emailAddress.trim()) {
        setEmailError("Email address is required")
        return
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(identifier)) {
        setEmailError("Please enter a valid email address")
        return
      }
    } else {
      if (!phoneNumber.trim()) {
        setPhoneError("Phone number is required")
        return
      }
      const phoneDigits = String(identifier).replace(/\D/g, "").slice(-15)
      if (phoneDigits.length < 10) {
        setPhoneError("Please enter a valid 10-digit phone number")
        return
      }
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

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-b from-[#FFF6EA] via-[#FFF1E2] to-[#FFE6CC] text-slate-900 font-sans flex flex-col">
      <UserLoginBackdrop />
      <UserLoginHero companyName={companyName} compact={step !== 1} />

      {/* ── Login card ── */}
      <div className="relative z-10 flex-1 w-full max-w-md mx-auto px-5">
        <div className="relative w-full rounded-[28px] bg-white/90 backdrop-blur-xl border border-white/70 shadow-[0_24px_60px_-20px_rgba(60,20,0,0.35)] px-6 pt-8 pb-7 sm:px-8">
          <span className="absolute top-3 left-1/2 -translate-x-1/2 h-1 w-14 rounded-full bg-gradient-to-r from-[#FFA23A] to-[#F2542D]" />

          {(step === 2 || showNameInput) && (
            <button
              type="button"
              onClick={handleEditNumber}
              className="absolute top-5 left-5 flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#F2542D] transition-colors group"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" strokeWidth={2} />
              Back
            </button>
          )}

          <div className="text-center mb-7">
            <h1 className="text-[28px] sm:text-[32px] font-extrabold tracking-tight text-slate-900 leading-tight">
              {step === 1 ? (
                <>Welcome <span className="text-[#F2542D]">back</span></>
              ) : showNameInput ? (
                <>Create <span className="text-[#F2542D]">Account</span></>
              ) : (
                <>Verify <span className="text-[#F2542D]">OTP</span></>
              )}
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              {step === 1
                ? "Sign in to your account"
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
                <label htmlFor="user-login-phone" className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Mobile number <span className="text-red-500">*</span>
                </label>
                <div
                  className={`flex items-center h-14 rounded-2xl bg-white border transition-all duration-200 focus-within:ring-4 ${
                    phoneError
                      ? "border-red-400 ring-4 ring-red-100"
                      : "border-slate-200 focus-within:border-[#F7782F] focus-within:ring-[#F7782F]/15"
                  }`}
                >
                  <span className="pl-4 pr-3 text-[15px] font-semibold text-slate-700">+91</span>
                  <span className="w-px h-6 bg-slate-200" />
                  <input
                    id="user-login-phone"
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
                    className="flex-1 min-w-0 h-full bg-transparent border-0 outline-none px-3 text-base font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 caret-[#F2542D]"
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
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-slate-200/50 dark:border-zinc-800/80">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-emerald-500/10 rounded-lg flex items-center justify-center text-emerald-500">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-zinc-500 tracking-wider">Verified</p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          +91 {phoneNumber}
                        </p>
                      </div>
                    </div>
                    <button 
                      type="button" 
                      onClick={handleEditNumber} 
                      className="text-xs text-[#F2542D] hover:text-[#D9431F] font-bold underline cursor-pointer transition-colors"
                    >
                      Change
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">Your Full Name</label>
                    <div className={`flex items-center gap-3 h-14 bg-gray-50 dark:bg-zinc-900 border rounded-2xl px-4 transition-all duration-200 ${
                      nameError 
                        ? "border-red-500 ring-2 ring-red-100 dark:ring-red-900/30" 
                        : "border-gray-200 dark:border-zinc-800 focus-within:border-[#F2542D] focus-within:ring-2 focus-within:ring-[#F2542D]/10"
                    }`}>
                      <input
                        type="text"
                        required
                        autoFocus
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value)
                          if (nameError) setNameError("")
                        }}
                        className="flex-1 bg-transparent border-0 outline-none ring-0 text-base font-semibold text-gray-900 dark:text-white placeholder-gray-350 dark:placeholder-gray-655 caret-[#F2542D] min-w-0"
                        placeholder="John Doe"
                      />
                    </div>
                    {nameError ? (
                      <p className="text-xs font-semibold text-red-500 animate-fade-in">{nameError}</p>
                    ) : (
                      <p className="text-[11px] text-slate-400 dark:text-zinc-500 text-center leading-relaxed">
                        Please enter your name so we can save it to your profile.
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* OTP info block */}
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-zinc-900/50 p-4 rounded-xl border border-slate-200/50 dark:border-zinc-800/80">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-[#F2542D]/10 rounded-lg flex items-center justify-center text-[#F2542D]">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-[10px] uppercase font-bold text-slate-400 dark:text-zinc-500 tracking-wider">Verifying</p>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          +91 {phoneNumber}
                        </p>
                      </div>
                    </div>
                    <button 
                      type="button" 
                      onClick={handleEditNumber} 
                      className="text-xs text-[#F2542D] hover:text-[#D9431F] font-bold underline cursor-pointer transition-colors"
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
                          className="w-14 h-14 sm:w-16 sm:h-16 text-center text-2xl sm:text-3xl font-extrabold bg-gray-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 focus:border-[#F2542D] focus:ring-4 focus:ring-[#F2542D]/10 rounded-2xl outline-none transition-all text-slate-900 dark:text-white caret-[#F2542D]"
                          placeholder="-"
                        />
                      ))}
                    </div>

                    <div className="text-center">
                      {resendTimer > 0 ? (
                        <p className="text-xs font-semibold text-slate-400 dark:text-zinc-500">
                          Resend code in <span className="text-[#F2542D] font-bold">{formatResendTimer(resendTimer)}</span>
                        </p>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResendOTP}
                          disabled={loading}
                          className="text-xs font-bold text-[#F2542D] hover:text-[#D9431F] hover:underline disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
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
                className={`w-full h-[52px] rounded-2xl flex items-center justify-center gap-2 text-white font-semibold text-[15px] transition-all duration-200 bg-gradient-to-r from-[#FFA23A] via-[#F7782F] to-[#F2542D] shadow-[0_12px_28px_-10px_rgba(242,84,45,0.7)] ${
                  loading ? "opacity-60 cursor-not-allowed" : "hover:brightness-105 active:scale-[0.98]"
                }`}
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing…
                  </>
                ) : (
                  <>
                    {step === 1 ? "Continue" : showNameInput ? "Save Name & Continue" : "Verify & Continue"}
                    <ChevronRight className="w-4 h-4" strokeWidth={2.5} />
                  </>
                )}
              </button>

              <p className="text-center text-xs text-slate-500 leading-relaxed">
                By continuing you agree to our{" "}
                <Link to="/food/user/profile/terms" className="text-[#F2542D] font-semibold hover:underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link to="/food/user/profile/privacy" className="text-[#F2542D] font-semibold hover:underline">
                  Privacy Policy
                </Link>
              </p>
          </form>
        </div>
      </div>

      <p className="relative z-10 text-center text-[11px] text-white py-5 tracking-[0.3em] uppercase">
        © {new Date().getFullYear()} {companyName}
      </p>
    </div>
  )
}
