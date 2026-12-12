import mongoose from 'mongoose';

/**
 * The platform's name and logo for text the server writes itself (notifications, invoices, reports, chat messages).
 * Set in the developer panel (App Settings / Logo). Read synchronously from a short cache that refreshes itself in the
 * background, so callers never wait on the database; until the first read finishes the default name is used.
 */
export const DEFAULT_BRAND_NAME = 'Shopyari';

const TTL_MS = 60_000;
let cache = { name: DEFAULT_BRAND_NAME, logoUrl: '', at: 0 };
let refreshing = null;

export const refreshBrand = async () => {
    if (mongoose.connection.readyState !== 1) return cache;
    refreshing ||= mongoose.connection.db
        .collection('common_global_settings')
        .findOne({}, { projection: { companyName: 1, 'userLogo.url': 1, 'adminLogo.url': 1 } })
        .then((doc) => {
            cache = {
                name: String(doc?.companyName || '').trim() || DEFAULT_BRAND_NAME,
                logoUrl: String(doc?.userLogo?.url || doc?.adminLogo?.url || '').trim(),
                at: Date.now(),
            };
            return cache;
        })
        .catch(() => cache)
        .finally(() => { refreshing = null; });
    return refreshing;
};

/** Call after the settings change so the next read is fresh. */
export const invalidateBrand = () => { cache = { ...cache, at: 0 }; refreshBrand(); };

const current = () => {
    if (Date.now() - cache.at > TTL_MS) refreshBrand();
    return cache;
};

export const brandName = () => current().name;

/** Absolute logo URL usable in a push notification, or '' (a relative /uploads path is not reachable by FCM). */
export const brandImage = () => {
    const url = current().logoUrl;
    return /^https:\/\//i.test(url) ? url : '';
};
