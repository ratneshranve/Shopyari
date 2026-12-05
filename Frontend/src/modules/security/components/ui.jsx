import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Car,
  Bike,
  Users,
  PawPrint,
  Package,
  KeyRound,
  Briefcase,
  Wallet,
  Smartphone,
  UserRound,
  Loader2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import AppMobileFrame from "@/modules/common/components/AppMobileFrame";
import getImageUrl from "@/shared/utils/getImageUrl";

/**
 * QR Security design language — the super-app's warm paper, dark ink and gold,
 * with a calm, trustworthy feel. Severity is the only place loud colour appears,
 * so a critical alert is impossible to miss.
 */
export const T = {
  ink: "var(--app-text, #1C1A17)",
  inkSoft: "var(--app-muted, #6B635A)",
  paper: "var(--app-bg, #FBF8F3)",
  line: "#ECE5DA",
  gold: "var(--app-primary, #C9A04A)",
  goldDeep: "var(--app-accent, #A97E2C)",
  heading: "'Manrope', 'Inter', sans-serif",
  body: "'Inter', sans-serif",
};

export const SEVERITY = {
  low: { label: "Info", bg: "#F3EFE8", fg: "#5C544B", dot: "#9A9088" },
  high: { label: "Important", bg: "#FEF3C7", fg: "#92400E", dot: "#D97706" },
  critical: { label: "Urgent", bg: "#FEE2E2", fg: "#991B1B", dot: "#DC2626" },
};

export const TYPE_META = {
  self: { label: "Me", plural: "Me", icon: UserRound, tint: "#EDE6F6", ink: "#5B3E96" },
  vehicle: { label: "Vehicle", plural: "Vehicles", icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  person: { label: "Family", plural: "Family", icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  item: { label: "Item", plural: "Items", icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
};

const ITEM_ICONS = { pet: PawPrint, bag: Briefcase, keys: KeyRound, wallet: Wallet, gadget: Smartphone, other: Package };

export const iconForAsset = (asset) => {
  if (asset?.type === "vehicle" && ["bike", "scooter"].includes(asset?.vehicle?.kind)) return Bike;
  if (asset?.type === "item") return ITEM_ICONS[asset?.item?.category] || Package;
  return TYPE_META[asset?.type]?.icon || Package;
};

// ---------- Formatting ----------

export const timeAgo = (date) => {
  if (!date) return "";
  const s = Math.max(0, (Date.now() - new Date(date).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)} d ago`;
  return new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

export const formatDateTime = (date) =>
  date ? new Date(date).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

export const formatKm = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m || 0)} m`);

export const formatDuration = (from, to) => {
  const mins = Math.max(0, Math.round(((to ? new Date(to) : new Date()) - new Date(from)) / 60000));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
};

// ---------- Layout ----------

export function SecurityShell({ children, nav = null, className, bg }) {
  return (
    <AppMobileFrame bgClassName={bg || "bg-[var(--app-bg,#FBF8F3)]"}>
      <div className={cn("flex w-full flex-1 flex-col", nav ? "pb-28" : "pb-8", className)} style={{ fontFamily: T.body, color: T.ink }}>
        {children}
      </div>
      {nav}
    </AppMobileFrame>
  );
}

export function TopBar({ title, subtitle, backTo, onBack, right, transparent = false }) {
  const navigate = useNavigate();
  const back = () => (onBack ? onBack() : backTo ? navigate(backTo) : navigate(-1));
  return (
    <header
      className={cn("sticky top-0 z-40 flex items-center gap-3 px-4 py-3", transparent ? "" : "border-b backdrop-blur-xl")}
      style={transparent ? undefined : { backgroundColor: "color-mix(in srgb, var(--app-bg, #FBF8F3) 92%, transparent)", borderColor: T.line }}
    >
      {backTo !== false ? (
        <button
          type="button"
          onClick={back}
          aria-label="Back"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)] transition active:scale-95"
          style={{ border: `1px solid ${T.line}` }}
        >
          <ArrowLeft size={18} strokeWidth={2.2} />
        </button>
      ) : null}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-[17px] font-bold leading-tight" style={{ fontFamily: T.heading }}>
          {title}
        </h1>
        {subtitle ? (
          <p className="truncate text-[12px]" style={{ color: T.inkSoft }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      {right}
    </header>
  );
}

export function Section({ title, action, children, className }) {
  return (
    <section className={cn("px-4", className)}>
      {title ? (
        <div className="mb-2.5 flex items-end justify-between gap-2">
          <h2 className="text-[15px] font-bold" style={{ fontFamily: T.heading }}>
            {title}
          </h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function Card({ children, className, onClick, as: As = onClick ? "button" : "div", style }) {
  return (
    <As
      type={As === "button" ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "block w-full rounded-[18px] bg-white text-left shadow-[0_2px_10px_rgba(28,26,23,0.05)]",
        onClick && "transition hover:shadow-md active:scale-[0.99]",
        className,
      )}
      style={{ border: `1px solid ${T.line}`, ...style }}
    >
      {children}
    </As>
  );
}

// ---------- Controls ----------

const BUTTON_VARIANTS = {
  primary: { className: "text-white", style: { backgroundColor: T.ink } },
  gold: { className: "text-[#1C1A17]", style: { backgroundColor: T.gold } },
  outline: { className: "bg-white", style: { border: `1px solid ${T.line}`, color: T.ink } },
  ghost: { className: "bg-transparent", style: { color: T.ink } },
  danger: { className: "text-white", style: { backgroundColor: "#B91C1C" } },
  soft: { className: "", style: { backgroundColor: "#F3EFE8", color: T.ink } },
};

export function Button({ children, variant = "primary", size = "md", loading, disabled, icon: Icon, className, ...rest }) {
  const v = BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary;
  const sizes = { sm: "h-9 px-3.5 text-[13px] rounded-full", md: "h-12 px-5 text-[14.5px] rounded-2xl", lg: "h-14 px-6 text-[15.5px] rounded-2xl" };
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        sizes[size],
        v.className,
        className,
      )}
      style={v.style}
      {...rest}
    >
      {loading ? <Loader2 size={18} className="animate-spin" /> : Icon ? <Icon size={size === "sm" ? 15 : 18} strokeWidth={2.2} /> : null}
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50"
      style={{ backgroundColor: checked ? T.ink : "#DCD4C8" }}
    >
      <span className={cn("absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
    </button>
  );
}

export function Field({ label, hint, error, children, optional, as: As = "label" }) {
  // Use as="div" around buttons (chips, pickers): a <label> forwards clicks on its
  // text to the first button inside, which would silently pick an option.
  return (
    <As className="block">
      <span className="mb-1.5 flex items-baseline justify-between text-[13px] font-semibold">
        <span>{label}</span>
        {optional ? <span className="text-[11.5px] font-normal" style={{ color: T.inkSoft }}>Optional</span> : null}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-[12px] text-red-700">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[12px]" style={{ color: T.inkSoft }}>{hint}</span>
      ) : null}
    </As>
  );
}

export const inputClass =
  "h-12 w-full rounded-2xl bg-white px-4 text-[15px] outline-none transition placeholder:text-[#A69C91] focus:ring-2 focus:ring-[#C9A04A]/40";

export const TextInput = React.forwardRef(function TextInput({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputClass, className)} style={{ border: `1px solid ${T.line}` }} {...rest} />;
});

export function ChoiceChips({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const active = value === o.value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition active:scale-95"
            style={{
              backgroundColor: active ? T.ink : "#fff",
              color: active ? "#fff" : T.ink,
              border: `1px solid ${active ? T.ink : T.line}`,
            }}
          >
            {Icon ? <Icon size={15} /> : null}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-2xl bg-[#F1ECE3] p-1 [scrollbar-width:none]">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className="flex min-w-fit flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13px] font-semibold transition"
            style={{ backgroundColor: active ? "#fff" : "transparent", color: active ? T.ink : T.inkSoft, boxShadow: active ? "0 1px 4px rgba(0,0,0,0.08)" : "none" }}
          >
            {o.label}
            {o.count != null ? (
              <span className="rounded-full px-1.5 text-[11px]" style={{ backgroundColor: active ? "#F1ECE3" : "transparent" }}>
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Display ----------

export function TypeIcon({ asset, size = 44, rounded = "rounded-2xl" }) {
  const meta = TYPE_META[asset?.type] || TYPE_META.item;
  const Icon = iconForAsset(asset);
  if (asset?.photoUrl) {
    return <img src={getImageUrl(asset.photoUrl)} alt="" className={cn("shrink-0 object-cover", rounded)} style={{ width: size, height: size }} />;
  }
  return (
    <span className={cn("flex shrink-0 items-center justify-center", rounded)} style={{ width: size, height: size, backgroundColor: meta.tint, color: meta.ink }}>
      <Icon size={size * 0.48} strokeWidth={2} />
    </span>
  );
}

export function SeverityPill({ severity }) {
  const s = SEVERITY[severity] || SEVERITY.low;
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: s.bg, color: s.fg }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: s.dot }} />
      {s.label}
    </span>
  );
}

export function StatusPill({ tone = "neutral", children }) {
  const tones = {
    neutral: { bg: "#F3EFE8", fg: "#5C544B" },
    good: { bg: "#DCFCE7", fg: "#166534" },
    warn: { bg: "#FEF3C7", fg: "#92400E" },
    bad: { bg: "#FEE2E2", fg: "#991B1B" },
    live: { bg: "#DCFCE7", fg: "#166534" },
  };
  const t = tones[tone] || tones.neutral;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold" style={{ backgroundColor: t.bg, color: t.fg }}>
      {tone === "live" ? (
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-600" />
        </span>
      ) : null}
      {children}
    </span>
  );
}

/** Server-generated QR SVG (our own backend, no user content inside). */
export function QrImage({ svg, size = 200, dim = false, className }) {
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-2xl bg-white p-2.5 transition", dim && "opacity-30 grayscale", className)}
      style={{ width: size, height: size, border: `1px solid ${T.line}` }}
    >
      {svg ? (
        <div className="h-full w-full [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="h-full w-full animate-pulse rounded-xl bg-[#EEE7DC]" />
      )}
    </div>
  );
}

/** The QR waits for admin approval: no code, no QR image, no sticker yet. */
export const tagUnderReview = (tag) => Boolean(tag?.review && tag.review.status !== "approved");

export function QrUnderReview({ tag, size = 200, dark = false, className }) {
  const rejected = tag?.review?.status === "rejected";
  return (
    <div
      className={cn("flex shrink-0 flex-col items-center justify-center rounded-2xl p-3 text-center", className)}
      style={{
        width: size,
        minHeight: size,
        backgroundColor: dark ? "rgba(255,255,255,0.08)" : rejected ? "#FEF2F2" : "#FBF3E4",
        border: `1px dashed ${dark ? "rgba(255,255,255,0.3)" : rejected ? "#FCA5A5" : "#E3C98F"}`,
        color: dark ? "#fff" : T.ink,
      }}
    >
      <span className="text-[26px] leading-none">{rejected ? "⚠️" : "⏳"}</span>
      <p className={cn("mt-2 font-bold leading-tight", size < 150 ? "text-[12px]" : "text-[14px]")}>
        {rejected ? "QR not approved" : "Your QR is under review"}
      </p>
      {size >= 150 ? (
        <p className="mt-1 text-[11.5px] leading-snug" style={{ color: dark ? "rgba(255,255,255,0.7)" : T.inkSoft }}>
          {rejected
            ? tag?.review?.note || "Please contact support."
            : "We'll notify you once it's approved. Then you can download and print it."}
        </p>
      ) : null}
    </div>
  );
}

export function Empty({ icon: Icon, title, text, action }) {
  return (
    <div className="flex flex-col items-center rounded-[22px] bg-white px-6 py-10 text-center" style={{ border: `1px dashed ${T.line}` }}>
      {Icon ? (
        <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
          <Icon size={26} />
        </span>
      ) : null}
      <p className="text-[15px] font-bold" style={{ fontFamily: T.heading }}>{title}</p>
      {text ? <p className="mt-1 max-w-[280px] text-[13px] leading-relaxed" style={{ color: T.inkSoft }}>{text}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn("animate-pulse rounded-2xl bg-[#EEE7DC]", className)} />;
}

export function ListSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-[76px] w-full rounded-[18px]" />
      ))}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-[18px] bg-white p-5 text-center" style={{ border: `1px solid ${T.line}` }}>
      <p className="text-[14px] font-semibold">Couldn’t load this</p>
      <p className="mt-1 text-[13px]" style={{ color: T.inkSoft }}>{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

// ---------- Sheets ----------

export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
          <motion.button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="relative flex max-h-[90vh] w-full max-w-[650px] flex-col rounded-t-[28px] bg-[var(--app-bg,#FBF8F3)]"
            style={{ fontFamily: T.body, color: T.ink }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 320 }}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-4">
              <h3 className="text-[17px] font-bold" style={{ fontFamily: T.heading }}>{title}</h3>
              <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 hover:bg-black/5">
                <X size={18} />
              </button>
            </div>
            <div className="overflow-y-auto px-5 pb-4">{children}</div>
            {footer ? <div className="border-t px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3" style={{ borderColor: T.line }}>{footer}</div> : null}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export function ConfirmSheet({ open, onClose, title, text, confirmLabel = "Confirm", tone = "primary", loading, onConfirm }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={tone} className="flex-1" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-[14px] leading-relaxed" style={{ color: T.inkSoft }}>{text}</p>
    </Sheet>
  );
}
