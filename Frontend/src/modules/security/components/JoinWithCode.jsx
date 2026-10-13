import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Car, Check, ChevronDown, Eye, KeyRound, MapPin, Power } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { Button, Card, Sheet, T } from "./ui";

const CONSENT_POINTS = [
  { icon: MapPin, text: "Your live location is shared with this employer only while you are on duty." },
  { icon: Eye, text: "A banner is always shown on your screen while sharing is on." },
  { icon: Power, text: "You can end duty or leave at any time. Trips are deleted after 30 days." },
];

/** "7k2m9x" → "7K2M-9X": upper-case, Crockford-safe characters, dash after four. */
const formatInput = (raw) => {
  const clean = String(raw || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
};

/**
 * Driver side of linking: type the code the employer gave you (or arrive with
 * ?code= after scanning their QR), see who it's from, agree, and you're linked.
 */
export default function JoinWithCode({ compact = false, onJoined }) {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(!compact);
  const [code, setCode] = useState(() => formatInput(params.get("code")));
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [joining, setJoining] = useState(false);
  const autoTried = useRef(false);

  const check = async (value = code) => {
    const raw = value.replace(/-/g, "");
    if (raw.length !== 8) {
      setError("The code has 8 letters and numbers, like 7K2M-9XPA.");
      return;
    }
    setChecking(true);
    setError("");
    try {
      setPreview(await securityApi.previewInvite(raw));
      setAgreed(false);
    } catch (e) {
      setError(errorMessage(e, "That code didn't work. Check it with your employer."));
    } finally {
      setChecking(false);
    }
  };

  // Arrived by scanning the employer's QR: check the code straight away.
  useEffect(() => {
    if (autoTried.current) return;
    const fromLink = formatInput(params.get("code"));
    if (fromLink.replace(/-/g, "").length === 8) {
      autoTried.current = true;
      setOpen(true);
      check(fromLink);
    }
    // Only on first render.
  }, []);

  const join = async () => {
    setJoining(true);
    try {
      await securityApi.redeemInvite(preview.code, preview.consentVersion);
      toast.success(`You're now linked with ${preview.employer}. Start duty when you begin driving.`);
      setPreview(null);
      setCode("");
      if (params.get("code")) setParams({}, { replace: true });
      onJoined?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setJoining(false);
    }
  };

  return (
    <>
      <Card className="overflow-hidden p-0">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-3 p-4 text-left"
          aria-expanded={open}
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
            <KeyRound size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold" style={{ fontFamily: T.heading }}>
              {compact ? "Join another employer" : "Enter your employer's code"}
            </span>
            <span className="block text-[12.5px]" style={{ color: T.inkSoft }}>
              Ask the car owner for the 8-character code
            </span>
          </span>
          {compact ? <ChevronDown size={18} className={`transition ${open ? "rotate-180" : ""}`} style={{ color: T.inkSoft }} /> : null}
        </button>

        {open ? (
          <form
            className="px-4 pb-4"
            onSubmit={(e) => {
              e.preventDefault();
              check();
            }}
          >
            <input
              value={code}
              onChange={(e) => {
                setCode(formatInput(e.target.value));
                setError("");
              }}
              placeholder="XXXX-XXXX"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="one-time-code"
              spellCheck={false}
              aria-label="Employer code"
              className="h-16 w-full rounded-2xl bg-white text-center font-mono text-[28px] font-bold tracking-[0.2em] outline-none placeholder:text-[#D6CDBF] focus:ring-2 focus:ring-[#C9A04A]/40"
              style={{ border: `1.5px solid ${error ? "#DC2626" : T.line}` }}
            />
            {error ? <p className="mt-2 text-[12.5px] text-red-700">{error}</p> : null}
            <Button type="submit" className="mt-3 w-full" loading={checking} disabled={code.replace(/-/g, "").length !== 8}>
              Continue
            </Button>
            <p className="mt-2 text-center text-[11.5px]" style={{ color: T.inkSoft }}>
              Or scan the QR on your employer's phone with your camera.
            </p>
          </form>
        ) : null}
      </Card>

      <Sheet
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Confirm your employer"
        footer={
          <Button className="w-full" icon={Check} disabled={!agreed} loading={joining} onClick={join}>
            Accept & join
          </Button>
        }
      >
        {preview ? (
          <div>
            <div className="rounded-[20px] p-4 text-white" style={{ background: "linear-gradient(140deg,#24211D,#1C1A17 60%,#2E271C)" }}>
              <p className="text-[12px] uppercase tracking-[0.14em] text-white/55">You'll drive for</p>
              <p className="mt-1 text-[24px] font-extrabold" style={{ fontFamily: T.heading }}>{preview.employer}</p>
              <p className="mt-1 text-[13px] text-white/70">Added as “{preview.driverName}”</p>
              {preview.vehicles?.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {preview.vehicles.map((v) => (
                    <span key={v.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[12.5px]">
                      <Car size={13} /> {v.label}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className="mt-4 space-y-2.5 rounded-2xl p-3.5" style={{ backgroundColor: "#F7F3EC" }}>
              <p className="text-[12.5px] font-bold">Before you accept</p>
              {CONSENT_POINTS.map((c) => (
                <p key={c.text} className="flex items-start gap-2 text-[12.5px] leading-snug">
                  <c.icon size={14} className="mt-0.5 shrink-0" style={{ color: T.goldDeep }} /> {c.text}
                </p>
              ))}
            </div>

            <button type="button" onClick={() => setAgreed((a) => !a)} className="mt-4 flex w-full items-start gap-3 text-left">
              <span
                className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md"
                style={{ backgroundColor: agreed ? T.ink : "#fff", border: `1.5px solid ${agreed ? T.ink : "#CFC5B7"}` }}
              >
                {agreed ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
              </span>
              <span className="text-[13px] leading-snug">I agree to share my location with {preview.employer} while I'm on duty.</span>
            </button>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
