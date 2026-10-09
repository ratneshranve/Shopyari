import React from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

/*
 * Shared look for the redesigned Porter screens (home, shipments, details, tracking):
 * a solid brand band behind the header and white cards that overlap it.
 * Colours read the admin App Theme (--app-*) and fall back to Porter's built-in blue.
 */

export const NAVY = "var(--app-text, #0B1736)";
export const MUTED = "var(--app-muted, #5F6B85)";
export const BLUE = "var(--app-primary, #1257F5)";
export const cardShadow = "shadow-[0_6px_24px_rgba(20,45,100,0.07)]";
export const card = `rounded-[18px] bg-[var(--app-surface,#FFFFFF)] ${cardShadow}`;

/** Solid primary button and its outline sibling, in the app theme colour. */
export const primaryBtn =
  "!bg-[var(--app-primary,#1257F5)] !text-[var(--app-primary-contrast,#FFFFFF)] !shadow-[0_10px_22px_rgba(18,87,245,0.28)] hover:!brightness-95";
export const outlineBtn =
  "!border-[var(--app-primary,#1257F5)]/30 !text-[var(--app-primary,#1257F5)] !bg-[var(--app-surface,#FFFFFF)]";

export const STATUS_TONE = {
  delivered: "bg-[#E7F7EC] text-[#15803D]",
  cancelled: "bg-[#FDECEC] text-[#B42318]",
  active: "bg-[var(--app-primary-soft,#E8F0FE)] text-[var(--app-primary,#1257F5)]",
};

export function SectionTitle({ children, right }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-0.5">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide" style={{ color: MUTED }}>
        {children}
      </h2>
      {right}
    </div>
  );
}

export default function PorterPage({ title, subtitle, onBack, right = null, children, className = "" }) {
  const navigate = useNavigate();
  return (
    <div className={`relative min-h-screen bg-[var(--app-bg,#F5F9FD)] pb-32 ${className}`}>
      <div className="absolute inset-x-0 top-0 h-[132px] rounded-b-[28px]" style={{ backgroundColor: BLUE }} aria-hidden />
      <div className="relative mx-auto max-w-lg px-4 pt-4">
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => (onBack ? onBack() : navigate(-1))}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95"
          >
            <ChevronLeft size={21} strokeWidth={2.4} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[19px] font-bold tracking-tight text-white">{title}</h1>
            {subtitle ? <p className="truncate text-[12.5px] text-white/75">{subtitle}</p> : null}
          </div>
          {right}
        </header>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
