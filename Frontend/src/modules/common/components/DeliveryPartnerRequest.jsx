import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Loader2, Truck } from "lucide-react";
import { Button } from "@food/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog";
import { userAPI } from "@food/api";

/**
 * "Become a delivery partner" for the global profile: the onboarding form and the status
 * card for a request already sent. Same fields, rules and API calls as the Food profile's
 * version, kept here so the global page does not depend on the 3,000-line Food screen.
 *
 * The parent holds a ref and calls `start()` when the customer taps the row: it opens the
 * form for a first request, or the status card when one is already on file.
 */

const ROLE = "DELIVERY_BOY";

const EMPTY_FORM = {
  name: "",
  email: "",
  address: "",
  city: "",
  state: "",
  vehicleType: "bike",
  vehicleName: "",
  vehicleNumber: "",
  drivingLicenseNumber: "",
  panNumber: "",
  aadharNumber: "",
};

const inputClass =
  "w-full px-3 py-2 border border-gray-200 dark:border-gray-800 rounded-lg text-sm bg-white dark:bg-zinc-900 text-gray-950 dark:text-gray-50 focus:outline-none focus:ring-1 focus:ring-primary-orange focus:border-primary-orange transition-all";

const lettersOnly = (value) => value.replace(/[^a-zA-Z\s]/g, "");
const alphaNumUpper = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const formatAadhaar = (value) => value.replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");

function Field({ label, required, children }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
        {label} {required ? <span className="text-red-500">*</span> : null}
      </label>
      {children}
    </div>
  );
}

const STATUS_TEXT = {
  PENDING: {
    label: "Pending",
    chip: "bg-amber-100 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/30",
    note: "Your request is under review by our administration. You can edit the details or delete the request.",
    noteClass: "text-amber-600 dark:text-amber-400",
  },
  APPROVED: {
    label: "Approved",
    chip: "bg-emerald-100 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/30",
    note: "Congratulations! Your onboarding request has been approved and activated.",
    noteClass: "text-emerald-600 dark:text-emerald-400",
  },
  REJECTED: {
    label: "Rejected",
    chip: "bg-rose-100 dark:bg-rose-950/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/30",
    note: "Your request was rejected. You can delete this request to submit a new onboard application.",
    noteClass: "text-rose-600 dark:text-rose-400",
  },
};

const DeliveryPartnerRequest = forwardRef(function DeliveryPartnerRequest({ userProfile }, ref) {
  const [requests, setRequests] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const mine = requests.find((r) => r.role === ROLE) || null;

  const loadRequests = useCallback(async () => {
    try {
      const res = await userAPI.getMyRoleRequests();
      const list = res?.data?.data || res?.data || [];
      setRequests(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error("Error fetching my role requests:", err);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // Start from what we already know about the customer.
  useEffect(() => {
    if (!userProfile) return;
    setForm((prev) => ({
      ...prev,
      name: prev.name || userProfile.name || "",
      email: prev.email || userProfile.email || "",
    }));
  }, [userProfile]);

  useImperativeHandle(ref, () => ({
    start() {
      if (mine) {
        setStatusOpen(true);
      } else {
        setEditingId(null);
        setFormOpen(true);
      }
    },
  }), [mine]);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const edit = (request) => {
    const d = request.details || {};
    setEditingId(request._id || request.id);
    setForm({
      name: d.name || "",
      email: d.email || "",
      address: d.address || "",
      city: d.city || "",
      state: d.state || "",
      vehicleType: d.vehicleType || "bike",
      vehicleName: d.vehicleName || "",
      vehicleNumber: d.vehicleNumber || "",
      drivingLicenseNumber: d.drivingLicenseNumber || "",
      panNumber: d.panNumber || "",
      aadharNumber: d.aadharNumber || "",
    });
    setStatusOpen(false);
    setFormOpen(true);
  };

  const remove = async (request) => {
    if (!window.confirm("Are you sure you want to delete this role request?")) return;
    try {
      const res = await userAPI.deleteRoleRequest(request._id || request.id);
      if (res?.data?.success || res?.success) {
        toast.success("Role request deleted successfully!");
        setStatusOpen(false);
        loadRequests();
      } else {
        toast.error(res?.data?.message || "Failed to delete role request.");
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to delete role request.");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const aadhaar = form.aadharNumber.replace(/\s/g, "");
    const bicycle = form.vehicleType === "bicycle";
    const electric = form.vehicleType === "electric_bike";

    if (
      !form.name ||
      !form.address ||
      !form.city ||
      !form.state ||
      (!bicycle && !form.vehicleNumber) ||
      (!bicycle && !electric && !form.drivingLicenseNumber) ||
      !form.panNumber ||
      !aadhaar
    ) {
      toast.error("Please fill in all required fields.");
      return;
    }
    if (aadhaar.length !== 12) {
      toast.error("Aadhaar Number must be exactly 12 digits.");
      return;
    }

    setSubmitting(true);
    try {
      const details = {
        name: form.name,
        email: form.email,
        address: form.address,
        city: form.city,
        state: form.state,
        vehicleType: form.vehicleType,
        vehicleName: form.vehicleName,
        vehicleNumber: form.vehicleNumber,
        drivingLicenseNumber: form.drivingLicenseNumber,
        panNumber: form.panNumber,
        aadharNumber: aadhaar,
      };
      if (editingId) {
        await userAPI.updateRoleRequest(editingId, details);
        toast.success("Your delivery partner request was updated successfully!");
      } else {
        await userAPI.submitRoleRequest(ROLE, details);
        toast.success("Your delivery partner request was submitted successfully for approval!");
      }
      setEditingId(null);
      setFormOpen(false);
      loadRequests();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  const status = mine ? STATUS_TEXT[mine.status] : null;

  return (
    <>
      {/* Status of a request already sent */}
      <Dialog open={statusOpen} onOpenChange={setStatusOpen}>
        <DialogContent className="max-w-sm md:max-w-md w-[calc(100%-2rem)] rounded-2xl p-0 overflow-hidden bg-white dark:bg-[#1a1a1a] border-gray-200 dark:border-gray-800">
          <DialogHeader className="p-5 pb-3">
            <DialogTitle className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-primary-orange animate-pulse" />
              Request Submitted
            </DialogTitle>
            <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
              You have already submitted an onboarding request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-5 pb-5">
            {mine && status ? (
              <div className="p-4 rounded-xl border border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Role</span>
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">Delivery Partner</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Status</span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${status.chip}`}>{status.label}</span>
                </div>
                <p className={`text-xs font-medium ${status.noteClass}`}>{status.note}</p>
              </div>
            ) : null}
            <div className="flex flex-col gap-2 pt-2">
              {mine?.status === "PENDING" && (
                <Button onClick={() => edit(mine)} className="w-full rounded-xl bg-primary-orange hover:bg-primary-orange/95 text-white font-semibold">
                  Edit Request
                </Button>
              )}
              {["PENDING", "REJECTED"].includes(mine?.status) && (
                <Button
                  onClick={() => remove(mine)}
                  variant="outline"
                  className="w-full rounded-xl border-rose-200 dark:border-rose-950 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/20 hover:text-rose-700 font-semibold"
                >
                  Delete Request
                </Button>
              )}
              <Button
                onClick={() => setStatusOpen(false)}
                variant="outline"
                className="w-full rounded-xl border-gray-200 dark:border-gray-800 text-gray-700 dark:text-gray-300 font-semibold"
              >
                Close
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Onboarding form */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md md:max-w-lg w-[calc(100%-2rem)] max-h-[85vh] overflow-y-auto rounded-2xl p-0 bg-white dark:bg-[#1a1a1a] border-gray-200 dark:border-gray-800">
          <DialogHeader className="p-5 pb-3 border-b border-gray-100 dark:border-zinc-800">
            <DialogTitle className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Truck className="h-5 w-5 text-primary-orange" />
              Become as a Delivery Boy
            </DialogTitle>
            <DialogDescription className="text-xs text-gray-500 dark:text-gray-400">
              Submit your details to onboard as a delivery partner
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Full Name" required>
                <input required type="text" className={inputClass} placeholder="Your full name" value={form.name} onChange={(e) => set("name", lettersOnly(e.target.value))} />
              </Field>
              <Field label="Email" required>
                <input required type="email" className={inputClass} placeholder="delivery@email.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
            </div>

            <Field label="Address" required>
              <textarea required rows={2} className={inputClass} placeholder="Complete home address" value={form.address} onChange={(e) => set("address", e.target.value)} />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="City" required>
                <input required type="text" className={inputClass} placeholder="City" value={form.city} onChange={(e) => set("city", lettersOnly(e.target.value))} />
              </Field>
              <Field label="State" required>
                <input required type="text" className={inputClass} placeholder="State" value={form.state} onChange={(e) => set("state", lettersOnly(e.target.value))} />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Vehicle Type" required>
                <select className={inputClass} value={form.vehicleType} onChange={(e) => set("vehicleType", e.target.value)}>
                  <option value="bike">Bike</option>
                  <option value="scooter">Scooter</option>
                  <option value="bicycle">Bicycle</option>
                  <option value="electric_bike">Electric Bike</option>
                  <option value="car">Car</option>
                </select>
              </Field>
              <Field label="Vehicle Name/Model">
                <input type="text" className={inputClass} placeholder="E.g. Splendor, Activa" value={form.vehicleName} onChange={(e) => set("vehicleName", e.target.value)} />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Vehicle Number" required={form.vehicleType !== "bicycle"}>
                <input
                  required={form.vehicleType !== "bicycle"}
                  type="text"
                  className={inputClass}
                  placeholder="E.g. MH12AB1234"
                  value={form.vehicleNumber}
                  onChange={(e) => set("vehicleNumber", e.target.value.toUpperCase())}
                />
              </Field>
              <Field label="Driving License No" required={form.vehicleType !== "bicycle" && form.vehicleType !== "electric_bike"}>
                <input
                  required={form.vehicleType !== "bicycle" && form.vehicleType !== "electric_bike"}
                  type="text"
                  className={inputClass}
                  placeholder="E.g. MH1220110012345"
                  value={form.drivingLicenseNumber}
                  onChange={(e) => set("drivingLicenseNumber", alphaNumUpper(e.target.value))}
                />
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Field label="PAN Number" required>
                <input required type="text" className={inputClass} placeholder="ABCDE1234F" value={form.panNumber} onChange={(e) => set("panNumber", alphaNumUpper(e.target.value))} />
              </Field>
              <Field label="Aadhaar Number" required>
                <input required type="text" className={inputClass} placeholder="12 digits" value={form.aadharNumber} onChange={(e) => set("aadharNumber", formatAadhaar(e.target.value))} />
              </Field>
            </div>

            <div className="flex items-center gap-3 pt-3">
              <Button type="button" variant="outline" className="flex-1 rounded-xl text-sm" onClick={() => setFormOpen(false)} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" className="flex-1 rounded-xl text-sm bg-primary-orange hover:bg-primary-orange/95 text-white" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit Request"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
});

export default DeliveryPartnerRequest;
