/**
 * Business Settings Utility
 * Handles loading and updating business settings (favicon, title, logo)
 */

import apiClient from "@/services/api/axios";
import { API_ENDPOINTS } from "@/services/api/config";
import { searchAPI } from "@/services/api";

const SETTINGS_KEY = 'global_business_settings';

/** Shown until the app name set in the developer panel (App Settings) has loaded. */
export const DEFAULT_BRAND_NAME = 'Shopyari';

const LOGO_FONT_STYLE_ID = 'brand-logo-font';

/** Loads one Google Font family once. */
const loadGoogleFont = (name) => {
  const linkId = `brand-font-link-${name.replace(/\s+/g, '-').toLowerCase()}`;
  if (document.getElementById(linkId)) return;
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@300;400;500;600;700;800;900&display=swap`;
  document.head.appendChild(link);
};

/**
 * Logo font from the developer panel (App Settings > Logo font): the font of the app name wherever it is shown as the
 * logo (elements with the `brand-wordmark` class). '' = each screen's own wordmark font.
 */
export const applyLogoFont = (family) => {
  if (typeof document === 'undefined') return;
  const name = String(family || '').trim().replace(/['";{}<>\\]/g, '');
  const root = document.documentElement;
  let tag = document.getElementById(LOGO_FONT_STYLE_ID);
  if (!name) {
    tag?.remove();
    root.classList.remove('has-logo-font');
    return;
  }
  loadGoogleFont(name);
  if (!tag) {
    tag = document.createElement('style');
    tag.id = LOGO_FONT_STYLE_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = `:root{--brand-logo-font:'${name}', system-ui, sans-serif;}`;
  root.classList.add('has-logo-font');
};

const FONT_STYLE_ID = 'brand-font-defaults';

/**
 * App font from the developer panel (App Settings > App font): the default font of every app. Set as stylesheet
 * variables, so an app's own App Theme font (inline on <html>) still wins. '' = the built-in fonts.
 */
export const applyBrandFont = (family) => {
  if (typeof document === 'undefined') return;
  const name = String(family || '').trim().replace(/['";{}<>\\]/g, '');
  let tag = document.getElementById(FONT_STYLE_ID);
  if (!name) {
    tag?.remove();
    return;
  }
  const linkId = `brand-font-link-${name.replace(/\s+/g, '-').toLowerCase()}`;
  if (!document.getElementById(linkId)) {
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@300;400;500;600;700;800;900&display=swap`;
    document.head.appendChild(link);
  }
  if (!tag) {
    tag = document.createElement('style');
    tag.id = FONT_STYLE_ID;
    document.head.appendChild(tag);
  }
  const stack = `'${name}', system-ui, -apple-system, sans-serif`;
  tag.textContent = `:root{--app-font-body:${stack};--app-font-heading:${stack};--font-poppins:${stack};--font-outfit:${stack};}`;
};
let currentAppType = 'user'; // Default to user app

/**
 * Detect app type from URL if not set
 */
const detectAppType = () => {
  const path = window.location.pathname;
  if (path.includes('/admin')) return 'admin';
  if (path.includes('/restaurant')) return 'restaurant';
  if (path.includes('/delivery')) return 'delivery';
  if (path.includes('/seller')) return 'seller';
  return 'user';
};

// Initialize app type
if (typeof window !== 'undefined') {
  currentAppType = detectAppType();
}

/**
 * Set current app type manually
 */
export const setAppType = (appType) => {
  currentAppType = appType;
  if (cachedSettings) {
    const favicon = getAppFavicon(appType);
    if (favicon) updateFavicon(favicon);
  }
};

// Initialize from localStorage immediately so it's available for components on mount
let cachedSettings = (() => {
  try {
    const saved = localStorage.getItem(SETTINGS_KEY);
    const settings = saved ? JSON.parse(saved) : null;
    return settings;
  } catch (e) {
    return null;
  }
})();

/**
 * Update theme color in document root
 */
export const updateThemeColor = (color) => {
  if (!color || typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--primary-theme', color);
  document.documentElement.style.setProperty('--sidebar-theme', color);
};

// Apply cached settings immediately on module load if they exist
if (cachedSettings) {
  setTimeout(() => {
    updateTitle(cachedSettings.companyName);
    applyBrandFont(cachedSettings.fontFamily);
    applyLogoFont(cachedSettings.brandFontFamily);
    updateThemeColor(cachedSettings.themeColor);
    // Also apply favicon if we have it
    const favicon = getAppFavicon(currentAppType);
    if (favicon) updateFavicon(favicon);
  }, 0);
}

let inFlightSettingsPromise = null;

/**
 * Load business settings from backend (public endpoint - no auth required)
 */
export const loadBusinessSettings = async () => {
  try {
    const endpoint = API_ENDPOINTS.ADMIN.BUSINESS_SETTINGS_PUBLIC;
    if (!endpoint || (typeof endpoint === "string" && !endpoint.trim())) {
      return cachedSettings;
    }

    if (inFlightSettingsPromise) {
      return await inFlightSettingsPromise;
    }

    inFlightSettingsPromise = (async () => {
      // Business settings change rarely. Cache them for a few minutes so navigating
      // between pages/tabs (and the several callers: app boot, Login, Portal) doesn't
      // refetch on every mount. Admin edits go through apiClient mutations, which clear
      // this cache, so updates still propagate promptly.
      const response = await apiClient.get(endpoint, { cacheTTL: 5 * 60 * 1000 });
      const settings = response?.data?.data || response?.data;

      if (settings) {
        const changed = JSON.stringify(settings) !== JSON.stringify(cachedSettings);
        cachedSettings = settings;
        try {
          localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) {}
        
        updateTitle(settings.companyName);
        updateThemeColor(settings.themeColor);
        applyBrandFont(settings.fontFamily);
        applyLogoFont(settings.brandFontFamily);
        // Screens showing the name/logo follow a change made elsewhere (e.g. in the developer panel).
        if (changed) window.dispatchEvent(new CustomEvent('businessSettingsUpdated', { detail: settings }));
        
        // Auto update favicon based on current app type
        const favicon = getAppFavicon(currentAppType);
        if (favicon) updateFavicon(favicon);

        return settings;
      }
      return cachedSettings;
    })();

    return await inFlightSettingsPromise;
  } catch (error) {
    return cachedSettings;
  } finally {
    inFlightSettingsPromise = null;
  }
};

/**
 * Update favicon in document
 */
export const updateFavicon = (url) => {
  if (!url || typeof document === 'undefined') return;
  
  // Remove all existing favicon links to prevent conflicts
  const existingLinks = document.querySelectorAll("link[rel*='icon']");
  existingLinks.forEach(el => el.remove());

  // Create new favicon link
  const link = document.createElement("link");
  link.rel = "icon";
  link.type = "image/x-icon";
  link.href = url;
  link.crossOrigin = "anonymous";
  document.head.appendChild(link);
  
  // Also update/create apple-touch-icon if needed
  let appleIcon = document.querySelector("link[rel='apple-touch-icon']");
  if (!appleIcon) {
    appleIcon = document.createElement("link");
    appleIcon.rel = "apple-touch-icon";
    document.head.appendChild(appleIcon);
  }
  appleIcon.href = url;
};

/**
 * Update page title from the company name configured in business settings.
 * A blank/missing name leaves the current title alone, so the index.html
 * fallback (or the cached name applied there) survives an empty API value.
 */
export const updateTitle = (companyName) => {
  if (typeof document === 'undefined') return;
  const title = String(companyName || '').trim();
  if (title) document.title = title;
};

/**
 * Set cached settings manually (useful after update)
 */
export const setCachedSettings = (settings) => {
  if (settings) {
    cachedSettings = settings;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {}
    
    updateTitle(settings.companyName);
    updateThemeColor(settings.themeColor);
    applyBrandFont(settings.fontFamily);
    applyLogoFont(settings.brandFontFamily);
    
    // Auto update favicon based on current app type
    const favicon = getAppFavicon(currentAppType);
    if (favicon) updateFavicon(favicon);
    
    // Dispatch event so all components listening can update immediately
    window.dispatchEvent(new CustomEvent('businessSettingsUpdated', { detail: settings }));
  }
};

/**
 * Clear cached settings (call after updating settings)
 */
export const clearCache = () => {
  cachedSettings = null;
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch (e) {}
};

/**
 * Get cached settings
 */
export const getCachedSettings = () => {
  return cachedSettings;
};

/**
 * Get app specific logo with fallback to common logo
 */
export const getAppLogo = (appType) => {
  const settings = getCachedSettings();
  if (!settings) return null;
  
  switch(appType) {
    case 'admin': return settings.adminLogo?.url;
    case 'user': return settings.userLogo?.url;
    case 'delivery': return settings.deliveryLogo?.url;
    case 'restaurant': return settings.restaurantLogo?.url;
    case 'seller': return settings.sellerLogo?.url;
    default: return null;
  }
};

/**
 * Get the login banner URL with fallback
 */
export const getLoginBanner = () => {
  const settings = getCachedSettings();
  return settings?.loginBanner?.url || null;
};

/**
 * Get the seller login banner configurations
 */
export const getSellerLoginBanner = () => {
  const settings = getCachedSettings();
  return settings?.sellerLoginBanner || { url: '', active: true };
};

/**
 * Get the restaurant login banner configurations
 */
export const getRestaurantLoginBanner = () => {
  const settings = getCachedSettings();
  return settings?.restaurantLoginBanner || { url: '', active: true };
};

/**
 * Get app specific favicon with fallback to common favicon
 */
export const getAppFavicon = (appType) => {
  const settings = getCachedSettings();
  if (!settings) return null;
  
  switch(appType) {
    case 'admin': return settings.adminFavicon?.url;
    case 'user': return settings.userFavicon?.url;
    case 'delivery': return settings.deliveryFavicon?.url;
    case 'restaurant': return settings.restaurantFavicon?.url;
    case 'seller': return settings.sellerFavicon?.url;
    default: return null;
  }
};

/**
 * Update browser favicon
 */
export const updateBrowserFavicon = (url) => {
  if (!url) return;
  const link = document.querySelector("link[rel~='icon']");
  if (link) {
    link.href = url;
  } else {
    const newLink = document.createElement("link");
    newLink.rel = "icon";
    newLink.href = url;
    document.head.appendChild(newLink);
  }
};

/**
 * Get company name from business settings with fallback
 */
export const getCompanyName = () => {
  const settings = getCachedSettings();
  return String(settings?.companyName || "").trim() || DEFAULT_BRAND_NAME;
};

/** Support email set in App Settings, or ''. */
export const getSupportEmail = () => String(getCachedSettings()?.email || "").trim();

/** Support phone set in App Settings, or ''. */
export const getSupportPhone = () => {
  const p = getCachedSettings()?.phone;
  return p?.number ? `${p.countryCode || ""}${p.number}` : "";
};

/** The app's logo for one panel (admin | user | delivery | restaurant | seller), falling back to the other logos, or ''. */
export const getBrandLogo = (appType = "user") => {
  const s = getCachedSettings() || {};
  return getAppLogo(appType) || s.userLogo?.url || s.adminLogo?.url || "";
};

/**
 * Get company name asynchronously (loads if not cached)
 */
export const getCompanyNameAsync = async () => {
  try {
    const settings = await loadBusinessSettings();
    return String(settings?.companyName || "").trim() || DEFAULT_BRAND_NAME;
  } catch (error) {
    return DEFAULT_BRAND_NAME;
  }
};
