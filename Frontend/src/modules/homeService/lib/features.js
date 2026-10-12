/**
 * Optional Doormeets flows that SMSPRO's Home Service doesn't ship yet. While a flag is off, the
 * matching categories (e.g. one titled "Painting" or "Interior") open as normal service categories.
 */
export const HS_SPECIAL_FLOWS = import.meta.env.VITE_HOME_SERVICE_PAINTING === 'true';
