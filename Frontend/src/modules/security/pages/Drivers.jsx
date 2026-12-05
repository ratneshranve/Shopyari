import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Car, ChevronRight, Clock, Copy, IdCard, MapPin, MessageCircle, Plus, QrCode, ScanLine, Send, Share2, UserPlus, X } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import BottomNav from "../components/BottomNav";
import QrScanner, { codeFromQrText } from "../components/QrScanner";
import { DriverAvatar, DriverStatus, inviteShareText, inviteShareUrl, timeLeft } from "../components/DriverBits";
import { Button, Card, ConfirmSheet, Empty, ErrorState, Field, ListSkeleton, QrImage, SecurityShell, Sheet, T, TextInput, TopBar } from "../components/ui";

const HOW = [
  { icon: ScanLine, text: "Scan your driver's personal QR, or type the 12-character code printed under it" },
  { icon: Send, text: "They get a request in their app and accept it — then they get a live, screenshot-proof pass" },
  { icon: MapPin, text: "You see their live location only while they're on duty" },
];

/** "7k2m9xpaq3td" → "7K2M-9XPA-Q3TD" while typing. */
const formatCodeInput = (raw) =>
  String(raw || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 12)
    .replace(/(.{4})(?=.)/g, "$1-");

export function VehiclePicker({ vehicles, value, onChange }) {
  if (!vehicles.length) {
    return (
      <p className="rounded-2xl bg-white p-3 text-[12.5px]" style={{ border: `1px dashed ${T.line}`, color: T.inkSoft }}>
        No vehicles yet. You can add one from My tags and link it later.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {vehicles.map((v) => {
        const on = value.includes(v.id);
        return (
          <button
            key={v.id}
            type="button"
            onClick={() => onChange(on ? value.filter((x) => x !== v.id) : [...value, v.id])}
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-medium transition active:scale-95"
            style={{ backgroundColor: on ? T.ink : "#fff", color: on ? "#fff" : T.ink, border: `1px solid ${on ? T.ink : T.line}` }}
          >
            <Car size={14} /> {v.label}
            {v.vehicle?.plateNo ? <span className="font-mono text-[11px] opacity-70">{v.vehicle.plateNo}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** The code, big and readable, with its QR and the ways to hand it over. */
function InviteCodeView({ invite }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite.displayCode);
      toast.success("Code copied");
    } catch {
      toast.error("Couldn't copy — read the code out instead");
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Driver code", text: inviteShareText(invite) });
        return;
      } catch {
        /* cancelled — fall through to nothing */
        return;
      }
    }
    copy();
  };

  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-[13px]" style={{ color: T.inkSoft }}>
        Give this code to <b style={{ color: T.ink }}>{invite.driverName}</b>
      </p>
      <button
        type="button"
        onClick={copy}
        className="mt-3 w-full rounded-[22px] px-4 py-5 transition active:scale-[0.99]"
        style={{ backgroundColor: T.ink }}
        aria-label={`Code ${invite.displayCode}, tap to copy`}
      >
        <span className="block font-mono text-[34px] font-bold tracking-[0.18em] text-[#E8C27A]">{invite.displayCode}</span>
        <span className="mt-1 flex items-center justify-center gap-1.5 text-[11.5px] text-white/60">
          <Copy size={12} /> Tap to copy
        </span>
      </button>

      <div className="mt-4 flex w-full items-center gap-3 rounded-[20px] bg-white p-3 text-left" style={{ border: `1px solid ${T.line}` }}>
        <QrImage svg={invite.qrSvg} size={132} />
        <p className="text-[12.5px] leading-snug" style={{ color: T.inkSoft }}>
          <b style={{ color: T.ink }}>Driver next to you?</b> They can scan this with their phone camera — the code fills in by itself.
        </p>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[12px]" style={{ color: T.inkSoft }}>
        <Clock size={12} /> Works once · {timeLeft(invite.expiresAt)}
      </p>

      <div className="mt-4 grid w-full grid-cols-2 gap-2">
        <a
          href={inviteShareUrl(invite)}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center gap-2 rounded-2xl text-[14px] font-semibold text-white"
          style={{ backgroundColor: "#16A34A" }}
        >
          <MessageCircle size={17} /> WhatsApp
        </a>
        <Button variant="outline" icon={Share2} onClick={share}>
          Share
        </Button>
      </div>
    </div>
  );
}

export default function Drivers() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { driverTick, refresh: refreshOverview } = useSecurity();
  const [data, setData] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [error, setError] = useState("");
  const [code, setCode] = useState("");
  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState(null); // the person behind the code
  const [vehicleAssetIds, setVehicleAssetIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [showing, setShowing] = useState(null); // a pending invite opened from the list
  const [cancelling, setCancelling] = useState(null);
  const [busy, setBusy] = useState(false);
  const inviteOpen = params.get("invite") === "1";

  const load = useCallback(async () => {
    try {
      setError("");
      const [d, v] = await Promise.all([securityApi.listDrivers(), securityApi.listAssets("vehicle")]);
      setData(d);
      setVehicles(v);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, driverTick]);

  const resetAdd = () => {
    setCode("");
    setScanning(false);
    setFound(null);
    setVehicleAssetIds([]);
  };

  const closeInvite = () => {
    setParams({}, { replace: true });
    resetAdd();
  };

  const lookup = useCallback(async (value) => {
    const raw = codeFromQrText(value);
    if (!raw) {
      toast.error("The code has 12 letters and numbers, like 7K2M-9XPA-Q3TD.");
      return;
    }
    setChecking(true);
    try {
      setFound(await securityApi.lookupDriver(raw));
      setCode(formatCodeInput(raw));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setChecking(false);
    }
  }, []);

  const onScanned = useCallback(
    (scanned) => {
      setScanning(false);
      lookup(scanned);
    },
    [lookup],
  );

  const sendRequest = async () => {
    setSaving(true);
    try {
      await securityApi.requestDriver(found.code, vehicleAssetIds);
      toast.success(`Request sent to ${found.name}. They'll be your driver once they accept.`);
      closeInvite();
      load();
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await securityApi.cancelInvite(cancelling.id);
      toast.success("Code cancelled — it no longer works");
      setCancelling(null);
      setShowing(null);
      load();
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const drivers = data?.drivers || [];
  const invites = data?.invites || [];

  return (
    <SecurityShell nav={<BottomNav />}>
      <TopBar
        title="Drivers"
        subtitle="Your hired drivers and their live location"
        backTo="/security"
        right={
          <button type="button" onClick={() => setParams({ invite: "1" })} className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white" style={{ backgroundColor: T.ink }}>
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="space-y-2.5 px-4 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <ListSkeleton rows={2} />
        ) : drivers.length === 0 && invites.length === 0 ? (
          <Empty
            icon={IdCard}
            title="No drivers yet"
            text="Scan your driver's personal QR or enter its code. They accept the request in their app and you're connected."
            action={
              <Button icon={UserPlus} onClick={() => setParams({ invite: "1" })}>
                Add a driver
              </Button>
            }
          />
        ) : (
          <>
            {drivers.map((d) => (
              <Card key={d.id} onClick={() => navigate(`/security/drivers/${d.id}`)} className="flex items-center gap-3 p-3.5">
                <div className="relative">
                  <DriverAvatar driver={d} size={50} />
                  {d.onDuty ? <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-white bg-green-600" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold">{d.driverName}</p>
                  <div className="mt-1">
                    <DriverStatus driver={d} />
                  </div>
                  {d.vehicles?.length ? (
                    <p className="mt-1 truncate text-[12px]" style={{ color: T.inkSoft }}>
                      <Car size={12} className="mr-1 inline" />
                      {d.vehicles.map((v) => v.label).join(", ")}
                    </p>
                  ) : null}
                </div>
                <ChevronRight size={18} style={{ color: T.inkSoft }} />
              </Card>
            ))}

            {invites.length ? (
              <p className="pt-2 text-[12px] font-bold uppercase tracking-wider" style={{ color: T.inkSoft }}>
                Waiting for code
              </p>
            ) : null}
            {invites.map((i) => (
              <Card key={i.id} onClick={() => setShowing(i)} className="flex items-center gap-3 p-3.5" style={{ borderStyle: "dashed" }}>
                <DriverAvatar driver={i} size={50} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold">{i.driverName}</p>
                  <p className="mt-0.5 font-mono text-[13px] font-semibold tracking-widest" style={{ color: T.goldDeep }}>
                    {i.displayCode}
                  </p>
                  <p className="text-[11.5px]" style={{ color: T.inkSoft }}>
                    Not entered yet · {timeLeft(i.expiresAt)}
                  </p>
                </div>
                <span className="text-[12.5px] font-semibold" style={{ color: T.goldDeep }}>
                  Show
                </span>
              </Card>
            ))}
          </>
        )}

        <Card className="mt-3 p-4">
          <p className="text-[14px] font-bold" style={{ fontFamily: T.heading }}>How it works</p>
          <div className="mt-3 space-y-3">
            {HOW.map((h) => (
              <div key={h.text} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
                  <h.icon size={15} />
                </span>
                <p className="pt-1.5 text-[13px] leading-snug">{h.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed" style={{ color: T.inkSoft }}>
            Drivers explicitly agree to location sharing, see a banner whenever it's on, and can stop at any time.
          </p>
        </Card>
      </div>

      {/* Add driver → enter or scan their personal QR → send request */}
      <Sheet
        open={inviteOpen}
        onClose={closeInvite}
        title={found ? "Send driver request" : "Add a driver"}
        footer={
          found ? (
            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={resetAdd}>
                Back
              </Button>
              <Button className="flex-1" icon={Send} loading={saving} disabled={Boolean(found.linkStatus)} onClick={sendRequest}>
                Send request
              </Button>
            </div>
          ) : scanning ? (
            <Button variant="outline" className="w-full" onClick={() => setScanning(false)}>
              Type the code instead
            </Button>
          ) : (
            <Button className="w-full" icon={UserPlus} loading={checking} onClick={() => lookup(code)}>
              Find driver
            </Button>
          )
        }
      >
        {found ? (
          <div className="space-y-4">
            <Card className="flex items-center gap-3 p-4">
              <DriverAvatar driver={{ driverName: found.name, photoUrl: found.photoUrl }} size={54} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-bold" style={{ fontFamily: T.heading }}>{found.name}</p>
                {found.phoneLast4 ? (
                  <p className="text-[13px]" style={{ color: T.inkSoft }}>Phone ••••••{found.phoneLast4}</p>
                ) : null}
                <p className="mt-0.5 flex items-center gap-1 font-mono text-[12.5px] font-semibold tracking-wider" style={{ color: T.goldDeep }}>
                  <QrCode size={13} /> {found.displayCode}
                </p>
              </div>
            </Card>
            {found.linkStatus ? (
              <p className="rounded-2xl p-3 text-[12.5px] leading-snug" style={{ backgroundColor: "#FEF3C7", color: "#92400E" }}>
                {found.linkStatus === "invited" ? "You've already sent this person a request. Waiting for them to accept." : "This person is already your driver."}
              </p>
            ) : (
              <>
                <Field label="Vehicles they drive" optional as="div">
                  <VehiclePicker vehicles={vehicles} value={vehicleAssetIds} onChange={setVehicleAssetIds} />
                </Field>
                <p className="rounded-2xl p-3 text-[12.5px] leading-snug" style={{ backgroundColor: "#F3EFE8", color: T.inkSoft }}>
                  Check this is the right person. They'll get a request in their app and become your driver only after they accept.
                </p>
              </>
            )}
          </div>
        ) : scanning ? (
          <QrScanner onCode={onScanned} />
        ) : (
          <div className="space-y-4">
            <Button variant="outline" className="w-full" icon={ScanLine} onClick={() => setScanning(true)}>
              Scan driver's QR
            </Button>
            <div className="flex items-center gap-3 text-[12px]" style={{ color: T.inkSoft }}>
              <span className="h-px flex-1" style={{ backgroundColor: T.line }} /> or enter the code <span className="h-px flex-1" style={{ backgroundColor: T.line }} />
            </div>
            <Field label="Driver's QR code" hint="The 12 letters and numbers printed under their personal QR">
              <TextInput
                value={code}
                onChange={(e) => setCode(formatCodeInput(e.target.value))}
                onKeyDown={(e) => e.key === "Enter" && lookup(code)}
                placeholder="7K2M-9XPA-Q3TD"
                className="font-mono tracking-[0.15em]"
                autoComplete="off"
                autoCapitalize="characters"
              />
            </Field>
          </div>
        )}
      </Sheet>

      {/* A pending code opened from the list */}
      <Sheet
        open={Boolean(showing)}
        onClose={() => setShowing(null)}
        title="Driver code"
        footer={
          <Button variant="ghost" className="w-full text-red-700" icon={X} onClick={() => setCancelling(showing)}>
            Cancel this code
          </Button>
        }
      >
        {showing ? <InviteCodeView invite={showing} /> : null}
      </Sheet>

      <ConfirmSheet
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title="Cancel this code?"
        text="It stops working straight away. You can create a new one anytime."
        confirmLabel="Cancel code"
        tone="danger"
        loading={busy}
        onConfirm={cancel}
      />
    </SecurityShell>
  );
}
