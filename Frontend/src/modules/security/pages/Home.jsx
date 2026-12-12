import { getCompanyName } from "@/modules/common/utils/businessSettings";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bell,
  Car,
  ChevronRight,
  Download,
  IdCard,
  Lock,
  Package,
  Printer,
  ScanLine,
  ShieldCheck,
  Siren,
  Users,
} from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import BottomNav from "../components/BottomNav";
import { AlertRow } from "../components/AlertRow";
import { Card, ErrorState, QrImage, QrUnderReview, Section, SecurityShell, Skeleton, T, tagUnderReview } from "../components/ui";

const PROTECT = [
  { key: "vehicle", label: "Vehicle", sub: "Car, bike, scooter", icon: Car, tint: "#E6EEF7", ink: "#1F4E85", to: "/security/tags/new?type=vehicle" },
  { key: "person", label: "Family", sub: "Child, elder", icon: Users, tint: "#FBEADF", ink: "#9A4A16", to: "/security/tags/new?type=person" },
  { key: "driver", label: "Driver", sub: "Your hired driver", icon: IdCard, tint: "#EDE6F6", ink: "#5B3E96", to: "/security/drivers?invite=1" },
  { key: "item", label: "Item", sub: "Pet, bag, keys", icon: Package, tint: "#E7F2EA", ink: "#2C6B40", to: "/security/tags/new?type=item" },
];

const STEPS = [
  { icon: Printer, title: "Add & print", text: "Add a car, child or item. Download the sticker and print it at home." },
  { icon: ScanLine, title: "Anyone can scan", text: "A stranger scans with any phone camera — no app, no login." },
  { icon: Bell, title: "You're alerted", text: "You get an instant alert. Your number is never shown." },
];

export default function SecurityHome() {
  const navigate = useNavigate();
  const { overview, loading, error, refresh, unread } = useSecurity();
  const [downloading, setDownloading] = useState(false);
  const self = overview?.self;
  const counts = overview?.counts || {};
  const asDriver = overview?.asDriver || {};
  const selfInReview = tagUnderReview(self?.tag);

  const downloadSelf = async () => {
    if (!self) return;
    setDownloading(true);
    try {
      await securityApi.downloadSticker(self.id, "card", `my-qr-${self.assetNo}.pdf`);
      toast.success("Card downloaded — print, cut and keep it in your wallet");
    } catch (e) {
      toast.error(errorMessage(e, "Could not download the card"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <SecurityShell nav={<BottomNav />}>
      {/* Header */}
      <header className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => navigate("/modules")}
            aria-label="All services"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white shadow-[0_1px_4px_rgba(0,0,0,0.06)]"
            style={{ border: `1px solid ${T.line}` }}
          >
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em]" style={{ color: T.goldDeep }}>
              {getCompanyName()}
            </p>
            <h1 className="text-[22px] font-extrabold leading-none tracking-tight" style={{ fontFamily: T.heading }}>
              QR Security
            </h1>
          </div>
        </div>
      </header>

      {/* Personal QR hero */}
      <div className="px-4 pt-2">
        {loading && !overview ? (
          <Skeleton className="h-[210px] w-full rounded-[26px]" />
        ) : error && !overview ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : self ? (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-[26px] p-5 text-white shadow-[0_12px_30px_rgba(28,26,23,0.25)]"
            style={{ background: "linear-gradient(140deg, #24211D 0%, #1C1A17 55%, #2E271C 100%)" }}
          >
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full opacity-25 blur-2xl" style={{ backgroundColor: "#C9A04A" }} />
            <div className="relative flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold" style={{ color: "#E8C27A" }}>
                  <ShieldCheck size={13} /> Your personal QR
                </span>
                <p className="mt-3 truncate text-[22px] font-bold leading-tight" style={{ fontFamily: T.heading }}>
                  {self.label}
                </p>
                {selfInReview ? (
                  <p className="mt-2 text-[12px] leading-snug text-white/60">
                    {self.tag?.review?.status === "rejected"
                      ? "Your QR was not approved. Contact support for help."
                      : "Your QR is under review. We'll notify you once it's approved — then you can download your wallet card."}
                  </p>
                ) : (
                  <>
                    <p className="mt-1 font-mono text-[13px] tracking-wider text-white/70">{self.tag?.displayCode}</p>
                    <p className="mt-2 text-[12px] leading-snug text-white/60">
                      Keep it in your wallet. If something happens, anyone can alert your family.
                    </p>
                  </>
                )}
                <div className="mt-4 flex gap-2">
                  {selfInReview ? null : (
                  <button
                    type="button"
                    onClick={downloadSelf}
                    disabled={downloading}
                    className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-semibold text-[#1C1A17] transition active:scale-95 disabled:opacity-60"
                    style={{ backgroundColor: "#E8C27A" }}
                  >
                    <Download size={14} /> {downloading ? "Preparing…" : "Wallet card"}
                  </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/security/tags/${self.id}`)}
                    className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full bg-white/10 px-3.5 text-[12.5px] font-semibold text-white"
                  >
                    Manage <ChevronRight size={14} />
                  </button>
                </div>
              </div>
              <button type="button" onClick={() => navigate(`/security/tags/${self.id}`)} aria-label="Open my QR">
                {selfInReview ? (
                  <QrUnderReview tag={self.tag} size={118} dark />
                ) : (
                  <QrImage svg={self.tag?.qrSvg} size={118} dim={self.tag?.status === "paused"} className="shadow-lg" />
                )}
              </button>
            </div>
          </motion.div>
        ) : null}
      </div>

      {/* Driver side: requests from employers, or a way back to driver mode */}
      {asDriver.pendingRequests || asDriver.employers ? (
        <div className="px-4 pt-3">
          <button
            type="button"
            onClick={() => navigate("/security/driver")}
            className="flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left"
            style={{ backgroundColor: "#EDE6F6", color: "#3B2766" }}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#5B3E96" }}>
              <IdCard size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold">
                {asDriver.pendingRequests
                  ? `${asDriver.pendingRequests} driver request${asDriver.pendingRequests > 1 ? "s" : ""}`
                  : "Driver mode"}
              </span>
              <span className="block text-[12px] opacity-80">
                {asDriver.pendingRequests ? "Someone wants to add you as their driver. Tap to accept or decline." : "Start duty and show your verified pass."}
              </span>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      ) : null}

      {/* Unread alerts banner */}
      {unread > 0 ? (
        <div className="px-4 pt-3">
          <button
            type="button"
            onClick={() => navigate("/security/alerts")}
            className="flex w-full items-center gap-3 rounded-[18px] px-4 py-3 text-left"
            style={{ backgroundColor: "#FEE2E2", color: "#7F1D1D" }}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white">
              <Siren size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold">
                {unread} new alert{unread > 1 ? "s" : ""}
              </span>
              <span className="block text-[12px] opacity-80">Someone scanned your QR. Tap to see.</span>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      ) : null}

      {/* Protect something */}
      <Section title="Protect something" className="mt-6">
        <div className="grid grid-cols-2 gap-2.5">
          {PROTECT.map((p, i) => {
            const count = p.key === "driver" ? counts.drivers : counts[p.key];
            return (
              <motion.button
                key={p.key}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04 * i }}
                onClick={() => navigate(p.to)}
                className="group relative flex flex-col items-start rounded-[20px] bg-white p-4 text-left shadow-[0_2px_10px_rgba(28,26,23,0.05)] transition active:scale-[0.98]"
                style={{ border: `1px solid ${T.line}` }}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: p.tint, color: p.ink }}>
                  <p.icon size={21} />
                </span>
                <span className="mt-3 text-[15px] font-bold" style={{ fontFamily: T.heading }}>
                  {p.label}
                </span>
                <span className="text-[12px]" style={{ color: T.inkSoft }}>
                  {p.sub}
                </span>
                {count ? (
                  <span className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ backgroundColor: "#F3EFE8" }}>
                    {count}
                  </span>
                ) : (
                  <span className="absolute right-3 top-3 text-[18px] font-light leading-none" style={{ color: T.goldDeep }}>
                    +
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
        {counts.driversOnDuty ? (
          <Card onClick={() => navigate("/security/drivers")} className="mt-2.5 flex items-center gap-3 p-3.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-60" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-600" />
            </span>
            <span className="flex-1 text-[13.5px] font-semibold">
              {counts.driversOnDuty} driver{counts.driversOnDuty > 1 ? "s" : ""} on duty now
            </span>
            <span className="text-[12.5px] font-semibold" style={{ color: T.goldDeep }}>
              See live
            </span>
          </Card>
        ) : null}
      </Section>

      {/* Recent alerts */}
      {overview?.recentAlerts?.length ? (
        <Section
          title="Recent alerts"
          className="mt-6"
          action={
            <button type="button" onClick={() => navigate("/security/alerts")} className="text-[13px] font-semibold" style={{ color: T.goldDeep }}>
              See all
            </button>
          }
        >
          <div className="space-y-2">
            {overview.recentAlerts.slice(0, 3).map((a) => (
              <AlertRow key={a.id} alert={a} compact onClick={() => navigate(`/security/alerts?focus=${a.id}`)} />
            ))}
          </div>
        </Section>
      ) : null}

      {/* How it works */}
      <Section title="How it works" className="mt-6">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          {STEPS.map((s, i) => (
            <div key={s.title} className="flex gap-3 p-4" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13px] font-bold" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
                {i + 1}
              </span>
              <div>
                <p className="flex items-center gap-1.5 text-[14px] font-bold">
                  <s.icon size={15} style={{ color: T.goldDeep }} /> {s.title}
                </p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed" style={{ color: T.inkSoft }}>
                  {s.text}
                </p>
              </div>
            </div>
          ))}
        </Card>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[11.5px]" style={{ color: T.inkSoft }}>
          <Lock size={12} /> Your QR holds no personal data — just a private link.
        </p>
      </Section>
    </SecurityShell>
  );
}
