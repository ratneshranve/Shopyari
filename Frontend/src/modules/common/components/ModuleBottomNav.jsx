import { useNavigate } from "react-router-dom";
import { Home, User } from "lucide-react";

const INK = "var(--app-text, #1C1A17)";
const INK_SOFT = "var(--app-muted, #6B635A)";
const LINE = "#ECE5DA";
const GOLD = "var(--app-primary, #C9A04A)";
const GOLD_DEEP = "var(--app-accent, #A97E2C)";

/**
 * The Home / Account bar of the service picker (/modules), for the global profile pages that
 * sit one tap away from it. Same look and same two destinations, so moving between the picker
 * and the profile never loses the navigation bar.
 */
export default function ModuleBottomNav({ active = "account" }) {
  const navigate = useNavigate();
  const items = [
    { id: "home", label: "Home", icon: Home, to: "/modules" },
    { id: "account", label: "Account", icon: User, to: "/profile" },
  ];

  return (
    <nav
      className="fixed bottom-0 left-1/2 z-50 w-full max-w-[650px] -translate-x-1/2 px-3 pb-3"
      style={{ fontFamily: "'Inter', sans-serif" }}
      aria-label="Main navigation"
    >
      <div
        className="flex items-end justify-around rounded-[22px] bg-white px-2 pb-2 pt-2 shadow-[0_-4px_24px_rgba(0,0,0,0.08)] dark:bg-[#1a1a1a]"
        style={{ border: `1px solid ${LINE}` }}
      >
        {items.map(({ id, label, icon: Icon, to }) => {
          const isActive = id === active;
          return (
            <button key={id} type="button" onClick={() => navigate(to)} className="flex w-14 flex-col items-center gap-1 pt-1">
              <Icon
                size={22}
                style={{ color: isActive ? GOLD_DEEP : INK, fill: isActive ? GOLD : "none" }}
                strokeWidth={isActive ? 1.8 : 1.6}
              />
              <span className="text-[11px]" style={{ color: isActive ? GOLD_DEEP : INK_SOFT, fontWeight: isActive ? 600 : 400 }}>
                {label}
              </span>
              <span className="h-[3px] w-8 rounded-full" style={{ backgroundColor: isActive ? GOLD : "transparent" }} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
