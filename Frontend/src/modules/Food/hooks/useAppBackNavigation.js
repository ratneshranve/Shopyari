import { useCallback } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { isModuleAuthenticated } from "@food/utils/auth"
import {
  resolveAddressSelectorReturnPath,
} from "@food/utils/addressSelectorNavigation"

const toFoodPath = (value) => {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (trimmed.startsWith("/food/")) return trimmed
  if (trimmed === "/food") return trimmed
  if (trimmed.startsWith("/user/")) return `/food${trimmed}`
  if (trimmed === "/user") return "/food/user"
  return null
}

const getNormalizedUserPath = (pathname) => {
  if (pathname.startsWith("/cart")) {
    return pathname
  }
  if (pathname.startsWith("/food")) {
    return pathname.slice(5) || "/"
  }
  return pathname || "/"
}

const isAddressSelectorPath = (normalizedPath) => (
  normalizedPath === "/cart/address-selector"
  || normalizedPath === "/cart/select-address"
  || normalizedPath === "/user/cart/address-selector"
  || normalizedPath === "/user/cart/select-address"
  || normalizedPath === "/user/address-selector"
  || normalizedPath === "/food/user/address-selector"
)

const resolveBackPath = ({ pathname, search, state }) => {
  const normalizedPath = getNormalizedUserPath(pathname)
  const explicitBackPath = toFoodPath(state?.backTo) || toFoodPath(state?.from)
  const searchParams = new URLSearchParams(search || "")

  if (isAddressSelectorPath(normalizedPath) || pathname === "/food/user/address-selector") {
    return resolveAddressSelectorReturnPath({ search, state })
  }

  if (
    normalizedPath === "/user/profile/payments/new" ||
    /^\/user\/profile\/payments\/[^/]+\/edit$/.test(normalizedPath)
  ) {
    return "/food/user/profile/payments"
  }

  if (
    /^\/user\/profile\/(edit|favorites|support|coupons|about|report-safety-emergency|accessibility|logout|refer-earn|payments)$/.test(
      normalizedPath,
    )
  ) {
    return "/food/user/profile"
  }

  if (
    /^\/user\/profile\/(terms|privacy|refund|shipping|cancellation)$/.test(
      normalizedPath,
    )
  ) {
    if (!isModuleAuthenticated("user")) {
      return "/user/auth/login"
    }
    return explicitBackPath || "/food/user/profile"
  }

  if (normalizedPath === "/user/wallet") {
    if (pathname.startsWith('/quick') || searchParams.get('from') === 'quick') {
      return "/profile?from=quick"
    }
    if (pathname.startsWith('/porter') || searchParams.get('from') === 'porter') {
      return "/profile?from=porter"
    }
    const from = String(searchParams.get('from') || '').toLowerCase()
    if (from === 'taxi') {
      return "/taxi"
    }
    return "/food/user/profile"
  }

  // Shared profile sub-pages (edit, support, terms ...): back to whichever profile opened them.
  if (pathname === '/profile' || pathname.startsWith('/profile/')) {
    const source = String(searchParams.get('from') || '').toLowerCase()
    if (source === 'food') return "/food/user/profile"
    if (!source) return "/profile"
  }

  if (pathname.startsWith('/quick') || searchParams.get('from') === 'quick') {
    return "/profile?from=quick"
  }

  if (pathname.startsWith('/porter') || searchParams.get('from') === 'porter') {
    return "/profile?from=porter"
  }

  if (pathname.startsWith('/profile/') && searchParams.get('from') === 'services') {
    return "/services/account"
  }

  {
    const from = String(searchParams.get('from') || '').toLowerCase()
    if (from === 'taxi') {
      return "/taxi"
    }
  }

  if (normalizedPath === "/user/notifications") {
    return explicitBackPath || "/food/user"
  }

  if (/^\/user\/restaurants\/[^/]+$/.test(normalizedPath)) {
    if (searchParams.get("under250") === "true") {
      return "/food/user/under-250"
    }
    return explicitBackPath || "/food/user"
  }

  if (/^\/user\/dining\/book(\/|$)/.test(normalizedPath)) {
    return explicitBackPath || "/food/user/dining"
  }

  if (/^\/user\/dining\/[^/]+\/[^/]+$/.test(normalizedPath)) {
    return explicitBackPath || "/food/user/dining"
  }

  if (
    normalizedPath === "/user/dining/restaurants" ||
    normalizedPath === "/user/dining/explore/upto50" ||
    normalizedPath === "/user/dining/explore/near-rated" ||
    normalizedPath === "/user/dining/coffee"
  ) {
    return "/food/user/dining"
  }

  if (/^\/user\/dining\/[^/]+$/.test(normalizedPath)) {
    return "/food/user/dining"
  }

  if (/^\/user\/orders\/[^/]+(\/invoice|\/details)?$/.test(normalizedPath)) {
    return "/food/user/orders"
  }

  if (
    normalizedPath === "/cart/checkout"
    || normalizedPath === "/user/cart/checkout"
  ) {
    return "/cart"
  }

  if (/^\/user\/collections\/[^/]+$/.test(normalizedPath)) {
    return "/food/user/collections"
  }

  if (normalizedPath === "/user/categories") {
    return "/food/user"
  }

  if (/^\/user\/category\/[^/]+$/.test(normalizedPath)) {
    return "/food/user/categories"
  }

  if (
    normalizedPath === "/user/offers" ||
    normalizedPath === "/user/gourmet" ||
    normalizedPath === "/user/coffee"
  ) {
    return "/food/user"
  }

  if (/^\/user\/product\/[^/]+$/.test(normalizedPath)) {
    return explicitBackPath || "/food/user"
  }

  if (/^\/user\/complaints(\/|$)/.test(normalizedPath)) {
    return explicitBackPath || "/food/user/orders"
  }

  if (explicitBackPath && explicitBackPath !== pathname) {
    return explicitBackPath
  }

  return "/food/user"
}

export default function useAppBackNavigation() {
  const navigate = useNavigate()
  const location = useLocation()

  return useCallback(() => {
    navigate(resolveBackPath(location))
  }, [location, navigate])
}
