import { GlobalSettings } from "../models/settings.model.js";
import { ValidationError } from "../../../core/auth/errors.js";

/**
 * Per-app themes (Admin → Global Settings → Customization → App Theme).
 *
 * Stored on GlobalSettings.appThemes and sent to every app through the public
 * settings endpoint. Only the fields an admin actually set are stored; each app
 * keeps its built-in look for everything else, so an empty theme changes nothing.
 *
 * The keys and font list must stay in sync with Frontend/src/shared/theme/appThemes.js.
 */

export const APP_THEME_KEYS = [
  "home",
  "food",
  "quickCommerce",
  "porter",
  "taxi",
  "serviceProvider",
  "construction",
  "seller",
  "restaurant",
  "delivery",
  "contractor",
  "serviceProviderPartner",
];

export const COLOR_FIELDS = ["primary", "accent", "background", "surface", "text", "muted"];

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

const WEIGHTS = {
  headingWeight: [500, 600, 700, 800],
  subheadingWeight: [500, 600, 700],
  bodyWeight: [300, 400, 500],
  buttonWeight: [500, 600, 700],
  labelWeight: [400, 500, 600],
};

const MAX_RADIUS = 28;
const MAX_CSS_LENGTH = 20000;
const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Custom CSS is admin-authored and injected as text into a <style> tag, so it cannot
 * run script. These checks stop it from pulling in remote stylesheets/fonts or
 * using legacy script-capable CSS, and keep a broken `</style>` from ending the tag.
 */
const FORBIDDEN_CSS = [
  { re: /<\/?\s*style/i, why: "must not contain <style> tags" },
  { re: /@import/i, why: "must not use @import" },
  { re: /javascript\s*:/i, why: "must not contain javascript: URLs" },
  { re: /expression\s*\(/i, why: "must not use expression()" },
  { re: /behavior\s*:|-moz-binding/i, why: "must not use behavior or -moz-binding" },
];

const assertAppKey = (appKey) => {
  if (!APP_THEME_KEYS.includes(appKey)) {
    throw new ValidationError(`Unknown app "${appKey}"`);
  }
};

/**
 * Turn an admin's input into a stored theme. Empty / null values mean "use the
 * app's default" and are dropped, so a field can be cleared by sending "".
 */
export const sanitizeTheme = (input = {}) => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError("Theme must be an object");
  }
  const theme = {};

  const colors = {};
  for (const field of COLOR_FIELDS) {
    const raw = input.colors?.[field];
    if (raw == null || raw === "") continue;
    const value = String(raw).trim();
    if (!HEX.test(value)) {
      throw new ValidationError(`Colour "${field}" must be a hex value like #1257F5`);
    }
    colors[field] = value.toUpperCase();
  }
  if (Object.keys(colors).length) theme.colors = colors;

  for (const field of ["headingFont", "bodyFont"]) {
    const raw = input[field];
    if (raw == null || raw === "") continue;
    if (!FONT_OPTIONS.includes(raw)) {
      throw new ValidationError(`"${raw}" is not an available font`);
    }
    theme[field] = raw;
  }

  for (const [field, allowed] of Object.entries(WEIGHTS)) {
    const raw = input[field];
    if (raw == null || raw === "") continue;
    const value = Number(raw);
    if (!allowed.includes(value)) {
      throw new ValidationError(`${field} must be one of ${allowed.join(", ")}`);
    }
    theme[field] = value;
  }

  if (input.radius != null && input.radius !== "") {
    const value = Number(input.radius);
    if (!Number.isInteger(value) || value < 0 || value > MAX_RADIUS) {
      throw new ValidationError(`Corner radius must be a whole number from 0 to ${MAX_RADIUS}`);
    }
    theme.radius = value;
  }

  if (input.customCss != null && String(input.customCss).trim() !== "") {
    const css = String(input.customCss);
    if (css.length > MAX_CSS_LENGTH) {
      throw new ValidationError(`Custom CSS must be under ${MAX_CSS_LENGTH} characters`);
    }
    const bad = FORBIDDEN_CSS.find(({ re }) => re.test(css));
    if (bad) throw new ValidationError(`Custom CSS ${bad.why}`);
    theme.customCss = css;
  }

  return theme;
};

const loadSettings = async () => {
  let settings = await GlobalSettings.findOne();
  if (!settings) settings = await GlobalSettings.create({ companyName: "Appzeto", email: "admin@appzeto.com" });
  return settings;
};

const save = async (settings, appThemes) => {
  settings.appThemes = appThemes;
  settings.markModified("appThemes");
  await settings.save();
  return settings.appThemes || {};
};

/** Replace one app's theme. Returns all app themes. */
export const setAppTheme = async (appKey, input) => {
  assertAppKey(appKey);
  const theme = sanitizeTheme(input);
  const settings = await loadSettings();
  const appThemes = { ...(settings.appThemes || {}) };
  if (Object.keys(theme).length) appThemes[appKey] = { ...theme, updatedAt: new Date().toISOString() };
  else delete appThemes[appKey];
  return save(settings, appThemes);
};

/** Put one app back to its built-in look. Returns all app themes. */
export const resetAppTheme = async (appKey) => {
  assertAppKey(appKey);
  const settings = await loadSettings();
  const appThemes = { ...(settings.appThemes || {}) };
  delete appThemes[appKey];
  return save(settings, appThemes);
};
