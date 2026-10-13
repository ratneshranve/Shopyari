import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useLocation as useAppLocation } from "@food/hooks/useLocation";
import { initRazorpayPayment } from "@food/utils/razorpay";
import amcApi from "../services/api";
import { ConstructionPageShell, ConstructionPageHeader } from "@/modules/construction/user/components/ui";
import SiteLocationPicker from "@/modules/construction/shared/SiteLocationPicker";
import { serviceIcon, tierTheme } from "../../shared/serviceIcons";

const HOME_PATH = "/amc";

const labelClass = "mb-1 block text-sm font-medium text-gray-700";
const inputClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary";
const primaryButton =
  "inline-flex items-center justify-center rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-primary-hover disabled:opacity-50";

const PROPERTY_TYPES = ["Flat / Apartment", "Independent house", "Villa", "Row house", "Duplex", "Other"];

/**
 * The id of a booking that was saved but not paid for, so a refresh does not lose it.
 * Separate from Construction's keys: a customer with both pending must not have either overwrite the other.
 */
const PENDING_KEY = "amc_pending_request";
const rememberPending = (id) => {
  try {
    if (id) sessionStorage.setItem(PENDING_KEY, id);
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage unavailable — the booking still works, it just is not restored on refresh */
  }
};
const recallPending = () => {
  try {
    return sessionStorage.getItem(PENDING_KEY);
  } catch {
    return null;
  }
};

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

/**
 * Book an AMC plan: describe the property, pay the inspection visit fee, and the request
 * goes to contractors near the property. The first to accept visits, reports back, and the
 * office then quotes the yearly amount. The server owns every figure; this page shows a preview.
 */
export default function AmcBooking() {
  const { packageId } = useParams();
  const navigate = useNavigate();
  const { location } = useAppLocation();

  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState(null);
  const [propertyType, setPropertyType] = useState("");
  const [area, setArea] = useState("");
  const [floors, setFloors] = useState("");
  const [info, setInfo] = useState({
    name: "", phone: "", city: "", area: "", address: "", lat: null, lng: null,
    state: "", pincode: "", landmark: "", startDate: "Next 30 Days", notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [mapAvailable, setMapAvailable] = useState(null);
  const [pending, setPending] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [sent, setSent] = useState(null);

  useEffect(() => {
    let cancelled = false;
    amcApi
      .getPackages()
      .then((rows) => { if (!cancelled) setPlan(rows.find((p) => p.id === packageId) || null); })
      .catch((e) => { if (!cancelled) toast.error(e?.response?.data?.message || "Could not load this plan"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [packageId]);

  // Coming back to an unpaid booking after a refresh: pick up where they left off.
  useEffect(() => {
    const id = recallPending();
    if (!id) return;
    amcApi
      .getPackageRequestPayment(id)
      .then(({ request }) => setPending(request))
      .catch(() => rememberPending(null));
  }, []);

  useEffect(() => {
    if (location?.city) setInfo((c) => (c.city ? c : { ...c, city: location.city }));
  }, [location?.city]);

  const handlePick = (place) => {
    setInfo((c) => ({
      ...c,
      address: place.address || c.address,
      lat: place.lat,
      lng: place.lng,
      city: place.city || c.city,
      area: place.area || c.area,
      state: place.state || c.state,
      pincode: place.pincode || c.pincode,
    }));
  };

  const visitingFee = plan?.visitingFee || 0;
  const areaPerFloor = Number(area) || 0;
  const floorCount = Number(floors) || 0;

  const verifyPayment = async (requestId, response) => {
    setVerifying(true);
    try {
      const request = await amcApi.verifyPackageRequestPayment(requestId, {
        razorpayOrderId: response.razorpay_order_id,
        razorpayPaymentId: response.razorpay_payment_id,
        razorpaySignature: response.razorpay_signature,
      });
      setPending(null);
      rememberPending(null);
      setSent(request);
      window.scrollTo?.(0, 0);
    } catch (error) {
      toast.error(
        error?.response?.data?.message ||
          "We could not confirm your payment yet. If money was deducted it will be confirmed shortly.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const openCheckout = async (request, razorpay) => {
    setPending(request);
    rememberPending(request.id);
    await initRazorpayPayment({
      key: razorpay.key,
      amount: razorpay.amount,
      currency: razorpay.currency,
      order_id: razorpay.orderId,
      name: razorpay.name,
      description: razorpay.description,
      notes: razorpay.notes,
      prefill: { name: info.name.trim(), contact: info.phone.trim() },
      handler: (response) => verifyPayment(request.id, response),
      onError: (error) => toast.error(error?.description || "Payment failed. You can try again."),
      onClose: () => toast("Payment not completed. Your request is saved — you can pay whenever you are ready."),
    });
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const city = info.city.trim();
    if (!info.name.trim() || !info.phone.trim()) {
      toast.error("Please enter your name and contact phone number.");
      return;
    }
    if (!propertyType) {
      toast.error("Choose the type of property.");
      document.getElementById("propertyType")?.focus();
      return;
    }
    if (areaPerFloor < 100) {
      toast.error("Enter the built-up area per floor (at least 100 sq.ft).");
      document.getElementById("area")?.focus();
      return;
    }
    if (floorCount < 1) {
      toast.error("Choose the number of floors.");
      document.getElementById("floors")?.focus();
      return;
    }
    const hasPin = Number.isFinite(info.lat) && Number.isFinite(info.lng);
    if (mapAvailable !== false && !hasPin) {
      toast.error("Search the property address and pin the exact spot on the map.");
      document.getElementById("site-location")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (mapAvailable === false && !info.address.trim()) {
      toast.error("Please type the full property address.");
      return;
    }
    if (!city) {
      toast.error("Please enter the city.");
      return;
    }
    setSubmitting(true);
    try {
      const { request, razorpay } = await amcApi.createPackageRequest({
        amcPackageId: plan.id,
        propertyType,
        contact: { name: info.name.trim(), phone: info.phone.trim() },
        city,
        area: info.area.trim(),
        address: info.address.trim(),
        landmark: info.landmark.trim(),
        state: info.state.trim(),
        pincode: info.pincode.trim(),
        location: hasPin ? { lat: info.lat, lng: info.lng } : null,
        areaPerFloor,
        floors: floorCount,
        startWindow: info.startDate,
        notes: info.notes.trim(),
      });
      if (razorpay) {
        await openCheckout(request, razorpay);
      } else {
        setSent(request);
        window.scrollTo?.(0, 0);
      }
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not send your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePayPending = async () => {
    setSubmitting(true);
    try {
      const { request, razorpay } = await amcApi.getPackageRequestPayment(pending.id);
      await openCheckout(request, razorpay);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Could not open the payment. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Book inspection" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5"><p className="text-sm text-gray-500">Loading…</p></div>
      </ConstructionPageShell>
    );
  }

  // Complete: paid (or free) and out with contractors.
  if (sent) {
    const city = sent.site?.city || info.city.trim();
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Request sent" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5">
          <h1 className="text-lg font-semibold text-gray-900">Request {sent.reference} received</h1>
          {sent.visitingFee > 0 ? (
            <p className="mt-2 text-sm text-gray-600">Payment of {rupees(sent.visitingFee)} received. Thank you.</p>
          ) : null}
          <p className="mt-2 text-sm text-gray-600">
            {sent.noContractorsYet
              ? `We do not have a contractor listed in ${city} yet. Our team has been alerted and will contact you.`
              : sent.sentToContractors
                ? `Your request has been sent to contractors near ${city}. We will let you know when one accepts it.`
                : "Our team will contact you shortly."}
          </p>
          <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-4 text-sm">
            <div className="flex justify-between text-gray-600"><span>Plan</span><span>{sent.package?.name}</span></div>
            <div className="mt-1 flex justify-between text-gray-600">
              <span>Property</span><span>{sent.site?.propertyType || "—"}</span>
            </div>
            <div className="mt-3 flex justify-between border-t border-gray-200 pt-3 font-semibold text-gray-900">
              <span>Yearly plan price</span>
              <span>{sent.estimatedCost != null ? `from ${rupees(sent.estimatedCost)}` : "Quoted after inspection"}</span>
            </div>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            After the inspection we send you the final yearly amount to accept. Nothing more is charged until you do.
          </p>
          {sent.id ? (
            <button type="button" onClick={() => navigate(`/amc/visits/${sent.id}`)} className={`${primaryButton} mt-5`}>
              Track my inspection
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => navigate(HOME_PATH)}
            className="mt-3 w-full rounded-md border border-gray-300 py-2.5 text-sm font-semibold text-gray-700"
          >
            Back to AMC plans
          </button>
        </div>
      </ConstructionPageShell>
    );
  }

  // Saved but not paid: the booking exists, contractors have not been asked yet.
  if (pending) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Complete payment" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5">
          <h1 className="text-lg font-semibold text-gray-900">Pay the visiting fee</h1>
          <p className="mt-2 text-sm text-gray-600">
            Your request {pending.reference} for {pending.package?.name} is saved. It will be sent to
            contractors near {pending.site?.city} as soon as the {rupees(pending.visitingFee)} visiting fee is paid.
          </p>
          <button
            type="button"
            onClick={handlePayPending}
            disabled={submitting || verifying}
            className={`${primaryButton} mt-5 w-full sm:w-auto`}
          >
            {verifying ? "Confirming payment…" : `Pay ${rupees(pending.visitingFee)}`}
          </button>
          <p className="mt-3 text-xs text-gray-500">
            Paid already? It can take a moment to confirm. Your request is sent automatically once it does.
          </p>
        </div>
      </ConstructionPageShell>
    );
  }

  if (!plan) {
    return (
      <ConstructionPageShell showBottomNav={false}>
        <ConstructionPageHeader title="Book inspection" backTo={HOME_PATH} />
        <div className="mx-auto w-full max-w-xl px-4 py-5">
          <h1 className="text-base font-semibold text-gray-900">This plan is no longer available</h1>
          <p className="mt-1 text-sm text-gray-500">It may have been removed or replaced. You can pick from the current plans.</p>
          <button type="button" onClick={() => navigate(HOME_PATH)} className={`${primaryButton} mt-4`}>
            View AMC plans
          </button>
        </div>
      </ConstructionPageShell>
    );
  }

  const theme = tierTheme(plan.tier);

  return (
    <ConstructionPageShell showBottomNav={false}>
      <ConstructionPageHeader title="Book inspection" backTo={HOME_PATH} />

      <div className="mx-auto w-full max-w-xl px-4 py-5">
        <div className={`rounded-2xl bg-gradient-to-br ${theme.head} p-4 text-white`}>
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-white/80">{theme.label} plan</p>
          <h1 className="mt-1 text-lg font-extrabold">{plan.name}</h1>
          <p className="mt-1 text-xs font-medium text-white/85">
            {plan.durationMonths} months cover ·{" "}
            {plan.price != null ? `from ${rupees(plan.price)}/yr` : "priced after inspection"}
          </p>
          {plan.services.length ? (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {plan.services.map((s) => {
                const Icon = serviceIcon(s.icon);
                return (
                  <li key={s.id} className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold">
                    <Icon className="h-3 w-3" /> {s.name}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="propertyType" className={labelClass}>
                Property type <span className="text-red-500">*</span>
              </label>
              <select
                id="propertyType"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className={inputClass}
                required
              >
                <option value="" disabled>Select property type</option>
                {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="area" className={labelClass}>Built-up area per floor (sq.ft)</label>
              <input
                id="area"
                type="number"
                min="100"
                max="100000"
                inputMode="numeric"
                placeholder="e.g. 1000"
                value={area}
                onChange={(e) => setArea(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <div>
              <label htmlFor="floors" className={labelClass}>Number of floors</label>
              <select
                id="floors"
                value={floors}
                onChange={(e) => setFloors(e.target.value === "" ? "" : Number(e.target.value))}
                className={inputClass}
                required
              >
                <option value="" disabled>Select</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 1 ? "1 (single floor)" : `${n} floors`}</option>)}
              </select>
            </div>
          </div>

          {/* Visiting fee: what is charged now. The yearly amount is quoted after the visit. */}
          <div className="rounded-md border border-gray-200 p-4 text-sm">
            <div className="flex justify-between font-medium text-gray-900">
              <span>Inspection visit fee</span>
              <span>{visitingFee > 0 ? rupees(visitingFee) : "Free"}</span>
            </div>
            <p className="mt-1 flex items-start gap-1.5 text-xs text-gray-500">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {visitingFee > 0
                ? "Paid now. Your request is sent to contractors near your property once the payment is confirmed. The yearly amount is quoted after the inspection."
                : "There is no charge for the inspection. Your request is sent to contractors near your property straight away."}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="name" className={labelClass}>Full name <span className="text-red-500">*</span></label>
              <input id="name" type="text" value={info.name} onChange={(e) => setInfo((c) => ({ ...c, name: e.target.value }))} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="phone" className={labelClass}>Mobile number <span className="text-red-500">*</span></label>
              <input id="phone" type="tel" value={info.phone} onChange={(e) => setInfo((c) => ({ ...c, phone: e.target.value }))} className={inputClass} required />
            </div>

            <div id="site-location" className="sm:col-span-2">
              <span className={labelClass}>Property location <span className="text-red-500">*</span></span>
              <SiteLocationPicker
                value={{ address: info.address, lat: info.lat, lng: info.lng }}
                onPick={handlePick}
                onAvailability={setMapAvailable}
                disabled={submitting || verifying}
              />
            </div>

            {mapAvailable === false ? (
              <div className="sm:col-span-2">
                <label htmlFor="address" className={labelClass}>Full property address <span className="text-red-500">*</span></label>
                <textarea
                  id="address"
                  rows={2}
                  placeholder="House / flat number, street, locality"
                  value={info.address}
                  onChange={(e) => setInfo((c) => ({ ...c, address: e.target.value }))}
                  className={inputClass}
                />
              </div>
            ) : null}

            <div className="sm:col-span-2">
              <label htmlFor="landmark" className={labelClass}>Flat / house number or landmark</label>
              <input
                id="landmark"
                type="text"
                placeholder="Optional, e.g. Flat 302, near the temple"
                value={info.landmark}
                onChange={(e) => setInfo((c) => ({ ...c, landmark: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="city" className={labelClass}>City <span className="text-red-500">*</span></label>
              <input id="city" type="text" placeholder="e.g. Indore" value={info.city} onChange={(e) => setInfo((c) => ({ ...c, city: e.target.value }))} className={inputClass} required />
            </div>
            <div>
              <label htmlFor="locality" className={labelClass}>Area / locality</label>
              <input id="locality" type="text" placeholder="e.g. Vijay Nagar" value={info.area} onChange={(e) => setInfo((c) => ({ ...c, area: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label htmlFor="pincode" className={labelClass}>Pincode</label>
              <input
                id="pincode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6 digits"
                value={info.pincode}
                onChange={(e) => setInfo((c) => ({ ...c, pincode: e.target.value.replace(/\D/g, "") }))}
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="state" className={labelClass}>State</label>
              <input id="state" type="text" value={info.state} onChange={(e) => setInfo((c) => ({ ...c, state: e.target.value }))} className={inputClass} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="startDate" className={labelClass}>When should the plan start?</label>
              <select id="startDate" value={info.startDate} onChange={(e) => setInfo((c) => ({ ...c, startDate: e.target.value }))} className={inputClass}>
                <option value="Immediately">Immediately</option>
                <option value="Next 30 Days">Within 30 days</option>
                <option value="Within 3 Months">Within 3 months</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="notes" className={labelClass}>Problems you already know about</label>
            <textarea
              id="notes"
              rows={3}
              placeholder="e.g. seepage on the bedroom wall, loose tap in the kitchen (optional)"
              value={info.notes}
              onChange={(e) => setInfo((c) => ({ ...c, notes: e.target.value }))}
              className={inputClass}
            />
          </div>

          <button type="submit" disabled={submitting || verifying} className={`${primaryButton} w-full`}>
            {submitting || verifying
              ? "Please wait…"
              : visitingFee > 0
                ? `Pay ${rupees(visitingFee)} & send request`
                : "Send request"}
          </button>
        </form>
      </div>
    </ConstructionPageShell>
  );
}
