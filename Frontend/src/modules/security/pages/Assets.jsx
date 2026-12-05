import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ChevronRight, Plus, QrCode, ScanLine } from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import BottomNav from "../components/BottomNav";
import { Card, Empty, ErrorState, ListSkeleton, Segmented, SecurityShell, StatusPill, T, TopBar, TypeIcon, tagUnderReview, timeAgo } from "../components/ui";

const TABS = [
  { value: "all", label: "All" },
  { value: "vehicle", label: "Vehicles" },
  { value: "person", label: "Family" },
  { value: "item", label: "Items" },
];

export const assetSubtitle = (a) => {
  if (a.type === "vehicle") return [a.vehicle?.plateNo, [a.vehicle?.color, a.vehicle?.make, a.vehicle?.model].filter(Boolean).join(" ")].filter(Boolean).join(" · ") || "Vehicle";
  if (a.type === "person") return [a.person?.firstName, a.person?.relation].filter(Boolean).join(" · ") || "Family member";
  if (a.type === "item") return [a.item?.category ? a.item.category[0].toUpperCase() + a.item.category.slice(1) : null, a.item?.description].filter(Boolean).join(" · ") || "Item";
  return "Personal QR";
};

export default function Assets() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get("type")) ? params.get("type") : "all";
  const [assets, setAssets] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setError("");
      setAssets(await securityApi.listAssets());
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { all: assets?.length || 0, vehicle: 0, person: 0, item: 0 };
    (assets || []).forEach((a) => {
      c[a.type] = (c[a.type] || 0) + 1;
    });
    return c;
  }, [assets]);

  const visible = (assets || []).filter((a) => tab === "all" || a.type === tab);

  return (
    <SecurityShell nav={<BottomNav />}>
      <TopBar
        title="My tags"
        subtitle="Everything you've protected with a QR"
        backTo="/security"
        right={
          <button
            type="button"
            onClick={() => navigate(`/security/tags/new${tab !== "all" ? `?type=${tab}` : ""}`)}
            className="flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-white"
            style={{ backgroundColor: T.ink }}
          >
            <Plus size={16} /> Add
          </button>
        }
      />

      <div className="px-4 pt-3">
        <Segmented
          value={tab}
          onChange={(v) => setParams(v === "all" ? {} : { type: v }, { replace: true })}
          options={TABS.map((t) => ({ ...t, count: assets ? counts[t.value] : undefined }))}
        />
      </div>

      <div className="space-y-2.5 px-4 pt-3">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !assets ? (
          <ListSkeleton rows={4} />
        ) : visible.length === 0 ? (
          <Empty
            icon={QrCode}
            title={tab === "all" ? "Nothing protected yet" : `No ${TABS.find((t) => t.value === tab)?.label.toLowerCase()} yet`}
            text="Add something, print its QR sticker, and anyone who scans it can alert you — without seeing your number."
            action={
              <button
                type="button"
                onClick={() => navigate(`/security/tags/new${tab !== "all" ? `?type=${tab}` : ""}`)}
                className="inline-flex h-11 items-center gap-1.5 rounded-2xl px-5 text-[14px] font-semibold text-white"
                style={{ backgroundColor: T.ink }}
              >
                <Plus size={16} /> Add your first
              </button>
            }
          />
        ) : (
          visible.map((a) => (
            <Card key={a.id} onClick={() => navigate(`/security/tags/${a.id}`)} className="flex items-center gap-3 p-3.5">
              <TypeIcon asset={a} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-[15px] font-bold">{a.label}</p>
                  {tagUnderReview(a.tag) ? (
                    <StatusPill tone={a.tag.review.status === "rejected" ? "bad" : "warn"}>{a.tag.review.status === "rejected" ? "Not approved" : "Under review"}</StatusPill>
                  ) : a.tag?.status === "paused" ? (
                    <StatusPill tone="warn">Paused</StatusPill>
                  ) : null}
                </div>
                <p className="truncate text-[12.5px]" style={{ color: T.inkSoft }}>
                  {assetSubtitle(a)}
                </p>
                <p className="mt-1 flex items-center gap-1 text-[11.5px]" style={{ color: T.inkSoft }}>
                  <ScanLine size={12} />
                  {a.tag?.scanCount ? `${a.tag.scanCount} scan${a.tag.scanCount > 1 ? "s" : ""} · last ${timeAgo(a.tag.lastScannedAt)}` : "Not scanned yet"}
                </p>
              </div>
              <ChevronRight size={18} style={{ color: T.inkSoft }} />
            </Card>
          ))
        )}
      </div>
    </SecurityShell>
  );
}
