import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, Bell, ChevronRight, Headphones, MapPin } from "lucide-react";
import useModuleBackHandler from "@/modules/common/hooks/useModuleBackHandler";
import { useAuth } from "@core/context/AuthContext";
import PorterBottomNav from "../components/layout/BottomNav";
import { useBooking } from "../context/BookingContext";
import { getPorterPickupPath, getPorterBookPath, getPorterNotificationsPath } from "../utils/routes";

/** Illustrations live in /public/porter/home (cut from the approved design). */
const ART = (name) => `/porter/home/${name}.webp`;

const NAVY = "var(--app-text, #0B1736)";
const MUTED = "var(--app-muted, #5F6B85)";
const BLUE = "var(--app-primary, #1257F5)";

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Set pickup",
    text: "Choose where we collect your parcel",
    art: "step-pickup",
    badgeBg: "#E9F2FE",
    badgeText: "#1257F5",
  },
  {
    step: "02",
    title: "Add drop & load",
    text: "Share destination, weight and size",
    art: "step-parcel",
    badgeBg: "#EEE8FD",
    badgeText: "#7C3AED",
  },
  {
    step: "03",
    title: "Track live",
    text: "Partner assigned with OTP handover",
    art: "step-track",
    badgeBg: "#DDF4E3",
    badgeText: "#15803D",
  },
];

const WHY_PORTER = [
  { title: "Same-zone delivery", text: "Reliable ETAs", art: "why-eta" },
  { title: "Secure handover", text: "OTP-verified pickup/delivery", art: "why-secure" },
  { title: "On-time focus", text: "Live tracking & clear fare", art: "why-ontime" },
];

const cardShadow = "shadow-[0_6px_24px_rgba(20,45,100,0.07)]";

const fadeUp = (delay = 0) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] },
});

function SectionTitle({ title, subtitle }) {
  return (
    <div className="mb-3">
      <h2 className="text-[19px] font-bold tracking-tight" style={{ color: NAVY }}>
        {title}
      </h2>
      {subtitle ? (
        <p className="text-[13px]" style={{ color: MUTED }}>
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

export default function Home({ embedded = false }) {
  useModuleBackHandler(true);
  const navigate = useNavigate();
  const { pickup } = useBooking();
  const { user, isAuthenticated } = useAuth();

  const goPickup = () => navigate(getPorterPickupPath());
  const goBook = () => navigate(getPorterBookPath());

  const firstName = String(user?.name || "").trim().split(/\s+/)[0];
  const avatar = user?.profileImage || user?.avatar || user?.photo || "";
  const pickupText = pickup?.address || pickup?.title || "";

  return (
    <div className={`relative min-h-screen bg-[var(--app-bg,#F5F9FD)] ${embedded ? "pb-24" : "pb-28"}`}>
      {/* Solid brand band behind the greeting; the pickup card overlaps its bottom edge. */}
      <div className="absolute inset-x-0 top-0 h-[124px] rounded-b-[28px]" style={{ backgroundColor: BLUE }} aria-hidden />
      <main className="relative mx-auto max-w-lg px-4 pb-8 pt-4">
        {/* Greeting */}
        <motion.header {...fadeUp(0)} className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Account"
            onClick={() => navigate(isAuthenticated ? "/profile?from=porter" : "/user/auth/login")}
            className="flex h-[52px] w-[52px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--app-surface,#FFFFFF)] text-[20px] font-bold ring-[3px] ring-white/30"
            style={{ color: BLUE }}
          >
            {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : (firstName[0] || "P").toUpperCase()}
          </button>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="text-[13px] text-white/75">Hello,</p>
            <p className="truncate text-[19px] font-bold tracking-tight text-white">
              {firstName || "there"} <span aria-hidden>👋</span>
            </p>
            <p className="text-[13px] text-white/75">Ready to deliver?</p>
          </div>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => navigate(getPorterNotificationsPath())}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95"
          >
            <Bell size={20} />
          </button>
          <button
            type="button"
            aria-label="Help and support"
            onClick={() => navigate("/profile/support")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95"
          >
            <Headphones size={20} />
          </button>
        </motion.header>

        {/* Pickup location */}
        <motion.button
          type="button"
          {...fadeUp(0.04)}
          onClick={goPickup}
          className={`relative mt-4 flex h-[72px] w-full items-center overflow-hidden rounded-[20px] bg-[var(--app-surface,#FFFFFF)] text-left ${cardShadow} transition active:scale-[0.99]`}
        >
          <img
            src={ART("map")}
            alt=""
            className="absolute inset-y-0 right-0 h-full w-[30%] object-cover [mask-image:linear-gradient(to_right,transparent,black_40%)]"
          />
          <span className="relative flex min-w-0 flex-1 items-center gap-2.5 pl-3 pr-[28%] min-[400px]:gap-3 min-[400px]:pl-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--app-primary-soft,#E8F2FE)]">
              <MapPin size={22} style={{ color: BLUE, fill: BLUE }} stroke="#E8F2FE" strokeWidth={1.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px]" style={{ color: MUTED }}>
                Pickup location
              </span>
              <span className="block truncate text-[14px] font-bold tracking-tight min-[400px]:text-[15px]" style={{ color: NAVY }}>
                {pickupText || "Set pickup location"}
              </span>
            </span>
            <ChevronRight size={20} className="shrink-0 text-[#8A94A8]" />
          </span>
        </motion.button>

        {/* Book a delivery */}
        <motion.section
          {...fadeUp(0.08)}
          className={`relative mt-4 h-[176px] overflow-hidden rounded-[22px] border border-white bg-[linear-gradient(90deg,#F8FBFF_0%,#F1F6FF_55%,#EAF3FE_100%)] ${cardShadow}`}
        >
          <img
            src={ART("hero")}
            alt=""
            className="absolute inset-y-0 right-0 h-full w-[52%] object-cover object-left [mask-image:linear-gradient(to_right,transparent,black_30%)]"
          />
          <div className="relative flex h-full max-w-[62%] flex-col justify-center pl-5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em]" style={{ color: BLUE }}>
              Book a delivery
            </p>
            <h1 className="mt-1.5 text-[22px] font-bold leading-[1.15] tracking-tight" style={{ color: NAVY }}>
              One tap for
              <br />
              all vehicle types
            </h1>
            <button
              type="button"
              onClick={goBook}
              className="mt-3.5 flex w-fit items-center gap-2 rounded-full px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_8px_18px_rgba(18,87,245,0.30)] transition active:scale-95"
              style={{ backgroundColor: BLUE }}
            >
              Book a Delivery
              <ArrowRight size={16} strokeWidth={2.4} />
            </button>
          </div>
        </motion.section>

        {/* Rewards */}
        <motion.section
          {...fadeUp(0.12)}
          className={`mt-4 flex items-center gap-3 rounded-[20px] bg-[#FFF6E9] py-2.5 pl-2 pr-3.5 ${cardShadow}`}
        >
          <img src={ART("coin")} alt="" className="h-[58px] w-[74px] shrink-0 object-contain [mask-image:radial-gradient(closest-side,black_70%,transparent)]" />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold leading-tight tracking-tight min-[400px]:text-[15.5px]" style={{ color: NAVY }}>
              Explore Porter Rewards
            </p>
            <p className="mt-0.5 text-[11.5px] min-[400px]:text-[12.5px]" style={{ color: "#3B4660" }}>
              Earn <span className="font-semibold text-[var(--app-accent,#F2780C)]">2 coins</span> for every ₹100 spent
            </p>
          </div>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEE2BD] text-[var(--app-accent,#F2780C)]">
            <ChevronRight size={18} strokeWidth={2.4} />
          </span>
        </motion.section>

        {/* How it works */}
        <motion.section {...fadeUp(0.16)} className="mt-6">
          <SectionTitle title="How it works" subtitle="Book to delivery in three steps" />
          <div className="grid grid-cols-3 gap-2.5">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className={`rounded-[18px] bg-[var(--app-surface,#FFFFFF)] p-2.5 ${cardShadow}`}>
                <div className="relative h-[58px]">
                  <span
                    className="absolute left-0 top-0 z-10 flex h-7 w-7 items-center justify-center rounded-full text-[11.5px] font-bold"
                    style={{ backgroundColor: item.badgeBg, color: item.badgeText }}
                  >
                    {item.step}
                  </span>
                  <img
                    src={ART(item.art)}
                    alt=""
                    className="absolute bottom-0 right-0 h-[52px] w-[64px] object-contain mix-blend-multiply"
                  />
                </div>
                <p className="mt-2 text-[12.5px] font-bold leading-tight" style={{ color: NAVY }}>
                  {item.title}
                </p>
                <p className="mt-0.5 text-[10.5px] leading-snug" style={{ color: MUTED }}>
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </motion.section>

        {/* Announcements */}
        <motion.section {...fadeUp(0.2)} className="mt-6">
          <SectionTitle title="Announcements" />
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/profile/support")}
              className={`flex min-h-[96px] items-center gap-1.5 rounded-[18px] bg-[#EAF4FF] p-2 text-left ${cardShadow}`}
            >
              <img src={ART("enterprise")} alt="" className="h-[50px] w-[50px] shrink-0 object-contain mix-blend-multiply min-[400px]:h-[60px] min-[400px]:w-[60px]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-bold leading-tight" style={{ color: NAVY }}>
                  Porter Enterprise
                </span>
                <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: MUTED }}>
                  Bulk trips & scheduled pickups
                </span>
              </span>
              <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--app-surface,#FFFFFF)] min-[400px]:flex" style={{ color: BLUE }}>
                <ChevronRight size={15} strokeWidth={2.4} />
              </span>
            </button>
            <button
              type="button"
              onClick={goBook}
              className={`flex min-h-[96px] items-center gap-1.5 rounded-[18px] bg-[#FFF3EA] p-2 text-left ${cardShadow}`}
            >
              <img src={ART("fares")} alt="" className="h-[50px] w-[50px] shrink-0 object-contain mix-blend-multiply min-[400px]:h-[60px] min-[400px]:w-[60px]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-bold leading-tight" style={{ color: NAVY }}>
                  Weight-based fares
                </span>
                <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: MUTED }}>
                  Transparent distance + weight pricing
                </span>
              </span>
              <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--app-surface,#FFFFFF)] min-[400px]:flex text-[var(--app-accent,#F2780C)]">
                <ChevronRight size={15} strokeWidth={2.4} />
              </span>
            </button>
          </div>
        </motion.section>

        {/* Why Porter */}
        <motion.section {...fadeUp(0.24)} className="mb-2 mt-6">
          <SectionTitle title="Why Porter?" />
          <div className="grid grid-cols-3 gap-2.5">
            {WHY_PORTER.map((item) => (
              <div
                key={item.title}
                className={`flex flex-col gap-1.5 rounded-[18px] bg-[var(--app-surface,#FFFFFF)] p-2.5 ${cardShadow} min-[420px]:flex-row min-[420px]:items-center`}
              >
                <img src={ART(item.art)} alt="" className="h-10 w-10 shrink-0 object-contain mix-blend-multiply" />
                <span className="min-w-0">
                  <span className="block text-[12px] font-bold leading-tight" style={{ color: NAVY }}>
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-[10.5px] leading-snug" style={{ color: MUTED }}>
                    {item.text}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </motion.section>
      </main>

      {embedded ? (
        <div className="md:hidden">
          <PorterBottomNav />
        </div>
      ) : null}
    </div>
  );
}
