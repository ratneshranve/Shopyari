import { readFileSync } from 'node:fs';
import express from 'express';
import mongoose from 'mongoose';
import ms from 'ms';
import { config } from '../../config/env.js';
import { getRedisClient } from '../../config/redis.js';
import { authMiddleware } from '../auth/auth.middleware.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../auth/token.util.js';
import { FoodAdmin } from '../admin/admin.model.js';
import { FoodRefreshToken } from '../refreshTokens/refreshToken.model.js';
import { GlobalSettings } from '../../modules/common/models/settings.model.js';
import { authRateLimiter } from '../../middleware/rateLimit.js';
import { sendResponse, sendError } from '../../utils/response.js';
import { createEnvRouter } from '../envSettings/routes.js';
import { DEVELOPER_ROLE, findActiveDeveloper, requireDeveloper } from './developer.middleware.js';
import { developerAudit } from './developerAudit.js';

/**
 * The developer panel (/developer in the web app). Separate from the admin panel: its own sign-in and its own token role
 * (DEVELOPER), so an admin token is refused here and a developer token is refused on every admin route.
 *
 *   POST  /v1/developer/auth/login       email + password of an admin account with isDeveloper
 *   POST  /v1/developer/auth/refresh     refreshToken -> new access token
 *   POST  /v1/developer/auth/logout      revokes the refresh token
 *   GET   /v1/developer/me
 *   GET   /v1/developer/overview         server health, version, uptime, module switches
 *   GET   /v1/developer/accounts         who has developer access (read only)
 *   ...   /v1/developer/env              environment and keys (core/envSettings/routes.js)
 *
 * Access is granted only on the server: `npm run seed:developer` / `npm run admin:developer`. No API can set it.
 */

const { version } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
const GENERIC_LOGIN_ERROR = 'Invalid email or password';

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const publicDeveloper = (a) => ({ id: String(a._id), name: a.name || 'Developer', email: a.email });
const refreshTokenOf = (req) => (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '');

const issueSession = async (account) => {
    const payload = { userId: String(account._id), role: DEVELOPER_ROLE };
    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    await FoodRefreshToken.create({
        userId: account._id,
        token: refreshToken,
        device: 'developer-panel',
        expiresAt: new Date(Date.now() + ms(config.jwtRefreshExpiresIn || '7d')),
    });
    return { accessToken, refreshToken };
};

const signIn = express.Router();

signIn.post('/login', authRateLimiter, asyncRoute(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password || email.length > 254 || password.length > 200) return sendError(res, 400, 'Enter your email and password');
    const account = await FoodAdmin.findOne({ email });
    // The same answer for every refusal: this page does not confirm which accounts exist or which admin passwords are right.
    const passwordOk = account ? await account.comparePassword(password) : false;
    if (!account || !passwordOk || account.isDeveloper !== true || account.isActive === false) {
        return sendError(res, 401, GENERIC_LOGIN_ERROR);
    }
    const pair = await issueSession(account);
    req.developer = publicDeveloper(account);
    await developerAudit(req, 'developer.login', { entityType: 'admin', entityId: account._id });
    return sendResponse(res, 200, 'Login successful', { ...pair, user: publicDeveloper(account) });
}));

signIn.post('/refresh', authRateLimiter, asyncRoute(async (req, res) => {
    const token = refreshTokenOf(req);
    const refuse = () => sendError(res, 401, 'Invalid or expired refresh token');
    if (!token) return refuse();
    let payload;
    try { payload = verifyRefreshToken(token); } catch { return refuse(); }
    if (payload?.role !== DEVELOPER_ROLE) return refuse();
    const stored = await FoodRefreshToken.findOne({ token }).lean();
    if (!stored) return refuse();
    const { refusal } = await findActiveDeveloper(payload.userId);
    if (refusal) {
        await FoodRefreshToken.deleteOne({ token });
        return sendError(res, refusal.status, refusal.message);
    }
    const accessToken = signAccessToken({ userId: payload.userId, role: DEVELOPER_ROLE });
    return sendResponse(res, 200, 'Token refreshed', { accessToken, refreshToken: token });
}));

signIn.post('/logout', asyncRoute(async (req, res) => {
    const token = refreshTokenOf(req);
    if (token) await FoodRefreshToken.deleteOne({ token });
    return sendResponse(res, 200, 'Logged out', null);
}));

const panel = express.Router();

panel.get('/me', (req, res) => sendResponse(res, 200, 'OK', { user: req.developer }));

const MONGO_STATES = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

panel.get('/overview', asyncRoute(async (_req, res) => {
    const mongo = MONGO_STATES[mongoose.connection.readyState] || 'unknown';
    const redisClient = getRedisClient();
    const redis = !config.redisEnabled ? 'disabled' : redisClient?.isReady ? 'connected' : 'down';
    const settings = await GlobalSettings.findOne().select('modules').lean().catch(() => null);
    return sendResponse(res, 200, 'OK', {
        health: { status: mongo === 'connected' && redis !== 'down' ? 'UP' : 'DEGRADED', mongo, redis },
        server: {
            version,
            environment: config.nodeEnv,
            node: process.version,
            uptimeSeconds: Math.floor(process.uptime()),
            memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
            time: new Date().toISOString(),
        },
        modules: settings?.modules || {},
    });
}));

panel.get('/accounts', asyncRoute(async (_req, res) => {
    const rows = await FoodAdmin.find({ isDeveloper: true })
        .select('name email isActive role updatedAt createdAt')
        .sort({ createdAt: 1 })
        .limit(200)
        .lean();
    return sendResponse(res, 200, 'OK', {
        accounts: rows.map((a) => ({ ...publicDeveloper(a), role: a.role, isActive: a.isActive !== false })),
    });
}));

panel.use('/env', createEnvRouter());

const router = express.Router();
router.use('/auth', signIn);
router.use(authMiddleware, requireDeveloper, panel);

export default router;
