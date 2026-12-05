import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraOff } from "lucide-react";
import { T } from "./ui";

/**
 * Pulls the tag code out of whatever a QR holds: our sticker URL
 * (".../s/7K2M9XPAQ3TD") or just the bare code.
 */
export const codeFromQrText = (text) => {
  const raw = String(text || "").trim();
  const fromUrl = raw.match(/\/s\/([0-9A-Za-z-]{8,20})(?:[/?#]|$)/);
  const candidate = (fromUrl ? fromUrl[1] : raw).replace(/[\s-]/g, "").toUpperCase();
  return /^[0-9A-Z]{12}$/.test(candidate) ? candidate : "";
};

/**
 * Live camera QR reader. Calls onCode once with the first readable tag code.
 * Uses the browser's BarcodeDetector where it exists, jsQR everywhere else.
 */
export default function QrScanner({ onCode }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const doneRef = useRef(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");

  useEffect(() => {
    let stream = null;
    let raf = 0;
    let stopped = false;
    const detector =
      typeof window !== "undefined" && "BarcodeDetector" in window
        ? (() => {
            try {
              return new window.BarcodeDetector({ formats: ["qr_code"] });
            } catch {
              return null;
            }
          })()
        : null;

    const handle = (text) => {
      if (doneRef.current || !text) return false;
      const code = codeFromQrText(text);
      if (!code) {
        setHint("That QR isn't a QR Security code. Scan the driver's personal QR.");
        return false;
      }
      doneRef.current = true;
      onCode(code);
      return true;
    };

    const tick = async () => {
      if (stopped) return;
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        try {
          if (detector) {
            const found = await detector.detect(video);
            if (found[0] && handle(found[0].rawValue)) return;
          } else {
            const canvas = canvasRef.current;
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w && h && canvas) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              ctx.drawImage(video, 0, 0, w, h);
              const result = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
              if (result && handle(result.data)) return;
            }
          }
        } catch {
          /* a bad frame — try the next one */
        }
      }
      raf = requestAnimationFrame(tick);
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped) return;
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        raf = requestAnimationFrame(tick);
      } catch (e) {
        setError(
          e?.name === "NotAllowedError"
            ? "Camera permission was denied. Allow camera access, or type the code instead."
            : "Couldn't open the camera on this device. Type the code instead.",
        );
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onCode]);

  if (error) {
    return (
      <div className="flex flex-col items-center rounded-[20px] bg-white p-6 text-center" style={{ border: `1px dashed ${T.line}` }}>
        <CameraOff size={26} style={{ color: T.inkSoft }} />
        <p className="mt-2 text-[13px]" style={{ color: T.inkSoft }}>{error}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-[22px] bg-black">
        <video ref={videoRef} className="h-full w-full object-cover" playsInline muted />
        <div className="pointer-events-none absolute inset-[14%] rounded-2xl border-[3px] border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      </div>
      <canvas ref={canvasRef} className="hidden" />
      <p className="mt-2 text-center text-[12.5px]" style={{ color: hint ? "#B45309" : T.inkSoft }}>
        {hint || "Point the camera at the driver's personal QR"}
      </p>
    </div>
  );
}
