import React, { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import { Bike, Car, Check, ChevronRight, Eye, IdCard, Lock, Package, ShieldCheck, Users } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import PhotoPicker from "../components/PhotoPicker";
import StickerDownloads from "../components/StickerDownloads";
import { Button, Card, ChoiceChips, Field, QrImage, QrUnderReview, SecurityShell, T, TextInput, TopBar, tagUnderReview } from "../components/ui";

const TYPES = [
  { value: "vehicle", title: "Vehicle", text: "Car, bike or scooter. Get alerts for wrong parking, lights on, towing or damage.", icon: Car, tint: "#E6EEF7", ink: "#1F4E85" },
  { value: "person", title: "Family member", text: "A child or elder. If someone finds them, they can alert you instantly.", icon: Users, tint: "#FBEADF", ink: "#9A4A16" },
  { value: "item", title: "Item or pet", text: "Bag, keys, wallet, gadget or your pet's collar.", icon: Package, tint: "#E7F2EA", ink: "#2C6B40" },
];

const VEHICLE_KINDS = [
  { value: "car", label: "Car", icon: Car },
  { value: "bike", label: "Bike", icon: Bike },
  { value: "scooter", label: "Scooter", icon: Bike },
  { value: "other", label: "Other" },
];
const RELATIONS = ["Son", "Daughter", "Mother", "Father", "Grandparent", "Other"].map((r) => ({ value: r, label: r }));
const ITEM_CATEGORIES = [
  { value: "pet", label: "Pet" },
  { value: "bag", label: "Bag" },
  { value: "keys", label: "Keys" },
  { value: "wallet", label: "Wallet" },
  { value: "gadget", label: "Gadget" },
  { value: "other", label: "Other" },
];

const initialForm = {
  label: "",
  photoUrl: "",
  vehicle: { kind: "car", plateNo: "", color: "", make: "", model: "" },
  person: { firstName: "", relation: "", notes: "" },
  item: { category: "pet", description: "" },
  guardianConsent: false,
};

const suggestLabel = (type, f) => {
  if (type === "vehicle") {
    const v = f.vehicle;
    const name = [v.color, v.model || v.make].filter(Boolean).join(" ");
    return name || (v.kind === "car" ? "My car" : v.kind === "bike" ? "My bike" : v.kind === "scooter" ? "My scooter" : "My vehicle");
  }
  if (type === "person") return f.person.firstName || "";
  return "";
};

export default function AddAsset() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const type = TYPES.some((t) => t.value === params.get("type")) ? params.get("type") : null;
  const [form, setForm] = useState(initialForm);
  const [labelTouched, setLabelTouched] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState(null);

  const set = (group, key, value) =>
    setForm((f) => (group ? { ...f, [group]: { ...f[group], [key]: value } } : { ...f, [key]: value }));

  const label = labelTouched ? form.label : suggestLabel(type, form);
  const meta = useMemo(() => TYPES.find((t) => t.value === type), [type]);

  const validate = () => {
    const e = {};
    if (!label.trim()) e.label = "Give it a name people will see when they scan";
    if (type === "vehicle" && form.vehicle.plateNo && !/^[A-Z0-9]{4,12}$/.test(form.vehicle.plateNo.replace(/[\s-]/g, ""))) e.plateNo = "Enter a valid number plate";
    if (type === "person") {
      if (!form.person.firstName.trim()) e.firstName = "First name is required";
      if (!form.guardianConsent) e.consent = "Please confirm you are the parent or guardian";
    }
    if (type === "item" && !label.trim()) e.label = "What is it called?";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      const body = { type, label: label.trim(), photoUrl: form.photoUrl || undefined };
      if (type === "vehicle") body.vehicle = { ...form.vehicle, plateNo: form.vehicle.plateNo.replace(/[\s-]/g, "").toUpperCase() };
      if (type === "person") {
        body.person = form.person;
        body.guardianConsent = true;
      }
      if (type === "item") body.item = form.item;
      const asset = await securityApi.createAsset(body);
      setCreated(asset);
      confetti({ particleCount: 80, spread: 70, origin: { y: 0.35 }, colors: ["#C9A04A", "#1C1A17", "#E8C27A"] });
    } catch (e) {
      toast.error(errorMessage(e, "Could not save. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  // ---------- Step 3: done ----------
  if (created) {
    return (
      <SecurityShell>
        <TopBar title="Your QR is ready" backTo="/security/tags" />
        <div className="px-4 pt-6 text-center">
          <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mx-auto w-fit">
            {tagUnderReview(created.tag) ? (
              <QrUnderReview tag={created.tag} size={220} />
            ) : (
              <QrImage svg={created.tag?.qrSvg} size={220} className="shadow-[0_10px_30px_rgba(28,26,23,0.12)]" />
            )}
          </motion.div>
          <p className="mt-4 text-[22px] font-extrabold" style={{ fontFamily: T.heading }}>
            {tagUnderReview(created.tag) ? `${created.label} is saved` : `${created.label} is protected`}
          </p>
          {tagUnderReview(created.tag) ? null : (
            <p className="mt-1 font-mono text-[14px] tracking-widest" style={{ color: T.inkSoft }}>
              {created.tag?.displayCode}
            </p>
          )}
          <p className="mx-auto mt-2 max-w-[320px] text-[13px] leading-relaxed" style={{ color: T.inkSoft }}>
            {tagUnderReview(created.tag)
              ? "Your QR is under review. We'll notify you once it's approved — then you can download and print the sticker."
              : "Print the sticker and attach it. Anyone who scans it can alert you — they never see your number."}
          </p>
        </div>
        {tagUnderReview(created.tag) ? null : (
          <div className="px-4 pt-6">
            <p className="mb-2 text-[13px] font-bold">Download & print</p>
            <StickerDownloads asset={created} />
          </div>
        )}
        <div className="flex gap-2 px-4 pt-5">
          <Button variant="outline" className="flex-1" onClick={() => { setCreated(null); setForm(initialForm); setLabelTouched(false); }}>
            Add another
          </Button>
          <Button className="flex-1" onClick={() => navigate(`/security/tags/${created.id}`, { replace: true })}>
            View tag
          </Button>
        </div>
      </SecurityShell>
    );
  }

  // ---------- Step 1: choose a type ----------
  if (!type) {
    return (
      <SecurityShell>
        <TopBar title="Protect something" subtitle="Step 1 of 2 · What are you adding?" backTo="/security/tags" />
        <div className="space-y-2.5 px-4 pt-4">
          {TYPES.map((t, i) => (
            <motion.div key={t.value} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Card onClick={() => setParams({ type: t.value })} className="flex items-center gap-4 p-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: t.tint, color: t.ink }}>
                  <t.icon size={26} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-bold" style={{ fontFamily: T.heading }}>{t.title}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>{t.text}</span>
                </span>
                <ChevronRight size={18} style={{ color: T.inkSoft }} />
              </Card>
            </motion.div>
          ))}
          <Card onClick={() => navigate("/security/drivers?invite=1")} className="flex items-center gap-4 p-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
              <IdCard size={26} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-bold" style={{ fontFamily: T.heading }}>Driver</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>
                Invite your hired driver. They get a verified pass and share live location on duty.
              </span>
            </span>
            <ChevronRight size={18} style={{ color: T.inkSoft }} />
          </Card>
        </div>
      </SecurityShell>
    );
  }

  // ---------- Step 2: details ----------
  return (
    <SecurityShell>
      <TopBar title={`Add ${meta.title.toLowerCase()}`} subtitle="Step 2 of 2 · A few details" onBack={() => setParams({})} />

      <AnimatePresence mode="wait">
        <motion.div key={type} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="space-y-5 px-4 pt-4">
          {type === "vehicle" ? (
            <>
              <Field label="Type" as="div">
                <ChoiceChips value={form.vehicle.kind} onChange={(v) => set("vehicle", "kind", v)} options={VEHICLE_KINDS} />
              </Field>
              <Field label="Number plate" optional hint="Private. Helps you tell vehicles apart." error={errors.plateNo}>
                <TextInput
                  value={form.vehicle.plateNo}
                  onChange={(e) => set("vehicle", "plateNo", e.target.value.toUpperCase())}
                  placeholder="MH 12 AB 1234"
                  autoCapitalize="characters"
                  className="font-mono tracking-wider"
                  maxLength={16}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Colour" optional>
                  <TextInput value={form.vehicle.color} onChange={(e) => set("vehicle", "color", e.target.value)} placeholder="White" maxLength={24} />
                </Field>
                <Field label="Model" optional>
                  <TextInput value={form.vehicle.model} onChange={(e) => set("vehicle", "model", e.target.value)} placeholder="Swift" maxLength={40} />
                </Field>
              </div>
            </>
          ) : null}

          {type === "person" ? (
            <>
              <Field label="First name" error={errors.firstName}>
                <TextInput value={form.person.firstName} onChange={(e) => set("person", "firstName", e.target.value)} placeholder="Aarav" maxLength={40} autoComplete="off" />
              </Field>
              <Field label="Relation" optional as="div">
                <ChoiceChips value={form.person.relation} onChange={(v) => set("person", "relation", v)} options={RELATIONS} />
              </Field>
              <Field label="Private notes" optional hint="Allergies, medical needs — for you only.">
                <TextInput value={form.person.notes} onChange={(e) => set("person", "notes", e.target.value)} placeholder="e.g. Asthma, carries inhaler" maxLength={200} />
              </Field>
            </>
          ) : null}

          {type === "item" ? (
            <>
              <Field label="What is it?" as="div">
                <ChoiceChips value={form.item.category} onChange={(v) => set("item", "category", v)} options={ITEM_CATEGORIES} />
              </Field>
              <Field label="Description" optional>
                <TextInput value={form.item.description} onChange={(e) => set("item", "description", e.target.value)} placeholder="Black backpack, brown Labrador…" maxLength={120} />
              </Field>
            </>
          ) : null}

          {/* Public label — explained clearly, it is the only thing a stranger sees */}
          <div className="rounded-[20px] p-4" style={{ backgroundColor: "#F3EFE8" }}>
            <Field
              label={
                <span className="flex items-center gap-1.5">
                  <Eye size={14} /> Name shown when scanned
                </span>
              }
              error={errors.label}
              hint={type === "person" ? "Use a first name or nickname. Never a full name or school." : "Something people can match, like “White Swift”."}
            >
              <TextInput
                value={label}
                onChange={(e) => {
                  setLabelTouched(true);
                  set(null, "label", e.target.value);
                }}
                placeholder={type === "item" ? "Bruno / Black backpack" : "Name"}
                maxLength={40}
              />
            </Field>
            <p className="mt-3 flex items-start gap-1.5 text-[12px] leading-snug" style={{ color: T.inkSoft }}>
              <Lock size={13} className="mt-0.5 shrink-0" />
              Your phone number, address and photos are never shown to the person who scans.
            </p>
          </div>

          <Field label="Photo" optional as="div">
            <PhotoPicker value={form.photoUrl} onChange={(url) => set(null, "photoUrl", url)} />
          </Field>

          {type === "person" ? (
            <button
              type="button"
              onClick={() => set(null, "guardianConsent", !form.guardianConsent)}
              className="flex w-full items-start gap-3 rounded-[18px] bg-white p-4 text-left"
              style={{ border: `1px solid ${errors.consent ? "#DC2626" : T.line}` }}
            >
              <span
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{ backgroundColor: form.guardianConsent ? T.ink : "#fff", border: `1.5px solid ${form.guardianConsent ? T.ink : "#CFC5B7"}` }}
              >
                {form.guardianConsent ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </span>
              <span className="text-[13px] leading-snug">
                I am this person's parent or legal guardian, and I consent to storing these details to help keep them safe.
                {errors.consent ? <span className="mt-1 block text-[12px] text-red-700">{errors.consent}</span> : null}
              </span>
            </button>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="sticky bottom-0 mt-6 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3" style={{ background: "linear-gradient(to top, var(--app-bg,#FBF8F3) 70%, transparent)" }}>
        <Button size="lg" className="w-full" icon={ShieldCheck} loading={saving} onClick={submit}>
          Create my QR
        </Button>
      </div>
    </SecurityShell>
  );
}
