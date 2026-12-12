import useBrand from "@/modules/common/hooks/useBrand";
import { getCompanyName } from "@/modules/common/utils/businessSettings";
import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import AppMobileFrame from "../components/AppMobileFrame";

/**
 * The business-side app picker at /all/vendorapps: same look as the customer service
 * picker (ModuleSelectionScreen), but each card opens a partner app's login. Every
 * partner app's logout comes back here (VENDOR_APPS_PATH).
 */

export const VENDOR_APPS_PATH = "/all/vendorapps";

const INK = "var(--app-text, #1C1A17)";
const INK_SOFT = "var(--app-muted, #6B635A)";
const PAPER = "var(--app-bg, #FBF8F3)";
const LINE = "#ECE5DA";
const GOLD = "var(--app-primary, #C9A04A)";
const GOLD_DEEP = "var(--app-accent, #A97E2C)";
const FONT = "'Inter', sans-serif";
const SERIF = "'Manrope', 'Inter', sans-serif";

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Order here is the order on screen.
const VENDOR_APPS = [
  {
    id: "restaurant",
    title: "Login to Restaurant",
    tagline: "Manage menu & orders",
    path: "/food/restaurant/login",
    image: unsplash("1577219491135-ce391730fb2c"), // chef plating in a kitchen
  },
  {
    id: "seller",
    title: "Login to Seller App",
    tagline: "Sell your products",
    path: "/seller/auth",
    image: unsplash("1556740758-90de374c12ad"), // shopkeeper at the counter
  },
  {
    id: "vendor",
    title: "Login to Vendor App",
    tagline: "Home service provider",
    path: "/service-provider/login",
    image: unsplash("1621905251189-08b45d6a269e"), // electrician at work
  },
  {
    id: "contractor",
    title: "Login to Contractor",
    tagline: "Construction projects",
    path: "/contractor/login",
    image: unsplash("1504307651254-35680f356dfd"), // workers on a construction site
  },
  {
    id: "hotel",
    title: "Login to Hotel Partner",
    tagline: "List your hotel or villa",
    path: "/hotel-partner/login",
    image: unsplash("1566073771259-6a8506099945"), // hotel exterior with pool
  },
];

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

export default function VendorAppsScreen() {
  const brand = useBrand();
  const navigate = useNavigate();

  return (
    <AppMobileFrame bgClassName="bg-[var(--app-bg,#FBF8F3)]">
      <div className="w-full pb-10" style={{ fontFamily: FONT, color: INK }}>
        <header
          className="sticky top-0 z-40 px-4 pb-3 pt-4 backdrop-blur"
          style={{ backgroundColor: `color-mix(in srgb, ${PAPER} 95%, transparent)` }}
        >
          <BrandWordmark name={brand.name} gold={GOLD} />
          <span className="mt-1 block whitespace-nowrap text-[7px] font-medium uppercase tracking-[0.22em]" style={{ color: INK_SOFT }}>
            Partner apps
          </span>
        </header>

        <main className="px-4">
          <section className="mt-6">
            <h2 className="mb-3 text-[22px] font-bold leading-none" style={{ fontFamily: SERIF, color: INK }}>
              Choose your app
            </h2>

            <div className="flex flex-col gap-3">
              {VENDOR_APPS.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * idx, duration: 0.3 }}
                  onClick={() => navigate(item.path)}
                  className="group flex w-full items-center gap-3.5 rounded-2xl bg-white p-2.5 pr-4 text-left shadow-[0_2px_10px_rgba(0,0,0,0.05)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98]"
                  style={{ border: `1px solid ${LINE}` }}
                >
                  <span className="relative h-[84px] w-[84px] shrink-0 overflow-hidden rounded-xl bg-[#3a332c]">
                    <img
                      src={item.image}
                      alt=""
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-bold leading-tight" style={{ fontFamily: SERIF, color: INK }}>
                      {item.title}
                    </span>
                    <span className="mt-1 block text-[13px] leading-snug" style={{ color: INK_SOFT }}>
                      {item.tagline}
                    </span>
                  </span>
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                    style={{ border: `1px solid ${LINE}`, color: GOLD_DEEP }}
                  >
                    <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.2} />
                  </span>
                </motion.button>
              ))}
            </div>
          </section>

          <section className="mt-6 rounded-2xl bg-white p-4" style={{ border: `1px solid ${LINE}` }}>
            <h3 className="text-[15px] font-bold" style={{ fontFamily: SERIF, color: INK }}>
              About partner apps
            </h3>
            <p className="mt-1.5 text-[13px] leading-relaxed" style={{ color: INK_SOFT }}>
              {getCompanyName()} partner apps help you run and grow your business. Restaurants manage their menu and
              orders, sellers list products and track sales, vendors take home-service bookings, and
              contractors quote and deliver construction projects. Pick your app above and sign in with
              your registered mobile number.
            </p>
          </section>

          <p className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; {new Date().getFullYear()} {getCompanyName()}. All rights reserved.
          </p>
        </main>
      </div>
    </AppMobileFrame>
  );
}
