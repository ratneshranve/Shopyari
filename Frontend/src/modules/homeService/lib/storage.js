/**
 * Home Service ⇄ SMSPRO session adapter.
 *
 * The ported Doormeets screens read the customer session from `accessToken` / `userData` and the
 * admin session from `adminAccessToken` / `adminData`. In SMSPRO there is ONE customer login and
 * ONE admin login, stored under SMSPRO's own keys. Every Home Service file uses `hsLocal` /
 * `hsSession` instead of `localStorage` / `sessionStorage`, so:
 *
 *  - reading those keys returns the SMSPRO session (the customer is already signed in);
 *  - Home Service can never overwrite or wipe the SMSPRO session — writes to the SMSPRO-owned
 *    tokens are ignored, and profile writes go to a separate `hs_*` key;
 *  - every other key (zone, cart, service-provider tokens …) is stored normally.
 */

const SMSPRO_TOKEN_KEYS = {
  accessToken: ['user_accessToken', 'auth_customer'],
  refreshToken: ['user_refreshToken'],
  adminAccessToken: ['admin_accessToken', 'auth_admin'],
  adminRefreshToken: ['admin_refreshToken'],
};

const SMSPRO_PROFILE_KEYS = {
  userData: 'user_user',
  adminData: 'admin_user',
};

const valid = (v) => v && v !== 'null' && v !== 'undefined';

const readJson = (storage, key) => {
  try {
    const raw = storage.getItem(key);
    return valid(raw) ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const makeStorage = (storage, { mirrorsSmspro }) => ({
  getItem(key) {
    if (SMSPRO_TOKEN_KEYS[key]) {
      if (!mirrorsSmspro) return null;
      for (const k of SMSPRO_TOKEN_KEYS[key]) {
        const v = window.localStorage.getItem(k);
        if (valid(v)) return v;
      }
      return null;
    }
    if (SMSPRO_PROFILE_KEYS[key]) {
      if (!mirrorsSmspro) return null;
      const base = readJson(window.localStorage, SMSPRO_PROFILE_KEYS[key]);
      const extra = readJson(window.localStorage, `hs_${key}`);
      if (!base && !extra) return null;
      // SMSPRO wins for identity fields; Home Service keeps its own extras.
      const merged = { ...(extra || {}), ...(base || {}) };
      if (merged._id && !merged.id) merged.id = merged._id;
      if (merged.id && !merged._id) merged._id = merged.id;
      // Home Service has no zone-admin accounts: whoever SMSPRO lets into the Home Service admin
      // manages all of it (the backend provisions them as SUPER_ADMIN too). SMSPRO's own role
      // ('ADMIN' / 'EMPLOYEE') would otherwise read as a view-only zone admin in these screens.
      if (key === 'adminData' && base) merged.role = 'SUPER_ADMIN';
      return JSON.stringify(merged);
    }
    return storage.getItem(key);
  },
  setItem(key, value) {
    if (SMSPRO_TOKEN_KEYS[key]) return; // SMSPRO owns the login
    if (SMSPRO_PROFILE_KEYS[key]) {
      window.localStorage.setItem(`hs_${key}`, value);
      return;
    }
    storage.setItem(key, value);
  },
  removeItem(key) {
    if (SMSPRO_TOKEN_KEYS[key]) return; // never sign the user out of SMSPRO
    if (SMSPRO_PROFILE_KEYS[key]) {
      window.localStorage.removeItem(`hs_${key}`);
      return;
    }
    storage.removeItem(key);
  },
  key: (i) => storage.key(i),
  get length() {
    return storage.length;
  },
  clear() {
    // Only Home Service's own keys — never SMSPRO's session.
    // (Doormeets never calls clear(); kept safe in case it ever does.)
  },
});

export const hsLocal = makeStorage(window.localStorage, { mirrorsSmspro: true });
export const hsSession = makeStorage(window.sessionStorage, { mirrorsSmspro: false });
