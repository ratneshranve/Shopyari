/**
 * Shopyari Vendors: the business partners of every module, signed in from one page (/vendor/login).
 *
 * Each role wraps that module's own sign-in, unchanged: the same OTP APIs, the same session storage and the same
 * "where next" rules (dashboard, onboarding, pending, rejected) its old login page had. Only the screen is shared.
 * Drivers and delivery partners are a separate app (Shopyari Drivers & Delivery Partners), so they are not here.
 *
 * A role:
 *   key, moduleKey (Global Settings > Modules), label, short (role row on the login), module, icon
 *   session()          -> dashboard path when already signed in, else null. It must accept exactly what that
 *                         dashboard's own guard accepts, or the two would bounce the vendor between them.
 *   send(phone, ctx)   -> { hint? } after sending the OTP, or { go } when the number has to go somewhere else first
 *   verify(phone, otp, ctx, sent) -> { go } | { rejected } ; throws with a message on a wrong OTP
 * `go` is { to, state?, toast? }. `ctx` carries what a module needs from React (seller login()).
 */
import { BedDouble, HardHat, ShoppingBasket, UtensilsCrossed, Wrench } from "lucide-react"
import { restaurantAPI } from "@food/api"
import { isModuleAuthenticated, isTokenExpired, setAuthData, setRestaurantPendingPhone } from "@food/utils/auth"
import { checkOnboardingStatus, isRestaurantOnboardingComplete } from "@food/utils/onboardingUtils"
import { registerWebPushForCurrentModule } from "@/modules/Food/utils/firebaseMessaging"
import { sellerApi } from "@/modules/seller/services/sellerApi"
import {
  clearSellerOnboardingDraft,
  normalizeSellerDraftPhone,
  readSellerOnboardingDraft,
  writeSellerOnboardingDraft,
} from "@/modules/seller/utils/onboardingDraft"
import contractorApi from "@/modules/construction/contractor/services/contractorApi"
import {
  getContractorUser,
  hasContractorSession,
  landingPathForContractor,
  setContractorAuth,
  setContractorPendingPhone,
} from "@/modules/construction/contractor/utils/authContractor"
import { sendOTP as sendHomeServiceOtp, verifyLogin as verifyHomeServiceLogin } from "@/modules/homeService/modules/vendor/services/authService"
import { hsLocal, hsSession } from "@/modules/homeService/lib/storage"
import { toOuterPath as homeServicePath } from "@/modules/homeService/lib/router"
import { ownerAPI } from "@hotelapp/modules/hotel/services/ownerAPI.js"
import { appDeviceForLogin } from "@hotelapp/core/push/appDevice.js"

const apiMessage = (err, fallback) =>
  err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback

const fail = (err, fallback) => {
  const e = new Error(apiMessage(err, fallback))
  e.cause = err
  throw e
}

/* ── Restaurant (Zomzo Food) ── the flow its old login/OTP pages had ── */
const restaurant = {
  key: "restaurant",
  moduleKey: "food",
  label: "Restaurant",
  short: "Restaurant",
  module: "Zomzo Food",
  icon: UtensilsCrossed,
  session: () => (isModuleAuthenticated("restaurant") ? "/food/restaurant" : null),
  async send(phone) {
    try {
      await restaurantAPI.sendOTP(`+91 ${phone}`, "login")
      return {}
    } catch (err) {
      return fail(err, "Failed to send OTP. Please try again.")
    }
  },
  async verify(phone, otp) {
    const fullPhone = `+91 ${phone}`
    try {
      const response = await restaurantAPI.verifyOTP(fullPhone, otp, "login", null, null)
      const data = response?.data?.data || response?.data
      const normalizedPhone = data?.phone || fullPhone

      if (data?.needsRegistration === true) {
        setRestaurantPendingPhone(normalizedPhone)
        const resumeStep = Number(data?.resumeStep)
        const to = resumeStep >= 2 && resumeStep <= 4 ? `/food/restaurant/onboarding?step=${resumeStep}` : "/food/restaurant/onboarding"
        return { go: { to, state: { verifiedPhone: String(normalizedPhone).replace(/\D/g, "").slice(-10) } } }
      }
      if (data?.isRejected === true) {
        return { rejected: { reason: data.rejectionReason || "Please update your details and re-apply.", phone: normalizedPhone } }
      }

      const restaurantUser = data?.user ?? data?.restaurant
      if (!data?.accessToken || !restaurantUser) throw new Error("Login failed. Please try again.")
      setAuthData("restaurant", data.accessToken, restaurantUser, data?.refreshToken ?? null)
      window.dispatchEvent(new Event("restaurantAuthChanged"))

      let to = "/food/restaurant"
      try {
        if (!isRestaurantOnboardingComplete(restaurantUser)) {
          const step = await checkOnboardingStatus()
          if (step) to = `/food/restaurant/onboarding?step=${step}`
        }
      } catch { /* dashboard */ }
      return { go: { to } }
    } catch (err) {
      const message = apiMessage(err, "Invalid OTP. Please try again.")
      if (/pending approval/i.test(message)) {
        setRestaurantPendingPhone(fullPhone)
        return { go: { to: "/food/restaurant/pending-verification", state: { phone: fullPhone } } }
      }
      throw new Error(message)
    }
  },
  rejectedActions: (rejected) => [
    {
      label: "Edit & Resubmit",
      primary: true,
      run: () => {
        // Keep the phone, load the previous data and update the same record on submit
        localStorage.removeItem("restaurant_onboarding_data")
        sessionStorage.removeItem("restaurantReonboard")
        sessionStorage.removeItem("restaurantCreateNew")
        sessionStorage.setItem("restaurantResubmit", "true")
        if (rejected.phone) localStorage.setItem("restaurant_pendingPhone", rejected.phone)
        return { to: "/food/restaurant/onboarding", state: { verifiedPhone: rejected.phone || "", isResubmit: true, rejectionReason: rejected.reason || "" } }
      },
    },
    {
      label: "Create New Restaurant",
      run: () => {
        // Leave the rejected application as it is and start a new one with another phone/email
        localStorage.removeItem("restaurant_onboarding_data")
        localStorage.removeItem("restaurant_pendingPhone")
        sessionStorage.removeItem("restaurantResubmit")
        sessionStorage.removeItem("restaurantReonboard")
        sessionStorage.setItem("restaurantCreateNew", "true")
        // A new application needs another number: back to the number step of this page
        return { restart: true }
      },
    },
  ],
}

/* ── Grocery Seller (Zomzo Grocery) ── the flow its old login page had ── */
const sellerSessionToken = () => {
  try { return localStorage.getItem("auth_seller") || localStorage.getItem("seller_accessToken") } catch { return null }
}

const seller = {
  key: "seller",
  moduleKey: "quickCommerce",
  label: "Grocery Seller",
  short: "Seller",
  module: "Zomzo Grocery",
  icon: ShoppingBasket,
  session: () => {
    const token = sellerSessionToken()
    return token && !isTokenExpired(token) ? "/seller" : null
  },
  async send(phone) {
    try {
      const fullPhone = `+91 ${phone}`
      const response = await sellerApi.requestOtp(fullPhone)
      const payload = response?.data?.result || response?.data?.data || response?.data || {}
      return { sentTo: String(payload?.phone || fullPhone).trim() }
    } catch (err) {
      return fail(err, "Failed to send OTP")
    }
  },
  async verify(phone, otp, ctx, sent) {
    let data
    try {
      const response = await sellerApi.verifyOtp(sent?.sentTo || `+91 ${phone}`, otp)
      data = response?.data?.result || response?.data?.data || response?.data || {}
    } catch (err) {
      return fail(err, "OTP verification failed")
    }
    const accessToken = data?.accessToken || data?.token
    const sellerUser = data?.seller || data?.user || data?.data?.seller || data?.data?.user
    if (!accessToken) throw new Error("Login succeeded but no access token was returned")

    const userPayload = {
      ...sellerUser,
      name: sellerUser?.name || "Seller",
      shopName: sellerUser?.shopName || sellerUser?.name || "Store",
      phone: sellerUser?.phone || `+91 ${phone}`,
      email: sellerUser?.email || "",
      token: accessToken,
      role: "seller",
    }

    // Keep the onboarding draft only for this phone; wipe any previous seller's draft
    const draftPhone = normalizeSellerDraftPhone(sellerUser?.phone) || normalizeSellerDraftPhone(phone)
    const matchingDraft = draftPhone ? readSellerOnboardingDraft(draftPhone) : null
    clearSellerOnboardingDraft()
    if (matchingDraft) writeSellerOnboardingDraft(matchingDraft)

    if (sellerUser?.approvalStatus === "rejected") {
      return {
        rejected: {
          reason: sellerUser.approvalNotes || sellerUser.rejectionReason || "Your previous application was rejected. Please update your details and re-apply.",
          userPayload,
        },
      }
    }

    ctx.login(userPayload)
    const newSeller = sellerUser?.approved === false
    return {
      go: {
        to: newSeller && sellerUser?.onboardingSubmitted !== true ? "/seller/onboarding" : "/seller",
        toast: newSeller ? "OTP verified. Continue your seller setup." : "Seller login successful",
      },
    }
  },
  rejectedActions: (rejected, ctx) => [
    {
      label: "Edit & Re-apply",
      primary: true,
      run: () => {
        if (rejected.userPayload) {
          ctx.login(rejected.userPayload)
          sessionStorage.setItem("sellerReonboard", "true")
        }
        return { to: "/seller/onboarding" }
      },
    },
  ],
}

/* ── Home Services vendor (and their workers) ── the flow its old login page had ── */
const clearHomeServiceRole = (role) => {
  const keys = role === "worker"
    ? ["workerAccessToken", "workerRefreshToken", "workerData"]
    : ["vendorAccessToken", "vendorRefreshToken", "vendorData"]
  keys.forEach((k) => { hsLocal.removeItem(k); hsSession.removeItem(k) })
}

const saveHomeServiceVendor = (response) => {
  clearHomeServiceRole("worker")
  hsLocal.setItem("vendorAccessToken", response.accessToken)
  hsLocal.setItem("vendorRefreshToken", response.refreshToken)
  hsLocal.setItem("vendorData", JSON.stringify(response.vendor))
  hsLocal.setItem("role", "vendor")
}

const homeService = {
  key: "homeService",
  moduleKey: "serviceProvider",
  label: "Home Services",
  short: "Services",
  module: "Zomzo Home Services",
  icon: Wrench,
  session: () => {
    if (hsLocal.getItem("workerAccessToken") || hsSession.getItem("workerAccessToken")) return homeServicePath("/worker/dashboard")
    if (hsLocal.getItem("vendorAccessToken") || hsSession.getItem("vendorAccessToken")) return homeServicePath("/vendor/dashboard")
    return null
  },
  async send(phone) {
    try {
      const response = await sendHomeServiceOtp(phone)
      if (!response?.success) throw new Error(response?.message || "Failed to send OTP")
      if (response.vendor?.adminApproval?.toLowerCase() === "pending") {
        return { go: { to: homeServicePath("/vendor/pending-approval") } }
      }
      return {}
    } catch (err) {
      if (err?.response?.status === 404) {
        // Not registered yet: their sign-up, with the number filled in
        return { go: { to: homeServicePath("/vendor/signup"), state: { phone }, toast: "New here? Complete your registration." } }
      }
      return fail(err, "Failed to send OTP. Please try again.")
    }
  },
  async verify(phone, otp) {
    let response
    try {
      response = await verifyHomeServiceLogin({ phone, otp })
    } catch (err) {
      return fail(err, "Verification failed. Please try again.")
    }
    if (!response?.success) throw new Error(response?.message || "Login failed")

    if (response.isNewUser) {
      return { go: { to: homeServicePath("/vendor/signup"), state: { phone, verificationToken: response.verificationToken }, toast: "Phone verified! Please complete registration." } }
    }
    if (response.isWorker) {
      clearHomeServiceRole("vendor")
      hsLocal.setItem("workerAccessToken", response.accessToken)
      hsLocal.setItem("workerRefreshToken", response.refreshToken)
      hsLocal.setItem("workerData", JSON.stringify(response.worker))
      hsLocal.setItem("role", "worker")
      return { go: { to: homeServicePath("/worker"), toast: "Welcome back! Logged into worker account." } }
    }
    const adminApproval = String(response.vendor?.adminApproval || "").toLowerCase()
    if (adminApproval === "rejected" || response.vendor?.approvalStatus === "REJECTED") {
      throw new Error("Your application has been rejected.")
    }

    saveHomeServiceVendor(response)
    if (String(response.vendor?.approvalStatus || "").toLowerCase() !== "approved") {
      const id = response.vendor?._id || response.vendor?.id
      if (id) hsSession.setItem("pendingVendorId", String(id))
      return { go: { to: homeServicePath("/vendor/verification") } }
    }
    return { go: { to: homeServicePath("/vendor"), toast: "Welcome back! Logged in successfully." } }
  },
}

/* ── Contractor (Construction) ── the flow its old login page had ── */
const contractor = {
  key: "contractor",
  moduleKey: "construction",
  label: "Contractor",
  short: "Contractor",
  module: "Construction",
  icon: HardHat,
  session: () => (hasContractorSession() ? landingPathForContractor(getContractorUser()) : null),
  async send(phone) {
    try {
      const result = await contractorApi.requestOtp(phone)
      setContractorPendingPhone(phone)
      return result?.otp ? { hint: `Test mode: your OTP is ${result.otp}` } : {}
    } catch (err) {
      return fail(err, "Could not send OTP")
    }
  },
  async verify(phone, otp) {
    let result
    try {
      result = await contractorApi.verifyOtp({ phone, otp })
    } catch (err) {
      return fail(err, "Could not verify OTP")
    }
    setContractorAuth(result.accessToken, result.contractor, result.refreshToken)
    setContractorPendingPhone("")
    registerWebPushForCurrentModule("/contractor").catch(() => {})
    return { go: { to: landingPathForContractor(result.contractor), toast: result.needsRegistration ? "Let's finish your registration" : "Welcome back" } }
  },
}

/* ── Hotel Partner (Zomzo Hotel) ── same flow as hotel/modules/hotel/pages/Auth.jsx ── */
// The hotel partner session lives under its own key; /hotel-partner reads it when it opens
const HOTEL_PARTNER_SESSION = "zomzo-hotel-auth-hotel"

const hotel = {
  key: "hotel",
  moduleKey: "hotel",
  label: "Hotel Partner",
  short: "Hotel",
  module: "Zomzo Hotel",
  icon: BedDouble,
  session: () => {
    try { return JSON.parse(localStorage.getItem(HOTEL_PARTNER_SESSION) || "null")?.state?.token ? "/hotel-partner" : null } catch { return null }
  },
  async send(phone) {
    try {
      const res = await ownerAPI.sendOtp({ phone })
      return res?.demoOtp ? { hint: `Test mode: your OTP is ${res.demoOtp}` } : {}
    } catch (err) {
      if (err?.response?.status === 404) {
        return { go: { to: "/hotel-partner/signup", state: { phone }, toast: "New here? Create your Hotel Partner account." } }
      }
      return fail(err, "Failed to send OTP")
    }
  },
  async verify(phone, otp) {
    let res
    try {
      res = await ownerAPI.verifyOtp({ phone, otp, ...(await appDeviceForLogin()) })
    } catch (err) {
      return fail(err, "Invalid OTP. Please try again.")
    }
    try {
      localStorage.setItem(HOTEL_PARTNER_SESSION, JSON.stringify({
        state: { token: res.token, refreshToken: res.refreshToken, user: res.owner, role: "hotel" },
        version: 0,
      }))
    } catch { /* storage unavailable */ }
    const first = String(res.owner?.businessName || res.owner?.name || "Partner").split(" ")[0]
    return { go: { to: "/hotel-partner", toast: `Welcome, ${first}!` } }
  },
}

/** In the order shown on the login page */
export const VENDOR_ROLES = [restaurant, seller, homeService, contractor, hotel]
export const findVendorRole = (key) => VENDOR_ROLES.find((r) => r.key === key) || null
