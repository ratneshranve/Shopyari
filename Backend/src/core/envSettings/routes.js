import { spawn } from 'node:child_process';
import express from 'express';
import { sendResponse } from '../../utils/response.js';
import { ALLOWED_ENV_KEYS } from './groups.js';
import { envSettings, saveEnvSettings, environmentValue } from './store.js';
import { hasEncryptionKey } from './encryption.js';
import { readServerEnv, writeServerEnv } from './serverEnv.js';
import { httpError } from './httpError.js';
import { developerAudit } from '../developer/developerAudit.js';

/**
 * Developer panel > Environment & Keys (mounted inside /developer, so only a developer session gets here).
 *
 *   GET  /developer/env                 every managed key: what is in force and where it comes from
 *   PUT  /developer/env                 { KEY: value }; an empty value removes the saved one
 *   GET  /developer/env/server          the startup keys of the server's .env (?reveal=1 includes the secrets)
 *   PUT  /developer/env/server          rewrites that file
 *   POST /developer/env/reload          pm2 reload of this server
 *
 * The audit log records which keys changed, never their values.
 */
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const choices = { USE_DEFAULT_OTP: ['true', 'false'], RATE_LIMIT_ENABLED: ['true', 'false'] };
const NUMBERS = /^(OTP_(EXPIRY_MINUTES|EXPIRY_SECONDS|MAX|RATE)|RATE_LIMIT_(WINDOW|MAX|DEV)|AUTH_RATE|REALTIME_RATE|BCRYPT|EMAIL_PORT)/;
const ONE_OR_MORE = /^(RATE_LIMIT_(WINDOW|MAX|DEV_MAX)|AUTH_RATE_LIMIT_|REALTIME_RATE_LIMIT_)/;

const validate = (updates) => {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates)) throw httpError(400, 'Send the keys to change');
    const out = {};
    for (const [key, raw] of Object.entries(updates)) {
        if (!ALLOWED_ENV_KEYS.includes(key)) throw httpError(400, `${key} is not a managed key`);
        if (raw !== null && typeof raw !== 'string') throw httpError(400, `${key}: must be text`);
        const value = String(raw ?? '').trim();
        if (value.length > 20000) throw httpError(400, `${key}: value is too long`);
        if (value && choices[key] && !choices[key].includes(value)) throw httpError(400, `${key} must be one of ${choices[key].join(', ')}`);
        if (value && NUMBERS.test(key) && !/^\d+$/.test(value)) throw httpError(400, `${key}: numbers only`);
        if (value && ONE_OR_MORE.test(key) && Number(value) < 1) throw httpError(400, `${key}: must be 1 or more`);
        if (value && key === 'BCRYPT_SALT_ROUNDS' && (Number(value) < 8 || Number(value) > 15)) throw httpError(400, 'BCRYPT_SALT_ROUNDS: must be between 8 and 15');
        if (value && key === 'FIREBASE_SERVICE_ACCOUNT') {
            let account = null;
            try { account = JSON.parse(value); } catch { /* reported below */ }
            if (!account?.private_key || !account?.client_email || !account?.project_id) throw httpError(400, 'FIREBASE_SERVICE_ACCOUNT is not a Firebase service account key');
        }
        out[key] = value;
    }
    return out;
};

/** `pm2 reload` of the process this server runs under; nothing else on the machine. */
const pm2Name = () => (process.env.pm_id !== undefined && /^[\w.-]+$/.test(process.env.name || '') ? process.env.name : null);

export const createEnvRouter = () => {
    const router = express.Router();
    let reloading = false;

    router.get('/', asyncRoute(async (_req, res) => {
        const saved = await envSettings();
        const data = Object.fromEntries(ALLOWED_ENV_KEYS.map((key) => {
            const value = saved[key] ?? environmentValue(key);
            return [key, { value, isOverridden: saved[key] !== undefined }];
        }));
        res.set('Cache-Control', 'no-store');
        return sendResponse(res, 200, 'OK', { keys: data, canSave: hasEncryptionKey() });
    }));

    router.put('/', asyncRoute(async (req, res) => {
        const changed = await saveEnvSettings(validate(req.body), { by: req.developer.id });
        await developerAudit(req, 'developer.env_update', { entityType: 'env_settings', meta: { changed } });
        return sendResponse(res, 200, 'Settings saved', { changed });
    }));

    router.get('/server', asyncRoute(async (req, res) => {
        const reveal = req.query?.reveal === '1';
        if (reveal) await developerAudit(req, 'developer.server_env_reveal', { entityType: 'server_env' });
        res.set('Cache-Control', 'no-store');
        return sendResponse(res, 200, 'OK', readServerEnv({ reveal }));
    }));

    router.put('/server', asyncRoute(async (req, res) => {
        const changed = writeServerEnv(req.body);
        if (changed.length) await developerAudit(req, 'developer.server_env_update', { entityType: 'server_env', meta: { changed } });
        return sendResponse(res, 200, changed.length ? 'Server .env updated. Reload the servers to apply.' : 'No server .env changes', { changed });
    }));

    router.post('/reload', asyncRoute(async (req, res) => {
        const name = pm2Name();
        if (!name) throw httpError(400, 'This server is not running under PM2. Restart it by hand to apply the changes.');
        if (reloading) throw httpError(409, 'A reload is already in progress');
        reloading = true;
        await developerAudit(req, 'developer.reload', { entityType: 'server' });
        res.on('finish', () => {
            const child = spawn('pm2', ['reload', name], { detached: true, stdio: 'ignore', shell: process.platform === 'win32' });
            child.on('error', () => { reloading = false; });
            child.unref();
            setTimeout(() => { reloading = false; }, 60_000).unref();
        });
        return sendResponse(res, 202, 'Reloading the server. This takes a few seconds.', null);
    }));

    return router;
};
