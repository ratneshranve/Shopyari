import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { BadgeCheck, Car, Loader2, ShieldCheck, XCircle } from "lucide-react";
import { publicApi } from "../services/publicApi";
import getImageUrl from "@/shared/utils/getImageUrl";

/**
 * Someone (a society gate, building security, the owner's family) scanned a
 * driver's live pass. Shows a big, unambiguous verdict.
 */
const INK = "#1C1A17";
const SOFT = "#6B635A";
const LINE = "#ECE5DA";

const REASONS = {
  expired: "This code has expired. Ask the driver to open their live pass — screenshots don't work.",
  not_active: "This driver is no longer authorised.",
  malformed: "This is not a valid driver pass.",
};

export default function VerifyDriver() {
  const { token } = useParams();
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    document.title = "Verify driver";
    publicApi
      .verifyPass(token)
      .then(setResult)
      .catch((e) => setError(e.message));
  }, [token]);

  const valid = result?.valid;

  return (
    <div className="min-h-screen w-full bg-[#F3EFE8]" style={{ fontFamily: "'Inter', system-ui, sans-serif", color: INK }}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-[#FBF8F3] px-5 pb-10 pt-5">
        <span className="flex items-center gap-2 text-[13px] font-bold">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white" style={{ backgroundColor: INK }}>
            <ShieldCheck size={16} color="#E8C27A" />
          </span>
          Driver verification
        </span>

        {!result && !error ? (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 size={32} className="animate-spin" style={{ color: SOFT }} />
          </div>
        ) : error ? (
          <div className="mt-16 text-center">
            <p className="text-[18px] font-bold">Couldn't verify right now</p>
            <p className="mt-1 text-[14px]" style={{ color: SOFT }}>{error}</p>
          </div>
        ) : valid ? (
          <>
            <div className="mt-8 rounded-[28px] p-6 text-center text-white shadow-[0_14px_34px_rgba(22,101,52,0.35)]" style={{ background: "linear-gradient(150deg,#15803D,#166534)" }}>
              <BadgeCheck size={56} className="mx-auto" />
              <p className="mt-2 text-[26px] font-extrabold" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>
                Verified driver
              </p>
              <p className="text-[13px] text-white/80">
                Checked {new Date(result.verifiedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </p>
            </div>

            <div className="mt-5 rounded-[22px] bg-white p-5" style={{ border: `1px solid ${LINE}` }}>
              <div className="flex items-center gap-4">
                {result.driver.photoUrl ? (
                  <img src={getImageUrl(result.driver.photoUrl)} alt="" className="h-20 w-20 rounded-2xl object-cover" />
                ) : (
                  <span className="flex h-20 w-20 items-center justify-center rounded-2xl text-[28px] font-bold" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
                    {result.driver.name?.[0]?.toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-[22px] font-extrabold" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>{result.driver.name}</p>
                  <p className="text-[13.5px]" style={{ color: SOFT }}>Employed by {result.employer}</p>
                  {result.onDuty ? (
                    <span className="mt-1.5 inline-block rounded-full bg-green-100 px-2.5 py-0.5 text-[12px] font-semibold text-green-800">On duty now</span>
                  ) : null}
                </div>
              </div>
              {result.vehicles?.length ? (
                <div className="mt-4 border-t pt-4" style={{ borderColor: LINE }}>
                  <p className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: SOFT }}>Authorised to drive</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.vehicles.map((v) => (
                      <span key={v.label} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium" style={{ backgroundColor: "#F3EFE8" }}>
                        <Car size={14} /> {v.label}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <p className="mt-4 text-center text-[12px]" style={{ color: SOFT }}>
              Make sure the face matches the photo. The pass refreshes every 30 seconds.
            </p>
          </>
        ) : (
          <div className="mt-8 rounded-[28px] p-6 text-center text-white shadow-[0_14px_34px_rgba(153,27,27,0.35)]" style={{ background: "linear-gradient(150deg,#B91C1C,#991B1B)" }}>
            <XCircle size={56} className="mx-auto" />
            <p className="mt-2 text-[26px] font-extrabold" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>
              Not valid
            </p>
            <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-relaxed text-white/85">{REASONS[result.reason] || REASONS.malformed}</p>
          </div>
        )}
      </div>
    </div>
  );
}
