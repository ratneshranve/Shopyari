import useBrand from "@/modules/common/hooks/useBrand";
import { getCompanyName } from "@/modules/common/utils/businessSettings";
import React, { useState, useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  MapPin,
  ChevronDown,
  Bell,
  ShoppingCart,
  Search,
  ArrowRight,
  Home,
  User,
} from "lucide-react";
import { useEnabledModules } from "../hooks/useEnabledModules";
import { rememberUserModulePath } from "../utils/enabledModules";
import { useAuth } from "@core/context/AuthContext";
import { loadStoredLocation, onLocationChange } from "@core/location/locationService";
import { buildAddressSelectorNavigation } from "@food/utils/addressSelectorNavigation";
import AppMobileFrame from "../components/AppMobileFrame";
import constructionCardImage from "../../../assets/cardimage/Contractors.png";
import securityCardImage from "../../../assets/cardimage/qrsecurity.svg";
import foodCardImage from "../../../assets/cardimage/food.png";
import groceriesCardImage from "../../../assets/cardimage/groceries.png";
import taxiCardImage from "../../../assets/cardimage/Taxi.png";
import porterCardImage from "../../../assets/cardimage/transport.png";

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

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Order here is the order on screen. `comingSoon` cards are shown but not clickable yet.
const ALL_MODULE_DEFINITIONS = [
  {
    id: "security",
    moduleKey: "security",
    title: "QR Security",
    path: "/security",
    image: securityCardImage,
  },
  {
    id: "construction",
    moduleKey: "construction",
    title: "Construction",
    tagline: "Materials & Services",
    path: "/construction",
    image: constructionCardImage,
  },
  {
    id: "serviceProvider",
    moduleKey: "serviceProvider",
    title: "Zomzo Home Services",
    tagline: "Repairs & Experts",
    path: "/services",
    image: unsplash("1621905251189-08b45d6a269e"),
  },
  {
    id: "food",
    moduleKey: "food",
    title: "Zomzo Food",
    tagline: "Restaurants near you",
    path: "/food/user",
    image: foodCardImage,
  },
  {
    id: "quickCommerce",
    moduleKey: "quickCommerce",
    title: "Zomzo Grocery",
    tagline: "Daily essentials",
    path: "/quick",
    image: groceriesCardImage,
  },
  {
    id: "taxi",
    moduleKey: "taxi",
    title: "Zomzo Rides",
    tagline: "Cabs & autos",
    path: "/taxi",
    image: taxiCardImage,
  },
  {
    id: "hotel",
    moduleKey: "hotel",
    title: "Zomzo Hotel",
    tagline: "Hotels & villas",
    path: "/hotel",
    image: unsplash("1566073771259-6a8506099945"),
  },
  {
    id: "porter",
    moduleKey: "porter",
    title: "Porter",
    tagline: "Send anything",
    path: "/porter",
    image: porterCardImage,
  },
];

// The app-wide address (shared by every module), shown as a short label.
const toLocationLabel = (stored) => {
  if (!stored) return "";
  const label =
    [stored.city, stored.state].filter(Boolean).join(", ") ||
    stored.area ||
    stored.formattedAddress ||
    "";
  return label !== "Current Location" ? label : "";
};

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

/** The app name from App Settings as the header logo: the last word of a multi-word name in gold. */
function BrandWordmark({ name, gold }) {
  const words = String(name || "").trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : "";
  return (
    <span className="brand-wordmark block text-[26px] font-extrabold leading-none tracking-tight">
      {words.join(" ")}
      {last && <> <span style={{ color: gold }}>{last}</span></>}
    </span>
  );
}

export default function ModuleSelectionScreen() {
  const brand = useBrand();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { modules: enabledModules, loading: modulesLoading } = useEnabledModules();
  const [searchQuery, setSearchQuery] = useState("");
  const [locationLabel, setLocationLabel] = useState(() => toLocationLabel(loadStoredLocation()));

  useEffect(() => onLocationChange((loc) => setLocationLabel(toLocationLabel(loc))), []);

  // Opens the shared address picker; whatever is chosen there becomes every module's address.
  const openAddressPicker = () => {
    const { pathname, search, state } = buildAddressSelectorNavigation({ from: "/modules", module: "hub" });
    navigate(`${pathname}${search}`, { state });
  };

  // A module switched off in settings simply is not there.
  const activeModules = useMemo(
    () => ALL_MODULE_DEFINITIONS.filter((m) => enabledModules[m.moduleKey] !== false),
    [enabledModules],
  );

  const filteredModules = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return activeModules;
    return activeModules.filter((m) => [m.title, m.tagline].some((text) => (text || "").toLowerCase().includes(query)));
  }, [activeModules, searchQuery]);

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

  const searching = searchQuery.trim().length > 0;

  const navItems = [
    { label: "Home", icon: Home, active: true, onClick: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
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
              <BrandWordmark name={brand.name} gold={GOLD} />
              <span className="mt-1 block whitespace-nowrap text-[7px] font-medium uppercase tracking-[0.22em]" style={{ color: INK_SOFT }}>
                Your needs. Our services.
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-0.5 min-[400px]:gap-1.5">
              <button
                type="button"
                onClick={openAddressPicker}
                className="flex max-w-[110px] items-center gap-1 rounded-full bg-white px-2.5 py-1.5 text-[12px] font-medium shadow-sm min-[400px]:max-w-[150px]"
                style={{ border: `1px solid ${LINE}` }}
              >
                <MapPin size={15} style={{ color: GOLD, fill: GOLD }} strokeWidth={1.5} className="shrink-0" />
                <span className="truncate">{locationLabel || "Set location"}</span>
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
          {/* Our Services */}
          <section className="mt-6">
            <SectionHeader title={searching ? "Results" : "Our Services"} />

            {modulesLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {[0, 1, 2, 3].map((i) => (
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
              <div className="grid grid-cols-2 gap-3">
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
                          {item.tagline || ""}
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

          <p className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; {new Date().getFullYear()} {getCompanyName()}. All rights reserved.
          </p>
        </main>
      </div>

      {/* Bottom navigation */}
      <nav className="fixed bottom-0 left-1/2 z-50 w-full max-w-[650px] -translate-x-1/2 px-3 pb-3" style={{ fontFamily: FONT }}>
        <div
          className="flex items-end justify-around rounded-[22px] bg-white px-2 pb-2 pt-2 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]"
          style={{ border: `1px solid ${LINE}` }}
        >
          {navItems.map(({ label, icon: Icon, active, onClick }) => (
            <button key={label} type="button" onClick={onClick} className="flex w-14 flex-col items-center gap-1 pt-1">
              <Icon size={22} style={{ color: active ? GOLD_DEEP : INK, fill: active ? GOLD : "none" }} strokeWidth={active ? 1.8 : 1.6} />
              <span className="text-[11px]" style={{ color: active ? GOLD_DEEP : INK_SOFT, fontWeight: active ? 600 : 400 }}>
                {label}
              </span>
              <span className="h-[3px] w-8 rounded-full" style={{ backgroundColor: active ? GOLD : "transparent" }} />
            </button>
          ))}
        </div>
      </nav>
    </AppMobileFrame>
  );
}
