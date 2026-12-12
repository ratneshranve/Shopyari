import { getCompanyName } from "@/modules/common/utils/businessSettings";
import React from "react";
import getImageUrl from "@/shared/utils/getImageUrl";
import { StatusPill, T, timeAgo } from "./ui";

export const initials = (name) =>
  String(name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

export function DriverAvatar({ driver, size = 48 }) {
  if (driver?.photoUrl) {
    return <img src={getImageUrl(driver.photoUrl)} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, backgroundColor: "#EDE6F6", color: "#5B3E96", fontSize: size * 0.36, fontFamily: T.heading }}
    >
      {initials(driver?.driverName)}
    </span>
  );
}

export function DriverStatus({ driver }) {
  if (driver.status === "invited") return <StatusPill tone="warn">Request sent</StatusPill>;
  if (driver.status === "declined") return <StatusPill tone="bad">Declined</StatusPill>;
  if (driver.status === "suspended") return <StatusPill tone="neutral">Suspended</StatusPill>;
  if (driver.onDuty) return <StatusPill tone="live">On duty · live</StatusPill>;
  return <StatusPill tone="neutral">Off duty{driver.lastLocation?.at ? ` · ${timeAgo(driver.lastLocation.at)}` : ""}</StatusPill>;
}

/** The message an owner sends with a driver code. */
export const inviteShareText = (invite) =>
  `Hi ${String(invite?.driverName || "").split(" ")[0]}, I've added you as my driver on ${getCompanyName()} QR Security.\n\n` +
  `Your code: ${invite?.displayCode}\n\n` +
  `Open this link, log in, and accept: ${invite?.url}\n(Code works once and expires in 24 hours.)`;

/** WhatsApp share — opens the owner's own WhatsApp, so it costs nothing. */
export const inviteShareUrl = (invite) => `https://wa.me/?text=${encodeURIComponent(inviteShareText(invite))}`;

export const timeLeft = (date) => {
  const ms = new Date(date).getTime() - Date.now();
  if (ms <= 0) return "expired";
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return h ? `${h} h ${m} min left` : `${m} min left`;
};
