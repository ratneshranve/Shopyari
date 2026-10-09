import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { FileText, Headphones, MapPin, Package, Phone, Scale, Star, Truck } from "lucide-react";
import { toast } from "sonner";
import PorterPage, {
  BLUE,
  MUTED,
  NAVY,
  STATUS_TONE,
  SectionTitle,
  card,
  outlineBtn,
  primaryBtn,
} from "../components/PorterPage";
import { PrimaryButton, StickyBar, inr } from "../components/ui";
import {
  getPorterInvoicePath,
  getPorterTrackingPath,
  getPorterFindingPartnerPath,
  getPorterPartnerAssignedPath,
  getPorterShipmentsPath,
} from "../utils/routes";
import { porterUserApi } from "../services/api";
import {
  TRACKING_TIMELINE,
  formatTripStatusLabel,
  isTripActive,
  trackingStageIndex,
  tripBucket,
  tripToShipment,
} from "../utils/tripShipment";
import { useBooking } from "../context/BookingContext";

const formatWhen = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
};

function InfoTile({ icon: Icon, label, value, capitalizeValue = true }) {
  return (
    <div className="rounded-xl bg-[var(--app-bg,#F5F9FD)] px-3 py-2.5">
      <Icon size={15} style={{ color: BLUE }} />
      <p className="mt-1.5 text-[11px]" style={{ color: MUTED }}>
        {label}
      </p>
      <p className={`truncate text-[13.5px] font-semibold ${capitalizeValue ? "capitalize" : ""}`} style={{ color: NAVY }}>
        {value || "—"}
      </p>
    </div>
  );
}

function Row({ label, value, strong, tone }) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <span className={strong ? "text-[14px] font-semibold" : "text-[13px]"} style={{ color: strong ? NAVY : MUTED }}>
        {label}
      </span>
      <span className={strong ? "text-[17px] font-bold" : "text-[13.5px] font-medium"} style={{ color: tone || NAVY }}>
        {value}
      </span>
    </div>
  );
}

export default function ShipmentDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { setActiveShipment } = useBooking();
  const [shipment, setShipment] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!id || id === "current") {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const trip = await porterUserApi.getTrip(id);
        if (cancelled) return;
        setShipment(tripToShipment(trip));
      } catch (err) {
        if (!cancelled) {
          toast.error(err?.response?.data?.message || "Shipment not found");
          setShipment(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const goBack = () => navigate(getPorterShipmentsPath());

  if (loading) {
    return (
      <PorterPage title="Shipment details" subtitle="Loading…" onBack={goBack}>
        <div className="space-y-3">
          {[150, 120, 96].map((h) => (
            <div key={h} className={`${card} animate-pulse`} style={{ height: h }} />
          ))}
        </div>
      </PorterPage>
    );
  }

  if (!shipment) {
    return (
      <PorterPage title="Shipment details" onBack={goBack}>
        <div className={`${card} flex flex-col items-center px-6 py-10 text-center`}>
          <img src="/porter/home/step-parcel.webp" alt="" className="h-20 w-20 object-contain mix-blend-multiply" />
          <p className="mt-3 text-[15px] font-bold" style={{ color: NAVY }}>
            Shipment not found
          </p>
          <p className="mt-1 text-[12.5px]" style={{ color: MUTED }}>
            It may have been removed, or the link is wrong.
          </p>
          <PrimaryButton className={`mt-5 ${primaryBtn}`} onClick={goBack}>
            Back to shipments
          </PrimaryButton>
        </div>
      </PorterPage>
    );
  }

  const bucket = tripBucket(shipment.statusRaw);
  const active = isTripActive(shipment.statusRaw);
  const isDelivered = shipment.status === "delivered";
  const isCancelled = bucket === "cancelled";
  const searching = ["quoted", "searching"].includes(shipment.statusRaw);
  const assigned = ["assigned", "en_route_pickup", "at_pickup", "in_transit", "at_drop"].includes(shipment.statusRaw);
  const stageIdx = trackingStageIndex(shipment.statusRaw);
  const progress = isDelivered ? 1 : searching || stageIdx < 0 ? 0 : (stageIdx + 1) / TRACKING_TIMELINE.length;
  const parcelLine = [shipment.weightKg > 0 ? `${shipment.weightKg} kg` : "", shipment.goodsTypeName].filter(Boolean).join(" · ");

  const openLive = () => {
    setActiveShipment({
      id: shipment.id,
      trackingId: shipment.trackingId,
      status: shipment.statusRaw,
      stage: shipment.stage,
      partner: shipment.partner,
      pickup: shipment.pickup,
      delivery: shipment.delivery,
      vehicle: shipment.vehicle,
      total: shipment.total,
      createdAt: shipment.createdAt,
      trip: shipment.trip,
    });
    try {
      sessionStorage.setItem("porter_active_trip_id", String(shipment.id));
    } catch {
      /* ignore */
    }
    if (searching) {
      navigate(getPorterFindingPartnerPath());
      return;
    }
    if (assigned) {
      navigate(getPorterPartnerAssignedPath());
      return;
    }
    navigate(getPorterTrackingPath());
  };

  const hasActions = active || isDelivered;

  return (
    <PorterPage
      title="Shipment details"
      subtitle={shipment.trackingId ? `#${shipment.trackingId}` : undefined}
      onBack={goBack}
      right={
        <button
          type="button"
          aria-label="Help and support"
          onClick={() => navigate("/profile/support")}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition active:scale-95"
        >
          <Headphones size={18} />
        </button>
      }
    >
      {/* Status */}
      <section className={`${card} p-4`}>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--app-primary-soft,#E8F0FE)]" style={{ color: BLUE }}>
            <Truck size={20} strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold capitalize leading-tight" style={{ color: NAVY }}>
              {formatTripStatusLabel(shipment.statusRaw)}
            </p>
            <p className="mt-0.5 truncate text-[12.5px]" style={{ color: MUTED }}>
              <span className="capitalize">{shipment.vehicle}</span>
              {parcelLine ? ` · ${parcelLine}` : ""}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_TONE[bucket] || STATUS_TONE.active}`}>
            {isDelivered ? "Delivered" : isCancelled ? "Cancelled" : "In progress"}
          </span>
        </div>

        {!isCancelled ? (
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--app-primary-soft,#E8F0FE)]">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${Math.max(progress, 0.04) * 100}%`, backgroundColor: isDelivered ? "#16A34A" : BLUE }}
              />
            </div>
            <p className="mt-1.5 text-[11.5px]" style={{ color: MUTED }}>
              {isDelivered
                ? `Delivered ${formatWhen(shipment.deliveredAt) || ""}`.trim()
                : searching
                  ? "Looking for a delivery partner"
                  : TRACKING_TIMELINE[Math.max(stageIdx, 0)]?.label}
            </p>
          </div>
        ) : shipment.cancelReason ? (
          <p className="mt-3 rounded-xl bg-[#FDECEC] px-3 py-2 text-[12.5px] text-[#B42318]">{shipment.cancelReason}</p>
        ) : null}

        <p className="mt-3 border-t border-[#EEF1F5] pt-2.5 text-[11.5px]" style={{ color: MUTED }}>
          Booked {formatWhen(shipment.createdAt)}
        </p>
      </section>

      {/* Route */}
      <SectionTitle>Route</SectionTitle>
      <section className={`${card} p-4`}>
        <div className="flex gap-3">
          {/* Dot plus a dashed line that stretches exactly to the drop pin below. */}
          <div className="flex w-3.5 flex-col items-center pt-1">
            <span className="h-3 w-3 shrink-0 rounded-full bg-[#16A34A] ring-4 ring-[#DDF4E3]" />
            <span className="mt-1.5 w-px flex-1 border-l border-dashed border-[#A9B4C8]" aria-hidden />
          </div>
          <div className="min-w-0 pb-4">
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: MUTED }}>
              Pickup
            </p>
            <p className="text-[13.5px] leading-snug" style={{ color: NAVY }}>
              {shipment.pickup.address}
            </p>
          </div>
        </div>
        <div className="flex gap-3">
          <span className="flex w-3.5 shrink-0 justify-center pt-0.5">
            <MapPin size={14} style={{ color: BLUE, fill: BLUE }} stroke="#FFFFFF" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: MUTED }}>
              Drop
            </p>
            <p className="text-[13.5px] leading-snug" style={{ color: NAVY }}>
              {shipment.delivery.address}
            </p>
          </div>
        </div>
      </section>

      {/* Partner */}
      {shipment.partner ? (
        <>
          <SectionTitle>Delivery partner</SectionTitle>
          <section className={`${card} flex items-center gap-3 p-4`}>
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--app-primary-soft,#E8F0FE)] text-[18px] font-bold"
              style={{ color: BLUE }}
            >
              {shipment.partner.photo ? (
                <img src={shipment.partner.photo} alt="" className="h-full w-full object-cover" />
              ) : (
                (shipment.partner.name || "P").charAt(0).toUpperCase()
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-semibold" style={{ color: NAVY }}>
                {shipment.partner.name}
              </p>
              <p className="text-[12px]" style={{ color: MUTED }}>
                {shipment.partner.vehicleNumber}
              </p>
              {shipment.rating ? (
                <p className="mt-0.5 flex items-center gap-1 text-[11.5px]" style={{ color: MUTED }}>
                  <Star size={12} className="fill-amber-400 text-amber-400" /> You rated {shipment.rating}/5
                </p>
              ) : null}
            </div>
            {shipment.partner.phone ? (
              <a
                href={`tel:${String(shipment.partner.phone).replace(/\s/g, "")}`}
                aria-label="Call partner"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: BLUE }}
              >
                <Phone size={17} />
              </a>
            ) : null}
          </section>
        </>
      ) : null}

      {/* Parcel */}
      <SectionTitle>Parcel</SectionTitle>
      <section className={`${card} grid grid-cols-3 gap-2 p-3`}>
        <InfoTile icon={Package} label="Goods" value={shipment.goodsTypeName} />
        <InfoTile icon={Scale} label="Weight" value={`${shipment.weightKg || 0} kg`} capitalizeValue={false} />
        <InfoTile icon={Truck} label="Vehicle" value={shipment.vehicle} />
      </section>

      {/* Payment */}
      <SectionTitle>Payment</SectionTitle>
      <section className={`${card} px-4 py-3`}>
        <Row label="Delivery fare" value={inr(shipment.fare)} />
        {shipment.discount > 0 ? <Row label="Discount" value={`−${inr(shipment.discount)}`} tone="#15803D" /> : null}
        <div className="my-1.5 border-t border-dashed border-[#E2E8F0]" />
        <Row label="Total" value={inr(shipment.total)} strong />
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-[var(--app-bg,#F5F9FD)] px-2.5 py-1 text-[11.5px] font-medium capitalize" style={{ color: NAVY }}>
            {shipment.paymentMethod}
          </span>
          {shipment.paymentStatus ? (
            <span
              className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium capitalize ${
                ["paid", "completed", "captured"].includes(String(shipment.paymentStatus).toLowerCase())
                  ? "bg-[#E7F7EC] text-[#15803D]"
                  : "bg-[#FFF4E5] text-[#B54708]"
              }`}
            >
              {shipment.paymentStatus}
            </span>
          ) : null}
        </div>
      </section>

      {hasActions ? (
        <StickyBar>
          <div className="mx-auto flex max-w-lg gap-2">
            {active ? (
              <PrimaryButton className={`flex-1 ${primaryBtn}`} onClick={openLive}>
                {searching ? "View search" : "Track parcel"}
              </PrimaryButton>
            ) : null}
            {isDelivered ? (
              <PrimaryButton variant="outline" className={`flex-1 ${outlineBtn}`} onClick={() => navigate(getPorterInvoicePath(shipment.id))}>
                <FileText className="h-4 w-4" />
                View invoice
              </PrimaryButton>
            ) : null}
          </div>
        </StickyBar>
      ) : null}
    </PorterPage>
  );
}
