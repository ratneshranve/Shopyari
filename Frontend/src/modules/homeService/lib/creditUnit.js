/**
 * Provider wallet unit — Credits or plain ₹.
 *
 * Admin → Financial has a switch for it. Balances are always STORED in Credits
 * (₹ ÷ Settings.walletCreditValue), so the switch is display-only: when it is OFF every Credits
 * figure is shown as its ₹ equivalent and the same figure is sent back to the API in Credits.
 * The backend reports the current setting (`creditsEnabled`) with the wallet and dashboard data;
 * the provider API client records it here and the last value is remembered for the next load.
 */
const KEY = 'hs_credits_enabled';

const read = () => {
  try {
    return window.localStorage.getItem(KEY) !== 'false';
  } catch {
    return true;
  }
};

let enabled = read();

export const setCreditsEnabled = (value) => {
  if (typeof value !== 'boolean' || value === enabled) return;
  enabled = value;
  try {
    window.localStorage.setItem(KEY, String(value));
  } catch { /* ignore */ }
};

export const creditsEnabled = () => enabled;

/** Rate used to turn ₹ into the displayed unit: the real ₹-per-Credit rate, or 1 when showing ₹. */
export const unitRate = (realRate) => (enabled ? (Number(realRate) || 10) : 1);

/** A figure stored in Credits → the number to display. */
export const creditsToUnit = (credits, realRate) => {
  const v = Number(credits) || 0;
  return enabled ? v : parseFloat((v * (Number(realRate) || 10)).toFixed(2));
};

/** A figure the user typed in the displayed unit → Credits (what the API stores). */
export const unitToCredits = (value, realRate) => {
  const v = Number(value) || 0;
  return enabled ? v : v / (Number(realRate) || 10);
};

export const unitPrefix = () => (enabled ? '' : '₹');
export const unitSuffix = () => (enabled ? 'Credits' : '');
export const unitName = () => (enabled ? 'Credits' : '₹');

/** "1,200 Credits" or "₹1,200". */
export const formatUnit = (n) => {
  const text = (Number(n) || 0).toLocaleString();
  return enabled ? `${text} Credits` : `₹${text}`;
};
