import React, { useState } from "react";
import { CreditCard, Grid3x3, Loader2, StickyNote } from "lucide-react";
import { toast } from "sonner";
import { securityApi, errorMessage } from "../services/api";
import { T } from "./ui";

const LAYOUTS = {
  vehicle: { label: "Vehicle sticker", sub: "Big windscreen sticker + a spare", icon: StickyNote },
  card: { label: "Wallet / ID card", sub: "Card size, 6 per page", icon: CreditCard },
  sheet: { label: "Small tags", sub: "8 copies for bags, keys, collars", icon: Grid3x3 },
};

/** The best layout for each type comes first, so the obvious choice is one tap. */
const ORDER = {
  vehicle: ["vehicle", "sheet", "card"],
  person: ["card", "sheet", "vehicle"],
  self: ["card", "sheet", "vehicle"],
  item: ["sheet", "card", "vehicle"],
};

export default function StickerDownloads({ asset, onDownloaded }) {
  const [busy, setBusy] = useState("");
  const order = ORDER[asset?.type] || ORDER.item;

  const download = async (layout) => {
    setBusy(layout);
    try {
      await securityApi.downloadSticker(asset.id, layout, `qr-${asset.assetNo}-${layout}.pdf`);
      toast.success("Downloaded — print it at 100% scale (no 'fit to page')");
      onDownloaded?.(layout);
    } catch (e) {
      toast.error(errorMessage(e, "Could not download the sticker"));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="space-y-2">
      {order.map((key, i) => {
        const l = LAYOUTS[key];
        const Icon = l.icon;
        return (
          <button
            key={key}
            type="button"
            onClick={() => download(key)}
            disabled={Boolean(busy)}
            className="flex w-full items-center gap-3 rounded-2xl p-3 text-left transition active:scale-[0.99] disabled:opacity-70"
            style={i === 0 ? { backgroundColor: T.ink, color: "#fff" } : { backgroundColor: "#fff", border: `1px solid ${T.line}` }}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: i === 0 ? "rgba(255,255,255,0.12)" : "#F3EFE8", color: i === 0 ? "#E8C27A" : T.goldDeep }}
            >
              {busy === key ? <Loader2 size={18} className="animate-spin" /> : <Icon size={18} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">
                {l.label}
                {i === 0 ? <span className="ml-2 rounded-full px-1.5 py-0.5 text-[10px] font-bold" style={{ backgroundColor: "#E8C27A", color: T.ink }}>BEST</span> : null}
              </span>
              <span className="block text-[12px]" style={{ color: i === 0 ? "rgba(255,255,255,0.65)" : T.inkSoft }}>
                {l.sub} · PDF
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
