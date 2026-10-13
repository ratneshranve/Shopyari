import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Sun, WifiOff } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import AppMobileFrame from "@/modules/common/components/AppMobileFrame";
import { T } from "../components/ui";

/**
 * The driver's live pass. The QR changes every 30 seconds and the clock ticks
 * on screen, so a screenshot is both visibly stale and rejected by the server
 * about a minute later. The next few codes are fetched ahead, so a short signal
 * drop does not blank the screen.
 */
export default function DriverPass() {
  const { linkId } = useParams();
  const navigate = useNavigate();
  const [pass, setPass] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const skew = useRef(0);
  const fetching = useRef(false);

  const load = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try {
      const data = await securityApi.getPass(linkId);
      skew.current = new Date(data.serverTime).getTime() - Date.now();
      setPass(data);
      setError("");
    } catch (e) {
      setError(errorMessage(e, "Can't refresh your pass. Check your connection."));
    } finally {
      fetching.current = false;
    }
  }, [linkId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const serverNow = now + skew.current;
  const current = useMemo(
    () => pass?.tokens.find((t) => serverNow >= new Date(t.validFrom).getTime() && serverNow < new Date(t.validTo).getTime()),
    [pass, serverNow],
  );
  const index = current ? pass.tokens.indexOf(current) : -1;

  // Top up before we run out of pre-fetched codes.
  useEffect(() => {
    if (pass && (index === -1 || index >= pass.tokens.length - 2)) load();
  }, [pass, index, load]);

  const remaining = current ? Math.max(0, new Date(current.validTo).getTime() - serverNow) : 0;
  const progress = pass ? remaining / pass.stepMs : 0;
  const clock = new Date(serverNow).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const offline = Boolean(error) && Boolean(current);

  return (
    <AppMobileFrame bgClassName="bg-[#1C1A17]">
      <div className="flex min-h-screen flex-col px-5 pb-8 pt-4 text-white" style={{ fontFamily: T.body }}>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate("/security/driver")} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
            <ArrowLeft size={18} />
          </button>
          <span className="flex items-center gap-1.5 text-[12px] text-white/60">
            <Sun size={14} /> Turn brightness up
          </span>
        </div>

        <div className="mt-6 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold" style={{ backgroundColor: "rgba(232,194,122,0.15)", color: "#E8C27A" }}>
            <BadgeCheck size={14} /> Verified driver pass
          </span>
          <p className="mt-3 text-[26px] font-extrabold" style={{ fontFamily: T.heading }}>
            {pass?.driverName || " "}
          </p>
          <p className="text-[13px] text-white/60">Show this to security or your employer's family. They scan it to verify you.</p>
        </div>

        <div className="mt-7 flex flex-1 flex-col items-center">
          <div className="relative rounded-[30px] p-[5px]" style={{ background: `conic-gradient(#E8C27A ${progress * 360}deg, rgba(255,255,255,0.12) 0deg)` }}>
            <div className="rounded-[26px] bg-white p-4">
              {current ? (
                <div className="h-[250px] w-[250px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: current.qrSvg }} />
              ) : (
                <div className="flex h-[250px] w-[250px] items-center justify-center text-center text-[13px] text-[#6B635A]">
                  {error || "Loading your pass…"}
                </div>
              )}
            </div>
          </div>

          <p className="mt-5 font-mono text-[30px] font-semibold tabular-nums tracking-wider">{clock}</p>
          <p className="text-[12.5px] text-white/60">New code in {Math.ceil(remaining / 1000)} s</p>

          {offline ? (
            <p className="mt-4 flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-[12px] text-amber-200">
              <WifiOff size={13} /> Offline — showing saved codes
            </p>
          ) : null}
          {pass?.onDuty ? <p className="mt-4 rounded-full bg-green-500/15 px-3 py-1.5 text-[12px] font-semibold text-green-300">On duty</p> : null}
        </div>

        <p className="mt-6 text-center text-[11px] text-white/40">Screenshots stop working within a minute. Only the live screen verifies.</p>
      </div>
    </AppMobileFrame>
  );
}
