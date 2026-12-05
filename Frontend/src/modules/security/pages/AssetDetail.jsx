import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Bell,
  CirclePause,
  Download,
  ExternalLink,
  MessageCircle,
  Pencil,
  Play,
  RefreshCw,
  ScanLine,
  Smartphone,
  Trash2,
  IdCard,
  MessageSquare,
} from "lucide-react";
import { securityApi, errorMessage } from "../services/api";
import { useSecurity } from "../context/SecurityContext";
import StickerDownloads from "../components/StickerDownloads";
import PhotoPicker from "../components/PhotoPicker";
import { AlertRow } from "../components/AlertRow";
import { assetSubtitle } from "./Assets";
import {
  Button,
  Card,
  ConfirmSheet,
  ErrorState,
  Field,
  QrImage,
  QrUnderReview,
  Section,
  SecurityShell,
  Sheet,
  Skeleton,
  StatusPill,
  T,
  TextInput,
  Toggle,
  TopBar,
  TYPE_META,
  TypeIcon,
  tagUnderReview,
  timeAgo,
} from "../components/ui";

const PREFS = [
  { key: "push", label: "App notification", sub: "Instant, free", icon: Bell },
  { key: "whatsapp", label: "WhatsApp", sub: "For important & urgent alerts", icon: MessageCircle },
  { key: "sms", label: "SMS", sub: "For urgent alerts only", icon: MessageSquare },
];

export default function AssetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { refresh: refreshOverview } = useSecurity();
  const [asset, setAsset] = useState(null);
  const [error, setError] = useState("");
  const [sheet, setSheet] = useState(""); // download | edit | rotate | archive
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState({ label: "", photoUrl: "" });

  const load = useCallback(async () => {
    try {
      setError("");
      setAsset(await securityApi.getAsset(id));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const paused = asset?.tag?.status === "paused";
  const inReview = tagUnderReview(asset?.tag);

  const togglePause = async () => {
    setBusy(true);
    try {
      const tag = await securityApi.setTagStatus(id, paused ? "active" : "paused");
      setAsset((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
      toast.success(paused ? "QR is active again" : "QR paused — scans will show it's not in use");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const rotate = async () => {
    setBusy(true);
    try {
      const tag = await securityApi.rotateTag(id);
      setAsset((a) => ({ ...a, tag: { ...a.tag, ...tag } }));
      if (!tagUnderReview(tag)) setSheet("download");
      toast.success("New QR issued. The old sticker no longer works — print the new one.");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    setBusy(true);
    try {
      await securityApi.archiveAsset(id);
      toast.success(`${asset.label} removed and its QR switched off`);
      refreshOverview();
      navigate("/security/tags", { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const savePref = async (key, value) => {
    const prev = asset.alertPrefs;
    setAsset((a) => ({ ...a, alertPrefs: { ...a.alertPrefs, [key]: value } }));
    try {
      await securityApi.updateAsset(id, { alertPrefs: { [key]: value } });
    } catch (e) {
      setAsset((a) => ({ ...a, alertPrefs: prev }));
      toast.error(errorMessage(e));
    }
  };

  const saveEdit = async () => {
    if (!edit.label.trim()) return toast.error("The name can't be empty");
    setBusy(true);
    try {
      const updated = await securityApi.updateAsset(id, { label: edit.label.trim(), photoUrl: edit.photoUrl });
      setAsset((a) => ({ ...a, ...updated, tag: a.tag }));
      setSheet("");
      toast.success("Saved");
      refreshOverview();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <SecurityShell>
        <TopBar title="Tag" backTo="/security/tags" />
        <div className="p-4">
          <ErrorState message={error} onRetry={load} />
        </div>
      </SecurityShell>
    );
  }

  if (!asset) {
    return (
      <SecurityShell>
        <TopBar title="Loading…" backTo="/security/tags" />
        <div className="space-y-3 p-4">
          <Skeleton className="mx-auto h-[300px] w-full rounded-[26px]" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </SecurityShell>
    );
  }

  const isSelf = asset.type === "self";

  return (
    <SecurityShell>
      <TopBar
        title={asset.label}
        subtitle={`${TYPE_META[asset.type]?.label || ""} · ${asset.assetNo}`}
        backTo={isSelf ? "/security" : "/security/tags"}
        right={
          <button
            type="button"
            aria-label="Edit"
            onClick={() => {
              setEdit({ label: asset.label, photoUrl: asset.photoUrl || "" });
              setSheet("edit");
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white"
            style={{ border: `1px solid ${T.line}` }}
          >
            <Pencil size={16} />
          </button>
        }
      />

      {/* QR card */}
      <div className="px-4 pt-4">
        {inReview ? (
          <Card className="flex flex-col items-center p-5">
            <QrUnderReview tag={asset.tag} size={240} />
          </Card>
        ) : (
        <Card className="flex flex-col items-center p-5">
          <div className="relative">
            <QrImage svg={asset.tag?.qrSvg} size={220} dim={paused} />
            {paused ? (
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="rounded-full px-3 py-1.5 text-[12px] font-bold text-white shadow" style={{ backgroundColor: T.ink }}>
                  Paused
                </span>
              </span>
            ) : null}
          </div>
          <p className="mt-3 font-mono text-[15px] font-semibold tracking-[0.2em]">{asset.tag?.displayCode}</p>
          <div className="mt-2">
            {paused ? <StatusPill tone="warn">Paused — scanners see "not in use"</StatusPill> : <StatusPill tone="good">Active — anyone can alert you</StatusPill>}
          </div>

          <div className="mt-4 grid w-full grid-cols-3 gap-2 text-center">
            {[
              { k: "Scans", v: asset.tag?.scanCount || 0 },
              { k: "Last 7 days", v: asset.stats?.scansLast7d || 0 },
              { k: "Alerts", v: asset.tag?.alertCount || 0 },
            ].map((s) => (
              <div key={s.k} className="rounded-2xl py-2.5" style={{ backgroundColor: "#F7F3EC" }}>
                <p className="text-[18px] font-extrabold" style={{ fontFamily: T.heading }}>{s.v}</p>
                <p className="text-[11px]" style={{ color: T.inkSoft }}>{s.k}</p>
              </div>
            ))}
          </div>
          {asset.tag?.lastScannedAt ? (
            <p className="mt-2 flex items-center gap-1 text-[11.5px]" style={{ color: T.inkSoft }}>
              <ScanLine size={12} /> Last scanned {timeAgo(asset.tag.lastScannedAt)}
            </p>
          ) : null}

          <div className="mt-4 grid w-full grid-cols-2 gap-2">
            <Button icon={Download} onClick={() => setSheet("download")}>
              Sticker
            </Button>
            <Button variant="outline" icon={paused ? Play : CirclePause} loading={busy && !sheet} onClick={togglePause}>
              {paused ? "Resume" : "Pause"}
            </Button>
          </div>
          <a
            href={asset.tag?.url}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold"
            style={{ color: T.goldDeep }}
          >
            <ExternalLink size={13} /> See what people see when they scan
          </a>
        </Card>
        )}
      </div>

      {/* Details */}
      <Section title="Details" className="mt-5">
        <Card className="flex items-center gap-3 p-4">
          <TypeIcon asset={asset} size={52} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-bold">{asset.label}</p>
            <p className="truncate text-[12.5px]" style={{ color: T.inkSoft }}>{assetSubtitle(asset)}</p>
            {asset.person?.notes ? <p className="mt-1 text-[12.5px]">📝 {asset.person.notes}</p> : null}
          </div>
        </Card>
      </Section>

      {/* Alert preferences */}
      <Section title="How you get alerts" className="mt-5">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          {PREFS.map((p) => (
            <div key={p.key} className="flex items-center gap-3 p-3.5" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: "#F3EFE8", color: T.goldDeep }}>
                <p.icon size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">{p.label}</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>{p.sub}</span>
              </span>
              <Toggle label={p.label} checked={asset.alertPrefs?.[p.key] !== false} onChange={(v) => savePref(p.key, v)} />
            </div>
          ))}
          {asset.type === "vehicle" ? (
            <div className="flex items-center gap-3 p-3.5" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ backgroundColor: "#EDE6F6", color: "#5B3E96" }}>
                <IdCard size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold">Also alert my driver</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>If a driver is on duty with this vehicle</span>
              </span>
              <Toggle label="Also alert my driver" checked={asset.alertPrefs?.notifyOnDutyDriver !== false} onChange={(v) => savePref("notifyOnDutyDriver", v)} />
            </div>
          ) : null}
        </Card>
        <p className="mt-2 flex items-center gap-1.5 text-[11.5px]" style={{ color: T.inkSoft }}>
          <Smartphone size={12} /> Allow notifications for this app so alerts reach you instantly.
        </p>
      </Section>

      {/* History */}
      <Section title="Alert history" className="mt-5">
        {asset.recentAlerts?.length ? (
          <div className="space-y-2">
            {asset.recentAlerts.map((a) => (
              <AlertRow key={a.id} alert={{ ...a, assetLabel: asset.label, assetType: asset.type }} onClick={() => navigate(`/security/alerts?focus=${a.id}`)} />
            ))}
          </div>
        ) : (
          <p className="rounded-[18px] bg-white p-4 text-center text-[13px]" style={{ border: `1px dashed ${T.line}`, color: T.inkSoft }}>
            No alerts yet. When someone scans this QR and sends an alert, it shows up here.
          </p>
        )}
      </Section>

      {/* Danger zone */}
      <Section title="Lost or copied sticker?" className="mt-5">
        <Card className="divide-y" style={{ borderColor: T.line }}>
          <button type="button" onClick={() => setSheet("rotate")} className="flex w-full items-center gap-3 p-3.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <RefreshCw size={17} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-semibold">Replace QR</span>
              <span className="block text-[12px]" style={{ color: T.inkSoft }}>The old sticker stops working immediately</span>
            </span>
          </button>
          {!isSelf ? (
            <button type="button" onClick={() => setSheet("archive")} className="flex w-full items-center gap-3 p-3.5 text-left" style={{ borderColor: T.line }}>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-700">
                <Trash2 size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold text-red-700">Remove</span>
                <span className="block text-[12px]" style={{ color: T.inkSoft }}>Sold the car, item gone? Switch its QR off for good</span>
              </span>
            </button>
          ) : null}
        </Card>
      </Section>

      {/* Sheets */}
      <Sheet open={sheet === "download"} onClose={() => setSheet("")} title="Download & print">
        <p className="mb-3 text-[13px]" style={{ color: T.inkSoft }}>
          Print at 100% scale. Waterproof sticker paper or lamination makes it last much longer.
        </p>
        <StickerDownloads asset={asset} onDownloaded={() => setSheet("")} />
      </Sheet>

      <Sheet
        open={sheet === "edit"}
        onClose={() => setSheet("")}
        title="Edit"
        footer={
          <Button className="w-full" loading={busy} onClick={saveEdit}>
            Save
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Name shown when scanned" hint={asset.type === "person" ? "First name or nickname only." : undefined}>
            <TextInput value={edit.label} maxLength={40} onChange={(e) => setEdit((x) => ({ ...x, label: e.target.value }))} />
          </Field>
          <Field label="Photo" optional as="div">
            <PhotoPicker value={edit.photoUrl} onChange={(url) => setEdit((x) => ({ ...x, photoUrl: url }))} />
          </Field>
        </div>
      </Sheet>

      <ConfirmSheet
        open={sheet === "rotate"}
        onClose={() => setSheet("")}
        title="Replace this QR?"
        text="A new code is issued straight away. Anyone scanning the old sticker will see that it's no longer active. You'll need to print and attach the new one."
        confirmLabel="Replace QR"
        loading={busy}
        onConfirm={rotate}
      />
      <ConfirmSheet
        open={sheet === "archive"}
        onClose={() => setSheet("")}
        title={`Remove ${asset.label}?`}
        text="Its QR stops working for good and it's removed from your list. Past alerts stay in your history."
        confirmLabel="Remove"
        tone="danger"
        loading={busy}
        onConfirm={archive}
      />
    </SecurityShell>
  );
}
