import React, { useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { Camera, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { securityApi, errorMessage } from "../services/api";
import getImageUrl from "@/shared/utils/getImageUrl";
import { T } from "./ui";

/** Optional private photo. Compressed on the phone before upload to save data. */
export default function PhotoPicker({ value, onChange, label = "Add photo", note = "Private — only you see it. Never shown when someone scans." }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose a photo");
      return;
    }
    setBusy(true);
    try {
      const small = await imageCompression(file, { maxSizeMB: 0.4, maxWidthOrHeight: 1024, useWebWorker: true });
      const url = await securityApi.uploadPhoto(new File([small], file.name || "photo.jpg", { type: small.type || file.type }));
      if (!url) throw new Error("Upload failed");
      onChange(url);
    } catch (e) {
      toast.error(errorMessage(e, "Could not upload the photo"));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white"
        style={{ border: `1px dashed ${value ? "transparent" : "#CFC5B7"}` }}
        aria-label={label}
      >
        {value ? <img src={getImageUrl(value)} alt="" className="h-full w-full object-cover" /> : busy ? <Loader2 className="animate-spin" size={22} /> : <Camera size={22} style={{ color: T.inkSoft }} />}
        {busy && value ? (
          <span className="absolute inset-0 flex items-center justify-center bg-white/60">
            <Loader2 className="animate-spin" size={22} />
          </span>
        ) : null}
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold">{value ? "Photo added" : label}</p>
        <p className="text-[12px]" style={{ color: T.inkSoft }}>
          {note}
        </p>
        {value ? (
          <button type="button" onClick={() => onChange("")} className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-red-700">
            <X size={13} /> Remove
          </button>
        ) : null}
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
