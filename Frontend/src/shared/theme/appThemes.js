/**
 * Per-app themes, set from Admin → Global Settings → Customization → App Theme.
 *
 * How it works: the admin's theme for an app arrives with the public settings
 * (`appThemes[appKey]`). While a page of that app is open, every field the admin
 * changed becomes a CSS variable on <html>. Components read those variables with
 * their own built-in value as the fallback — `var(--app-primary, #1257F5)` — so an
 * app with no saved theme looks exactly as it always has.
 *
 * Keys and the font list must stay in sync with
 * Backend/src/modules/common/services/appTheme.service.js.
 */

export const FONT_OPTIONS = [
  "Inter",
  "Manrope",
  "Poppins",
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Nunito",
  "DM Sans",
  "Plus Jakarta Sans",
  "Outfit",
  "Rubik",
  "Work Sans",
  "Playfair Display",
  "Merriweather",
];

export const WEIGHT_OPTIONS = {
  headingWeight: [500, 600, 700, 800],
  subheadingWeight: [500, 600, 700],
  bodyWeight: [300, 400, 500],
  buttonWeight: [500, 600, 700],
  labelWeight: [400, 500, 600],
};

export const COLOR_FIELDS = [
  { key: "primary", label: "Primary / brand", hint: "Buttons, active tabs, links, highlights" },
  { key: "accent", label: "Accent", hint: "Secondary highlights and badges" },
  { key: "background", label: "Page background", hint: "Behind all content" },
  { key: "surface", label: "Card surface", hint: "Cards, sheets and the bottom bar" },
  { key: "text", label: "Text", hint: "Headings and main text" },
  { key: "muted", label: "Muted text", hint: "Captions and secondary text" },
];

const BASE_TYPE = {
  headingFont: "Manrope",
  bodyFont: "Inter",
  headingWeight: 700,
  subheadingWeight: 600,
  bodyWeight: 400,
  buttonWeight: 600,
  labelWeight: 500,
  radius: 10,
};

const ORANGE_APP = { primary: "#FF6A00", accent: "#E85D04", background: "#FFFFFF", surface: "#FFFFFF", text: "#1A1A1A", muted: "#64748B" };

/**
 * `palette` is the Tailwind colour family the app already uses for its brand
 * (bg-orange-500 and friends). Changing the app's primary recolours that family
 * while the app is open, which reaches the many screens still on Tailwind classes.
 */
export const APP_THEME_DEFS = [
  { key: "home", label: "Home (all services)", group: "Customer", palette: null, colors: { primary: "#C9A04A", accent: "#A97E2C", background: "#FBF8F3", surface: "#FFFFFF", text: "#1C1A17", muted: "#6B635A" } },
  { key: "food", label: "Food", group: "Customer", palette: "orange", colors: ORANGE_APP },
  { key: "quickCommerce", label: "Quick Commerce", group: "Customer", palette: "orange", colors: { ...ORANGE_APP, accent: "#0C831F" } },
  { key: "porter", label: "Porter", group: "Customer", palette: null, colors: { primary: "#1257F5", accent: "#F2780C", background: "#F5F9FD", surface: "#FFFFFF", text: "#0B1736", muted: "#5F6B85" } },
  { key: "taxi", label: "Taxi", group: "Customer", palette: "orange", colors: ORANGE_APP },
  { key: "serviceProvider", label: "Home Services", group: "Customer", palette: "orange", colors: ORANGE_APP },
  { key: "construction", label: "Construction", group: "Customer", palette: "amber", colors: { primary: "#F59E0B", accent: "#E8590C", background: "#F8FAFC", surface: "#FFFFFF", text: "#0F172A", muted: "#64748B" } },
  { key: "seller", label: "Seller app", group: "Partner", palette: "orange", colors: ORANGE_APP },
  { key: "restaurant", label: "Restaurant app", group: "Partner", palette: "orange", colors: ORANGE_APP },
  { key: "delivery", label: "Delivery partner app", group: "Partner", palette: "orange", colors: ORANGE_APP },
  { key: "contractor", label: "Contractor app", group: "Partner", palette: "orange", colors: { ...ORANGE_APP, background: "#F8FAFC" } },
  { key: "serviceProviderPartner", label: "Service provider app", group: "Partner", palette: "orange", colors: ORANGE_APP },
].map((def) => ({ ...BASE_TYPE, ...def }));

export const getAppThemeDef = (key) => APP_THEME_DEFS.find((d) => d.key === key) || null;

/** `selected_module` (set by the service picker) → app key, for shared pages like /profile. */
const MODULE_TO_APP = {
  food: "food",
  quickCommerce: "quickCommerce",
  porter: "porter",
  taxi: "taxi",
  serviceProvider: "serviceProvider",
  construction: "construction",
};

const PREFIXES = [
  ["/quick-commerce", "quickCommerce"],
  ["/quick", "quickCommerce"],
  ["/qc", "quickCommerce"],
  ["/porter", "porter"],
  ["/taxi", "taxi"],
  ["/services", "serviceProvider"],
  ["/service-provider", "serviceProviderPartner"],
  ["/construction", "construction"],
  ["/contractor", "contractor"],
  ["/seller", "seller"],
  ["/restaurant", "restaurant"],
  ["/delivery", "delivery"],
  ["/food", "food"],
];

const startsWithSegment = (path, prefix) => path === prefix || path.startsWith(`${prefix}/`);

/** Which app a URL belongs to, or null (admin and auth pages are never themed). */
export const resolveAppKey = (pathname = "", search = "") => {
  const path = String(pathname || "/");
  if (startsWithSegment(path, "/admin")) return null;
  if (path === "/" || startsWithSegment(path, "/modules") || startsWithSegment(path, "/select-module")) return "home";
  for (const [prefix, key] of PREFIXES) {
    if (startsWithSegment(path, prefix)) return key;
  }
  // Shared customer pages (/profile, /cart, /orders) follow the module they were opened from.
  if (["/profile", "/cart", "/orders"].some((p) => startsWithSegment(path, p))) {
    const from = new URLSearchParams(search).get("from");
    if (from && getAppThemeDef(MODULE_TO_APP[from] || from)) return MODULE_TO_APP[from] || from;
    try {
      const selected = localStorage.getItem("selected_module");
      if (MODULE_TO_APP[selected]) return MODULE_TO_APP[selected];
    } catch {
      /* ignore */
    }
  }
  return null;
};

// ---------- colour helpers ----------

const hexToRgb = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbToHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const mix = (hex, withHex, amount) => {
  const a = hexToRgb(hex);
  const b = hexToRgb(withHex);
  return rgbToHex(a.map((v, i) => v + (b[i] - v) * amount));
};
/** Black or white, whichever reads better on the colour. */
export const contrastText = (hex) => {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111111" : "#FFFFFF";
};
/** Light tint of a colour, used for soft backgrounds (active tab, chips). */
export const softTint = (hex) => mix(hex, "#FFFFFF", 0.86);

const SHADES = { 50: 0.92, 100: 0.84, 200: 0.68, 300: 0.48, 400: 0.24, 500: 0, 600: -0.12, 700: -0.26, 800: -0.4, 900: -0.52, 950: -0.66 };
const paletteFrom = (hex) =>
  Object.fromEntries(
    Object.entries(SHADES).map(([shade, t]) => [shade, t >= 0 ? mix(hex, "#FFFFFF", t) : mix(hex, "#000000", -t)]),
  );

const fontStack = (name, fallback) => `'${name}', ${fallback}`;

/**
 * CSS variables for one app's saved theme — only for what the admin changed.
 * Returns { vars, fonts, customCss }.
 */
export const buildThemeVars = (appKey, theme) => {
  const def = getAppThemeDef(appKey);
  const vars = {};
  const fonts = [];
  if (!def || !theme) return { vars, fonts, customCss: "" };
  const c = theme.colors || {};

  if (c.primary) {
    vars["--app-primary"] = c.primary;
    vars["--app-primary-soft"] = softTint(c.primary);
    vars["--app-primary-contrast"] = contrastText(c.primary);
    // Shared shadcn tokens (bg-primary, focus rings) used across partner apps.
    vars["--primary"] = c.primary;
    vars["--ring"] = c.primary;
    vars["--primary-foreground"] = contrastText(c.primary);
    if (def.palette) {
      for (const [shade, value] of Object.entries(paletteFrom(c.primary))) {
        vars[`--app-${def.palette}-${shade}`] = value;
      }
    }
  }
  if (c.accent) vars["--app-accent"] = c.accent;
  if (c.background) {
    vars["--app-bg"] = c.background;
    vars["--background"] = c.background;
  }
  if (c.surface) {
    vars["--app-surface"] = c.surface;
    vars["--card"] = c.surface;
  }
  if (c.text) {
    vars["--app-text"] = c.text;
    vars["--foreground"] = c.text;
  }
  if (c.muted) {
    vars["--app-muted"] = c.muted;
    vars["--muted-foreground"] = c.muted;
  }

  if (theme.headingFont) {
    vars["--app-font-heading"] = fontStack(theme.headingFont, "'Inter', sans-serif");
    fonts.push(theme.headingFont);
  }
  if (theme.bodyFont) {
    vars["--app-font-body"] = fontStack(theme.bodyFont, "system-ui, -apple-system, sans-serif");
    fonts.push(theme.bodyFont);
  }
  const weightVars = {
    headingWeight: "--app-weight-heading",
    subheadingWeight: "--app-weight-subheading",
    bodyWeight: "--app-weight-body",
    buttonWeight: "--app-weight-button",
    labelWeight: "--app-weight-label",
  };
  for (const [field, cssVar] of Object.entries(weightVars)) {
    if (theme[field]) vars[cssVar] = String(theme[field]);
  }

  if (theme.radius != null) {
    vars["--app-radius"] = `${theme.radius}px`;
    vars["--radius"] = `${theme.radius}px`;
  }

  return { vars, fonts: [...new Set(fonts)], customCss: theme.customCss || "" };
};

// ---------- applying to the document ----------

const FONT_LINK_PREFIX = "app-theme-font-";
const CSS_TAG_ID = "app-theme-custom-css";
let appliedVarNames = [];

export const ensureFontLoaded = (family) => {
  if (typeof document === "undefined" || !FONT_OPTIONS.includes(family)) return;
  const id = `${FONT_LINK_PREFIX}${family.replace(/\s+/g, "-").toLowerCase()}`;
  if (document.getElementById(id)) return;
  const link = document.createElement("link");
  link.id = id;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, "+")}:wght@300;400;500;600;700;800&display=swap`;
  document.head.appendChild(link);
};

/** Apply (or clear, with a null theme) the theme for the page that is open now. */
export const applyAppTheme = (appKey, theme) => {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  appliedVarNames.forEach((name) => root.style.removeProperty(name));
  appliedVarNames = [];

  const { vars, fonts, customCss } = buildThemeVars(appKey, theme);
  Object.entries(vars).forEach(([name, value]) => root.style.setProperty(name, value));
  appliedVarNames = Object.keys(vars);
  fonts.forEach(ensureFontLoaded);

  let tag = document.getElementById(CSS_TAG_ID);
  if (customCss) {
    if (!tag) {
      tag = document.createElement("style");
      tag.id = CSS_TAG_ID;
      document.head.appendChild(tag);
    }
    // textContent, never innerHTML: the CSS is shown to the browser as CSS only.
    tag.textContent = customCss;
  } else if (tag) {
    tag.remove();
  }
  if (appKey) root.dataset.app = appKey;
  else delete root.dataset.app;
};
