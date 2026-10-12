import { motion } from "framer-motion"
import { Check, X } from "lucide-react"
import { cn } from "@food/utils/utils"

const SIZES = {
  sm: { track: "h-6 w-[3.25rem]", knob: 18, pad: 3, text: "text-[9px]" },
  md: { track: "h-8 w-[4.5rem]", knob: 26, pad: 3, text: "text-[10px]" },
}

/**
 * Animated ON/OFF switch.
 * The knob glides on a spring, stretches a little while pressed, and carries a tick / cross icon;
 * the track fades between its two colours and shows the ON / OFF word on the free side.
 * `offTone="danger"` paints the OFF state red (for "this is blocked" switches) instead of grey.
 */
export default function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  onLabel = "ON",
  offLabel = "OFF",
  offTone = "neutral",
  size = "md",
  title,
  ariaLabel,
  className,
}) {
  const cfg = SIZES[size] || SIZES.md
  const travel = parseFloat(cfg.track.match(/w-\[([\d.]+)rem\]/)?.[1] || (size === "sm" ? 3.25 : 4.5)) * 16 - cfg.knob - cfg.pad * 2

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full outline-none transition-colors duration-300",
        "focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2",
        cfg.track,
        checked
          ? "bg-gradient-to-r from-emerald-500 to-green-400 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15)]"
          : offTone === "danger"
            ? "bg-gradient-to-r from-rose-400 to-red-500 shadow-[inset_0_1px_3px_rgba(0,0,0,0.15)]"
            : "bg-slate-300 shadow-[inset_0_1px_3px_rgba(0,0,0,0.12)]",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:brightness-105",
        className
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute font-extrabold tracking-wider text-white transition-opacity duration-300 select-none",
          cfg.text,
          checked ? "left-2.5 opacity-100" : "right-2.5 opacity-100"
        )}
      >
        {checked ? onLabel : offLabel}
      </span>

      <motion.span
        className="pointer-events-none relative flex items-center justify-center rounded-full bg-white shadow-md"
        style={{ height: cfg.knob, width: cfg.knob, marginLeft: cfg.pad }}
        initial={false}
        animate={{ x: checked ? travel : 0 }}
        whileTap={disabled ? undefined : { scaleX: 1.18 }}
        transition={{ type: "spring", stiffness: 520, damping: 30 }}
      >
        <motion.span
          key={checked ? "on" : "off"}
          initial={{ scale: 0.4, opacity: 0, rotate: -90 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.2 }}
          className="flex"
        >
          {checked ? (
            <Check className="text-green-600" style={{ height: cfg.knob * 0.55, width: cfg.knob * 0.55 }} strokeWidth={3.5} />
          ) : (
            <X className={offTone === "danger" ? "text-red-500" : "text-slate-400"} style={{ height: cfg.knob * 0.55, width: cfg.knob * 0.55 }} strokeWidth={3.5} />
          )}
        </motion.span>
      </motion.span>
    </button>
  )
}
