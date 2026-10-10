import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, MapPin, Truck } from "lucide-react";
import { toast } from "sonner";
import { inr } from "../components/ui";
import { getPorterBookPath, getPorterHomePath, getPorterShipmentDetailsPath } from "../utils/routes";
import { porterUserApi } from "../services/api";
import { formatTripStatusLabel, tripBucket, tripToShipment } from "../utils/tripShipment";

// Same palette as the Porter home screen.
const NAVY = "var(--app-text, #0B1736)";
const MUTED = "var(--app-muted, #5F6B85)";
const BLUE = "var(--app-primary, #1257F5)";
const cardShadow = "shadow-[0_6px_24px_rgba(20,45,100,0.07)]";

const TABS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "delivered", label: "Delivered" },
  { id: "cancelled", label: "Cancelled" },
];

const STATUS_TONE = {
  delivered: "bg-[#E7F7EC] text-[#15803D]",
  cancelled: "bg-[#F1F3F7] text-[#5F6B85]",
  active: "bg-[var(--app-primary-soft,#E8F0FE)] text-[var(--app-primary,#1257F5)]",
};

const formatWhen = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const day = d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return `${day}, ${time}`;
};

function ShipmentCard({ shipment: s, onOpen }) {
  const bucket = tripBucket(s.statusRaw);
  const meta = [s.weightKg > 0 ? `${s.weightKg} kg` : "", s.goodsTypeName].filter(Boolean).join(" · ");

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full rounded-[18px] bg-[var(--app-surface,#FFFFFF)] p-3.5 text-left ${cardShadow} transition active:scale-[0.99]`}
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--app-primary-soft,#E8F0FE)]" style={{ color: BLUE }}>
          <Truck size={19} strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-bold capitalize" style={{ color: NAVY }}>
            {s.vehicle}
          </span>
          <span className="block truncate text-[12px]" style={{ color: MUTED }}>
            {meta || s.trackingId}
          </span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${STATUS_TONE[bucket] || STATUS_TONE.active}`}>
          {formatTripStatusLabel(s.statusRaw)}
        </span>
      </div>

      {/* Route */}
      <div className="relative mt-3 space-y-2.5 rounded-xl bg-[#F6F9FE] px-3 py-2.5">
        <span className="absolute left-[16px] top-[20px] h-[calc(100%-40px)] border-l border-dashed border-[#A9B4C8]" aria-hidden />
        <div className="flex items-center gap-2.5">
          <span className="relative h-2.5 w-2.5 shrink-0 rounded-full bg-[#16A34A] ring-[3px] ring-[#DDF4E3]" />
          <span className="truncate text-[12.5px]" style={{ color: NAVY }}>
            {s.pickup.address}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <MapPin size={12} className="relative -ml-px shrink-0" style={{ color: BLUE, fill: BLUE }} stroke="#F6F9FE" />
          <span className="truncate text-[12.5px]" style={{ color: NAVY }}>
            {s.delivery.address}
          </span>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11.5px]" style={{ color: MUTED }}>
          {formatWhen(s.createdAt)}
          {s.trackingId ? <span className="ml-1.5 font-mono text-[10.5px] text-[#9AA4B8]">#{String(s.trackingId).slice(-8)}</span> : null}
        </span>
        <span className="flex items-center gap-1 text-[15px] font-bold" style={{ color: NAVY }}>
          {inr(s.total)}
          <ChevronRight size={16} className="text-[#9AA4B8]" />
        </span>
      </div>
    </button>
  );
}

export default function ShipmentHistory() {
  const navigate = useNavigate();
  const [tab, setTab] = useState("all");
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await porterUserApi.listTrips({ page: 1, limit: 50 });
      const rows = (data.records || []).map(tripToShipment).filter(Boolean);
      setShipments(rows);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to load shipments");
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: shipments.length, active: 0, delivered: 0, cancelled: 0 };
    shipments.forEach((s) => {
      const b = tripBucket(s.statusRaw);
      if (c[b] != null && b !== "all") c[b] += 1;
    });
    return c;
  }, [shipments]);

  const filtered = useMemo(() => {
    if (tab === "all") return shipments;
    return shipments.filter((s) => tripBucket(s.statusRaw) === tab);
  }, [shipments, tab]);

  return (
    <div className="relative min-h-screen bg-[var(--app-bg,#F5F9FD)] pb-28">
      <div className="absolute inset-x-0 top-0 h-[132px] rounded-b-[28px]" style={{ backgroundColor: BLUE }} aria-hidden />

      <div className="relative mx-auto max-w-lg px-4 pt-4">
        {/* Header */}
        <header className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Go back"
            onClick={() => navigate(getPorterHomePath())}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95"
          >
            <ChevronLeft size={21} strokeWidth={2.4} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[19px] font-bold tracking-tight text-white">My shipments</h1>
            <p className="text-[12.5px] text-white/75">
              {loading
                ? "Loading…"
                : counts.all === 0
                  ? "Parcel delivery history"
                  : `${counts.all} ${counts.all === 1 ? "delivery" : "deliveries"} in total`}
            </p>
          </div>
        </header>

        {/* Tabs */}
        <div className={`mt-5 grid grid-cols-4 gap-1 rounded-2xl bg-[var(--app-surface,#FFFFFF)] p-1 ${cardShadow}`}>
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`flex items-center justify-center gap-1 rounded-xl py-2 text-[12px] font-semibold transition ${
                  active ? "text-white shadow-sm" : "text-[var(--app-muted,#5F6B85)]"
                }`}
                style={active ? { backgroundColor: BLUE } : undefined}
              >
                {t.label}
                {!loading && counts[t.id] > 0 ? (
                  <span
                    className={`min-w-[18px] rounded-full px-1 text-[10px] leading-[16px] ${
                      active ? "bg-white/25 text-white" : "bg-[#EEF2F8] text-[#5F6B85]"
                    }`}
                  >
                    {counts[t.id]}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* List */}
        <div className="mt-4 space-y-3">
          {loading ? (
            [0, 1, 2].map((i) => <div key={i} className={`h-[168px] animate-pulse rounded-[18px] bg-[var(--app-surface,#FFFFFF)] ${cardShadow}`} />)
          ) : filtered.length === 0 ? (
            <div className={`flex flex-col items-center rounded-[18px] bg-[var(--app-surface,#FFFFFF)] px-6 py-10 text-center ${cardShadow}`}>
              <img src="/porter/home/step-parcel.webp" alt="" className="h-20 w-20 object-contain mix-blend-multiply" />
              <p className="mt-3 text-[15px] font-bold" style={{ color: NAVY }}>
                {tab === "all" ? "No shipments yet" : `No ${TABS.find((t) => t.id === tab)?.label.toLowerCase()} shipments`}
              </p>
              <p className="mt-1 text-[12.5px]" style={{ color: MUTED }}>
                {tab === "all" ? "Your deliveries will show up here." : "Try another tab to see the rest."}
              </p>
              {tab === "all" ? (
                <button
                  type="button"
                  onClick={() => navigate(getPorterBookPath())}
                  className="mt-4 rounded-full px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-[0_8px_18px_rgba(18,87,245,0.30)]"
                  style={{ backgroundColor: BLUE }}
                >
                  Book a delivery
                </button>
              ) : null}
            </div>
          ) : (
            filtered.map((s) => (
              <ShipmentCard key={s.id} shipment={s} onOpen={() => navigate(getPorterShipmentDetailsPath(s.id))} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
