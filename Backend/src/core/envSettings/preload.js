import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { ALIASES, groupOfKey } from './groups.js';
import { decrypt, hasEncryptionKey } from './encryption.js';

/**
 * Imported FIRST by every entry point (server.js, socket-server.js, the queue workers). Reads the keys saved in the developer
 * panel and lays them over process.env before config/env.js, Firebase, Cloudinary, Razorpay... read the environment, so a
 * saved key wins over .env everywhere after a restart / "Reload servers".
 *
 * Never blocks the boot for long and never fails it: without ENCRYPTION_KEY, or when MongoDB can't be reached in time, the
 * server starts on .env alone and says so. The .env values it replaced are kept in globalThis.__DEVELOPER_ENV_ORIGINAL so the
 * panel can still show where a value comes from.
 */
dotenv.config();

const TIMEOUT_MS = 8000;

const preload = async () => {
    if (String(process.env.DEVELOPER_ENV_PRELOAD || '').toLowerCase() === 'false') return;
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri || !hasEncryptionKey()) {
        if (!hasEncryptionKey()) console.warn('[env] ENCRYPTION_KEY is not set: keys saved in the developer panel are not applied (using .env only).');
        return;
    }
    const dbName = String(process.env.MONGODB_DB_NAME || '').trim();
    let conn;
    try {
        conn = mongoose.createConnection(uri, {
            serverSelectionTimeoutMS: TIMEOUT_MS,
            connectTimeoutMS: TIMEOUT_MS,
            ...(dbName ? { dbName } : {}),
        });
        await conn.asPromise();
        const doc = await conn.db.collection('app_env_settings').findOne({ _id: 'app_env' });
        const before = {};
        const unreadable = [];
        let count = 0;
        for (const [group, entries] of Object.entries(doc?.settings || {})) {
            for (const [key, stored] of Object.entries(entries || {})) {
                if (groupOfKey(key) !== group) continue;
                const value = decrypt(stored);
                if (value === null) { unreadable.push(key); continue; }
                for (const name of [key, ALIASES[key]].filter(Boolean)) {
                    if (!Object.prototype.hasOwnProperty.call(before, name)) before[name] = process.env[name];
                    process.env[name] = value;
                }
                count += 1;
            }
        }
        globalThis.__DEVELOPER_ENV_ORIGINAL = before;
        if (count) console.log(`[env] ${count} key(s) applied from the developer panel`);
        if (unreadable.length) console.error(`[env] keys that cannot be decrypted (check ENCRYPTION_KEY): ${unreadable.join(', ')}`);
    } catch (err) {
        console.warn(`[env] developer panel keys not applied (${err.message}). Starting with .env only.`);
    } finally {
        if (conn) await conn.close().catch(() => {});
    }
};

await preload();
