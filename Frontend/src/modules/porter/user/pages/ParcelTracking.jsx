import { getCompanyName } from "@/modules/common/utils/businessSettings";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Phone, Check, Loader2, MapPin, Copy, Wallet, Smartphone, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import PorterPage, { BLUE, MUTED, NAVY, STATUS_TONE, SectionTitle, card, outlineBtn, primaryBtn } from "../components/PorterPage";
import LiveTripMap from "../components/LiveTripMap";
import PorterLoadingTimer from "@/modules/DeliveryV2/components/modals/PorterLoadingPanel";
import { PrimaryButton, StickyBar } from "../components/ui";
import { useBooking } from "../context/BookingContext";
import {
  getPorterRatePath,
  getPorterInvoicePath,
  getPorterFindingPartnerPath,
  getPorterPartnerAssignedPath,
  getPorterHomePath,
  getPorterSosPath,
} from "../utils/routes";
import { porterUserApi } from "../services/api";
import { initRazorpayPayment } from "@food/utils/razorpay";
import { userAPI } from "@food/api";
import {
  TRACKING_TIMELINE,
  formatTripStatusLabel,
  mapPartnerFromTrip,
  trackingStageIndex,
} from "../utils/tripShipment";

const OTP_VISIBLE_STATUSES = new Set(["assigned", "en_route_pickup", "at_pickup"]);
const DROP_OTP_STATUSES = new Set(["at_drop", "awaiting_payment"]);

export default function ParcelTracking() {
  const navigate = useNavigate();
  const { activeShipment, setActiveShipment } = useBooking();
  const [loading, setLoading] = useState(!activeShipment?.trip);
  const tripId =
    activeShipment?.id
    || activeShipment?.trip?.id
    || (() => {
      try {
        return sessionStorage.getItem("porter_active_trip_id") || null;
      } catch {
        return null;
      }
    })();

  const [paymentBusy, setPaymentBusy] = useState(false);
  const trip = activeShipment?.trip;
  const partner = activeShipment?.partner;
  const status = activeShipment?.status || trip?.status || "";
  const stageIdx = trackingStageIndex(status);
  const delivered = status === "completed";
  const cancelled = String(status).startsWith("cancelled");
  const isLoading = status === "loading";
  const awaitingExtra = status === "awaiting_payment";
  const extraDue = Number(trip?.payment?.extraDue || 0);
  const paymentMethod = String(trip?.payment?.method || "").toLowerCase();
  const isCash = paymentMethod === "cash" || paymentMethod === "cod";
  const isPrepaid = ["wallet", "upi", "razorpay"].includes(paymentMethod);
  // Dues at drop: full COD fare, or prepaid loading overtime only
  const duesCleared = !(extraDue > 0.009);
  // Show wallet/online whenever money is still due (COD full fare or prepaid overtime).
  // Hide only when prepaid with nothing left to pay.
  const showUserPayOptions = awaitingExtra && !duesCleared;

  const applyTripUpdate = useCallback(
    (next) => {
      if (!next) return;
      const mapped = mapPartnerFromTrip(next);
      setActiveShipment((prev) => ({
        ...(prev || {}),
        id: next.id || prev?.id,
        trackingId: next.tripNumber || prev?.trackingId,
        status: next.status,
        stage: next.status,
        partner: mapped || prev?.partner || null,
        total: next.fare?.total ?? next.fareEstimateTotal ?? prev?.total,
        pickup: next.pickup || prev?.pickup,
        delivery: next.drop || prev?.delivery,
        trip: {
          ...next,
          // Keep drop OTP across payment-status polls that may omit it
          dropOtp: next.dropOtp || prev?.trip?.dropOtp,
          deliveryOtp: next.deliveryOtp || prev?.trip?.deliveryOtp,
        },
      }));
    },
    [setActiveShipment],
  );
  const dropOtp = useMemo(() => {
    const otp = String(trip?.dropOtp || "").trim();
    if (!otp || delivered || cancelled) return "";
    if (!DROP_OTP_STATUSES.has(String(status))) return "";
    return otp;
  }, [trip?.dropOtp, status, delivered, cancelled]);

  useEffect(() => {
    if (!tripId) {
      setLoading(false);
      return undefined;
    }
    let cancelledPoll = false;
    let timer = null;

    const load = async () => {
      try {
        const next = awaitingExtra
          ? await porterUserApi.getPaymentStatus(tripId)
          : await porterUserApi.getTrip(tripId);
        if (cancelledPoll || !next) return;

        applyTripUpdate(next);

        if (["quoted", "searching"].includes(next.status) && !next?.dispatch?.deliveryPartnerId) {
          navigate(getPorterFindingPartnerPath(), { replace: true });
          return;
        }
      } catch (err) {
        if (!cancelledPoll) {
          toast.error(err?.response?.data?.message || "Could not refresh tracking");
        }
      } finally {
        if (!cancelledPoll) setLoading(false);
      }
      if (!cancelledPoll && !delivered && !cancelled) {
        timer = setTimeout(load, awaitingExtra ? 3000 : 4000);
      }
    };

    load();
    return () => {
      cancelledPoll = true;
      if (timer) clearTimeout(timer);
    };
  }, [tripId, navigate, applyTripUpdate, delivered, cancelled, awaitingExtra]);

  const driverLocation = useMemo(() => {
    if (partner?.lastLat != null && partner?.lastLng != null) {
      return { lat: partner.lastLat, lng: partner.lastLng };
    }
    if (trip?.lastDriverLocation?.lat != null) {
      return {
        lat: trip.lastDriverLocation.lat,
        lng: trip.lastDriverLocation.lng,
      };
    }
    return null;
  }, [partner, trip]);

  const pickupOtp = useMemo(() => {
    const otp = String(
      trip?.deliveryOtp
      || partner?.pickupOtp
      || activeShipment?.partner?.pickupOtp
      || "",
    ).trim();
    if (!otp) return "";
    if (delivered || cancelled) return "";
    if (status && !OTP_VISIBLE_STATUSES.has(String(status))) return "";
    return otp;
  }, [trip, partner, activeShipment, status, delivered, cancelled]);

  const copyOtp = () => {
    if (!pickupOtp) return;
    navigator.clipboard?.writeText(pickupOtp);
    toast.success("OTP copied");
  };

  const handlePayWallet = async () => {
    if (!tripId || paymentBusy || !showUserPayOptions) return;
    try {
      setPaymentBusy(true);
      const next = await porterUserApi.payWithWallet(tripId);
      applyTripUpdate(next);
      toast.success("Paid with wallet");
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Wallet payment failed");
    } finally {
      setPaymentBusy(false);
    }
  };

  const handlePayOnline = async () => {
    if (!tripId || paymentBusy || !showUserPayOptions) return;
    try {
      setPaymentBusy(true);
      const data = await porterUserApi.createRazorpayOrder(tripId);
      const razorpay = data?.razorpay || data;
      const key = razorpay?.keyId || razorpay?.key;
      const orderId = razorpay?.orderId || razorpay?.order_id;
      const amount = razorpay?.amount;
      if (!key || !orderId || amount == null) {
        throw new Error("Invalid Razorpay order response");
      }

      let prefill = {};
      try {
        const userResponse = await userAPI.getProfile();
        const userInfo =
          userResponse?.data?.data?.user || userResponse?.data?.user || {};
        prefill = {
          name: userInfo.name || "",
          email: userInfo.email || "",
          contact: String(userInfo.phone || "").replace(/\D/g, "").slice(-10),
        };
      } catch {
        /* optional prefill */
      }

      await initRazorpayPayment({
        key,
        amount,
        currency: razorpay.currency || "INR",
        order_id: orderId,
        name: `${getCompanyName()} Porter`,
        description: `Porter fare · ${trip?.tripNumber || ""}`,
        prefill,
        notes: { type: "porter_trip_drop", tripId: String(tripId) },
        handler: async (response) => {
          try {
            const next = await porterUserApi.verifyRazorpayPayment(tripId, {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            applyTripUpdate(next);
            toast.success("Payment successful");
          } catch (error) {
            toast.error(
              error?.response?.data?.message || "Payment verification failed",
            );
          } finally {
            setPaymentBusy(false);
          }
        },
        onError: (error) => {
          toast.error(error?.description || "Payment failed");
          setPaymentBusy(false);
        },
        onClose: () => {
          setPaymentBusy(false);
        },
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || "Could not start payment");
      setPaymentBusy(false);
    }
  };

  if (!tripId) {
    return (
      <PorterPage title="Track parcel" onBack={() => navigate(getPorterHomePath())}>
        <div className={`${card} flex flex-col items-center px-6 py-10 text-center`}>
          <img src="/porter/home/step-track.webp" alt="" className="h-16 w-24 object-contain mix-blend-multiply" />
          <p className="mt-3 text-[15px] font-bold" style={{ color: NAVY }}>
            No active shipment
          </p>
          <p className="mt-1 text-[12.5px]" style={{ color: MUTED }}>
            Book a delivery and you can follow it live here.
          </p>
          <PrimaryButton className={`mt-5 ${primaryBtn}`} onClick={() => navigate(getPorterHomePath())}>
            Back to home
          </PrimaryButton>
        </div>
      </PorterPage>
    );
  }

  if (loading && !trip) {
    return (
      <PorterPage title="Track parcel" subtitle="Loading live tracking…" onBack={() => navigate(-1)}>
        <div className="space-y-3">
          <div className={`${card} h-[240px] animate-pulse`} />
          <div className={`${card} h-[88px] animate-pulse`} />
          <div className={`${card} h-[200px] animate-pulse`} />
        </div>
      </PorterPage>
    );
  }

  const phoneHref = partner?.phone
    ? `tel:${String(partner.phone).replace(/\s/g, "")}`
    : null;
  const liveLabel = delivered ? "Delivered" : cancelled ? "Cancelled" : "Live";
  const liveTone = delivered ? STATUS_TONE.delivered : cancelled ? STATUS_TONE.cancelled : STATUS_TONE.active;
  const tripRef = activeShipment?.trackingId || trip?.tripNumber;

  return (
    <PorterPage
      title="Track parcel"
      subtitle={tripRef ? `#${tripRef}` : "Live tracking"}
      onBack={() => navigate(-1)}
      right={
        <button
          type="button"
          onClick={() => navigate(getPorterSosPath())}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#F04438] px-3.5 text-[12.5px] font-bold text-white shadow-[0_6px_14px_rgba(240,68,56,0.35)] transition active:scale-95"
        >
          <ShieldAlert size={15} /> SOS
        </button>
      }
    >
      {/* Map with the live status under it */}
      <section className={`${card} overflow-hidden`}>
        <LiveTripMap
          pickup={trip?.pickup || activeShipment?.pickup}
          drop={trip?.drop || activeShipment?.delivery}
          driverLocation={driverLocation}
          height={230}
        />
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {!delivered && !cancelled ? (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ backgroundColor: BLUE }} />
            ) : null}
            <span
              className="relative inline-flex h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: delivered ? "#16A34A" : cancelled ? "#B42318" : BLUE }}
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: MUTED }}>
              Current status
            </p>
            <p className="truncate text-[15px] font-bold capitalize" style={{ color: NAVY }}>
              {formatTripStatusLabel(status)}
            </p>
          </div>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${liveTone}`}>{liveLabel}</span>
        </div>
      </section>

      {/* Partner */}
      {partner ? (
        <section className={`${card} mt-3 flex items-center gap-3 p-3.5`}>
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--app-primary-soft,#E8F0FE)] text-[17px] font-bold"
            style={{ color: BLUE }}
          >
            {partner.photo ? (
              <img src={partner.photo} alt="" className="h-full w-full object-cover" />
            ) : (
              (partner.name || "P").charAt(0).toUpperCase()
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-semibold" style={{ color: NAVY }}>
              {partner.name}
            </p>
            <p className="truncate text-[12px] capitalize" style={{ color: MUTED }}>
              {partner.vehicle} · {partner.vehicleNumber}
            </p>
          </div>
          {phoneHref ? (
            <a
              href={phoneHref}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
              style={{ backgroundColor: BLUE }}
              aria-label="Call partner"
            >
              <Phone size={17} />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => navigate(getPorterPartnerAssignedPath())}
              aria-label="Partner details"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--app-primary-soft,#E8F0FE)]"
              style={{ color: BLUE }}
            >
              <MapPin size={17} />
            </button>
          )}
        </section>
      ) : null}

      {isLoading && trip ? (
        <section className="mt-3">
          <PorterLoadingTimer trip={trip} />
          <p className="mt-2 text-center text-[12px]" style={{ color: MUTED }}>
            Your partner is loading the parcel. Overtime applies after the free window.
          </p>
        </section>
      ) : null}

      {/* Payment due at drop */}
      {awaitingExtra ? (
        <section className="mt-3 rounded-[18px] border border-[#FCD9A8] bg-[#FFF8EC] p-4">
          {!duesCleared ? (
            <>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B54708]">
                {isCash ? "Pay on delivery" : "Loading overtime due"}
              </p>
              <p className="mt-1 text-[26px] font-bold leading-none" style={{ color: NAVY }}>
                ₹{Math.round(extraDue)}
              </p>
              <p className="mt-2 text-[12.5px] leading-snug" style={{ color: MUTED }}>
                {isCash
                  ? "Pay online or from wallet, or share the drop OTP for cash / QR collection."
                  : "Pay the overtime online or from wallet, then share the drop OTP."}
              </p>
            </>
          ) : (
            <p className="text-[12.5px] leading-snug" style={{ color: MUTED }}>
              {isPrepaid
                ? "Trip is prepaid. Share the drop OTP so your partner can complete delivery."
                : "Payment received. Share the drop OTP so your partner can complete delivery."}
            </p>
          )}

          {dropOtp ? <OtpCard label="Drop OTP" otp={dropOtp} hint="Share this OTP with your partner at drop" /> : null}

          {showUserPayOptions ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={paymentBusy}
                onClick={handlePayWallet}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border bg-[var(--app-surface,#FFFFFF)] text-[13px] font-semibold disabled:opacity-50"
                style={{ color: BLUE, borderColor: "color-mix(in srgb, var(--app-primary, #1257F5) 30%, transparent)" }}
              >
                {paymentBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                Wallet
              </button>
              <button
                type="button"
                disabled={paymentBusy}
                onClick={handlePayOnline}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-[13px] font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: BLUE }}
              >
                {paymentBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
                Pay online
              </button>
            </div>
          ) : duesCleared ? (
            <p className="mt-3 rounded-xl bg-[#E7F7EC] px-3 py-2.5 text-center text-[12.5px] font-semibold text-[#15803D]">
              No balance due — waiting for partner to complete delivery
            </p>
          ) : null}
        </section>
      ) : null}

      {dropOtp && !awaitingExtra ? <OtpCard label="Drop OTP" otp={dropOtp} hint="Share this OTP with your partner at drop" /> : null}

      {pickupOtp ? (
        <OtpCard label="Pickup OTP" otp={pickupOtp} hint="Share this OTP only when handing over the parcel" onCopy={copyOtp} />
      ) : null}

      {/* Route */}
      {(trip?.pickup || trip?.drop) && (
        <>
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
                  {trip?.pickup?.address || "—"}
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
                  {trip?.drop?.address || "—"}
                </p>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Progress */}
      <SectionTitle>Shipment progress</SectionTitle>
      <section className={`${card} px-4 py-2`}>
        <ol>
          {TRACKING_TIMELINE.map((s, i) => {
            const done = stageIdx >= 0 && i < stageIdx;
            const current = stageIdx >= 0 && i === stageIdx;
            const reached = done || current;
            return (
              <li key={s.id} className="relative flex gap-3 py-2.5">
                {i < TRACKING_TIMELINE.length - 1 ? (
                  <span
                    className="absolute left-[13px] top-[36px] h-[calc(100%-24px)] w-0.5 rounded-full"
                    style={{ backgroundColor: done ? BLUE : "#E6EAF0" }}
                    aria-hidden
                  />
                ) : null}
                <motion.span
                  animate={current && !delivered ? { scale: [1, 1.1, 1] } : {}}
                  transition={{ duration: 1.5, repeat: current && !delivered ? Infinity : 0 }}
                  className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold"
                  style={
                    reached
                      ? { backgroundColor: BLUE, color: "var(--app-primary-contrast, #FFFFFF)" }
                      : { backgroundColor: "#EEF2F8", color: "#98A2B3" }
                  }
                >
                  {done || (current && delivered) ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
                </motion.span>
                <div className="pt-0.5">
                  <p
                    className={`text-[13.5px] ${current ? "font-semibold" : "font-medium"}`}
                    style={{ color: current ? BLUE : reached ? NAVY : "#98A2B3" }}
                  >
                    {s.label}
                  </p>
                  {current && !delivered ? (
                    <p className="text-[11.5px]" style={{ color: MUTED }}>
                      Updated just now
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {(Number(trip?.fare?.waiting) > 0 || Number(trip?.billableLoadingMin) > 0) && !isLoading && !awaitingExtra ? (
        <>
          <SectionTitle>Fare</SectionTitle>
          <section className={`${card} px-4 py-3 text-[13px]`} style={{ color: MUTED }}>
            <div className="flex justify-between py-1">
              <span>Base trip</span>
              <span style={{ color: NAVY }}>₹{Math.round(Number(trip?.fareEstimateTotal || 0))}</span>
            </div>
            <div className="flex justify-between py-1">
              <span>Loading overtime ({Number(trip?.billableLoadingMin || 0)} min)</span>
              <span style={{ color: NAVY }}>₹{Math.round(Number(trip?.fare?.waiting || 0))}</span>
            </div>
            <div
              className="mt-1 flex justify-between border-t border-dashed border-[#E2E8F0] pt-2 text-[14px] font-semibold"
              style={{ color: NAVY }}
            >
              <span>{String(trip?.payment?.method || "").toLowerCase() === "cash" ? "Pay on delivery" : "Total"}</span>
              <span>₹{Math.round(Number(trip?.fare?.total || activeShipment?.total || 0))}</span>
            </div>
          </section>
        </>
      ) : null}

      <StickyBar>
        <div className="mx-auto max-w-lg">
          {delivered ? (
            <div className="flex gap-2">
              <PrimaryButton variant="outline" className={`flex-1 ${outlineBtn}`} onClick={() => navigate(getPorterInvoicePath(tripId))}>
                View invoice
              </PrimaryButton>
              <PrimaryButton className={`flex-1 ${primaryBtn}`} onClick={() => navigate(getPorterRatePath())}>
                Rate delivery
              </PrimaryButton>
            </div>
          ) : cancelled ? (
            <PrimaryButton className={primaryBtn} onClick={() => navigate(getPorterHomePath())}>
              Book again
            </PrimaryButton>
          ) : showUserPayOptions ? (
            <div className="grid grid-cols-2 gap-2">
              <PrimaryButton variant="outline" className={`flex-1 ${outlineBtn}`} disabled={paymentBusy} onClick={handlePayWallet}>
                {paymentBusy ? "Paying…" : "Pay wallet"}
              </PrimaryButton>
              <PrimaryButton className={`flex-1 ${primaryBtn}`} disabled={paymentBusy} onClick={handlePayOnline}>
                {paymentBusy ? "Paying…" : "Pay online"}
              </PrimaryButton>
            </div>
          ) : awaitingExtra ? (
            <PrimaryButton variant="outline" className={outlineBtn} onClick={() => navigate(getPorterPartnerAssignedPath())}>
              {dropOtp ? `Drop OTP ${dropOtp}` : duesCleared ? "Share OTP with partner" : "Waiting for partner"}
            </PrimaryButton>
          ) : (
            <PrimaryButton variant="outline" className={outlineBtn} onClick={() => navigate(getPorterPartnerAssignedPath())}>
              Partner details
            </PrimaryButton>
          )}
        </div>
      </StickyBar>
    </PorterPage>
  );
}

/** Large OTP box shown to the customer for pickup / drop handover. */
function OtpCard({ label, otp, hint, onCopy }) {
  return (
    <section
      className="mt-3 rounded-[18px] border-2 border-dashed bg-[var(--app-surface,#FFFFFF)] p-4 text-center"
      style={{ borderColor: "color-mix(in srgb, var(--app-primary, #1257F5) 35%, transparent)" }}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: BLUE }}>
        {label}
      </p>
      <div className="mt-1 flex items-center justify-center gap-2">
        <span className="font-mono text-[30px] font-bold tracking-[0.3em]" style={{ color: NAVY }}>
          {otp}
        </span>
        {onCopy ? (
          <button
            type="button"
            onClick={onCopy}
            aria-label="Copy OTP"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--app-primary-soft,#E8F0FE)]"
            style={{ color: BLUE }}
          >
            <Copy className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <p className="mt-1.5 text-[11.5px]" style={{ color: MUTED }}>
        {hint}
      </p>
    </section>
  );
}
