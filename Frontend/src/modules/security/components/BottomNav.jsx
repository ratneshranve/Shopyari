import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bell, Home, QrCode, IdCard } from "lucide-react";
import { T } from "./ui";
import { useSecurity } from "../context/SecurityContext";

const ITEMS = [
  { label: "Home", icon: Home, path: "/security", match: (p) => p === "/security" || p === "/security/" },
  { label: "My tags", icon: QrCode, path: "/security/tags", match: (p) => p.startsWith("/security/tags") },
  { label: "Alerts", icon: Bell, path: "/security/alerts", match: (p) => p.startsWith("/security/alerts"), badge: true },
  { label: "Drivers", icon: IdCard, path: "/security/drivers", match: (p) => p.startsWith("/security/drivers") },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { unread } = useSecurity();

  return (
    <nav className="fixed bottom-0 left-1/2 z-50 w-full max-w-[650px] -translate-x-1/2 px-3 pb-[max(12px,env(safe-area-inset-bottom))]" style={{ fontFamily: T.body }}>
      <div className="flex items-end justify-around rounded-[22px] bg-white px-2 pb-2 pt-2 shadow-[0_-4px_24px_rgba(0,0,0,0.08)]" style={{ border: `1px solid ${T.line}` }}>
        {ITEMS.map(({ label, icon: Icon, path, match, badge }) => {
          const active = match(pathname);
          return (
            <button
              key={label}
              type="button"
              onClick={() => navigate(path)}
              aria-current={active ? "page" : undefined}
              className="relative flex w-16 flex-col items-center gap-1 pt-1"
            >
              <span className="relative">
                <Icon size={22} style={{ color: active ? T.goldDeep : T.ink }} strokeWidth={active ? 2.2 : 1.7} />
                {badge && unread > 0 ? (
                  <span className="absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </span>
              <span className="text-[11px]" style={{ color: active ? T.goldDeep : T.inkSoft, fontWeight: active ? 600 : 400 }}>
                {label}
              </span>
              <span className="h-[3px] w-8 rounded-full" style={{ backgroundColor: active ? T.gold : "transparent" }} />
            </button>
          );
        })}
      </div>
    </nav>
  );
}
