import React, { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, Car, ChevronRight, Clock, Locate, Pause, Play, Route, Trash2, WifiOff } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useWatchDriver } from "../services/socket";
import { useSecurity } from "../context/SecurityContext";
import { DriverAvatar, DriverStatus } from "../components/DriverBits";
import { VehiclePicker } from "./Drivers";
import {
  Button,
  Card,
  ConfirmSheet,
  ErrorState,
  Section,
  SecurityShell,
  Sheet,
  Skeleton,
  T,
  TopBar,
  formatDateTime,
  formatDuration,
  formatKm,
  timeAgo,
} from "../components/ui";

const LiveMap = lazy(() => import("../components/LiveMap"));

const STALE_MS = 2 * 60 * 1000;

export default function DriverLive() {
  const { linkId } = useParams();
  const navigate = useNavigate();
  const { refresh: refreshOverview } = useSecurity();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [trail, setTrail] = useState([]);
  const [position, setPosition] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [replay, setReplay] = useState(null); // { session, points }
  const [recenterKey, setRecenterKey] = useState(0);
  const [sheet, setSheet] = useState(""); // vehicles | revoke
  const [vehicles, setVehicles] = useState([]);
  const [pickedVehicles, setPickedVehicles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setError("");
      const [live, s] = await Promise.all([securityApi.driverLive(linkId), securityApi.driverSessions(linkId)]);
      setData(live);
      setTrail(live.trail || []);
      setPosition(live.driver.lastLocation || null);
      setSessions(s);
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [linkId]);

  useEffect(() => {
    load();
  }, [load]);

  // Re-render every 20 s so "updated x ago" and the stale warning stay honest.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);

  useWatchDriver(
    linkId,
    (p) => {
      setPosition(p);
      if (p.stored) setTrail((t) => [...t, { lat: p.lat, lng: p.lng, at: p.at }]);
    },
    () => load(),
  );

  const driver = data?.driver;
  const session = data?.session;
  const lastAt = position?.at ? new Date(position.at).getTime() : 0;
  const stale = driver?.onDuty && (!lastAt || Date.now() - lastAt > STALE_MS);

  const openReplay = async (s) => {
    try {
      const route = await securityApi.sessionRoute(s.id);
      setReplay(route);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const openVehicles = async () => {
    setPickedVehicles(driver.vehicles.map((v) => v.id));
    setSheet("vehicles");
    try {
      setVehicles(await securityApi.listAssets("vehicle"));
    } catch {
      /* picker shows empty state */
    }
  };

  const update = async (body, okText) => {
    setBusy(true);
    try {
      await securityApi.updateDriver(linkId, body);
      toast.success(okText);
      setSheet("");
      load();
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await securityApi.revokeDriver(linkId);
      toast.success("Driver removed. Location sharing has stopped.");
      refreshOverview();
      navigate("/security/drivers", { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  if (error) {
    return (
      <SecurityShell>
        <TopBar title="Driver" backTo="/security/drivers" />
        <div className="p-4">
          <ErrorState message={error} onRetry={load} />
        </div>
      </SecurityShell>
    );
  }

  if (!driver) {
    return (
      <SecurityShell>
        <TopBar title="Loading…" backTo="/security/drivers" />
        <div className="space-y-3 p-4">
          <Skeleton className="h-[320px] w-full rounded-[22px]" />
          <Skeleton className="h-24 w-full" />
        </div>
      </SecurityShell>
    );
  }

  const showingReplay = Boolean(replay);
  const mapTrail = showingReplay ? replay.points : trail;
  const mapPosition = showingReplay ? null : position;

  return (
    <SecurityShell>
      <TopBar title={driver.driverName} subtitle={driver.vehicles.map((v) => v.label).join(", ") || "No vehicle linked"} backTo="/security/drivers" />

      {driver.status === "invited" ? (
        <div className="px-4 pt-4">
          <Card className="flex flex-col items-center p-6 text-center">
            <DriverAvatar driver={driver} size={72} />
            <p className="mt-3 text-[17px] font-bold" style={{ fontFamily: T.heading }}>Waiting for {driver.driverName.split(" ")[0]} to accept</p>
            <p className="mt-1 max-w-[300px] text-[13px] leading-relaxed" style={{ color: T.inkSoft }}>
              They haven't accepted yet. Nothing is tracked until they do.
            </p>

          </Card>
        </div>
      ) : (
        <>
          {/* Map */}
          <div className="relative px-4 pt-4">
            <Suspense fallback={<Skeleton className="h-[320px] w-full rounded-[22px]" />}>
              <LiveMap trail={mapTrail} position={mapPosition} heading={position?.heading} follow={!showingReplay} recenterKey={`${recenterKey}-${replay?.session?.id || "live"}`} />
            </Suspense>

            {!showingReplay && !mapTrail.length && !position ? (
              <div className="pointer-events-none absolute inset-x-4 top-4 z-[500] flex h-[320px] items-center justify-center rounded-[22px] bg-[#FBF8F3]/85 p-6 text-center">
                <div>
                  <p className="text-[15px] font-bold" style={{ fontFamily: T.heading }}>{driver.onDuty ? "Waiting for first location…" : "Off duty"}</p>
                  <p className="mt-1 text-[12.5px]" style={{ color: T.inkSoft }}>
                    {driver.onDuty ? "Their phone will send a location in a few seconds." : "You'll see them here live as soon as they start duty."}
                  </p>
                </div>
              </div>
            ) : null}

            <div className="absolute left-6 top-6 z-[500] flex gap-2">
              {showingReplay ? (
                <button type="button" onClick={() => setReplay(null)} className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold shadow">
                  ← Back to live
                </button>
              ) : (
                <span className="rounded-full bg-white/95 px-2.5 py-1 shadow">
                  <DriverStatus driver={driver} />
                </span>
              )}
            </div>
            {!showingReplay ? (
              <button
                type="button"
                aria-label="Recenter"
                onClick={() => setRecenterKey((k) => k + 1)}
                className="absolute bottom-3 right-6 z-[500] flex h-10 w-10 items-center justify-center rounded-full bg-white shadow"
              >
                <Locate size={18} />
              </button>
            ) : null}
          </div>

          {/* Status strip */}
          <div className="px-4 pt-3">
            {showingReplay ? (
              <Card className="p-4">
                <p className="text-[14px] font-bold">Trip on {formatDateTime(replay.session.startedAt)}</p>
                <p className="mt-1 text-[12.5px]" style={{ color: T.inkSoft }}>
                  {formatKm(replay.session.distanceM)} · {formatDuration(replay.session.startedAt, replay.session.endedAt)}
                </p>
              </Card>
            ) : (
              <Card className="grid grid-cols-3 divide-x p-0" style={{ borderColor: T.line }}>
                {[
                  { icon: Clock, k: driver.onDuty ? "On duty for" : "Status", v: driver.onDuty && session ? formatDuration(session.startedAt) : "Off duty" },
                  { icon: Route, k: "Distance", v: session ? formatKm(session.distanceM) : "—" },
                  { icon: Car, k: "Vehicle", v: session?.vehicle?.label || "—" },
                ].map((s) => (
                  <div key={s.k} className="p-3 text-center" style={{ borderColor: T.line }}>
                    <s.icon size={15} className="mx-auto" style={{ color: T.goldDeep }} />
                    <p className="mt-1 truncate text-[14px] font-bold">{s.v}</p>
                    <p className="text-[11px]" style={{ color: T.inkSoft }}>{s.k}</p>
                  </div>
                ))}
              </Card>
            )}
            {!showingReplay && position?.at ? (
              <p className={`mt-2 flex items-center justify-center gap-1.5 text-[12px] ${stale ? "font-semibold text-amber-700" : ""}`} style={stale ? undefined : { color: T.inkSoft }}>
                {stale ? <WifiOff size={13} /> : null}
                {stale ? `No update for ${timeAgo(position.at).replace(" ago", "")} — their screen may be locked or signal weak` : `Updated ${timeAgo(position.at)}`}
              </p>
            ) : null}
            {driver.lastPassVerifiedAt ? (
              <p className="mt-1 flex items-center justify-center gap-1.5 text-[12px]" style={{ color: T.inkSoft }}>
                <BadgeCheck size={13} className="text-green-700" /> Pass last verified {timeAgo(driver.lastPassVerifiedAt)}
              </p>
            ) : null}
          </div>

          {/* Trips */}
          <Section title="Recent trips" className="mt-5">
            {sessions.length ? (
              <Card className="divide-y" style={{ borderColor: T.line }}>
                {sessions.slice(0, 15).map((s) => (
                  <button key={s.id} type="button" onClick={() => openReplay(s)} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: s.endedAt ? "#F3EFE8" : "#DCFCE7", color: s.endedAt ? T.goldDeep : "#166534" }}>
                      <Route size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold">{formatDateTime(s.startedAt)}</span>
                      <span className="block text-[12px]" style={{ color: T.inkSoft }}>
                        {s.endedAt ? `${formatKm(s.distanceM)} · ${formatDuration(s.startedAt, s.endedAt)}` : "In progress"}
                        {s.endReason === "stale" ? " · ended (went offline)" : ""}
                        {s.vehicle ? ` · ${s.vehicle.label}` : ""}
                      </span>
                    </span>
                    <ChevronRight size={16} style={{ color: T.inkSoft }} />
                  </button>
                ))}
              </Card>
            ) : (
              <p className="rounded-[18px] bg-white p-4 text-center text-[13px]" style={{ border: `1px dashed ${T.line}`, color: T.inkSoft }}>
                No trips yet. Trips are kept for 30 days.
              </p>
            )}
          </Section>
        </>
      )}

      {/* Manage */}
      <Section title="Manage" className="mt-5">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          {driver.status !== "invited" ? (
            <button type="button" onClick={openVehicles} className="flex w-full items-center gap-3 p-3.5 text-left">
              <Car size={18} style={{ color: T.goldDeep }} />
              <span className="flex-1 text-[14px] font-semibold">Vehicles they can drive</span>
              <span className="text-[12.5px]" style={{ color: T.inkSoft }}>{driver.vehicles.length}</span>
            </button>
          ) : null}
          {driver.status === "active" ? (
            <button type="button" onClick={() => update({ status: "suspended" }, "Suspended — they can't go on duty until you resume")} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
              <Pause size={18} style={{ color: T.goldDeep }} />
              <span className="flex-1 text-[14px] font-semibold">Suspend</span>
            </button>
          ) : null}
          {driver.status === "suspended" ? (
            <button type="button" onClick={() => update({ status: "active" }, "Resumed")} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
              <Play size={18} style={{ color: T.goldDeep }} />
              <span className="flex-1 text-[14px] font-semibold">Resume</span>
            </button>
          ) : null}
          <button type="button" onClick={() => setSheet("revoke")} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
            <Trash2 size={18} className="text-red-700" />
            <span className="flex-1 text-[14px] font-semibold text-red-700">{driver.status === "invited" ? "Cancel invite" : "Remove driver"}</span>
          </button>
        </Card>
      </Section>

      <Sheet
        open={sheet === "vehicles"}
        onClose={() => setSheet("")}
        title="Vehicles they can drive"
        footer={
          <Button className="w-full" loading={busy} onClick={() => update({ vehicleAssetIds: pickedVehicles }, "Vehicles updated")}>
            Save
          </Button>
        }
      >
        <VehiclePicker vehicles={vehicles} value={pickedVehicles} onChange={setPickedVehicles} />
      </Sheet>
      <ConfirmSheet
        open={sheet === "revoke"}
        onClose={() => setSheet("")}
        title={driver.status === "invited" ? "Cancel this invite?" : `Remove ${driver.driverName}?`}
        text="Location sharing stops immediately, their pass stops verifying, and they're unlinked from your vehicles. Past trips stay for 30 days."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={revoke}
      />
    </SecurityShell>
  );
}
