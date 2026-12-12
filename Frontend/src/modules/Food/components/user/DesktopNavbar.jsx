import { Link, useLocation, useNavigate } from "react-router-dom"
import { useEffect, useState, useRef } from "react"
import { ChevronDown, ShoppingCart, Wallet, Search, Mic, Bike, Zap, Percent, ClipboardList, User, LayoutGrid } from "lucide-react"
import { Button } from "@food/components/ui/button"
import { Input } from "@food/components/ui/input"
import { Switch } from "@food/components/ui/switch"
import { useLocation as useLocationHook } from "@food/hooks/useLocation"
import { useCart } from "@food/context/CartContext"
import { useLocationSelector, useSearchOverlay } from "./UserLayout"
import { useProfile } from "@food/context/ProfileContext"
import { useEnabledModules } from "@/modules/common/hooks/useEnabledModules"
import { FaLocationDot } from "react-icons/fa6"
import { AnimatePresence, motion } from "framer-motion"
import { useAuth } from "@core/context/AuthContext"

import { 
    loadBusinessSettings, 
    getCachedSettings, 
    getCompanyName,
    getAppLogo,
    getAppFavicon,
    updateBrowserFavicon 
} from "@common/utils/businessSettings"
const debugLog = (...args) => {}
const debugWarn = (...args) => {}
const debugError = (...args) => {}


export default function DesktopNavbar({ showLogo = true }) {
    const location = useLocation()
    const { isAuthenticated } = useAuth()
    const navigate = useNavigate()
    const { location: userLocation, loading: locationLoading } = useLocationHook()
    const { getCartCount } = useCart()
    const { openLocationSelector } = useLocationSelector()
    const { setSearchValue } = useSearchOverlay()
    const { vegMode, setVegMode } = useProfile()
    const { modules: enabledModules } = useEnabledModules()
    const isFoodModuleEnabled = enabledModules.food !== false
    const isQuickModuleEnabled = enabledModules.quickCommerce !== false
    const [heroSearch, setHeroSearch] = useState("")
    const [logoUrl, setLogoUrl] = useState(() => getAppLogo('user'))
    const [companyName, setCompanyName] = useState(() => getCompanyName())
    const [hasScrolledPastBanner, setHasScrolledPastBanner] = useState(false)
    const navRef = useRef(null)
    const cartCount = getCartCount()


    // Show area if available, otherwise show city
    // Priority: area > city > "Select"
    const areaName = userLocation?.area && userLocation?.area.trim() ? userLocation.area.trim() : null
    const cityName = userLocation?.city || null
    const stateName = userLocation?.state || null
    // Main location name: Show area if available, otherwise show city, otherwise "Select"
    const mainLocationName = areaName || cityName || "Select"
    // Secondary location: Show only city when area is available (as per design image)
    const secondaryLocation = areaName
        ? (cityName || "")  // Show only city when area is available
        : (cityName && stateName ? `${cityName}, ${stateName}` : cityName || stateName || "")

    const handleLocationClick = () => {
        // Open location selector overlay
        openLocationSelector()
    }

    // Check active routes - support both /user/* and /* paths
    const normalizedPath =
        location.pathname.length > 1
            ? location.pathname.replace(/\/+$/, "")
            : location.pathname
    const profileSource = new URLSearchParams(location.search).get("from")
    const isQuick = normalizedPath === "/quick" || normalizedPath.startsWith("/quick/")
    const isOrders = location.pathname.startsWith("/food/user/orders") || location.pathname.startsWith("/food/orders")
    const isUnder250 = location.pathname === "/food/user/under-250" || location.pathname === "/food/under-250"
    const isSharedFoodProfile =
        (normalizedPath === "/profile" || normalizedPath.startsWith("/profile/")) &&
        profileSource !== "quick"
    const isProfile =
        location.pathname.startsWith("/food/user/profile") ||
        location.pathname.startsWith("/food/profile") ||
        isSharedFoodProfile
    const isDelivery = !isOrders && !isUnder250 && !isProfile && !isQuick && (location.pathname === "/food/user" || location.pathname === "/food" || (location.pathname.startsWith("/food/user") && !location.pathname.includes("/orders") && !location.pathname.includes("/under-250") && !location.pathname.includes("/profile")))
    const isBannerRoute =
        location.pathname === "/food/user/under-250" ||
        location.pathname === "/food/under-250"
    const searchPlaceholder = isQuick
        ? 'Search for milk, bread, eggs...'
        : "Search for restaurants, food..."

    // Load business settings logo
    useEffect(() => {
        const loadLogo = async () => {
            try {
                const cached = getCachedSettings()
                if (cached) {
                    const userLogo = getAppLogo('user')
                    if (userLogo) {
                        setLogoUrl(userLogo)
                    }
                    const userFav = getAppFavicon('user')
                    if (userFav) updateBrowserFavicon(userFav)
                    if (cached.companyName) {
                        setCompanyName(cached.companyName)
                    }
                } else {
                    const settings = await loadBusinessSettings()
                    if (settings) {
                        const userLogo = getAppLogo('user')
                        if (userLogo) {
                            setLogoUrl(userLogo)
                        }
                        const userFav = getAppFavicon('user')
                        if (userFav) updateBrowserFavicon(userFav)
                        if (settings.companyName) {
                            setCompanyName(settings.companyName)
                        }
                    }
                }
            } catch (error) {
                debugError('Error loading logo:', error)
            }
        }
        loadLogo()

        // Listen for business settings updates
        const handleSettingsUpdate = (e) => {
            const settings = e.detail || getCachedSettings()
            const userLogo = settings?.userLogo?.url || settings?.logo?.url
            const userFav = settings?.userFavicon?.url || settings?.favicon?.url
            if (userLogo) setLogoUrl(userLogo)
            if (userFav) updateBrowserFavicon(userFav)
            if (settings?.companyName) setCompanyName(settings.companyName)
        }
        window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)

        return () => {
            window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
        }
    }, [])

    useEffect(() => {
        if (!isBannerRoute) {
            setHasScrolledPastBanner(true)
            return
        }

        const handleScroll = () => {
            const heroShell =
                document.querySelector('[data-home-hero-shell="true"]') ||
                document.querySelector('[data-banner-shell="true"]')
            const navElement = navRef.current

            if (!heroShell || !navElement) {
                setHasScrolledPastBanner(false)
                return
            }

            const heroRect = heroShell.getBoundingClientRect()
            const navHeight = navElement.getBoundingClientRect().height || 0
            setHasScrolledPastBanner(heroRect.bottom <= navHeight)
        }

        handleScroll()
        window.addEventListener("scroll", handleScroll, { passive: true })
        window.addEventListener("resize", handleScroll)

        return () => {
            window.removeEventListener("scroll", handleScroll)
            window.removeEventListener("resize", handleScroll)
        }
    }, [isBannerRoute])

    return (
        <nav
            ref={navRef}
            className={`hidden md:flex flex-col fixed top-0 left-0 right-0 z-50 py-2 transition-all duration-300 ${(isBannerRoute && !hasScrolledPastBanner)
                ? "bg-transparent !bg-transparent border-0 shadow-none"
                : "bg-white/90 dark:bg-[#111111]/90 backdrop-blur-lg border-b border-gray-200/40 dark:border-gray-800/40 shadow-[0_4px_30px_rgba(0,0,0,0.03)]"
                }`}
        >
            {/* Top Row: Location - Search - Icons */}
            <div className={`w-full ${(isBannerRoute && !hasScrolledPastBanner) ? "border-b border-transparent" : "border-b border-gray-100 dark:border-gray-800"}`}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-between h-16 gap-4">
                        {/* Left: Logo & Location */}
                        <div className="flex items-center gap-4 lg:gap-6 flex-shrink-0">
                            {/* Logo */}
                            {showLogo && (
                                <Link to="/food/user" className="flex items-center justify-center flex-shrink-0">
                                    {logoUrl ? (
                                        <img
                                            src={logoUrl}
                                            alt={companyName || getCompanyName()}
                                            className="h-10 w-auto md:h-14 lg:h-16 object-contain"
                                            onError={(e) => {
                                                e.target.style.display = 'none'
                                            }}
                                        />
                                    ) : (
                                        <span className="brand-wordmark text-xl font-bold text-gray-900 dark:text-white">
                                          {companyName || getCompanyName()}
                                        </span>
                                    )}
                                </Link>
                            )}

                            {/* Location Selector */}
                            <Button
                                variant="ghost"
                                onClick={handleLocationClick}
                                disabled={locationLoading}
                                className="h-auto px-0 py-0 hover:bg-transparent transition-colors flex-shrink-0"
                            >
                                {locationLoading ? (
                                    <span className="text-sm font-bold text-black dark:text-white">
                                        Loading...
                                    </span>
                                ) : (
                                    <div className="flex flex-col items-start min-w-0">
                                        <div className="flex items-center gap-1.5 lg:gap-2">
                                            <FaLocationDot
                                                className="h-5 w-5 lg:h-6 lg:w-6 text-black dark:text-white flex-shrink-0"
                                                fill="currentColor"
                                                strokeWidth={2}
                                            />
                                            <span className="text-sm lg:text-base font-bold text-black dark:text-white whitespace-nowrap">
                                                {mainLocationName}
                                            </span>
                                            <ChevronDown className="h-4 w-4 lg:h-5 lg:w-5 text-black dark:text-white flex-shrink-0" strokeWidth={2.5} />
                                        </div>
                                        {secondaryLocation && (
                                            <span className="text-xs lg:text-sm font-bold text-gray-600 dark:text-gray-400 mt-0.5 whitespace-nowrap">
                                                {secondaryLocation}
                                            </span>
                                        )}
                                    </div>
                                )}
                            </Button>
                        </div>

                        {/* Center: Search Bar & Veg Mode */}
                        <div className="flex-1 max-w-3xl mx-4 flex items-center gap-4">
                            {/* Search Bar */}
                            <div className="relative flex-1">
                                <div className="relative bg-gray-100 dark:bg-[#2a2a2a] rounded-lg transition-all duration-300 focus-within:ring-2 focus-within:ring-[#FF6A00] focus-within:bg-white dark:focus-within:bg-[#1a1a1a] border border-transparent focus-within:border-[#FF6A00]/20">
                                    <div className="flex items-center px-3 py-2">
                                        <Search className="h-4 w-4 text-gray-500 flex-shrink-0 mr-3" />
                                        <Input
                                            value={heroSearch}
                                            onChange={(e) => {
                                                const nextValue = e.target.value
                                                setHeroSearch(nextValue)
                                                setSearchValue(nextValue)
                                            }}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" && heroSearch.trim()) {
                                                    navigate(
                                                        isQuick
                                                            ? `/quick/search?q=${encodeURIComponent(heroSearch.trim())}`
                                                            : `/food/user/search?q=${encodeURIComponent(heroSearch.trim())}`
                                                    )
                                                }
                                            }}
                                            className="h-6 p-0 border-0 bg-transparent text-sm font-medium placeholder:text-gray-500 focus-visible:ring-0 focus-visible:ring-offset-0"
                                            placeholder={searchPlaceholder}
                                        />
                                        {heroSearch && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-5 w-5 p-0 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full ml-1"
                                                onClick={() => setHeroSearch("")}
                                            >
                                                <span className="sr-only">Clear</span>
                                                <span aria-hidden="true">�</span>
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* VEG MODE Toggle - Moved here */}
                            <div className="flex items-center gap-2 flex-shrink-0">
                                <div className="flex flex-col items-end">
                                    <span className="text-[10px] font-bold text-gray-700 dark:text-gray-300 leading-none">VEG</span>
                                    <span className="text-[8px] font-bold text-gray-500 dark:text-gray-400 leading-none">MODE</span>
                                </div>
                                <Switch
                                    checked={vegMode}
                                    onCheckedChange={setVegMode}
                                    className="data-[state=checked]:bg-green-600 data-[state=unchecked]:bg-gray-300 dark:data-[state=unchecked]:bg-gray-600 h-5 w-9"
                                />
                            </div>
                        </div>

                        {/* Right: Wallet, Cart, and Switch Module Buttons */}
                        <div className="flex items-center gap-2 lg:gap-3 flex-shrink-0">
                            {/* Switch Service Module Button */}
                            <Link to="/modules">
                                <Button
                                    variant="ghost"
                                    className="h-10 px-3 rounded-full hover:bg-orange-50 dark:hover:bg-orange-950/40 text-[#FF6A00] font-bold text-xs flex items-center gap-1.5 border border-orange-200/60 dark:border-orange-900/40"
                                    title="All Services / Switch Module"
                                >
                                    <LayoutGrid className="!h-4 !w-4 text-[#FF6A00]" strokeWidth={2.5} />
                                    <span>Modules</span>
                                </Button>
                            </Link>

                            {/* Wallet Icon */}
                            <Link to="/food/user/wallet">
                                <Button
                                    variant="ghost"
                                    className="h-12 w-12 lg:h-14 lg:w-14 rounded-full p-0 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                    title="Wallet"
                                >
                                    <Wallet className="!h-5 !w-5 lg:!h-6 lg:!w-6 text-gray-700 dark:text-gray-300" strokeWidth={2} />
                                </Button>
                            </Link>

                            {/* Cart Icon */}
                            <Link to="/food/user/cart">
                                <Button
                                    variant="ghost"
                                    className="relative h-12 w-12 lg:h-14 lg:w-14 rounded-full p-0 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                    title="Cart"
                                >
                                    <ShoppingCart className="!h-5 !w-5 lg:!h-6 lg:!w-6 text-gray-700 dark:text-gray-300" strokeWidth={2} />
                                    {cartCount > 0 && (
                                        <span className="absolute -top-1 -right-1 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                                            <span className="text-xs font-bold text-white">{cartCount > 99 ? "99+" : cartCount}</span>
                                        </span>
                                    )}
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* Bottom Row: Navigation Tabs & Veg Mode */}
            <div className={`w-full pb-3 ${(isBannerRoute && !hasScrolledPastBanner) ? "bg-transparent !bg-transparent" : "bg-white/40 dark:bg-[#111111]/45 backdrop-blur-md"}`}>
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center justify-center h-12">
                        {/* Navigation Tabs - Centered with spacing */}
                        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 lg:space-x-12">
                            {isFoodModuleEnabled && (
                            <Link
                                to="/food/user"
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all duration-300 relative group overflow-hidden ${isDelivery
                                    ? "bg-[#FF6A00]/10 text-[#FF6A00] shadow-[0_4px_12px_rgba(255,106,0,0.08)]"
                                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-[#FF6A00]"
                                    }`}
                            >
                                <Bike className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                                <span className="text-xs font-bold tracking-wider uppercase">Delivery</span>
                            </Link>
                            )}

                            {isQuickModuleEnabled && (
                            <Link
                                to="/quick"
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all duration-300 relative group overflow-hidden ${isQuick
                                    ? "bg-[#FF6A00]/10 text-[#FF6A00] shadow-[0_4px_12px_rgba(255,106,0,0.08)]"
                                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-[#FF6A00]"
                                    }`}
                            >
                                <Zap className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                                <span className="text-xs font-bold tracking-wider uppercase">Quick</span>
                            </Link>
                            )}

                            {isFoodModuleEnabled && (
                            <Link
                                to="/food/user/under-250"
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all duration-300 relative group overflow-hidden ${isUnder250
                                    ? "bg-[#FF6A00]/10 text-[#FF6A00] shadow-[0_4px_12px_rgba(255,106,0,0.08)]"
                                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-[#FF6A00]"
                                    }`}
                            >
                                <Percent className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                                <span className="text-xs font-bold tracking-wider uppercase">Under 250</span>
                            </Link>
                            )}

                            {isFoodModuleEnabled && (
                            <Link
                                to="/food/user/orders"
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all duration-300 relative group overflow-hidden ${isOrders
                                    ? "bg-[#FF6A00]/10 text-[#FF6A00] shadow-[0_4px_12px_rgba(255,106,0,0.08)]"
                                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-[#FF6A00]"
                                    }`}
                            >
                                <ClipboardList className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                                <span className="text-xs font-bold tracking-wider uppercase">Orders</span>
                            </Link>
                            )}

                            {/* Profile Tab */}
                            <Link
                                to={isAuthenticated ? "/food/user/profile" : "/user/auth/login"}
                                state={!isAuthenticated ? { redirectTo: "/food/user/profile" } : undefined}
                                className={`flex items-center gap-2 px-4 py-2.5 rounded-full transition-all duration-300 relative group overflow-hidden ${isProfile
                                    ? "bg-red-500/10 text-red-600 dark:text-red-500 shadow-[0_4px_12px_rgba(239,68,68,0.08)]"
                                    : "text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-red-500"
                                    }`}
                            >
                                <User className="h-4 w-4 shrink-0 transition-transform duration-300 group-hover:scale-110" />
                                <span className="text-xs font-bold tracking-wider uppercase">Profile</span>
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </nav>
    )
}


