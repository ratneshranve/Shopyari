import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import AppMobileFrame from "../components/AppMobileFrame";
import constructionCardImage from "../../../assets/cardimage/Contractors.png";
import foodCardImage from "../../../assets/cardimage/food.png";
import groceriesCardImage from "../../../assets/cardimage/groceries.png";

/**
 * The business-side app picker at /all/vendorapps: same look as the customer service
 * picker (ModuleSelectionScreen), but each card opens a partner app's login. Every
 * partner app's logout comes back here (VENDOR_APPS_PATH).
 */

export const VENDOR_APPS_PATH = "/all/vendorapps";

const INK = "var(--app-text, #1C1A17)";
const INK_SOFT = "var(--app-muted, #6B635A)";
const PAPER = "var(--app-bg, #FBF8F3)";
const GOLD = "var(--app-primary, #C9A04A)";
const FONT = "'Inter', sans-serif";
const SERIF = "'Manrope', 'Inter', sans-serif";

const unsplash = (id, w = 600) => `https://images.unsplash.com/photo-${id}?w=${w}&q=70&auto=format&fit=crop`;

// Order here is the order on screen.
const VENDOR_APPS = [
  {
    id: "restaurant",
    title: "Restaurant",
    tagline: "Manage menu & orders",
    path: "/food/restaurant/login",
    image: foodCardImage,
  },
  {
    id: "seller",
    title: "Seller",
    tagline: "Sell your products",
    path: "/seller/auth",
    image: groceriesCardImage,
  },
  {
    id: "vendor",
    title: "Vendor",
    tagline: "Home service provider",
    path: "/service-provider/login",
    image: unsplash("1621905251189-08b45d6a269e"),
  },
  {
    id: "contractor",
    title: "Contractor",
    tagline: "Construction projects",
    path: "/contractor/login",
    image: constructionCardImage,
  },
];

export default function VendorAppsScreen() {
  const navigate = useNavigate();

  return (
    <AppMobileFrame bgClassName="bg-[var(--app-bg,#FBF8F3)]">
      <div className="w-full pb-10" style={{ fontFamily: FONT, color: INK }}>
        <header
          className="sticky top-0 z-40 px-4 pb-3 pt-4 backdrop-blur"
          style={{ backgroundColor: `color-mix(in srgb, ${PAPER} 95%, transparent)` }}
        >
          <span className="block text-[26px] font-extrabold leading-none tracking-tight">
            SMS<span style={{ color: GOLD }}>PRO</span>
          </span>
          <span className="mt-1 block whitespace-nowrap text-[7px] font-medium uppercase tracking-[0.22em]" style={{ color: INK_SOFT }}>
            Partner apps
          </span>
        </header>

        <main className="px-4">
          <section className="mt-6">
            <h2 className="mb-3 text-[22px] font-bold leading-none" style={{ fontFamily: SERIF, color: INK }}>
              Choose your app
            </h2>

            <div className="grid grid-cols-2 gap-3">
              {VENDOR_APPS.map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.03 * idx, duration: 0.3 }}
                  onClick={() => navigate(item.path)}
                  className="group relative aspect-square overflow-hidden rounded-[14px] bg-[#3a332c] text-left shadow-[0_3px_10px_rgba(0,0,0,0.12)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.97]"
                  // Text and arrow are sized in container units so they fit any card width.
                  style={{ containerType: "inline-size" }}
                >
                  <img
                    src={item.image}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.92)_0%,rgba(0,0,0,0.6)_35%,rgba(0,0,0,0)_68%)]" />
                  <span className="absolute inset-x-0 bottom-0 block text-white" style={{ padding: "0 7cqw 8cqw" }}>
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
          </section>

          <p className="mt-8 text-center text-[11px]" style={{ color: INK_SOFT }}>
            &copy; 2026 SMSPRO. All rights reserved.
          </p>
        </main>
      </div>
    </AppMobileFrame>
  );
}
