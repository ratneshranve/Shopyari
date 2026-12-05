import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Car, Check, Eye, IdCard, LogOut, MapPin, Power, QrCode, ShieldCheck, Signal, X } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurityEvents } from "../services/socket";
import { useDutyTracker } from "../hooks/useDutyTracker";
import JoinWithCode from "../components/JoinWithCode";
import { Button, Card, ChoiceChips, ConfirmSheet, Empty, ErrorState, ListSkeleton, SecurityShell, T, TopBar, timeAgo } from "../components/ui";

const CONSENT_POINTS = [
  { icon: MapPin, text: "Your live location is shared with this employer only while you are on duty." },
  { icon: Eye, text: "A banner is always shown on your screen while sharing is on." },
  { icon: Power, text: "You can end duty or leave at any time. Trips are deleted after 30 days." },
];

export default function DriverMode() {
  const navigate = useNavigate();
  // Old invite links (/security/driver?code=…) still work; new drivers are added by the owner scanning their QR.
  const [params] = useSearchParams();
  const legacyCode = Boolean(params.get("code"));
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState({});
  const [busy, setBusy] = useState("");
  const [vehicleFor, setVehicleFor] = useState({});
  const [leaving, setLeaving] = useState(null);
  const [, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setError("");
      setData(await securityApi.myLinks());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  useSecurityEvents({
    "security:duty-changed": () => load(),
    "security:link-ended": () => {
      toast("Your employer removed you. Location sharing has stopped.");
      load();
    },
    "security:driver-invite": () => load(),
  });

  const links = data?.links || [];
  const onDutyLink = links.find((l) => l.onDuty);
  const tracker = useDutyTracker(Boolean(onDutyLink));

  const accept = async (link) => {
    setBusy(link.id);
    try {
      await securityApi.acceptLink(link.id, data.consentVersion);
      toast.success("You're linked. Start duty whenever you begin driving.");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const startDuty = async (link) => {
    setBusy(link.id);
    try {
      // Ask for location before telling the owner we're on duty.
      await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000 }),
      );
    } catch (e) {
      setBusy("");
      toast.error(e?.code === 1 ? "Please allow location access to go on duty." : "Couldn't get your location. Try again outdoors.");
      return;
    }
    try {
      const vehicleId = vehicleFor[link.id] || (link.vehicles.length === 1 ? link.vehicles[0].id : null);
      await securityApi.startDuty(link.id, vehicleId);
      toast.success("You're on duty");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const stopDuty = async () => {
    setBusy("stop");
    try {
      await securityApi.stopDuty();
      toast.success("Off duty. Location sharing stopped.");
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };

  const leave = async () => {
    setBusy("leave");
    try {
      await securityApi.exitLink(leaving.id);
      toast.success(leaving.status === "invited" ? "Invite declined" : "You've left. Nothing is shared anymore.");
      setLeaving(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy("");
    }
  };

  return (
    <SecurityShell>
      <TopBar title="Driver mode" subtitle="For drivers employed through QR Security" backTo="/security" />

      {/* Transparency banner — always visible while location is shared */}
      {onDutyLink ? (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="sticky top-[65px] z-30 mx-4 mt-3 rounded-[18px] px-4 py-3 text-white shadow-lg" style={{ backgroundColor: tracker.status === "error" ? "#92400E" : "#166534" }}>
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-300 opacity-70" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-green-300" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-bold">
                {tracker.status === "error" ? "On duty — location not reaching your employer" : `Sharing location with ${onDutyLink.owner?.name}'s family`}
              </p>
              <p className="text-[11.5px] text-white/80">
                {tracker.status === "error"
                  ? tracker.error
                  : tracker.lastSentAt
                    ? `Last sent ${timeAgo(tracker.lastSentAt)}${tracker.accuracy ? ` · ±${tracker.accuracy} m` : ""}${tracker.buffered ? ` · ${tracker.buffered} waiting for signal` : ""}`
                    : "Finding your location…"}
              </p>
            </div>
            <Signal size={18} className="text-white/80" />
          </div>
          <p className="mt-2 text-[11px] text-white/70">Keep this screen open while driving — phones pause location when the screen locks.</p>
        </motion.div>
      ) : null}

      <div className="space-y-3 px-4 pt-4">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <ListSkeleton rows={2} />
        ) : links.length === 0 ? (
          legacyCode ? (
            <JoinWithCode onJoined={load} />
          ) : (
            <Empty
              icon={IdCard}
              title="No driver requests yet"
              text="Show your personal QR (or its 12-character code) to your employer. When they add you, the request appears here for you to accept."
            />
          )
        ) : (
          links.map((link) =>
            link.status === "invited" ? (
              <Card key={link.id} className="p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
                    <IdCard size={22} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15.5px] font-bold" style={{ fontFamily: T.heading }}>{link.owner?.name} added you as their driver</p>
                    {link.vehicles.length ? (
                      <p className="text-[12.5px]" style={{ color: T.inkSoft }}>
                        <Car size={12} className="mr-1 inline" /> {link.vehicles.map((v) => v.label).join(", ")}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 rounded-2xl p-3.5" style={{ backgroundColor: "#F7F3EC" }}>
                  <p className="text-[12.5px] font-bold">Before you accept</p>
                  {CONSENT_POINTS.map((c) => (
                    <p key={c.text} className="flex items-start gap-2 text-[12.5px] leading-snug">
                      <c.icon size={14} className="mt-0.5 shrink-0" style={{ color: T.goldDeep }} /> {c.text}
                    </p>
                  ))}
                </div>

                <button type="button" onClick={() => setConsent((c) => ({ ...c, [link.id]: !c[link.id] }))} className="mt-3 flex w-full items-start gap-3 text-left">
                  <span
                    className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: consent[link.id] ? T.ink : "#fff", border: `1.5px solid ${consent[link.id] ? T.ink : "#CFC5B7"}` }}
                  >
                    {consent[link.id] ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                  </span>
                  <span className="text-[13px] leading-snug">I agree to share my location with this employer while I'm on duty.</span>
                </button>

                <div className="mt-4 flex gap-2">
                  <Button variant="outline" className="flex-1" icon={X} onClick={() => setLeaving(link)}>
                    Decline
                  </Button>
                  <Button className="flex-1" icon={Check} disabled={!consent[link.id]} loading={busy === link.id} onClick={() => accept(link)}>
                    Accept
                  </Button>
                </div>
              </Card>
            ) : (
              <Card key={link.id} className="overflow-hidden p-0">
                <div className="flex items-center gap-3 p-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ backgroundColor: link.onDuty ? "#DCFCE7" : "#F3EFE8", color: link.onDuty ? "#166534" : T.goldDeep }}>
                    <ShieldCheck size={22} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15.5px] font-bold" style={{ fontFamily: T.heading }}>Driving for {link.owner?.name}</p>
                    <p className="text-[12.5px]" style={{ color: T.inkSoft }}>
                      {link.status === "suspended" ? "Suspended by your employer" : link.onDuty ? "On duty" : "Off duty"}
                    </p>
                  </div>
                  <button type="button" onClick={() => setLeaving(link)} aria-label="Leave" className="rounded-full p-2 hover:bg-black/5">
                    <LogOut size={17} style={{ color: T.inkSoft }} />
                  </button>
                </div>

                {link.status === "active" && !link.onDuty && link.vehicles.length > 1 ? (
                  <div className="px-4 pb-3">
                    <p className="mb-2 text-[12.5px] font-semibold">Which vehicle today?</p>
                    <ChoiceChips value={vehicleFor[link.id] || ""} onChange={(v) => setVehicleFor((x) => ({ ...x, [link.id]: v }))} options={link.vehicles.map((v) => ({ value: v.id, label: v.label, icon: Car }))} />
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-2 border-t p-3" style={{ borderColor: T.line }}>
                  <Button variant="outline" icon={QrCode} disabled={link.status !== "active"} onClick={() => navigate(`/security/driver/pass/${link.id}`)}>
                    My pass
                  </Button>
                  {link.onDuty ? (
                    <Button variant="danger" icon={Power} loading={busy === "stop"} onClick={stopDuty}>
                      End duty
                    </Button>
                  ) : (
                    <Button icon={Power} disabled={link.status !== "active" || Boolean(onDutyLink)} loading={busy === link.id} onClick={() => startDuty(link)}>
                      Start duty
                    </Button>
                  )}
                </div>
                {link.onDuty && link.lastLocation?.at ? (
                  <p className="px-4 pb-3 text-center text-[11.5px]" style={{ color: T.inkSoft }}>
                    Your employer last received your location {timeAgo(link.lastLocation.at)}
                  </p>
                ) : null}
              </Card>
            ),
          )
        )}

        {legacyCode && data && links.length > 0 && !onDutyLink ? <JoinWithCode compact onJoined={load} /> : null}
      </div>

      <ConfirmSheet
        open={Boolean(leaving)}
        onClose={() => setLeaving(null)}
        title={leaving?.status === "invited" ? "Decline this invite?" : "Leave this employer?"}
        text={leaving?.status === "invited" ? "Your employer will be told you declined. Nothing is shared." : "Location sharing stops immediately and your pass stops working. Your employer will be told."}
        confirmLabel={leaving?.status === "invited" ? "Decline" : "Leave"}
        tone="danger"
        loading={busy === "leave"}
        onConfirm={leave}
      />
    </SecurityShell>
  );
}
