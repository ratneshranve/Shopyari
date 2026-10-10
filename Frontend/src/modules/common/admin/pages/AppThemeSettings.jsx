import React, { useEffect, useMemo, useState } from "react";
import { Bell, Code2, Home, Package, Palette, RotateCcw, Save, Search, Shapes, Type, User } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/shared/components/admin";
import Button from "@/shared/components/ui/Button";
import { cn } from "@/lib/utils";
import { getAppThemes, saveAppTheme, resetAppTheme } from "@/modules/common/api/appThemes";
import { getCachedSettings, setCachedSettings } from "@/modules/common/utils/businessSettings";
import {
  APP_THEME_DEFS,
  COLOR_FIELDS,
  FONT_OPTIONS,
  WEIGHT_OPTIONS,
  buildThemeVars,
  contrastText,
  ensureFontLoaded,
  getAppThemeDef,
} from "@/shared/theme/appThemes";

const WEIGHT_LABELS = {
  headingWeight: "Page headings",
  subheadingWeight: "Card headings",
  bodyWeight: "Body text",
  buttonWeight: "Buttons",
  labelWeight: "Small labels",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** A theme with every field filled: what the app will actually look like. */
const effectiveTheme = (def, draft) => ({
  colors: { ...def.colors, ...(draft.colors || {}) },
  headingFont: draft.headingFont || def.headingFont,
  bodyFont: draft.bodyFont || def.bodyFont,
  headingWeight: draft.headingWeight || def.headingWeight,
  subheadingWeight: draft.subheadingWeight || def.subheadingWeight,
  bodyWeight: draft.bodyWeight || def.bodyWeight,
  buttonWeight: draft.buttonWeight || def.buttonWeight,
  labelWeight: draft.labelWeight || def.labelWeight,
  radius: draft.radius ?? def.radius,
});

/** Drop empty fields so only real changes are saved. */
const cleanDraft = (draft) => {
  const out = {};
  const colors = Object.fromEntries(Object.entries(draft.colors || {}).filter(([, v]) => v));
  if (Object.keys(colors).length) out.colors = colors;
  for (const key of ["headingFont", "bodyFont", ...Object.keys(WEIGHT_OPTIONS)]) {
    if (draft[key]) out[key] = draft[key];
  }
  if (draft.radius != null && draft.radius !== "") out.radius = Number(draft.radius);
  if (draft.customCss && draft.customCss.trim()) out.customCss = draft.customCss;
  return out;
};

const stripMeta = ({ updatedAt, ...rest } = {}) => rest;

function Section({ icon: Icon, title, description, children }) {
  return (
    <section className="just-order-card p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">
          <Icon size={18} />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-gray-900">{title}</h2>
          {description ? <p className="text-[13px] text-gray-500">{description}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

function ColorRow({ field, value, fallback, onChange }) {
  const [text, setText] = useState(value || "");
  useEffect(() => setText(value || ""), [value]);
  const shown = value || fallback;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 px-3 py-2.5">
      <label className="relative h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-gray-200" style={{ backgroundColor: shown }}>
        <input
          type="color"
          value={shown.toLowerCase()}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          aria-label={field.label}
        />
      </label>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-gray-900">{field.label}</p>
        <p className="truncate text-[12px] text-gray-500">{field.hint}</p>
      </div>
      <input
        value={text}
        placeholder={fallback}
        onChange={(e) => {
          const next = e.target.value.trim();
          setText(next);
          if (next === "") onChange("");
          else if (HEX.test(next)) onChange(next.toUpperCase());
        }}
        className={cn(
          "w-[92px] rounded-lg border px-2 py-1.5 font-mono text-[12px] uppercase outline-none focus:border-gray-400",
          text && !HEX.test(text) ? "border-red-300" : "border-gray-200",
        )}
      />
      <button
        type="button"
        onClick={() => onChange("")}
        disabled={!value}
        title="Use default"
        className="rounded-md p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 disabled:invisible"
      >
        <RotateCcw size={14} />
      </button>
    </div>
  );
}

function SelectField({ label, value, placeholder, options, onChange, renderOption = (o) => o, optionStyle }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-gray-600">{label}</span>
      <select
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13px] outline-none focus:border-gray-400"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o} value={o} style={optionStyle?.(o)}>
            {renderOption(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Phone-sized mock of an app screen, styled only through the theme variables. */
function ThemePreview({ def, theme }) {
  const { vars } = buildThemeVars(def.key, theme);
  const c = theme.colors;
  const radius = `${theme.radius}px`;
  return (
    <div
      className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[32px] border-[6px] border-gray-900 shadow-xl"
      style={{ ...vars, backgroundColor: c.background, fontFamily: vars["--app-font-body"] }}
    >
      <div className="px-4 pb-6 pt-5" style={{ backgroundColor: c.primary, color: contrastText(c.primary) }}>
        <p className="text-[11px] opacity-80" style={{ fontWeight: theme.labelWeight }}>
          Hello,
        </p>
        <p style={{ fontFamily: vars["--app-font-heading"], fontWeight: theme.headingWeight, fontSize: 20, lineHeight: 1.2 }}>
          {def.label}
        </p>
      </div>

      <div className="-mt-3 space-y-3 px-3 pb-4">
        <div className="flex items-center gap-2 px-3 py-2.5 shadow-sm" style={{ backgroundColor: c.surface, borderRadius: radius }}>
          <Search size={14} style={{ color: c.muted }} />
          <span className="text-[12px]" style={{ color: c.muted }}>
            Search…
          </span>
        </div>

        <div className="p-3.5 shadow-sm" style={{ backgroundColor: c.surface, borderRadius: radius }}>
          <span
            className="inline-block rounded-full px-2 py-0.5 text-[10px]"
            style={{ backgroundColor: vars["--app-primary-soft"], color: c.primary, fontWeight: theme.labelWeight }}
          >
            New
          </span>
          <p className="mt-2" style={{ fontFamily: vars["--app-font-heading"], fontWeight: theme.subheadingWeight, fontSize: 15, color: c.text }}>
            Card heading
          </p>
          <p className="mt-1 text-[12px] leading-snug" style={{ color: c.muted, fontWeight: theme.bodyWeight }}>
            Body text looks like this. Prices, addresses and descriptions use it.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <span
              className="px-3.5 py-2 text-[12px]"
              style={{ backgroundColor: c.primary, color: contrastText(c.primary), borderRadius: radius, fontWeight: theme.buttonWeight }}
            >
              Book now
            </span>
            <span className="text-[12px]" style={{ color: c.accent, fontWeight: theme.buttonWeight }}>
              View details
            </span>
          </div>
        </div>

        <div className="flex items-center justify-around px-2 py-2 shadow-sm" style={{ backgroundColor: c.surface, borderRadius: 999 }}>
          {[
            [Home, "Home", true],
            [Package, "Orders", false],
            [User, "Account", false],
          ].map(([Icon, label, active]) => (
            <span
              key={label}
              className="flex flex-col items-center gap-0.5 rounded-full px-3 py-1"
              style={{ backgroundColor: active ? vars["--app-primary-soft"] : "transparent", color: active ? c.primary : c.muted }}
            >
              <Icon size={15} />
              <span className="text-[10px]" style={{ fontWeight: active ? 600 : 500 }}>
                {label}
              </span>
            </span>
          ))}
          <Bell size={15} style={{ color: c.muted }} />
        </div>
      </div>
    </div>
  );
}

export default function AppThemeSettings() {
  const [saved, setSaved] = useState({});
  const [loading, setLoading] = useState(true);
  const [appKey, setAppKey] = useState(APP_THEME_DEFS[0].key);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);

  const def = getAppThemeDef(appKey);
  const savedTheme = stripMeta(saved[appKey]);
  const dirty = JSON.stringify(cleanDraft(draft)) !== JSON.stringify(cleanDraft(savedTheme));
  const theme = useMemo(() => effectiveTheme(def, draft), [def, draft]);

  useEffect(() => {
    getAppThemes()
      .then((themes) => setSaved(themes || {}))
      .catch((err) => toast.error(err?.response?.data?.message || "Could not load app themes"))
      .finally(() => setLoading(false));
  }, []);

  // Load the draft whenever the selected app or its saved theme changes.
  useEffect(() => {
    setDraft(stripMeta(saved[appKey]));
  }, [appKey, saved]);

  useEffect(() => {
    ensureFontLoaded(theme.headingFont);
    ensureFontLoaded(theme.bodyFont);
  }, [theme.headingFont, theme.bodyFont]);

  const setColor = (key, value) => setDraft((d) => ({ ...d, colors: { ...(d.colors || {}), [key]: value } }));
  const setField = (key, value) => setDraft((d) => ({ ...d, [key]: value }));

  const switchApp = (key) => {
    if (key === appKey) return;
    if (dirty && !window.confirm("You have unsaved changes for this app. Discard them?")) return;
    setAppKey(key);
  };

  const publish = (themes) => {
    setSaved(themes);
    // Let open tabs of the customer app in this browser pick it up without a reload.
    const cached = getCachedSettings();
    if (cached) setCachedSettings({ ...cached, appThemes: themes });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      publish(await saveAppTheme(appKey, cleanDraft(draft)));
      toast.success(`${def.label} theme saved`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the theme");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm(`Reset ${def.label} to its default look? This removes all its customizations.`)) return;
    setSaving(true);
    try {
      publish(await resetAppTheme(appKey));
      toast.success(`${def.label} reset to default`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not reset the theme");
    } finally {
      setSaving(false);
    }
  };

  const groups = ["Customer", "Partner"];

  return (
    <div className="just-order-theme-scope mx-auto max-w-7xl space-y-6 px-4 py-8 pb-28 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Global Settings · Customization"
        title="App Theme"
        description="Colours, fonts and corner radius for each app. Only what you change is saved; everything else keeps the app's built-in look."
        actions={
          <>
            {saved[appKey] ? (
              <Button variant="outline" className="gap-2" onClick={handleReset} disabled={saving}>
                <RotateCcw size={14} /> Reset to default
              </Button>
            ) : null}
            {dirty ? (
              <Button variant="outline" onClick={() => setDraft(savedTheme)} disabled={saving}>
                Discard
              </Button>
            ) : null}
            <Button className="gap-2" onClick={handleSave} isLoading={saving} disabled={!dirty || saving || loading}>
              <Save size={16} /> Save {def.label}
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)_280px] 2xl:grid-cols-[230px_minmax(0,1fr)_300px]">
        {/* App picker */}
        <nav className="just-order-card h-fit p-2 lg:sticky lg:top-24">
          {groups.map((group) => (
            <div key={group} className="mb-1">
              <p className="px-2.5 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{group} apps</p>
              <div className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col lg:gap-0.5 lg:overflow-visible">
                {APP_THEME_DEFS.filter((d) => d.group === group).map((d) => {
                  const primary = saved[d.key]?.colors?.primary || d.colors.primary;
                  const active = d.key === appKey;
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => switchApp(d.key)}
                      className={cn(
                        "flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition",
                        active ? "bg-gray-900 text-white" : "text-gray-700 hover:bg-gray-100",
                      )}
                    >
                      <span className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/70" style={{ backgroundColor: primary }} />
                      <span className="flex-1 whitespace-nowrap font-medium">{d.label}</span>
                      {saved[d.key] ? (
                        <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-semibold", active ? "bg-white/20" : "bg-gray-100 text-gray-600")}>
                          Custom
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Form */}
        <div className={cn("space-y-5", loading && "pointer-events-none opacity-60")}>
          <Section icon={Palette} title="Colours" description="Pick a colour or type a hex value. Leave empty to use the default (shown faded).">
            <div className="grid gap-2.5 2xl:grid-cols-2">
              {COLOR_FIELDS.map((field) => (
                <ColorRow
                  key={field.key}
                  field={field}
                  value={draft.colors?.[field.key] || ""}
                  fallback={def.colors[field.key]}
                  onChange={(value) => setColor(field.key, value)}
                />
              ))}
            </div>
          </Section>

          <Section icon={Type} title="Fonts" description="Loaded from Google Fonts only on the apps that use them.">
            <div className="grid gap-3 2xl:grid-cols-2">
              <SelectField
                label="Heading font"
                value={draft.headingFont}
                placeholder={`Default (${def.headingFont})`}
                options={FONT_OPTIONS}
                onChange={(v) => setField("headingFont", v)}
                optionStyle={(o) => ({ fontFamily: o })}
              />
              <SelectField
                label="Body font"
                value={draft.bodyFont}
                placeholder={`Default (${def.bodyFont})`}
                options={FONT_OPTIONS}
                onChange={(v) => setField("bodyFont", v)}
                optionStyle={(o) => ({ fontFamily: o })}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 2xl:grid-cols-3">
              {Object.entries(WEIGHT_OPTIONS).map(([key, options]) => (
                <SelectField
                  key={key}
                  label={WEIGHT_LABELS[key]}
                  value={draft[key] ? String(draft[key]) : ""}
                  placeholder={`Default (${def[key]})`}
                  options={options.map(String)}
                  onChange={(v) => setField(key, v ? Number(v) : "")}
                />
              ))}
            </div>
          </Section>

          <Section icon={Shapes} title="Corner radius" description="How round cards, buttons and inputs are.">
            <div className="flex items-center gap-4">
              <input
                type="range"
                min={0}
                max={28}
                value={theme.radius}
                onChange={(e) => setField("radius", Number(e.target.value))}
                className="flex-1 accent-gray-900"
              />
              <span className="w-14 text-right font-mono text-[13px] text-gray-700">{theme.radius}px</span>
              <button
                type="button"
                onClick={() => setField("radius", "")}
                disabled={draft.radius == null || draft.radius === ""}
                className="rounded-md p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:invisible"
                title="Use default"
              >
                <RotateCcw size={14} />
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              {[
                ["Sharp", 4],
                ["Medium", 10],
                ["Rounded", 18],
              ].map(([label, value]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setField("radius", value)}
                  className={cn(
                    "border px-3 py-1.5 text-[12px] transition",
                    theme.radius === value ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-700 hover:bg-gray-50",
                  )}
                  style={{ borderRadius: value }}
                >
                  {label}
                </button>
              ))}
            </div>
          </Section>

          <Section
            icon={Code2}
            title="Custom CSS"
            description={`Advanced. Applied only while the ${def.label} is open. Wrong CSS can break the layout, so test it after saving.`}
          >
            <textarea
              value={draft.customCss || ""}
              onChange={(e) => setField("customCss", e.target.value)}
              spellCheck={false}
              rows={8}
              placeholder={`/* Example */\n[data-app="${appKey}"] h1 {\n  letter-spacing: -0.02em;\n}`}
              className="w-full rounded-xl border border-gray-200 bg-gray-950 p-3 font-mono text-[12.5px] leading-relaxed text-gray-100 outline-none placeholder:text-gray-500 focus:border-gray-400"
            />
            <p className="mt-2 text-[12px] text-gray-500">
              Not allowed: <code>@import</code>, <code>&lt;style&gt;</code> tags, <code>javascript:</code> and <code>expression()</code>. Up to 20,000
              characters. <code>[data-app="{appKey}"]</code> targets this app only.
            </p>
          </Section>
        </div>

        {/* Preview */}
        <aside className="h-fit space-y-3 lg:sticky lg:top-24">
          <p className="text-center text-[12px] font-semibold uppercase tracking-wide text-gray-400">Live preview</p>
          <ThemePreview def={def} theme={theme} />
          <p className="px-2 text-center text-[12px] leading-snug text-gray-500">
            Saved themes apply to customers the next time the app loads its settings (within a few minutes, or on refresh).
          </p>
        </aside>
      </div>
    </div>
  );
}
