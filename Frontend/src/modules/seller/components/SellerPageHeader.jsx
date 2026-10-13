import React from "react";
import { useLocation, matchPath } from "react-router-dom";
import { cn } from "@/lib/utils";
import { sellerNavItems } from "../config/navItems";

/** Icon of the nav section this page belongs to (exact match first, then the closest parent path). */
const resolveNavIcon = (pathname) => {
  const exact = sellerNavItems.find((item) =>
    matchPath({ path: item.path, end: true }, pathname),
  );
  if (exact) return exact.icon;
  const parent = sellerNavItems
    .filter((item) => !item.end && pathname.startsWith(`${item.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0];
  return parent?.icon || null;
};

/**
 * Page title section for seller pages: icon tile, title + badge, description,
 * and optional actions (right on desktop, below on mobile).
 */
const SellerPageHeader = ({
  title,
  description,
  badge,
  actions,
  icon,
  className,
}) => {
  const location = useLocation();
  const Icon = icon || resolveNavIcon(location.pathname);

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border border-primary/10 bg-gradient-to-br from-white via-white to-primary/10 p-4 sm:p-6 shadow-sm",
        className,
      )}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-primary/10 blur-2xl"
      />
      <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          {Icon && (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-md shadow-primary/25 sm:h-12 sm:w-12">
              <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                {title}
              </h1>
              {badge}
            </div>
            {description && (
              <p className="mt-1 text-xs font-medium text-slate-600 sm:text-sm">
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
};

export default SellerPageHeader;
