import React, { useState, useMemo, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapPin,
  ChevronDown,
  Bell,
  ShoppingCart,
  Search,
  ArrowRight,
  Star,
  Clock,
  Home,
  ClipboardList,
  ShoppingBag,
  TicketPercent,
  User,
  Package,
  HardHat,
} from "lucide-react";
import { useEnabledModules } from "../hooks/useEnabledModules";
import { rememberUserModulePath } from "../utils/enabledModules";
import { useAuth } from "@core/context/AuthContext";
import AppMobileFrame from "../components/AppMobileFrame";
import { restaurantAPI } from "@food/api";
import { customerApi as quickCustomerApi } from "@quickCommerce/user/services/customerApi";
import constructionApi from "@/modules/construction/user/services/api";
import { API_BASE_URL } from "@food/api/config";
import { buildRestaurantImageCandidates, extractImages, extractImageFromValue } from "@food/utils/imageUtils";

/**
 * The service picker / super-app home: warm cream background, dark ink, gold accent,
 * Manrope for headings and Inter for everything else (the app-wide type scale).
 * Photo cards per service, in the order of ALL_MODULE_DEFINITIONS.
 */

const INK = "var(--app-text, #1C1A17)";
const INK_SOFT = "var(--app-muted, #6B635A)";
const PAPER = "var(--app-bg, #FBF8F3)";
const LINE = "#ECE5DA";
const GOLD = "var(--app-primary, #C9A04A)";
const GOLD_DEEP = "var(--app-accent, #A97E2C)";
const FONT = "'Inter', sans-serif";
const SERIF = "'Manrope', 'Inter', sans-serif";

const BACKEND_ORIGIN = (API_BASE_URL || "").replace(/\/api\/v1\/?$/, "");

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

const RESTAURANT_FALLBACK_IMAGE = unsplash("1555396273-367ea4eb4db5", 400);
const STORE_FALLBACK_IMAGE = unsplash("1542838132-92c53300491e", 400);
const CONTRACTOR_FALLBACK_IMAGE = unsplash("1541888946425-d81bb19240f5", 400);

// Order here is the order on screen. `comingSoon` cards are shown but not clickable yet.
const ALL_MODULE_DEFINITIONS = [
  {
    id: "construction",
    moduleKey: "construction",
    title: "Construction",
    tagline: "Materials & Services",
    path: "/construction",
    image: unsplash("1541888946425-d81bb19240f5"),
  },
  {
    id: "security",
    moduleKey: "security",
    title: "Security System",
    tagline: "Guards & cameras",
    path: "/security",
    image: unsplash("1557597774-9d273605dfa9"),
    comingSoon: true,
  },
  {
    id: "serviceProvider",
    moduleKey: "serviceProvider",
    title: "Home Services",
    tagline: "Repairs & Experts",
    path: "/services",
    image: unsplash("1621905251189-08b45d6a269e"),
  },
  {
    id: "amc",
    moduleKey: "amc",
    title: "AMC",
    tagline: "Annual maintenance",
    path: "/amc",
    image: unsplash("1504328345606-18bbc8c9d7d1"),
    comingSoon: true,
  },
  {
    id: "food",
    moduleKey: "food",
    title: "Food Delivery",
    tagline: "Restaurants near you",
    path: "/food/user",
    image: unsplash("1568901346375-23c9450c58cd"),
  },
  {
    id: "quickCommerce",
    moduleKey: "quickCommerce",
    title: "Groceries",
    tagline: "Daily essentials",
    path: "/quick",
    image: unsplash("1542838132-92c53300491e"),
  },
  {
    id: "taxi",
    moduleKey: "taxi",
    title: "Taxi",
    tagline: "Cabs & autos",
    path: "/taxi",
    image: unsplash("1556122071-e404eaedb77f"),
  },
  {
    id: "porter",
    moduleKey: "porter",
    title: "Porter",
    tagline: "Send anything",
    path: "/porter",
    image: unsplash("1601584115197-04ecc0da31d7"),
  },
];

// `moduleKey: null` slides are always shown; the others only when that module is enabled.
const HERO_SLIDES = [
  {
    id: "all",
    moduleKey: null,
    title: ["Everything", "You Need"],
    highlight: "In One App",
    body: "Food, Groceries, Construction, Home Services, Taxi, Porter & More.",
    cta: "Explore Now",
    image: unsplash("1600585154340-be6161a56a0c", 1200),
  },
  {
    id: "construction",
    moduleKey: "construction",
    title: ["Build Your", "Dream Home"],
    highlight: "With Experts",
    body: "Site visits, quotes and quality materials from trusted contractors.",
    cta: "Get Started",
    path: "/construction",
    image: unsplash("1541888946425-d81bb19240f5", 1200),
  },
  {
    id: "quick",
    moduleKey: "quickCommerce",
    title: ["Daily Essentials", "At Your Door"],
    highlight: "In Minutes",
    body: "Fresh fruits, vegetables and groceries delivered fast.",
    cta: "Shop Now",
    path: "/quick",
    image: unsplash("1488459716781-31db52582fe9", 1200),
  },
];

const EXPLORE_CARDS = [
  {
    moduleKey: "food",
    path: "/food/user",
    kicker: "Hungry?",
    title: "Order Food",
    body: "From top restaurants",
    bg: "#FCE9E4",
    accent: "#C4432B",
    image: unsplash("1565299624946-b28f40a0ae38", 300),
  },
  {
    moduleKey: "quickCommerce",
    path: "/quick",
    kicker: "Fresh",
    title: "Groceries",
    body: "Delivered in minutes",
    bg: "#E7F2E6",
    accent: "#2F7D5B",
    image: unsplash("1542838132-92c53300491e", 300),
  },
  {
    moduleKey: "construction",
    path: "/construction",
    kicker: "Build",
    title: "Construction",
    body: "Materials & services",
    bg: "#FBF0DA",
    accent: GOLD_DEEP,
    image: unsplash("1541888946425-d81bb19240f5", 300),
  },
];

const readStoredLocation = () => {
  try {
    const stored = JSON.parse(localStorage.getItem("userLocation") || "null");
    if (!stored) return null;
    const lat = Number(stored.latitude);
    const lng = Number(stored.longitude);
    const label = [stored.city, stored.state].filter(Boolean).join(", ") || stored.area || "";
    return {
      label: label && label !== "Current Location" ? label : "",
      city: stored.city && stored.city !== "Current Location" ? String(stored.city) : "",
      area: stored.area ? String(stored.area) : "",
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
    };
  } catch {
    return null;
  }
};

const restaurantSlugOf = (r) =>
  typeof r?.slug === "string" && r.slug.trim()
    ? r.slug.trim()
    : String(r?.restaurantName || r?.name || r?._id || "").trim().toLowerCase().replace(/\s+/g, "-");

const SectionHeader = ({ title, actionLabel, onAction }) => (
  <div className="mb-3 flex items-end justify-between">
    <h2 className="text-[22px] font-bold leading-none" style={{ fontFamily: SERIF, color: INK }}>
      {title}
    </h2>
    {actionLabel ? (
      <button
        type="button"
        onClick={onAction}
        className="flex items-center gap-1 text-[13px] font-medium"
        style={{ color: GOLD_DEEP }}
      >
        {actionLabel}
        <ArrowRight size={14} />
      </button>
    ) : null}
  </div>
);

/**
 * One horizontal strip of "near you" cards — restaurants, stores and contractors all
 * use it. Each item: { key, title, subtitle, image, fallbackImage, badge, rating,
 * totalRatings, meta: { icon, text }, onClick }.
 */
const NearbyRow = ({ title, actionLabel = "See All", onAction, items }) => (
  <section className="mt-6">
    <SectionHeader title={title} actionLabel={actionLabel} onAction={onAction} />
    <div className="flex snap-x gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((item) => {
        const MetaIcon = item.meta?.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={item.onClick}
            className="w-[150px] shrink-0 snap-start overflow-hidden rounded-2xl bg-white text-left shadow-[0_2px_10px_rgba(0,0,0,0.06)]"
            style={{ border: `1px solid ${LINE}` }}
          >
            <span className="relative block h-[100px] bg-[#EEE7DC]">
              <img
                src={item.image || item.fallbackImage}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
                onError={(e) => {
                  if (e.currentTarget.src !== item.fallbackImage) e.currentTarget.src = item.fallbackImage;
                }}
              />
              {item.badge ? (
                <span
                  className="absolute left-2 top-2 max-w-[80%] truncate rounded-md px-1.5 py-0.5 text-[9.5px] font-semibold"
                  style={{ backgroundColor: item.badgeBg || "#F6E3B4", color: item.badgeColor || INK }}
                >
                  {item.badge}
                </span>
              ) : null}
            </span>
            <span className="block p-2.5">
              <span className="flex min-h-[15px] items-center gap-2 whitespace-nowrap text-[10px]" style={{ color: INK_SOFT }}>
                {item.rating > 0 ? (
                  <span className="flex items-center gap-0.5">
                    <Star size={11} style={{ color: GOLD, fill: GOLD }} />
                    {item.rating.toFixed(1)}
                    {item.totalRatings > 0 ? ` (${item.totalRatings})` : ""}
                  </span>
                ) : null}
                {item.meta?.text ? (
                  <span className="flex items-center gap-0.5 truncate">
                    {MetaIcon ? <MetaIcon size={11} className="shrink-0" /> : null}
                    {item.meta.text}
                  </span>
                ) : null}
              </span>
              <span className="mt-1 block truncate text-[13px] font-semibold">{item.title}</span>
              {item.subtitle ? (
                <span className="block truncate text-[11px]" style={{ color: INK_SOFT }}>
                  {item.subtitle}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  </section>
);

export default function ModuleSelectionScreen() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { modules: enabledModules, loading: modulesLoading } = useEnabledModules();
  const [searchQuery, setSearchQuery] = useState("");
  const [slide, setSlide] = useState(0);
  const [restaurants, setRestaurants] = useState([]);
  const [stores, setStores] = useState([]);
  const [contractors, setContractors] = useState([]);
  const servicesRef = useRef(null);
  const location = useMemo(readStoredLocation, []);

  const isEnabled = (key) => !key || enabledModules[key] !== false;

  // A module switched off in settings simply is not there.
  const activeModules = useMemo(
    () => ALL_MODULE_DEFINITIONS.filter((m) => enabledModules[m.moduleKey] !== false),
    [enabledModules],
  );

  const filteredModules = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeModules;
    return activeModules.filter((m) => [m.title, m.tagline].some((text) => text.toLowerCase().includes(query)));
  }, [activeModules, searchQuery]);

  const heroSlides = useMemo(
    () => HERO_SLIDES.filter((s) => !s.moduleKey || enabledModules[s.moduleKey] !== false),
    [enabledModules],
  );

  const exploreCards = useMemo(
    () => EXPLORE_CARDS.filter((c) => enabledModules[c.moduleKey] !== false),
    [enabledModules],
  );

  useEffect(() => {
    if (heroSlides.length < 2) return undefined;
    const t = setInterval(() => setSlide((s) => (s + 1) % heroSlides.length), 5000);
    return () => clearInterval(t);
  }, [heroSlides.length]);

  const foodEnabled = !modulesLoading && enabledModules.food !== false;

  useEffect(() => {
    if (!foodEnabled) return undefined;
    let cancelled = false;
    const params = {};
    if (location?.lat != null && location?.lng != null) {
      params.lat = location.lat;
      params.lng = location.lng;
    }
    restaurantAPI
      .getRestaurants(params)
      .then((res) => {
        if (cancelled) return;
        const list = res?.data?.data?.restaurants || [];
        const shaped = list
          .filter((r) => r && r.isActive !== false)
          .map((r) => {
            const images = [
              ...buildRestaurantImageCandidates(r.profileImage || r.image, BACKEND_ORIGIN),
              ...extractImages(r.coverImages || r.coverImage, BACKEND_ORIGIN),
            ].filter(Boolean);
            return {
              key: String(r._id || r.restaurantId || restaurantSlugOf(r)),
              slug: restaurantSlugOf(r),
              name: r.restaurantName || r.name || "Restaurant",
              cuisines: (r.cuisines || []).slice(0, 2).join(" • "),
              rating: Number(r.rating) || 0,
              totalRatings: Number(r.totalRatings || r.ratingCount) || 0,
              time: r.estimatedDeliveryTime || "",
              offer: typeof r.offer === "string" ? r.offer : "",
              image: images[0] || "",
            };
          })
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 8);
        setRestaurants(shaped);
      })
      .catch(() => {
        if (!cancelled) setRestaurants([]);
      });
    return () => {
      cancelled = true;
    };
  }, [foodEnabled, location]);

  const quickEnabled = !modulesLoading && enabledModules.quickCommerce !== false;

  // Stores come from the quick-commerce zone that covers the user's saved location.
  useEffect(() => {
    if (!quickEnabled || location?.lat == null || location?.lng == null) return undefined;
    let cancelled = false;
    quickCustomerApi
      .getStores({ lat: location.lat, lng: location.lng, limit: 10 })
      .then((res) => {
        if (cancelled) return;
        const shops = res?.data?.result?.shops || res?.result?.shops || [];
        setStores(
          shops.map((shop) => ({
            id: String(shop.id || shop._id),
            name: shop.shopName || shop.name || "Store",
            image: extractImageFromValue(shop.shopImage || shop.image, BACKEND_ORIGIN),
            rating: Number(shop.rating) || 0,
            totalRatings: Number(shop.totalRatings) || 0,
            isOpen: shop.isOpen !== false,
            productCount: Number(shop.productCount) || 0,
            subtitle: shop.isAdminHub ? shop.zoneName || "" : shop.businessType || shop.zoneName || "",
          })),
        );
      })
      .catch(() => {
        if (!cancelled) setStores([]);
      });
    return () => {
      cancelled = true;
    };
  }, [quickEnabled, location]);

  const constructionEnabled = !modulesLoading && enabledModules.construction !== false;

  // Construction is login-only (BRD Rule 5), and "nearby" means working in the user's city.
  useEffect(() => {
    if (!constructionEnabled || !isAuthenticated || !location?.city) return undefined;
    let cancelled = false;
    constructionApi
      .getNearbyContractors({ city: location.city, area: location.area, limit: 10 })
      .then((list) => {
        if (!cancelled) setContractors(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setContractors([]);
      });
    return () => {
      cancelled = true;
    };
  }, [constructionEnabled, isAuthenticated, location]);

  const handleSelectModule = (moduleItem) => {
    rememberUserModulePath(moduleItem.path);
    try {
      localStorage.setItem("selected_module", moduleItem.moduleKey);
    } catch {
      /* ignore */
    }
    navigate(moduleItem.path);
  };

  // Banners, promos and "near you" cards open a module the same way its service card
  // does (so back/switcher return to that module), then go to the exact page.
  const go = (path, moduleKey) => {
    const def = ALL_MODULE_DEFINITIONS.find((m) => m.moduleKey === moduleKey);
    rememberUserModulePath(def?.path || path);
    try {
      localStorage.setItem("selected_module", moduleKey);
    } catch {
      /* ignore */
    }
    navigate(path);
  };

  const scrollToServices = () => servicesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  const currentSlide = heroSlides[slide % Math.max(heroSlides.length, 1)];
  const searching = searchQuery.trim().length > 0;

  const navItems = [
    { label: "Home", icon: Home, active: true, onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
    { label: "Orders", icon: ClipboardList, onClick: () => navigate("/food/user/orders") },
    { label: "Cart", icon: ShoppingBag, center: true, onClick: () => navigate("/cart") },
    { label: "Offers", icon: TicketPercent, onClick: () => navigate(isAuthenticated ? "/profile/coupons" : "/user/auth/login") },
    { label: "Account", icon: User, onClick: () => navigate(isAuthenticated ? "/profile" : "/user/auth/login") },
  ];

  return (
    <AppMobileFrame bgClassName="bg-[var(--app-bg,#FBF8F3)]">
      <div className="w-full pb-28" style={{ fontFamily: FONT, color: INK }}>
        {/* Header */}
        <header
          className="sticky top-0 z-40 px-4 pb-3 pt-4 backdrop-blur"
          style={{ backgroundColor: `color-mix(in srgb, ${PAPER} 95%, transparent)` }}
        >
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => navigate("/modules")} className="min-w-0 text-left">
              <span className="block text-[26px] font-extrabold leading-none tracking-tight">
                SMS<span style={{ color: GOLD }}>PRO</span>
              </span>
              <span className="mt-1 block whitespace-nowrap text-[7px] font-medium uppercase tracking-[0.22em]" style={{ color: INK_SOFT }}>
                Your needs. Our services.
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 min-[400px]:gap-1.5">
              <button
                type="button"
                onClick={() => navigate("/food/user")}
                className="flex max-w-[110px] items-center gap-1 rounded-full bg-white px-2.5 py-1.5 text-[12px] font-medium shadow-sm min-[400px]:max-w-[150px]"
                style={{ border: `1px solid ${LINE}` }}
              >
                <MapPin size={15} style={{ color: GOLD, fill: GOLD }} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate">{location?.label || "Set location"}</span>
                <ChevronDown size={14} className="shrink-0" />
              </button>
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => navigate(isAuthenticated ? "/food/user/notifications" : "/user/auth/login")}
                className="rounded-full p-2 transition hover:bg-black/5"
              >
                <Bell size={21} />
              </button>
              <button
                type="button"
                aria-label="Cart"
                onClick={() => navigate("/cart")}
                className="rounded-full p-2 transition hover:bg-black/5"
              >
                <ShoppingCart size={21} />
              </button>
            </div>
          </div>

          {activeModules.length > 3 ? (
            <label
              className="mt-3 flex items-center gap-2.5 rounded-2xl bg-white px-4 py-3 shadow-[0_2px_10px_rgba(0,0,0,0.05)]"
              style={{ border: `1px solid ${LINE}` }}
            >
              <Search size={18} className="shrink-0" />
              <span className="sr-only">Search services</span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for food, groceries, construction…"
                className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-[#9A9088]"
              />
            </label>
          ) : null}
        </header>

        <main className="px-4">
          {/* Hero carousel */}
          {!searching && currentSlide ? (
            <section className="relative mt-2 h-[190px] overflow-hidden rounded-[22px] bg-[#2a2420] shadow-md min-[420px]:h-[220px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0"
                >
                  <img src={currentSlide.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-transparent" />
                  <div className="relative flex h-full max-w-[72%] flex-col justify-center px-5 text-white">
                    <h1 className="text-[24px] font-bold leading-[1.1] min-[420px]:text-[28px]" style={{ fontFamily: SERIF }}>
                      {currentSlide.title.map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))}
                      <span className="block" style={{ color: "#E8C27A" }}>
                        {currentSlide.highlight}
                      </span>
                    </h1>
                    <p className="mt-1.5 text-[11px] leading-snug text-white/85 min-[420px]:text-[12px]">{currentSlide.body}</p>
                    <button
                      type="button"
                      onClick={() => (currentSlide.path ? go(currentSlide.path, currentSlide.moduleKey) : scrollToServices())}
                      className="mt-3 flex w-fit items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                      style={{ backgroundColor: "#E8C27A", color: INK }}
                    >
                      {currentSlide.cta}
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>
              {heroSlides.length > 1 ? (
                <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1.5">
                  {heroSlides.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Slide ${i + 1}`}
                      onClick={() => setSlide(i)}
                      className="h-1.5 rounded-full transition-all"
                      style={{
                        width: i === slide % heroSlides.length ? 18 : 6,
                        backgroundColor: i === slide % heroSlides.length ? "#E8C27A" : "rgba(255,255,255,0.6)",
                      }}
                    />
                  ))}
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Our Services */}
          <section ref={servicesRef} className="mt-6 scroll-mt-32">
            <SectionHeader title={searching ? "Results" : "Our Services"} />

            {modulesLoading ? (
              <div className="grid grid-cols-4 gap-2">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className="aspect-square animate-pulse rounded-[14px]" style={{ backgroundColor: "#EEE7DC" }} />
                ))}
              </div>
            ) : filteredModules.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center" style={{ border: `1px solid ${LINE}` }}>
                <p className="text-[15px] font-semibold">No service matches “{searchQuery}”</p>
                <p className="mt-1 text-[13px]" style={{ color: INK_SOFT }}>
                  Try another word, or clear the search to see everything.
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="mt-4 rounded-full px-4 py-2 text-[13px] font-medium text-white"
                  style={{ backgroundColor: INK }}
                >
                  Show all services
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {filteredModules.map((item, idx) => (
                  <motion.button
                    key={item.id}
                    type="button"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.03 * idx, duration: 0.3 }}
                    onClick={() => handleSelectModule(item)}
                    disabled={item.comingSoon}
                    className={`group relative aspect-square overflow-hidden rounded-[14px] bg-[#3a332c] text-left shadow-[0_3px_10px_rgba(0,0,0,0.12)] transition duration-200 ${
                      item.comingSoon ? "cursor-not-allowed" : "hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                    }`}
                    // Text and arrow are sized in container units so they fit any card width.
                    style={{ containerType: "inline-size" }}
                  >
                    <img
                      src={item.image}
                      alt=""
                      loading="lazy"
                      className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                        item.comingSoon ? "grayscale-[60%]" : ""
                      }`}
                    />
                    <span className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.6)_35%,rgba(0,0,0,0)_68%)]" />
                    {item.comingSoon ? (
                      <span
                        className="absolute rounded-full font-semibold uppercase tracking-wide"
                        style={{
                          left: "7cqw",
                          top: "7cqw",
                          padding: "1.5cqw 5cqw",
                          fontSize: "clamp(7px, 8cqw, 10px)",
                          backgroundColor: "#E8C27A",
                          color: INK,
                        }}
                      >
                        Soon
                      </span>
                    ) : null}
                    <span
                      className="absolute inset-x-0 bottom-0 block text-white"
                      style={{ padding: "0 7cqw 8cqw" }}
                    >
                      <span
                        className="block font-semibold leading-[1.15] tracking-[-0.01em]"
                        style={{ fontSize: "clamp(8.5px, 11.5cqw, 15px)" }}
                      >
                        {item.title}
                      </span>
                      <span className="mt-[2cqw] flex items-end justify-between" style={{ gap: "3cqw" }}>
                        <span
                          className="line-clamp-2 min-w-0 leading-[1.2] text-white/80"
                          style={{ fontSize: "clamp(7px, 8.8cqw, 11.5px)" }}
                        >
                          {item.tagline}
                        </span>
                        <span
                          className="flex shrink-0 items-center justify-center rounded-full border border-white/90 transition-colors group-hover:bg-white/15"
                          style={{ width: "19cqw", height: "19cqw", minWidth: 15, minHeight: 15 }}
                        >
                          <ArrowRight className="h-[60%] w-[60%]" strokeWidth={2.2} />
                        </span>
                      </span>
                    </span>
                  </motion.button>
                ))}
              </div>
            )}
          </section>

          {/* Groceries promo */}
          {!searching && !modulesLoading && isEnabled("quickCommerce") ? (
            <section className="mt-6">
              <button
                type="button"
                onClick={() => go("/quick", "quickCommerce")}
                className="relative flex h-[132px] w-full overflow-hidden rounded-[22px] text-left shadow-sm"
                style={{ background: "linear-gradient(100deg, #F6E7C8 0%, #EBD3A3 48%, #1F1B17 48.2%)" }}
              >
                <div className="relative z-10 flex w-[44%] flex-col justify-center pl-4">
                  <h3 className="text-[17px] font-bold leading-[1.1] min-[420px]:text-[19px]" style={{ fontFamily: SERIF }}>
                    Fresh Essentials Delivered Fast
                  </h3>
                  <p className="mt-1 text-[11px] leading-snug" style={{ color: INK_SOFT }}>
                    Groceries at your doorstep.
                  </p>
                  <span
                    className="mt-2 flex w-fit items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-semibold"
                    style={{ backgroundColor: "#E8C27A" }}
                  >
                    Shop Now <ArrowRight size={13} />
                  </span>
                </div>
                <img
                  src={unsplash("1488459716781-31db52582fe9", 500)}
                  alt=""
                  loading="lazy"
                  className="absolute inset-y-0 right-0 h-full w-[46%] object-cover"
                />
                <span
                  className="absolute left-[48%] top-1/2 z-10 flex h-[62px] w-[62px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full text-center leading-none shadow-md"
                  style={{ backgroundColor: "#E8C27A", border: "3px solid #FBF8F3" }}
                >
                  <span className="text-[8px] font-semibold uppercase">Daily</span>
                  <span className="text-[13px] font-bold">Fresh</span>
                </span>
              </button>
            </section>
          ) : null}

          {/* "Near you" strips — all real data from each module's backend */}
          {!searching && restaurants.length > 0 ? (
            <NearbyRow
              title="Popular Near You"
              onAction={() => go("/food/user", "food")}
              items={restaurants.map((r) => ({
                key: r.key,
                title: r.name,
                subtitle: r.cuisines,
                image: r.image,
                fallbackImage: RESTAURANT_FALLBACK_IMAGE,
                badge: r.offer,
                rating: r.rating,
                totalRatings: r.totalRatings,
                meta: r.time ? { icon: Clock, text: r.time } : null,
                onClick: () => go(`/food/user/restaurants/${r.slug}`, "food"),
              }))}
            />
          ) : null}

          {!searching && stores.length > 0 ? (
            <NearbyRow
              title="Stores Near You"
              onAction={() => go("/quick", "quickCommerce")}
              items={stores.map((st) => ({
                key: st.id,
                title: st.name,
                subtitle: st.subtitle,
                image: st.image,
                fallbackImage: STORE_FALLBACK_IMAGE,
                badge: st.isOpen ? "Open now" : "Closed",
                badgeBg: st.isOpen ? "#DDF0E3" : "#F3DEDA",
                badgeColor: st.isOpen ? "#1F6B45" : "#A5331F",
                rating: st.rating,
                totalRatings: st.totalRatings,
                meta: st.productCount > 0 ? { icon: Package, text: `${st.productCount} items` } : null,
                onClick: () => go(`/quick/store/${st.id}`, "quickCommerce"),
              }))}
            />
          ) : null}

          {!searching && contractors.length > 0 ? (
            <NearbyRow
              title="Contractors Near You"
              onAction={() => go("/construction", "construction")}
              items={contractors.map((c) => ({
                key: c.id,
                title: c.businessName,
                subtitle: (c.trades || []).join(" • "),
                image: extractImageFromValue(c.profileImage, BACKEND_ORIGIN),
                fallbackImage: CONTRACTOR_FALLBACK_IMAGE,
                badge: c.yearsExperience > 0 ? `${c.yearsExperience} yrs experience` : "Verified",
                rating: c.rating,
                totalRatings: c.totalRatings,
                meta: c.completedProjects > 0 ? { icon: HardHat, text: `${c.completedProjects} ${c.completedProjects === 1 ? "project" : "projects"}` } : null,
                onClick: () => go("/construction", "construction"),
              }))}
            />
          ) : null}

          {/* Explore more */}
          {!searching && !modulesLoading && exploreCards.length > 0 ? (
            <section className="mt-6">
              <SectionHeader title="Explore More" />
              <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {exploreCards.map((c) => (
                  <button
                    key={c.moduleKey}
                    type="button"
                    onClick={() => go(c.path, c.moduleKey)}
                    className="relative flex h-[96px] w-[200px] shrink-0 snap-start overflow-hidden rounded-2xl text-left shadow-sm"
                    style={{ backgroundColor: c.bg }}
                  >
                    <span className="relative z-10 flex w-[58%] flex-col justify-center pl-3.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: INK_SOFT }}>
                        {c.kicker}
                      </span>
                      <span className="text-[17px] font-bold leading-tight" style={{ color: c.accent, fontFamily: SERIF }}>
                        {c.title}
                      </span>
                      <span className="text-[11px]" style={{ color: INK_SOFT }}>
                        {c.body}
                      </span>
                    </span>
                    <img
                      src={c.image}
                      alt=""
                      loading="lazy"
                      className="absolute inset-y-0 right-0 h-full w-[45%] object-cover [mask-image:linear-gradient(to_right,transparent,black_35%)]"
                    />
                  </button>
                ))}
              </div>
            </section>
          ) : null}

          <p className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; 2026 SMSPRO. All rights reserved.
          </p>
        </main>
      </div>

      {/* Bottom navigation */}
      <nav className="fixed bottom-0 left-1/2 z-50 w-full max-w-[650px] -translate-x-1/2 px-3 pb-3" style={{ fontFamily: FONT }}>
        <div
          className="flex items-end justify-around rounded-[22px] bg-white px-2 pb-2 pt-2 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]"
          style={{ border: `1px solid ${LINE}` }}
        >
          {navItems.map(({ label, icon: Icon, active, center, onClick }) =>
            center ? (
              <button key={label} type="button" onClick={onClick} className="-mt-7 flex flex-col items-center gap-1">
                <span
                  className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg"
                  style={{ backgroundColor: GOLD, border: "4px solid #FBF8F3" }}
                >
                  <Icon size={24} />
                </span>
                <span className="text-[11px]" style={{ color: INK_SOFT }}>
                  {label}
                </span>
              </button>
            ) : (
              <button key={label} type="button" onClick={onClick} className="flex w-14 flex-col items-center gap-1 pt-1">
                <Icon size={22} style={{ color: active ? GOLD_DEEP : INK, fill: active ? GOLD : "none" }} strokeWidth={active ? 1.8 : 1.6} />
                <span className="text-[11px]" style={{ color: active ? GOLD_DEEP : INK_SOFT, fontWeight: active ? 600 : 400 }}>
                  {label}
                </span>
                <span className="h-[3px] w-8 rounded-full" style={{ backgroundColor: active ? GOLD : "transparent" }} />
              </button>
            ),
          )}
        </div>
      </nav>
    </AppMobileFrame>
  );
}
