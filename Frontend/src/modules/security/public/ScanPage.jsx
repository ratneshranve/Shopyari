import React, { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Car, CheckCircle2, Loader2, Lock, Package, Phone, ShieldCheck, ShieldOff, UserRound, Users, WifiOff } from "lucide-react";
import { publicApi } from "../services/publicApi";

/**
 * What a stranger sees after scanning a sticker. No login, no app, no cookies.
 *
 * Built to be small and fast — no animation library, no global app chrome —
 * because it is opened on random phones, often on a weak signal, by someone
 * standing next to a car or a lost child.
 */

const INK = "#1C1A17";
const SOFT = "#6B635A";
const LINE = "#ECE5DA";
const GOLD = "#C9A04A";

const TYPE_ICONS = { vehicle: Car, person: Users, self: UserRound, item: Package };

const STRINGS = {
  en: {
    youScanned: "You scanned",
    whatsHappening: "What's happening?",
    pick: "Pick one — the owner gets an instant alert.",
    note: "Add a short note",
    noteOptional: "Add a short note (optional)",
    notePlaceholder: "e.g. Blocking gate no. 2, I'm waiting near the car",
    send: "Alert the owner",
    sending: "Sending…",
    sentTitle: "The owner has been alerted",
    sentText: "Thank you for helping. They've been notified on their phone right now.",
    emergency: "If someone is hurt or in danger, call 112 now.",
    call112: "Call 112",
    another: "Send another alert",
    pausedTitle: "This tag is paused",
    pausedText: "The owner has temporarily paused alerts for this tag.",
    inactiveTitle: "This tag is not active",
    inactiveText: "This QR is no longer in use. If you need help, contact local authorities.",
    unavailableTitle: "Service unavailable",
    unavailableText: "Alerts are temporarily unavailable. Please try again later.",
    offlineTitle: "Can't connect",
    offlineText: "Check your internet connection and try again.",
    retry: "Try again",
    privacy: "Your details are not shared with the owner.",
  },
  hi: {
    youScanned: "आपने स्कैन किया",
    whatsHappening: "क्या हो रहा है?",
    pick: "एक चुनें — मालिक को तुरंत सूचना मिलेगी।",
    note: "छोटा सा संदेश लिखें",
    noteOptional: "छोटा सा संदेश लिखें (वैकल्पिक)",
    notePlaceholder: "जैसे: गेट नंबर 2 के सामने खड़ी है, मैं कार के पास हूँ",
    send: "मालिक को सूचित करें",
    sending: "भेजा जा रहा है…",
    sentTitle: "मालिक को सूचना भेज दी गई है",
    sentText: "मदद के लिए धन्यवाद। उन्हें अभी उनके फ़ोन पर सूचना मिल गई है।",
    emergency: "अगर कोई घायल है या खतरे में है, तो तुरंत 112 पर कॉल करें।",
    call112: "112 पर कॉल करें",
    another: "एक और सूचना भेजें",
    pausedTitle: "यह टैग अभी बंद है",
    pausedText: "मालिक ने इस टैग की सूचनाएँ अस्थायी रूप से बंद की हैं।",
    inactiveTitle: "यह टैग सक्रिय नहीं है",
    inactiveText: "यह QR अब उपयोग में नहीं है। मदद के लिए स्थानीय अधिकारियों से संपर्क करें।",
    unavailableTitle: "सेवा उपलब्ध नहीं",
    unavailableText: "सूचनाएँ अभी उपलब्ध नहीं हैं। कृपया बाद में प्रयास करें।",
    offlineTitle: "कनेक्ट नहीं हो पाया",
    offlineText: "अपना इंटरनेट कनेक्शन जाँचें और फिर से प्रयास करें।",
    retry: "फिर से प्रयास करें",
    privacy: "आपकी जानकारी मालिक के साथ साझा नहीं की जाती।",
  },
};

const newIdemKey = () =>
  (window.crypto?.randomUUID?.() || `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 32);

function Frame({ children, brand, lang, setLang }) {
  return (
    <div className="min-h-screen w-full bg-[#F3EFE8]" style={{ fontFamily: "'Inter', system-ui, sans-serif", color: INK }}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col bg-[#FBF8F3]">
        <header className="flex items-center justify-between px-5 pb-2 pt-5">
          <span className="flex items-center gap-2 text-[13px] font-bold">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white" style={{ backgroundColor: INK }}>
              <ShieldCheck size={16} color="#E8C27A" />
            </span>
            {brand || "QR Security"}
          </span>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold"
            style={{ border: `1px solid ${LINE}` }}
          >
            {lang === "en" ? "हिंदी" : "English"}
          </button>
        </header>
        <main className="flex flex-1 flex-col px-5 pb-8">{children}</main>
      </div>
    </div>
  );
}

function StateCard({ icon: Icon, tone = "neutral", title, text, children }) {
  const colors = { neutral: ["#F3EFE8", SOFT], good: ["#DCFCE7", "#166534"], bad: ["#FEE2E2", "#991B1B"] }[tone];
  return (
    <div className="mt-10 flex flex-col items-center text-center">
      <span className="flex h-20 w-20 items-center justify-center rounded-full" style={{ backgroundColor: colors[0], color: colors[1] }}>
        <Icon size={38} />
      </span>
      <h1 className="mt-5 text-[23px] font-extrabold leading-tight" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>
        {title}
      </h1>
      <p className="mt-2 max-w-[340px] text-[14.5px] leading-relaxed" style={{ color: SOFT }}>
        {text}
      </p>
      {children}
    </div>
  );
}

export default function ScanPage() {
  const { code } = useParams();
  const [lang, setLang] = useState(() => (navigator.language || "").toLowerCase().startsWith("hi") ? "hi" : "en");
  const t = STRINGS[lang];
  const [tag, setTag] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [reasonKey, setReasonKey] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const [sent, setSent] = useState(null);
  const [website, setWebsite] = useState(""); // honeypot
  const idem = useRef(newIdemKey());

  const load = async () => {
    setLoadError(false);
    try {
      setTag(await publicApi.getTag(code));
    } catch {
      setLoadError(true);
    }
  };

  useEffect(() => {
    document.title = "Alert the owner";
    load();
  }, [code]);

  const reason = useMemo(() => tag?.reasons?.find((r) => r.key === reasonKey), [tag, reasonKey]);

  const choose = (key) => {
    setReasonKey(key);
    setSendError("");
    idem.current = newIdemKey();
  };

  const send = async () => {
    if (!reason) return;
    if (reason.noteRequired && note.trim().length < 3) {
      setSendError(t.note);
      return;
    }
    setSending(true);
    setSendError("");
    try {
      const result = await publicApi.sendAlert(code, { reasonKey, note: note.trim() || undefined, idemKey: idem.current, website: website || undefined });
      if (result?.sent) setSent({ severity: result.severity || reason.severity });
      else if (result?.state) setTag((x) => ({ ...x, state: result.state }));
    } catch (e) {
      setSendError(e.message);
    } finally {
      setSending(false);
    }
  };

  if (loadError) {
    return (
      <Frame lang={lang} setLang={setLang}>
        <StateCard icon={WifiOff} title={t.offlineTitle} text={t.offlineText}>
          <button type="button" onClick={load} className="mt-6 h-12 rounded-2xl px-6 text-[15px] font-semibold text-white" style={{ backgroundColor: INK }}>
            {t.retry}
          </button>
        </StateCard>
      </Frame>
    );
  }

  if (!tag) {
    return (
      <Frame lang={lang} setLang={setLang}>
        <div className="mt-6 space-y-3">
          <div className="h-[120px] animate-pulse rounded-[22px] bg-[#EEE7DC]" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[64px] animate-pulse rounded-[18px] bg-[#EEE7DC]" />
          ))}
        </div>
      </Frame>
    );
  }

  if (tag.state !== "active") {
    const map = {
      paused: [ShieldOff, t.pausedTitle, t.pausedText],
      unavailable: [ShieldOff, t.unavailableTitle, t.unavailableText],
      inactive: [ShieldOff, t.inactiveTitle, t.inactiveText],
    };
    const [Icon, title, text] = map[tag.state] || map.inactive;
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <StateCard icon={Icon} title={title} text={text}>
          <a href="tel:112" className="mt-6 inline-flex h-12 items-center gap-2 rounded-2xl bg-white px-6 text-[15px] font-semibold" style={{ border: `1px solid ${LINE}` }}>
            <Phone size={17} /> {t.call112}
          </a>
        </StateCard>
      </Frame>
    );
  }

  if (sent) {
    const urgent = sent.severity === "critical" || tag.type === "person" || tag.type === "self";
    return (
      <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
        <StateCard icon={CheckCircle2} tone="good" title={t.sentTitle} text={t.sentText}>
          {urgent ? (
            <div className="mt-6 w-full rounded-[20px] p-4 text-left" style={{ backgroundColor: "#FEE2E2", color: "#7F1D1D" }}>
              <p className="text-[14px] font-semibold">{t.emergency}</p>
              <a href="tel:112" className="mt-3 flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 text-[15px] font-bold text-white">
                <Phone size={18} /> {t.call112}
              </a>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setSent(null);
              setReasonKey("");
              setNote("");
            }}
            className="mt-6 text-[14px] font-semibold underline underline-offset-4"
            style={{ color: SOFT }}
          >
            {t.another}
          </button>
        </StateCard>
      </Frame>
    );
  }

  const Icon = TYPE_ICONS[tag.type] || Package;

  return (
    <Frame brand={tag.brandName} lang={lang} setLang={setLang}>
      {/* What was scanned */}
      <div className="mt-3 rounded-[24px] p-5 text-white shadow-[0_10px_28px_rgba(28,26,23,0.22)]" style={{ background: "linear-gradient(140deg,#24211D,#1C1A17 60%,#2E271C)" }}>
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10" style={{ color: "#E8C27A" }}>
            <Icon size={28} />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-white/55">
              {t.youScanned} · {tag.typeTitle}
            </p>
            <p className="mt-0.5 truncate text-[24px] font-extrabold leading-tight" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>
              {tag.label}
            </p>
          </div>
        </div>
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-white/[0.07] px-3.5 py-2.5 text-[12.5px] leading-snug text-white/80">
          <Lock size={14} className="mt-0.5 shrink-0" style={{ color: "#E8C27A" }} />
          {tag.supportText}
        </p>
      </div>

      {/* Reasons */}
      <h2 className="mt-6 text-[18px] font-extrabold" style={{ fontFamily: "'Manrope', 'Inter', sans-serif" }}>
        {t.whatsHappening}
      </h2>
      <p className="text-[13px]" style={{ color: SOFT }}>
        {t.pick}
      </p>

      <div className="mt-3 space-y-2" role="radiogroup">
        {tag.reasons.map((r) => {
          const on = r.key === reasonKey;
          const critical = r.severity === "critical";
          return (
            <button
              key={r.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => choose(r.key)}
              className="flex w-full items-center gap-3 rounded-[18px] bg-white px-4 py-3.5 text-left transition active:scale-[0.99]"
              style={{
                border: `2px solid ${on ? (critical ? "#DC2626" : INK) : LINE}`,
                boxShadow: on ? "0 4px 14px rgba(28,26,23,0.10)" : "none",
              }}
            >
              <span className="w-8 shrink-0 text-center text-[24px] leading-none" aria-hidden="true">{r.emoji || "•"}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{r.label}</span>
                {r.hint ? (
                  <span className="block text-[12.5px]" style={{ color: critical ? "#B91C1C" : SOFT }}>
                    {r.hint}
                  </span>
                ) : null}
              </span>
              <span
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                style={{ border: `2px solid ${on ? (critical ? "#DC2626" : INK) : "#CFC5B7"}` }}
              >
                {on ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: critical ? "#DC2626" : INK }} /> : null}
              </span>
            </button>
          );
        })}
      </div>

      {reason ? (
        <div className="mt-4">
          <label className="block text-[13px] font-semibold" htmlFor="sec-note">
            {reason.noteRequired ? t.note : t.noteOptional}
          </label>
          <textarea
            id="sec-note"
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 280))}
            rows={3}
            placeholder={t.notePlaceholder}
            className="mt-1.5 w-full resize-none rounded-2xl bg-white px-4 py-3 text-[15px] outline-none focus:ring-2"
            style={{ border: `1px solid ${LINE}`, "--tw-ring-color": `${GOLD}66` }}
          />
          <p className="text-right text-[11px]" style={{ color: SOFT }}>
            {note.length}/280
          </p>
        </div>
      ) : null}

      {/* Honeypot: hidden from people, irresistible to bots */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        aria-hidden="true"
        style={{ position: "absolute", left: "-10000px", width: 1, height: 1, opacity: 0 }}
      />

      {sendError ? <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] text-red-800">{sendError}</p> : null}

      <div className="sticky bottom-0 mt-auto pt-5" style={{ background: "linear-gradient(to top, #FBF8F3 75%, transparent)" }}>
        <button
          type="button"
          onClick={send}
          disabled={!reason || sending}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-bold text-white transition active:scale-[0.99] disabled:opacity-40"
          style={{ backgroundColor: reason?.severity === "critical" ? "#B91C1C" : INK }}
        >
          {sending ? <Loader2 size={20} className="animate-spin" /> : null}
          {sending ? t.sending : t.send}
        </button>
        <p className="mt-2 text-center text-[11.5px]" style={{ color: SOFT }}>
          {t.privacy}
        </p>
      </div>
    </Frame>
  );
}
