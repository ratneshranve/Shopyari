import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { ALIASES, ALLOWED_ENV_KEYS, groupOfKey } from '../src/core/envSettings/groups.js';
import { EnvSettings, saveEnvSettings, decryptSettings } from '../src/core/envSettings/store.js';
import { hasEncryptionKey } from '../src/core/envSettings/encryption.js';

/**
 * Copies the keys that the developer panel manages out of Backend/.env into MongoDB, encrypted.
 *
 *   npm run env:to-db                          dry run: key names only, writes nothing
 *   npm run env:to-db -- --apply               saves the keys that are not in the database yet
 *   npm run env:to-db -- --apply --overwrite   also replaces keys already saved there
 *   npm run env:to-db -- --apply --clean       then takes the saved keys' lines out of Backend/.env (copy kept as .env.before-db)
 *
 * Startup keys (Mongo, JWT, Redis, PORT, ENCRYPTION_KEY...) are never copied or removed. Frontend/.env is never changed: the
 * web build still reads its VITE_* values. A saved key wins over .env on every server that shares the database and ENCRYPTION_KEY.
 */
const BACKEND_ENV = path.join(fileURLToPath(new URL('..', import.meta.url)), '.env');

/** .env name -> panel key, for the key itself and the names the code also reads it under. */
const keyOfName = new Map(ALLOWED_ENV_KEYS.flatMap((key) => [key, ALIASES[key]].filter(Boolean).map((name) => [name, key])));

const keysFromFile = (file) => {
    const env = fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {};
    const found = {};
    for (const key of ALLOWED_ENV_KEYS) {
        const value = [key, ALIASES[key]].filter(Boolean).map((n) => String(env[n] ?? '').trim()).find(Boolean);
        if (value) found[key] = value;
    }
    if (found.FIREBASE_SERVICE_ACCOUNT) {
        try {
            found.FIREBASE_SERVICE_ACCOUNT = JSON.stringify(JSON.parse(found.FIREBASE_SERVICE_ACCOUNT));
        } catch {
            console.log('FIREBASE_SERVICE_ACCOUNT skipped: not valid JSON on one line');
            delete found.FIREBASE_SERVICE_ACCOUNT;
        }
    }
    return found;
};

/** Removes the lines whose value the database now holds. Anything else stays, and is named. */
const cleanFile = (file, stored) => {
    const text = fs.readFileSync(file, 'utf8');
    const eol = text.includes('\r\n') ? '\r\n' : '\n';
    const removed = [];
    const left = [];
    const lines = text.split(/\r?\n/).filter((line) => {
        const [name, raw] = Object.entries(dotenv.parse(line))[0] || [];
        const key = keyOfName.get(name);
        if (!key) return true;
        let value = String(raw).trim();
        if (key === 'FIREBASE_SERVICE_ACCOUNT' && value) {
            try { value = JSON.stringify(JSON.parse(value)); } catch { /* compared as is */ }
        }
        if (value !== stored[key]) { left.push(name); return true; }
        removed.push(name);
        return false;
    });
    if (removed.length) {
        fs.copyFileSync(file, `${file}.before-db`);
        fs.writeFileSync(file, lines.join(eol).replace(/(\r?\n){3,}/g, eol + eol));
    }
    console.log(`Backend/.env: removed ${removed.join(', ') || 'nothing'}`);
    if (left.length) console.log(`  left in the file (not the value in the database): ${left.join(', ')}`);
};

const run = async () => {
    if (!hasEncryptionKey()) throw new Error('Set ENCRYPTION_KEY in Backend/.env first. Every server using this database needs the same one.');
    const apply = process.argv.includes('--apply');
    const overwrite = process.argv.includes('--overwrite');
    const clean = process.argv.includes('--clean');
    await connectDB();
    const found = keysFromFile(BACKEND_ENV);
    const doc = await EnvSettings.findById('app_env').lean();
    const saved = (key) => Boolean(doc?.settings?.[groupOfKey(key)]?.[key]);
    const names = Object.keys(found);
    const add = names.filter((k) => !saved(k));
    const replace = overwrite ? names.filter(saved) : [];
    const kept = overwrite ? [] : names.filter(saved);
    console.log(`New (not in the database): ${add.join(', ') || 'none'}`);
    if (replace.length) console.log(`Replacing the saved value: ${replace.join(', ')}`);
    if (kept.length) console.log(`Already saved, left as they are: ${kept.join(', ')}`);
    const write = [...add, ...replace];
    if (apply && write.length) await saveEnvSettings(Object.fromEntries(write.map((k) => [k, found[k]])), { by: 'env:to-db' });
    console.log(apply ? `Saved ${write.length} key(s).` : 'Dry run: nothing was written. Add --apply to save.');
    if (apply && clean) {
        // read back from the database: a line goes only when its value is really there
        const stored = decryptSettings(await EnvSettings.findById('app_env').lean());
        cleanFile(BACKEND_ENV, stored);
    }
};

run()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => disconnectDB().catch(() => {}));
