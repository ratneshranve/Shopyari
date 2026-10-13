import React from "react";
import { ChevronRight } from "lucide-react";
import { SEVERITY, SeverityPill, T, TypeIcon, timeAgo } from "./ui";

/** One alert in a list. Unread alerts carry a severity stripe so they stand out at a glance. */
export function AlertRow({ alert, onClick, compact = false, focused = false, actions = null }) {
  const sev = SEVERITY[alert.severity] || SEVERITY.low;
  const unread = alert.status === "new";
  return (
    <div
      className="relative overflow-hidden rounded-[18px] bg-white shadow-[0_2px_10px_rgba(28,26,23,0.05)] transition"
      style={{ border: `1px solid ${focused ? sev.dot : T.line}`, boxShadow: focused ? `0 0 0 3px ${sev.bg}` : undefined }}
    >
      {unread ? <span className="absolute inset-y-0 left-0 w-1" style={{ backgroundColor: sev.dot }} /> : null}
      <button type="button" onClick={onClick} className="flex w-full items-start gap-3 p-3.5 text-left">
        <TypeIcon asset={{ type: alert.assetType }} size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className={`truncate text-[14px] ${unread ? "font-bold" : "font-semibold"}`}>{alert.reasonLabel}</p>
          </div>
          <p className="mt-0.5 truncate text-[12.5px]" style={{ color: T.inkSoft }}>
            {alert.assetLabel || "Your tag"} · {timeAgo(alert.createdAt)}
          </p>
          {!compact && alert.note ? (
            <p className="mt-2 rounded-xl px-3 py-2 text-[13px] leading-snug" style={{ backgroundColor: "#F7F3EC" }}>
              “{alert.note}”
            </p>
          ) : null}
          {!compact ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <SeverityPill severity={alert.severity} />
              {alert.status === "resolved" ? (
                <span className="rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-semibold text-green-800">Resolved</span>
              ) : null}
              {alert.status === "spam" ? (
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">Marked spam</span>
              ) : null}
            </div>
          ) : null}
        </div>
        {compact ? <ChevronRight size={18} className="mt-2.5 shrink-0" style={{ color: T.inkSoft }} /> : unread ? <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: sev.dot }} /> : null}
      </button>
      {actions ? <div className="flex gap-2 px-3.5 pb-3.5">{actions}</div> : null}
    </div>
  );
}
