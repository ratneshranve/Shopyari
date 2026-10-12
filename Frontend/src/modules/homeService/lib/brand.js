/**
 * Home Service branding comes from SMSPRO's business settings (Admin → Global Settings), so the
 * ported screens show the platform's own name, logo and support details — never "Doormeets".
 */
import { getCachedSettings, getAppLogo } from '@common/utils/businessSettings';

const SETTINGS_KEY = 'global_business_settings';

const settings = () => {
  const cached = getCachedSettings();
  if (cached) return cached;
  try {
    return JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || 'null') || {};
  } catch {
    return {};
  }
};

export const brandName = () => settings()?.companyName || 'SMS Pro';

// Every logo SMSPRO has configured, best match first — an uploaded file can go missing from the
// server, so the screens fall through to the next one instead of showing a broken image.
const logoCandidates = (appType) => {
  const s = settings() || {};
  const list = [getAppLogo(appType), s.userLogo?.url, s.logo?.url, s.adminLogo?.url].filter(Boolean);
  return [...new Set(list)];
};

export const brandLogo = (appType = 'user') => logoCandidates(appType)[0] || '';

/** `onError` for brand-logo <img>s: try the next configured logo, then hide the image. */
export const onBrandLogoError = (event, appType = 'user') => {
  const img = event.currentTarget;
  const next = Number(img.dataset.hsLogoAttempt || 0) + 1;
  img.dataset.hsLogoAttempt = String(next);
  const candidate = logoCandidates(appType)[next];
  if (candidate) img.src = candidate;
  else img.style.visibility = 'hidden';
};

export const supportEmail = () => settings()?.email || settings()?.supportEmail || '';

export const socialLink = (network) => {
  const s = settings() || {};
  const links = s.socialLinks || s.social || {};
  return links?.[network] || '#';
};

/** Public link a customer can share to invite someone (SMSPRO's own sign-in page). */
export const referralLink = (code) => `${window.location.origin}/user/auth/login?ref=${encodeURIComponent(code || '')}`;
