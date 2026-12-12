import { useState, useEffect, useMemo } from "react";
import { developerEnvAPI } from "../api";
import { toast } from "sonner";
import {
  Save, RotateCw, FileText, LayoutGrid, Search, Eye, EyeOff, Undo2, X, Lock,
  CreditCard, KeyRound, MessageSquare, MessageCircle, Flame, MapPin, Mail, Cloud,
  ShieldCheck, Server, AlertTriangle, Monitor, Copy, Smartphone, Check, Minus, ChevronDown,
} from "lucide-react";

/* ─────────────────────────────── Sections ───────────────────────────────
 * Server (.env) first, then by importance. source "db": stored encrypted in MongoDB (developer-managed).
 * source "server": startup keys kept in the server's Backend/.env file.
 */
const SECTIONS = [
  {
    id: "server", title: "Server (.env file)", icon: Server, source: "server",
    subtitle: "Startup settings kept in the server's .env file. Needed before the database connects.",
    keys: ["NODE_ENV", "PORT", "MONGODB_URI", "JWT_ACCESS_SECRET", "JWT_ACCESS_EXPIRES", "JWT_REFRESH_SECRET", "JWT_REFRESH_EXPIRES", "FRONTEND_URL", "CORS_ORIGIN", "SOCKET_CORS_ORIGIN", "REDIS_ENABLED", "REDIS_URL", "BULLMQ_ENABLED", "ENCRYPTION_KEY"],
  },
  {
    id: "payments", title: "Payments", icon: CreditCard, source: "db",
    subtitle: "Razorpay keys. Use rzp_test_ keys while testing and rzp_live_ keys in production.",
    keys: ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"],
  },
  {
    id: "otp", title: "OTP & Login", icon: KeyRound, source: "db",
    subtitle: "How login codes are generated, limited and tested.",
    keys: ["USE_DEFAULT_OTP", "OTP_EXPIRY", "OTP_EXPIRY_MINUTES", "OTP_EXPIRY_SECONDS", "OTP_MAX_ATTEMPTS", "OTP_RATE_LIMIT", "OTP_RATE_WINDOW"],
  },
  {
    id: "sms", title: "SMS", icon: MessageSquare, source: "db",
    subtitle: "SMS India Hub account that delivers login OTPs and QR Security alerts.",
    keys: ["SMS_INDIA_HUB_USERNAME", "SMS_INDIA_HUB_API_KEY", "SMS_INDIA_HUB_SENDER_ID", "SMS_INDIA_HUB_DLT_TEMPLATE_ID", "SMS_INDIA_HUB_PE_ID", "SECURITY_SMS_DLT_TEMPLATE_ID"],
  },
  {
    id: "whatsapp", title: "WhatsApp", icon: MessageCircle, source: "db",
    subtitle: "WhatsApp Cloud API used for QR Security alerts. Leave empty to send alerts by push and SMS only.",
    keys: ["WHATSAPP_CLOUD_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_SECURITY_ALERT_TEMPLATE", "WHATSAPP_TEMPLATE_LANG"],
  },
  {
    id: "firebase-server", title: "Firebase · Server", icon: Flame, source: "db",
    subtitle: "Push notifications and realtime tracking from the backend.",
    keys: ["FIREBASE_SERVICE_ACCOUNT", "FIREBASE_PROJECT_ID", "VITE_FIREBASE_DATABASE_URL"],
  },
  {
    id: "firebase-web", title: "Firebase · Web app", icon: Flame, source: "db",
    subtitle: "Public web config the backend serves to apps (GET /public/env) for login and web push.",
    keys: ["VITE_FIREBASE_API_KEY", "VITE_FIREBASE_AUTH_DOMAIN", "VITE_FIREBASE_PROJECT_ID", "VITE_FIREBASE_STORAGE_BUCKET", "VITE_FIREBASE_MESSAGING_SENDER_ID", "VITE_FIREBASE_APP_ID", "VITE_FIREBASE_MEASUREMENT_ID", "VITE_FIREBASE_VAPID_KEY"],
  },
  {
    id: "maps", title: "Maps & Media", icon: MapPin, source: "db",
    subtitle: "Google Maps for addresses and tracking; Pexels for stock images.",
    keys: ["GOOGLE_MAPS_API_KEY", "PEXELS_API_KEY"],
  },
  {
    id: "email", title: "Email (SMTP)", icon: Mail, source: "db",
    subtitle: "Outgoing email such as password resets and reports.",
    keys: ["EMAIL_HOST", "EMAIL_PORT", "EMAIL_USER", "EMAIL_PASS", "EMAIL_FROM"],
  },
  {
    id: "cloudinary", title: "Media storage", icon: Cloud, source: "db",
    subtitle: "Cloudinary account for uploaded images.",
    keys: ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET", "CLOUDINARY_FOLDER"],
  },
  {
    id: "security", title: "Rate limiting & Security", icon: ShieldCheck, source: "db",
    subtitle: "Request limits per user/IP and password hashing strength.",
    keys: ["RATE_LIMIT_ENABLED", "RATE_LIMIT_WINDOW", "RATE_LIMIT_MAX", "RATE_LIMIT_DEV_MAX", "AUTH_RATE_LIMIT_WINDOW", "AUTH_RATE_LIMIT_MAX", "REALTIME_RATE_LIMIT_WINDOW", "REALTIME_RATE_LIMIT_MAX", "BCRYPT_SALT_ROUNDS"],
  },
];

const DB_SECTIONS = SECTIONS.filter((s) => s.source === "db");
const DB_KEYS = DB_SECTIONS.flatMap((s) => s.keys);

/* ───────────────────────────── Field details ─────────────────────────────
 * type: text (default) | secret | bool | select | json | number
 * wide: spans both columns
 */
const FIELDS = {
  // Payments
  RAZORPAY_KEY_ID: { label: "Key ID", ph: "rzp_test_xxxxxxxxxxxx", hint: "Razorpay Dashboard → Account & Settings → API keys." },
  RAZORPAY_KEY_SECRET: { label: "Key secret", type: "secret" },
  RAZORPAY_WEBHOOK_SECRET: { label: "Webhook secret", type: "secret", hint: "Razorpay Dashboard → Webhooks." },
  // OTP
  USE_DEFAULT_OTP: { label: "Default OTP (SMS off)", type: "bool", hint: "When on, no SMS is sent and every login uses the default OTP. Development only. Default off." },
  OTP_EXPIRY: { label: "OTP expiry (duration)", ph: "5m", hint: "Like 5m. Default 5m." },
  OTP_EXPIRY_MINUTES: { label: "Admin OTP expiry (minutes)", type: "number", ph: "10", hint: "Admin password-reset OTP. Default 10." },
  OTP_EXPIRY_SECONDS: { label: "User OTP expiry (seconds)", type: "number", ph: "300", hint: "Customer, restaurant and delivery login OTP. Default 300." },
  OTP_MAX_ATTEMPTS: { label: "Max wrong attempts", type: "number", ph: "5", hint: "Default 5." },
  OTP_RATE_LIMIT: { label: "OTP requests allowed", type: "number", ph: "3", hint: "Per phone, within the window below. Default 3." },
  OTP_RATE_WINDOW: { label: "Request window (seconds)", type: "number", ph: "600", hint: "Default 600." },
  // SMS
  SMS_INDIA_HUB_USERNAME: { label: "Username" },
  SMS_INDIA_HUB_API_KEY: { label: "API key", type: "secret" },
  SMS_INDIA_HUB_SENDER_ID: { label: "Sender ID" },
  SMS_INDIA_HUB_DLT_TEMPLATE_ID: { label: "OTP DLT template ID" },
  SMS_INDIA_HUB_PE_ID: { label: "PE ID (DLT entity)" },
  SECURITY_SMS_DLT_TEMPLATE_ID: { label: "QR Security alert DLT template ID", hint: "Empty: QR Security alerts are not sent by SMS." },
  // WhatsApp
  WHATSAPP_CLOUD_TOKEN: { label: "Cloud API token", type: "secret", wide: true },
  WHATSAPP_PHONE_NUMBER_ID: { label: "Phone number ID" },
  WHATSAPP_SECURITY_ALERT_TEMPLATE: { label: "Alert template name" },
  WHATSAPP_TEMPLATE_LANG: { label: "Template language", ph: "en" },
  // Firebase
  FIREBASE_SERVICE_ACCOUNT: { label: "Service account JSON", type: "json", wide: true, ph: '{"type":"service_account","project_id":"..."}', hint: "Firebase Console → Project settings → Service accounts → Generate key." },
  FIREBASE_PROJECT_ID: { label: "Project ID", ph: "your-project-id" },
  VITE_FIREBASE_DATABASE_URL: { label: "Realtime Database URL", ph: "https://your-project-default-rtdb.firebaseio.com" },
  VITE_FIREBASE_API_KEY: { label: "Web API key", ph: "AIzaSy..." },
  VITE_FIREBASE_AUTH_DOMAIN: { label: "Auth domain", ph: "your-project.firebaseapp.com" },
  VITE_FIREBASE_PROJECT_ID: { label: "Project ID", ph: "your-project-id" },
  VITE_FIREBASE_STORAGE_BUCKET: { label: "Storage bucket", ph: "your-project.firebasestorage.app" },
  VITE_FIREBASE_MESSAGING_SENDER_ID: { label: "Messaging sender ID", ph: "123456789012" },
  VITE_FIREBASE_APP_ID: { label: "App ID", ph: "1:123456789012:web:abc123" },
  VITE_FIREBASE_MEASUREMENT_ID: { label: "Measurement ID", ph: "G-XXXXXXXXXX" },
  VITE_FIREBASE_VAPID_KEY: { label: "Web push key (VAPID)", ph: "BL...", wide: true },
  // Maps & Media
  GOOGLE_MAPS_API_KEY: { label: "Google Maps key", ph: "AIzaSy...", hint: "Sent to apps through GET /public/env. Restrict it to your domains and app IDs in Google Cloud." },
  PEXELS_API_KEY: { label: "Pexels API key", type: "secret" },
  // Email
  EMAIL_HOST: { label: "SMTP host", ph: "smtp.gmail.com" },
  EMAIL_PORT: { label: "SMTP port", type: "number", ph: "587" },
  EMAIL_USER: { label: "Username", ph: "you@gmail.com" },
  EMAIL_PASS: { label: "Password / app password", type: "secret" },
  EMAIL_FROM: { label: "From address", ph: "Shopyari <no-reply@example.com>", wide: true },
  // Cloudinary
  CLOUDINARY_CLOUD_NAME: { label: "Cloud name", ph: "your-cloud-name" },
  CLOUDINARY_API_KEY: { label: "API key", ph: "123456789012345" },
  CLOUDINARY_API_SECRET: { label: "API secret", type: "secret" },
  CLOUDINARY_FOLDER: { label: "Upload folder", ph: "shopyari", hint: "Optional. Folder new uploads go into." },
  // Security
  RATE_LIMIT_ENABLED: { label: "Rate limiting", type: "bool", defaultOn: true },
  RATE_LIMIT_WINDOW: { label: "API window (minutes)", type: "number", ph: "15", hint: "Default 15." },
  RATE_LIMIT_MAX: { label: "API requests per window", type: "number", ph: "3500", hint: "Per signed-in user, else per IP. Production. Default 3500." },
  RATE_LIMIT_DEV_MAX: { label: "API requests per window (development)", type: "number", ph: "2000", hint: "Default 2000. Used only when NODE_ENV is not production." },
  AUTH_RATE_LIMIT_WINDOW: { label: "Login window (minutes)", type: "number", ph: "15", hint: "Default 15." },
  AUTH_RATE_LIMIT_MAX: { label: "Login requests per window", type: "number", ph: "30", hint: "Default 30." },
  REALTIME_RATE_LIMIT_WINDOW: { label: "Realtime window (minutes)", type: "number", ph: "1", hint: "Location pings and order sync. Default 1." },
  REALTIME_RATE_LIMIT_MAX: { label: "Realtime requests per window", type: "number", ph: "240", hint: "Default 240." },
  BCRYPT_SALT_ROUNDS: { label: "Password hash rounds", type: "number", ph: "10", hint: "10–12 recommended (8–15 allowed). Higher is slower." },
  // Server (.env)
  NODE_ENV: { label: "Environment", type: "select", options: ["development", "production", "test"] },
  PORT: { label: "API port", type: "number", ph: "5000" },
  MONGODB_URI: { label: "MongoDB URI", type: "secret", wide: true, ph: "mongodb+srv://user:pass@cluster/db" },
  JWT_ACCESS_SECRET: { label: "Access token secret", type: "secret", hint: "Changing it logs everyone out." },
  JWT_ACCESS_EXPIRES: { label: "Access token lifetime", ph: "15m", hint: "Default 15m. Leave empty to keep the default." },
  JWT_REFRESH_SECRET: { label: "Refresh token secret", type: "secret", hint: "Changing it logs everyone out." },
  JWT_REFRESH_EXPIRES: { label: "Refresh token lifetime", ph: "7d", hint: "Default 7d. Leave empty to keep the default." },
  FRONTEND_URL: { label: "Website URL", ph: "https://shopyari.in", hint: "Used in links sent by email." },
  CORS_ORIGIN: { label: "Allowed website URL(s)", wide: true, ph: "https://shopyari.in", hint: "Only these sites can call the API from a browser. Comma separated, include https://." },
  SOCKET_CORS_ORIGIN: { label: "Allowed realtime (socket) URL(s)", wide: true, ph: "https://shopyari.in", hint: "Comma separated. Empty: the same as above." },
  REDIS_ENABLED: { label: "Redis", type: "bool" },
  REDIS_URL: { label: "Redis URL", type: "secret", ph: "redis://127.0.0.1:6379", hint: "Only used when Redis is on." },
  BULLMQ_ENABLED: { label: "Background queues (BullMQ)", type: "bool", hint: "Needs Redis." },
  ENCRYPTION_KEY: { label: "Encryption key", type: "secret", hint: "Encrypts the keys saved in the database. Can't be changed here." },
};

/**
 * What the backend uses when a key is not set. Shown pre-filled in the inputs (tagged "Default").
 * Unchanged defaults are never saved: the backend applies them itself. No secrets here.
 */
const FIELD_DEFAULTS = {
  // OTP & Login
  USE_DEFAULT_OTP: "false",
  OTP_EXPIRY: "5m", OTP_EXPIRY_MINUTES: "10", OTP_EXPIRY_SECONDS: "300", OTP_MAX_ATTEMPTS: "5", OTP_RATE_LIMIT: "3", OTP_RATE_WINDOW: "600",
  // Email
  EMAIL_PORT: "587",
  // Security
  RATE_LIMIT_ENABLED: "true", RATE_LIMIT_WINDOW: "15", RATE_LIMIT_MAX: "3500", RATE_LIMIT_DEV_MAX: "2000",
  AUTH_RATE_LIMIT_WINDOW: "15", AUTH_RATE_LIMIT_MAX: "30", REALTIME_RATE_LIMIT_WINDOW: "1", REALTIME_RATE_LIMIT_MAX: "240", BCRYPT_SALT_ROUNDS: "10",
  // Server (.env)
  NODE_ENV: "development", PORT: "5000",
  JWT_ACCESS_EXPIRES: "15m", JWT_REFRESH_EXPIRES: "7d",
  REDIS_ENABLED: "false", BULLMQ_ENABLED: "false",
};

const fieldOf = (key) => FIELDS[key] || { label: key };

/* Every database key listed here is read by the backend today. */
const IN_USE = new Set(DB_KEYS);
/* ───────────────────────────── .env text helpers ───────────────────────────── */
const formatEnvValue = (value) => {
  const v = String(value ?? "");
  if (v === "") return "";
  if (!/[\s#"'`]/.test(v)) return v;
  if (v.includes('"') && !v.includes("'")) return `'${v}'`;
  return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`;
};

// Server keys that can be written from the .env text view (ENCRYPTION_KEY is read-only)
const SERVER_TEXT_KEYS = SECTIONS.find((s) => s.source === "server").keys.filter((k) => k !== "ENCRYPTION_KEY");

// Frontend/.env keys: ignored if pasted here (they belong in Frontend/.env)
const FRONTEND_TEXT_KEYS = ["VITE_API_BASE_URL", "VITE_GOOGLE_MAPS_API_KEY", "VITE_RAZORPAY_KEY_ID", "VITE_ENABLE_MAP_SIMULATION", "VITE_BACKEND_PROXY_TARGET"];

const banner = (title) => `# ─────────────── ${title} ───────────────`;

/**
 * Build the full backend env text:
 *   1. Backend/.env (server settings, real values; developer panel)
 *   2. Keys saved in the database (developer panel)
 * `server` = { values, meta, secrets }: secrets = real secret values (from ?reveal=1).
 */
const toEnvText = (values, server = null) => {
  const blocks = [];
  if (server) {
    const lines = [banner("Backend/.env (server settings)")];
    [...SERVER_TEXT_KEYS, "ENCRYPTION_KEY"].forEach((k) => {
      const typed = server.values[k] ?? "";
      const v = typed || server.secrets?.[k] || "";
      lines.push(`${k}=${formatEnvValue(v)}`);
    });
    blocks.push(lines.join("\n"));
  }
  blocks.push(banner("Saved in the database (developer panel)"));
  DB_SECTIONS.forEach((s) => {
    blocks.push([`# ${s.title}`, ...s.keys.map((k) => `${k}=${formatEnvValue(values[k])}`)].join("\n"));
  });
  return blocks.join("\n\n") + "\n";
};

const parseEnvText = (text, allowServer = false) => {
  const values = {};
  const serverValues = {};
  const readOnly = {};
  const unknown = [];
  const invalid = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) { invalid.push(i + 1); return; }
    const key = m[1];
    let value = m[2].trim();
    const q = value[0];
    if ((q === '"' || q === "'" || q === "`") && value.length > 1 && value.endsWith(q)) {
      value = value.slice(1, -1);
      if (q === '"') value = value.replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    } else {
      value = value.replace(/\s+#.*$/, "");
    }
    if (DB_KEYS.includes(key)) values[key] = value;
    else if (allowServer && SERVER_TEXT_KEYS.includes(key)) serverValues[key] = value;
    else if (key === "ENCRYPTION_KEY") readOnly[key] = value;
    else if (FRONTEND_TEXT_KEYS.includes(key)) return; // Frontend/.env key: not saved from here
    else unknown.push(key);
  });
  return { values, serverValues, readOnly, unknown, invalid };
};

/* ───────────────────────────── Small UI pieces ───────────────────────────── */
const inputBase =
  "w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition " +
  "focus:border-slate-400 focus:ring-2 focus:ring-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 " +
  "";

function StatusPill({ status }) {
  const styles = {
    edited: "bg-blue-50 text-blue-700 ring-blue-200",
    set: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    empty: "bg-slate-50 text-slate-500 ring-slate-200",
    locked: "bg-slate-100 text-slate-600 ring-slate-200",
    default: "bg-amber-50 text-amber-700 ring-amber-200",
  };
  const label = { edited: "Edited", set: "Set", empty: "Not set", locked: "Read-only", default: "Default" }[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${styles[status]}`}>
      {status === "set" && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
      {status === "edited" && <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />}
      {status === "locked" && <Lock className="h-3 w-3" />}
      {label}
    </span>
  );
}

function Field({ envKey, value, original, isSet, masked, readOnly, usingDefault, onChange, onUndo, onClear }) {
  const meta = fieldOf(envKey);
  const later = DB_KEYS.includes(envKey) && !IN_USE.has(envKey);
  const [reveal, setReveal] = useState(false);
  const type = meta.type || "text";
  const edited = value !== original;
  const status = readOnly ? "locked" : edited ? "edited" : usingDefault ? "default" : (isSet || value) ? "set" : "empty";
  const placeholder = masked ? `${masked}  ·  type to replace` : meta.ph ? `e.g. ${meta.ph}` : "Not set";

  let jsonError = "";
  if (type === "json" && value.trim()) {
    try { JSON.parse(value); } catch { jsonError = "Not valid JSON"; }
  }
  let numberError = "";
  if (type === "number" && value.trim() && !/^\d+$/.test(value.trim())) numberError = "Numbers only";

  let control;
  if (type === "choice") {
    const current = value || meta.fallback || "";
    control = (
      <div className="flex flex-wrap gap-2">
        {(meta.options || []).map((o) => {
          const selected = current === o.value;
          return (
            <button
              key={o.value}
              type="button"
              disabled={readOnly}
              onClick={() => onChange(o.value)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                selected
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500"
                  : "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900"
              }`}
            >
              <span className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${selected ? "border-emerald-500 bg-emerald-500" : "border-slate-300"}`}>
                {selected && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
              </span>
              {o.label}
            </button>
          );
        })}
      </div>
    );
  } else if (type === "bool") {
    // Switch: green when on. An empty value shows the key's default (meta.defaultOn, else off).
    const isOn = value === "" ? Boolean(meta.defaultOn) : /^(true|1|yes|on)$/i.test(value.trim());
    control = (
      <div className="flex items-center gap-3 py-0.5">
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label={meta.label}
          disabled={readOnly}
          onClick={() => onChange(isOn ? "false" : "true")}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
            isOn ? "bg-emerald-500" : "bg-slate-300"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
              isOn ? "translate-x-[22px]" : "translate-x-0.5"
            }`}
          />
        </button>
        <span className={`text-sm font-medium ${isOn ? "text-emerald-600" : "text-slate-500"}`}>
          {isOn ? "On" : "Off"}
        </span>
      </div>
    );
  } else if (type === "select") {
    control = (
      <select value={value} disabled={readOnly} onChange={(e) => onChange(e.target.value)} className={`${inputBase} border-slate-300`}>
        <option value="">Not set</option>
        {(meta.options || []).map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  } else if (type === "json") {
    control = (
      <textarea
        value={value}
        disabled={readOnly}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={value ? 4 : 2}
        spellCheck={false}
        className={`${inputBase} resize-y leading-5 ${jsonError ? "border-red-300" : "border-slate-300"}`}
      />
    );
  } else {
    const isSecret = type === "secret";
    control = (
      <div className="relative">
        <input
          type={isSecret && !reveal ? "password" : "text"}
          inputMode={type === "number" ? "numeric" : undefined}
          value={value}
          disabled={readOnly}
          onChange={(e) => onChange(e.target.value)}
          placeholder={readOnly ? (masked || "Not set") : placeholder}
          autoComplete="new-password"
          spellCheck={false}
          className={`${inputBase} ${isSecret ? "pr-10" : ""} ${numberError ? "border-red-300" : "border-slate-300"}`}
        />
        {isSecret && !readOnly && (
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
            title={reveal ? "Hide" : "Show"}
          >
            {reveal ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
    );
  }

  // One row: name + key + hint on the left, value on the right
  return (
    <div className="group grid grid-cols-1 items-center gap-1.5 px-4 py-2.5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-700">{meta.label}</span>
          {later && <span title="Saved in the database; the backend does not use it yet" className="rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-medium text-violet-700 ring-1 ring-inset ring-violet-200">Not used yet</span>}
          <StatusPill status={status} />
        </div>
        <div className="truncate text-xs text-slate-400">{envKey}</div>
        {meta.hint && <p className="text-[11px] leading-4 text-slate-500">{meta.hint}</p>}
      </div>
      <div className="min-w-0">
        <div className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1">{control}</div>
          {edited ? (
            <button type="button" onClick={onUndo} title="Undo change" className="mt-0.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
              <Undo2 className="h-4 w-4" />
            </button>
          ) : !readOnly && value && onClear ? (
            <button type="button" onClick={onClear} title="Clear value" className="mt-0.5 rounded p-1 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-red-600 group-hover:opacity-100">
              <X className="h-4 w-4" />
            </button>
          ) : (
            <span className="w-6 shrink-0" />
          )}
        </div>
        {(jsonError || numberError) && <p className="mt-1 text-xs text-red-600">{jsonError || numberError}</p>}
      </div>
    </div>
  );
}

/* ───────────────────────────── Page ───────────────────────────── */
/* Frontend/.env template for a new developer (example values). The web build still reads these at build time. */
const FRONTEND_TEMPLATE = [
  "VITE_API_BASE_URL=http://localhost:5000/api/v1",
  "VITE_GOOGLE_MAPS_API_KEY=AIzaSy...",
  "VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx",
  "VITE_FIREBASE_API_KEY=AIzaSy...",
  "VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com",
  "VITE_FIREBASE_PROJECT_ID=your-project-id",
  "VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app",
  "VITE_FIREBASE_MESSAGING_SENDER_ID=123456789012",
  "VITE_FIREBASE_APP_ID=1:123456789012:web:abc123",
  "VITE_FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com",
  "VITE_FIREBASE_VAPID_KEY=BL...",
].join("\n");

function FrontendEnvSection() {
  const [open, setOpen] = useState(false);
  const copyText = async (value, message) => {
    try {
      await navigator.clipboard.writeText(value + "\n");
      toast.success(message);
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-indigo-600 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Monitor className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
              Frontend (.env file)
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-medium text-indigo-700">Frontend/.env</span>
            </h2>
            <p className="text-sm text-slate-500">Add this in Frontend/.env to start the frontend. Use the same public values as above.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-2 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50"
        >
          <FileText className="h-4 w-4" />
          {open ? "Hide template" : "Show Frontend/.env template"}
        </button>
      </div>

      {open && (
        <div className="overflow-hidden rounded-xl border border-indigo-200">
          <div className="border-b border-indigo-800 bg-indigo-950 px-4 py-2 text-xs text-indigo-200">
            Add this env to <code className="font-semibold text-white">Frontend/.env</code> to start the frontend. Only public keys go here, never secrets.
          </div>
          <div className="flex items-start justify-between gap-3 bg-slate-950 px-4 py-3">
            <pre className="overflow-x-auto font-mono text-[13px] leading-6 text-indigo-50">{FRONTEND_TEMPLATE}</pre>
            <button
              type="button"
              onClick={() => copyText(FRONTEND_TEMPLATE, "Template copied. Paste it into Frontend/.env")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-indigo-700 px-2.5 py-1.5 text-xs font-medium text-indigo-100 hover:bg-indigo-900"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy
            </button>
          </div>
        </div>
      )}

    </section>
  );
}

/* Backend/.env template for a new developer. Example values only: never real secrets. */
const randomSecret = () => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

const buildBackendTemplate = (jwtAccess, jwtRefresh) => [
  "NODE_ENV=development",
  "PORT=5000",
  "MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/DATABASE",
  `JWT_ACCESS_SECRET=${jwtAccess}`,
  `JWT_REFRESH_SECRET=${jwtRefresh}`,
  "ENCRYPTION_KEY=ASK_ADMIN_FOR_THE_SAME_KEY",
].join("\n");

function BackendEnvSetupSection() {
  const [open, setOpen] = useState(false);
  const [secrets] = useState(() => [randomSecret(), randomSecret()]);
  const text = buildBackendTemplate(secrets[0], secrets[1]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text + "\n");
      toast.success("Copied. Paste it into Backend/.env");
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-teal-600 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
            <Server className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
              Backend (.env file)
              <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-700">Backend/.env</span>
            </h2>
            <p className="text-sm text-slate-500">Add this in Backend/.env to start the server. Every other key comes from this page.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-sm font-medium text-teal-700 hover:bg-teal-50"
        >
          <FileText className="h-4 w-4" />
          {open ? "Hide template" : "Show Backend/.env template"}
        </button>
      </div>

      {open && (
        <>
          <div className="flex items-start gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-900">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
            <span>
              Add this env to <code className="font-semibold">Backend/.env</code> to start the server.
              Fill in <code className="font-semibold">MONGODB_URI</code> and <code className="font-semibold">ENCRYPTION_KEY</code> (ask the admin).
            </span>
          </div>
          <div className="overflow-hidden rounded-xl border border-teal-200">
            <div className="flex items-start justify-between gap-3 bg-slate-950 px-4 py-3">
              <pre className="overflow-x-auto font-mono text-[13px] leading-6 text-teal-50">{text}</pre>
              <button
                type="button"
                onClick={copy}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-teal-700 px-2.5 py-1.5 text-xs font-medium text-teal-100 hover:bg-teal-900"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* Native apps (one codebase for web, Android and iOS): the only values baked into a build. Everything else comes from this page via the backend. */
const MOBILE_BUILD_VALUES = [
  { key: "VITE_API_BASE_URL in Frontend/.env", what: "Backend API address", apps: [true, true, true] },
  { key: "google-services.json", what: "Push notifications (Android file)", apps: [false, true, false] },
  { key: "GoogleService-Info.plist", what: "Push notifications (iOS file)", apps: [false, false, true] },
];
const MOBILE_APPS = ["Web", "Android", "iOS"];

function MobileAppsNote() {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-rose-600 pb-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
              Apps (build-time)
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">web · android · ios</span>
            </h2>
            <p className="text-sm text-slate-500">
              Only these are required at build time. Keys the backend serves (maps, Firebase web config) come from this page automatically.
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-rose-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-rose-50/70 text-xs text-slate-600">
            <tr>
              <th className="px-4 py-2 text-left font-medium">Value</th>
              {MOBILE_APPS.map((a) => <th key={a} className="w-24 px-2 py-2 text-center font-medium">{a}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-rose-50">
            {MOBILE_BUILD_VALUES.map((row) => (
              <tr key={row.key}>
                <td className="px-4 py-2">
                  <div className="font-medium text-slate-700">{row.what}</div>
                  <div className="text-xs text-slate-400">{row.key}</div>
                </td>
                {row.apps.map((needed, i) => (
                  <td key={MOBILE_APPS[i]} className="px-2 py-2 text-center">
                    {needed
                      ? <Check className="mx-auto h-4 w-4 text-emerald-600" />
                      : <Minus className="mx-auto h-4 w-4 text-slate-300" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="space-y-1 border-t border-rose-100 bg-rose-50/40 px-4 py-3 text-xs text-slate-600">
          <li>• Changing any of these needs a new build.</li>
        </ul>
      </div>
    </section>
  );
}
export default function Keys() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [needsReload, setNeedsReload] = useState(false);
  const [viewMode, setViewMode] = useState("form"); // "form" | "env"
  const [envText, setEnvText] = useState("");
  const [query, setQuery] = useState("");

  // DB (admin-managed) keys
  const [dbOriginal, setDbOriginal] = useState({});
  const [dbDraft, setDbDraft] = useState({});
  // Server .env keys
  const [server, setServer] = useState({});
  const [serverDraft, setServerDraft] = useState({});
  const [canManageServer, setCanManageServer] = useState(false); // developer panel
  // Real secret values of Backend/.env, loaded only when the "Full backend env" view opens
  const [serverSecrets, setServerSecrets] = useState({});
  // Keys whose input is pre-filled with the default (not stored anywhere yet)
  const [defaultKeys, setDefaultKeys] = useState(new Set());
  // Collapsible sections (VoIP, voice calls) start closed
  const [openSections, setOpenSections] = useState(new Set());
  const toggleSection = (id) => setOpenSections((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const [loadError, setLoadError] = useState("");
  const [canSave, setCanSave] = useState(true);

  const fetchAll = async () => {
    try {
      setLoading(true);
      setLoadError("");
      const [dbRes, serverRes] = await Promise.all([
        developerEnvAPI.getEnvSettings(),
        // A refused server .env read (403) hides the section
        developerEnvAPI.getServerEnv().catch((err) => {
          if (err?.response?.status === 403) return null;
          throw err;
        }),
      ]);
      setCanManageServer(Boolean(serverRes));
      const dbData = dbRes?.data?.data?.keys || {};
      setCanSave(dbRes?.data?.data?.canSave !== false);
      const values = {};
      const fromDefault = new Set();
      DB_KEYS.forEach((k) => {
        const stored = String(dbData[k]?.value ?? "");
        if (stored === "" && FIELD_DEFAULTS[k] !== undefined) { values[k] = FIELD_DEFAULTS[k]; fromDefault.add(k); }
        else values[k] = stored;
      });
      setDbOriginal(values);
      setDbDraft(values);

      const serverData = serverRes?.data?.data || {};
      // Keys not in .env show their default (secrets are never pre-filled)
      Object.entries(serverData).forEach(([k, v]) => {
        if (!v?.isSet && !v?.isSecret && String(v?.value ?? "") === "" && FIELD_DEFAULTS[k] !== undefined) {
          serverData[k] = { ...v, value: FIELD_DEFAULTS[k] };
          fromDefault.add(k);
        }
      });
      setDefaultKeys(fromDefault);
      setServer(serverData);
      const sv = {};
      Object.entries(serverData).forEach(([k, v]) => { sv[k] = String(v?.value ?? ""); });
      setServerDraft(sv);
    } catch (error) {
      setLoadError(error?.response?.data?.message || "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  const serverOriginal = useMemo(() => {
    const o = {};
    Object.entries(server).forEach(([k, v]) => { o[k] = String(v?.value ?? ""); });
    return o;
  }, [server]);

  const dbChanges = useMemo(() => DB_KEYS.filter((k) => (dbDraft[k] ?? "") !== (dbOriginal[k] ?? "")), [dbDraft, dbOriginal]);
  const serverChanges = useMemo(
    () => Object.keys(serverDraft).filter((k) => (serverDraft[k] ?? "") !== (serverOriginal[k] ?? "")),
    [serverDraft, serverOriginal]
  );
  const changeCount = dbChanges.length + serverChanges.length;

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!changeCount) return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [changeCount]);

  const isFieldSet = (section, key) =>
    section.source === "server" ? Boolean(server[key]?.isSet || serverDraft[key]) : Boolean(dbDraft[key]);

  // Keys shown for a section (SMS: only the chosen provider's fields)
  const sectionKeys = (sec) => {
    if (!sec.providerKey) return sec.keys;
    const chosen = dbDraft[sec.providerKey] || sec.defaultProvider;
    return [sec.providerKey, ...(sec.providers[chosen] || []), ...(sec.sharedKeys || [])];
  };

  const matches = (key) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return key.toLowerCase().includes(q) || fieldOf(key).label.toLowerCase().includes(q);
  };

  const visibleSections = SECTIONS
    .filter((s) => s.source !== "server" || canManageServer)
    .map((s) => ({ ...s, visibleKeys: sectionKeys(s).filter(matches) }))
    .filter((s) => s.visibleKeys.length);

  // Server block in the .env text only when the server .env could be read
  const serverTextSource = (values, secrets = serverSecrets) =>
    (canManageServer ? { values, meta: server, secrets } : null);

  /**
   * Read the .env text back into the drafts. Database keys: a missing line clears the key.
   * Server keys: a missing line keeps the current value (so deleting a line can't wipe PORT etc.);
   * a secret left as it was (or emptied) is kept; an empty non-secret removes it from .env.
   * Returns { db, server } or null when the text has errors.
   */
  const applyEnvText = () => {
    const { values, serverValues, readOnly, unknown, invalid } = parseEnvText(envText, canManageServer);
    if (invalid.length) {
      toast.error(`Invalid line(s): ${invalid.join(", ")}. Use KEY=value format.`);
      return null;
    }
    if (unknown.length) toast.warning(`Ignored (not managed here): ${unknown.join(", ")}`);
    if ("ENCRYPTION_KEY" in readOnly && readOnly.ENCRYPTION_KEY !== (serverSecrets.ENCRYPTION_KEY ?? readOnly.ENCRYPTION_KEY)) {
      toast.warning("ENCRYPTION_KEY can't be changed from the developer panel. Your change was ignored.");
    }
    const nextDb = {};
    DB_KEYS.forEach((k) => { nextDb[k] = values[k] ?? ""; });
    setDbDraft(nextDb);

    let nextServer = serverDraft;
    if (canManageServer) {
      nextServer = { ...serverDraft };
      SERVER_TEXT_KEYS.forEach((k) => {
        if (!(k in serverValues)) return;
        const v = serverValues[k];
        // Secret shown with its real value and not edited: nothing to save
        if (server[k]?.isSecret && v === (serverSecrets[k] ?? "")) nextServer[k] = "";
        else nextServer[k] = v;
      });
      setServerDraft(nextServer);
    }
    return { db: nextDb, server: nextServer };
  };

  const switchView = async (mode) => {
    if (mode === viewMode) return;
    if (mode === "env") {
      let secrets = serverSecrets;
      if (canManageServer) {
        try {
          const res = await developerEnvAPI.getServerEnv(true);
          secrets = {};
          Object.entries(res?.data?.data || {}).forEach(([k, v]) => {
            if (v?.secretValue !== undefined) secrets[k] = v.secretValue;
          });
          setServerSecrets(secrets);
        } catch (error) {
          toast.error(error?.response?.data?.message || "Could not load server secrets");
        }
      }
      setEnvText(toEnvText(dbDraft, serverTextSource(serverDraft, secrets)));
    } else {
      if (!applyEnvText()) return;
      setServerSecrets({}); // don't keep real secrets in memory outside this view
    }
    setViewMode(mode);
  };

  const discardChanges = () => {
    setDbDraft(dbOriginal);
    setServerDraft(serverOriginal);
    if (viewMode === "env") setEnvText(toEnvText(dbOriginal, serverTextSource(serverOriginal)));
  };

  const handleSave = async () => {
    if (saving) return;
    let draft = dbDraft;
    let sDraft = serverDraft;
    if (viewMode === "env") {
      const parsed = applyEnvText();
      if (!parsed) return;
      draft = parsed.db;
      sDraft = parsed.server;
    }
    const dbKeys = DB_KEYS.filter((k) => (draft[k] ?? "") !== (dbOriginal[k] ?? ""));
    const srvKeys = canManageServer ? Object.keys(sDraft).filter((k) => (sDraft[k] ?? "") !== (serverOriginal[k] ?? "")) : [];
    if (!dbKeys.length && !srvKeys.length) {
      toast.info("No changes to save");
      return;
    }

    // Basic checks before saving
    const problems = [];
    [...dbKeys.map((k) => [k, draft[k] ?? ""]), ...srvKeys.map((k) => [k, sDraft[k] ?? ""])].forEach(([k, v]) => {
      const t = fieldOf(k).type;
      if (t === "json" && v.trim()) { try { JSON.parse(v); } catch { problems.push(`${fieldOf(k).label}: not valid JSON`); } }
      if (t === "number" && v.trim() && !/^\d+$/.test(v.trim())) problems.push(`${fieldOf(k).label}: numbers only`);
    });
    if (problems.length) { toast.error(problems.join(". ")); return; }

    try {
      setSaving(true);
      if (dbKeys.length) {
        const payload = {};
        dbKeys.forEach((k) => { payload[k] = draft[k] ?? ""; });
        await developerEnvAPI.updateEnvSettings(payload);
      }
      if (srvKeys.length) {
        const payload = {};
        srvKeys.forEach((k) => { payload[k] = sDraft[k] ?? ""; });
        await developerEnvAPI.updateServerEnv(payload);
      }
      toast.success(`Saved ${dbKeys.length + srvKeys.length} change(s). Reload servers to apply everywhere.`);
      setNeedsReload(true);
      setViewMode("form");
      setServerSecrets({});
      await fetchAll();
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleReloadServers = async () => {
    if (!window.confirm("Reload all backend servers now? Live requests may be interrupted for a few seconds.")) return;
    try {
      setReloading(true);
      const response = await developerEnvAPI.reloadServers();
      if (response?.data?.success) {
        toast.success(response.data.message || "Reloading servers...");
        setNeedsReload(false);
        setTimeout(() => { fetchAll(); setReloading(false); }, 8000);
        return;
      }
      setReloading(false);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to reload servers");
      setReloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-slate-900" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-sm text-red-600">{loadError}</p>
        <button type="button" onClick={fetchAll} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
          <RotateCw className="h-4 w-4" /> Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28">
      {!canSave && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Keys cannot be saved yet: add <code className="font-semibold">ENCRYPTION_KEY=a-long-random-text</code> to the server's .env and restart the server.
        </p>
      )}
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-900">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white"><KeyRound className="h-5 w-5" /></span>
            Environment & Keys
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            API keys and server settings. Saved keys are encrypted in the database{canManageServer ? "; server settings live in the .env file" : ""}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReloadServers}
            disabled={reloading || saving}
            title="Restart the API server (PM2) so it uses the saved values"
            className="relative inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RotateCw className={`h-4 w-4 ${reloading ? "animate-spin" : ""}`} />
            {reloading ? "Reloading..." : "Reload servers"}
            {needsReload && !reloading && (
              <span className="absolute -right-1 -top-1 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-blue-500" />
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || (!changeCount && viewMode === "form")}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving..." : changeCount ? `Save ${changeCount} change${changeCount > 1 ? "s" : ""}` : "Save"}
          </button>
        </div>
      </div>

      {/* Toolbar: search + view */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={viewMode === "env"}
            placeholder="Search keys, e.g. razorpay, smtp, firebase"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-8 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:opacity-50"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-3">
          {needsReload && (
            <span className="hidden items-center gap-1.5 text-xs text-slate-500 md:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Saved. Reload servers to apply.
            </span>
          )}
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            {[
              { mode: "form", label: "Fields", Icon: LayoutGrid },
              { mode: "env", label: "Full backend env", Icon: FileText },
            ].map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => switchView(mode)}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  viewMode === mode ? "bg-slate-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewMode === "env" ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">
            The full configuration as <code className="font-mono">KEY=value</code> lines, with real values:
            {canManageServer ? " Backend/.env first, then" : ""} the keys saved in the database. Copy it to set up a new machine, or paste a whole .env here and save.
            {" "}Database keys: delete a line or leave it empty to clear it.
            {canManageServer && " Server keys: a deleted line is kept as it is. ENCRYPTION_KEY is shown only and can't be changed here."}
            {canManageServer && <strong className="font-semibold text-slate-700"> Contains secrets: don't share screenshots of it.</strong>}
          </p>
          <textarea
            value={envText}
            onChange={(e) => setEnvText(e.target.value)}
            spellCheck={false}
            autoComplete="off"
            rows={Math.min(40, Math.max(16, envText.split("\n").length + 1))}
            className="w-full overflow-auto whitespace-pre rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[13px] leading-6 text-slate-100 outline-none focus:ring-2 focus:ring-slate-500"
          />
        </div>
      ) : (
        <div className="space-y-8">
          {query && !visibleSections.length && (
            <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
              No keys match "{query}".
            </div>
          )}
          {!query && <FrontendEnvSection />}
          {!query && <BackendEnvSetupSection />}
          {!query && <MobileAppsNote />}
          {visibleSections.map((s) => {
            const isServer = s.source === "server";
            const shownKeys = sectionKeys(s);
            const setCount = shownKeys.filter((k) => isFieldSet(s, k)).length;
            const Icon = s.icon;
            const isOpen = !s.collapsible || Boolean(query) || openSections.has(s.id);
            const toggleOn = s.toggleKey ? /^(true|1|yes|on)$/i.test(String(dbDraft[s.toggleKey] ?? "").trim()) : false;
            return (
              <section key={s.id} className="space-y-3">
                {/* Section heading (click to open / close for collapsible sections) */}
                <div
                  {...(s.collapsible ? { onClick: () => toggleSection(s.id) } : {})}
                  className={`flex flex-wrap items-end justify-between gap-3 border-b-2 border-slate-900 pb-3 ${s.collapsible ? "cursor-pointer select-none" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
                        {s.title}
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${isServer ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600"}`}>
                          {isServer ? ".env file" : "Database · encrypted"}
                        </span>
                      </h2>
                      <p className="text-sm text-slate-500">{s.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-sm tabular-nums text-slate-500">
                    <span className="font-semibold text-slate-900">{setCount}</span> / {shownKeys.length} set
                  </span>
                  {s.collapsible && (
                    <span className="flex items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${toggleOn ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                        {toggleOn ? "On" : "Off"}
                      </span>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Close" : "Open"} ${s.title}`}
                        onClick={(e) => { e.stopPropagation(); toggleSection(s.id); }}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold shadow-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 ${isOpen ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-700" : "border-slate-300 bg-white text-slate-800 hover:border-slate-500 hover:bg-slate-50"}`}
                      >
                        {isOpen ? "Close" : "Open"}
                        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                    </span>
                  )}
                </div>

                {isOpen && (
                <div className="space-y-3">

                {isServer && (
                  <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span>
                      Secret values are never shown. Leave a secret empty to keep it; type a new value to replace it.
                      A wrong database URI or JWT secret can stop the server or log everyone out, so double-check before saving.
                    </span>
                  </div>
                )}

                {/* Fields */}
                {isServer ? (
                  // Keys already in Backend/.env are listed apart from the ones still to add.
                  // Grouped by the saved state, so a row does not jump while it is being typed.
                  [
                    {
                      id: "in-env",
                      title: "Already in .env",
                      hint: "Present in Backend/.env. Edit only if you need to change them.",
                      tone: "bg-emerald-100 text-emerald-700",
                      keys: s.visibleKeys.filter((k) => server[k]?.isSet),
                    },
                    {
                      id: "to-add",
                      title: "Still to add",
                      hint: "Not in Backend/.env yet. Fill these in and save to add them.",
                      tone: "bg-amber-100 text-amber-700",
                      keys: s.visibleKeys.filter((k) => !server[k]?.isSet),
                    },
                  ]
                    .filter((g) => g.keys.length)
                    .map((g) => (
                      <div key={g.id} className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${g.tone}`}>
                            {g.title} · {g.keys.length}
                          </span>
                          <span className="text-xs text-slate-500">{g.hint}</span>
                        </div>
                        <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                          {g.keys.map((k) => (
                            <Field
                              key={k}
                              envKey={k}
                              usingDefault={defaultKeys.has(k)}
                              value={serverDraft[k] ?? ""}
                              original={serverOriginal[k] ?? ""}
                              isSet={server[k]?.isSet}
                              masked={server[k]?.masked}
                              readOnly={server[k]?.readOnly}
                              onChange={(v) => setServerDraft((d) => ({ ...d, [k]: v }))}
                              onUndo={() => setServerDraft((d) => ({ ...d, [k]: serverOriginal[k] ?? "" }))}
                              onClear={server[k]?.isSecret ? null : () => setServerDraft((d) => ({ ...d, [k]: "" }))}
                            />
                          ))}
                        </div>
                      </div>
                    ))
                ) : (
                  <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {s.visibleKeys.map((k) => (
                      <Field
                        key={k}
                        envKey={k}
                        usingDefault={defaultKeys.has(k)}
                        value={dbDraft[k] ?? ""}
                        original={dbOriginal[k] ?? ""}
                        onChange={(v) => setDbDraft((d) => ({ ...d, [k]: v }))}
                        onUndo={() => setDbDraft((d) => ({ ...d, [k]: dbOriginal[k] ?? "" }))}
                        onClear={() => setDbDraft((d) => ({ ...d, [k]: "" }))}
                      />
                    ))}
                  </div>
                )}
                </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Unsaved changes bar */}
      {changeCount > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex items-center gap-4 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-2xl ring-1 ring-black/10">
            <span className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-400" />
              {changeCount} unsaved change{changeCount > 1 ? "s" : ""}
            </span>
            <button type="button" onClick={discardChanges} className="rounded-md px-3 py-1.5 font-medium text-slate-300 hover:bg-white/10 hover:text-white">
              Discard
            </button>
            <button type="button" onClick={handleSave} disabled={saving} className="rounded-md bg-white px-3 py-1.5 font-medium text-slate-900 hover:bg-slate-100 disabled:opacity-50">
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
