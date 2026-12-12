import mongoose from 'mongoose';
import { logger } from '../../utils/logger.js';
import { ALIASES, ALLOWED_ENV_KEYS, groupOfKey } from './groups.js';
import { encrypt, decrypt } from './encryption.js';

/**
 * The keys saved from the developer panel: ONE document, grouped by service, every value encrypted.
 *
 * PRECEDENCE: a value saved here wins over .env. A key not saved here changes nothing.
 * preload.js lays the saved values over process.env before the server's modules load, so a save applies everywhere after a
 * reload. This process also lays them over process.env at once, so code that reads the environment at run time sees them now.
 */
const schema = new mongoose.Schema(
    {
        _id: { type: String, default: 'app_env' },
        settings: { type: mongoose.Schema.Types.Mixed, default: {} }, // { group: { KEY: encrypted } }
        updatedBy: { type: String, default: '' },
    },
    { collection: 'app_env_settings', timestamps: true, minimize: false, versionKey: false },
);
export const EnvSettings = mongoose.models.EnvSettings || mongoose.model('EnvSettings', schema);

const CACHE_MS = 30_000;

const original = new Map(); // env name -> its value before the panel's was laid over it
let applied = new Set();

/** The .env values preload.js replaced at startup: { name: value before } (undefined when .env did not have it). */
const bootOriginal = () => globalThis.__DEVELOPER_ENV_ORIGINAL || {};
const has = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

/** Lays { KEY: value } over env (and puts back what .env had for keys no longer saved). */
export const overlay = (values, env = process.env) => {
    const next = new Map();
    for (const [k, v] of Object.entries(values)) {
        next.set(k, v);
        if (ALIASES[k]) next.set(ALIASES[k], v);
    }
    const boot = bootOriginal();
    for (const name of new Set([...applied, ...Object.keys(boot), ...next.keys()])) {
        if (!original.has(name)) original.set(name, has(boot, name) ? boot[name] : env[name]);
        const value = next.has(name) ? next.get(name) : original.get(name);
        if (value === undefined) delete env[name];
        else env[name] = value;
    }
    applied = new Set(next.keys());
};

/**
 * What .env itself says for a key (not what the panel laid over it). preload.js records the .env values it replaced
 * in __DEVELOPER_ENV_ORIGINAL so this still answers after the overlay done at startup.
 */
export const environmentValue = (name, env = process.env) => {
    const boot = bootOriginal();
    for (const n of [name, ALIASES[name]].filter(Boolean)) {
        let v;
        if (original.has(n)) v = original.get(n);
        else if (has(boot, n)) v = boot[n];
        else v = env[n];
        if (v) return String(v);
    }
    return '';
};

/** { KEY: value } out of a stored document; names of values that could not be decrypted go to `unreadable`. */
export const decryptSettings = (doc, unreadable = []) => {
    const values = {};
    for (const [group, entries] of Object.entries(doc?.settings || {})) {
        for (const [k, stored] of Object.entries(entries || {})) {
            if (groupOfKey(k) !== group) continue;
            const v = decrypt(stored);
            if (v === null) unreadable.push(k);
            else values[k] = v;
        }
    }
    return values;
};

let cache = null; // { at, values }

export const clearEnvSettingsCache = () => { cache = null; };

/** { KEY: value } as saved in the developer panel. A failed read keeps the last good answer. */
export const envSettings = async () => {
    if (mongoose.connection.readyState !== 1) return cache?.values || {};
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.values;
    try {
        const doc = await EnvSettings.findById('app_env').lean();
        const unreadable = [];
        const values = decryptSettings(doc, unreadable);
        if (unreadable.length) logger.error(`developer keys that cannot be decrypted (check ENCRYPTION_KEY): ${unreadable.join(', ')}`);
        cache = { at: Date.now(), values };
        overlay(values, process.env);
        return values;
    } catch (err) {
        logger.warn(`developer keys could not be read: ${err.message}`);
        return cache?.values || {};
    }
};

/** Saves { KEY: value }; an empty value removes the key. Unknown keys are ignored. Returns the names changed. */
export const saveEnvSettings = async (updates, { by = '' } = {}) => {
    const $set = {};
    const $unset = {};
    const changed = [];
    for (const [k, v] of Object.entries(updates || {})) {
        if (!ALLOWED_ENV_KEYS.includes(k)) continue;
        const path = `settings.${groupOfKey(k)}.${k}`;
        if (v === null || v === undefined || v === '') $unset[path] = '';
        else $set[path] = encrypt(v); // throws before anything is written when there is no ENCRYPTION_KEY
        changed.push(k);
    }
    if (changed.length) {
        await EnvSettings.updateOne(
            { _id: 'app_env' },
            { $set: { ...$set, updatedBy: String(by) }, ...(Object.keys($unset).length ? { $unset } : {}) },
            { upsert: true },
        );
        clearEnvSettingsCache();
        await envSettings(); // this process follows at once
    }
    return changed;
};
