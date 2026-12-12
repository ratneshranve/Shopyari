import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoSanitize from 'mongo-sanitize';
import xssClean from 'xss-clean';
import routes from './routes/index.js';
import errorHandler from './middleware/errorHandler.js';
import { responseTimeLogger } from './middleware/responseTimeLogger.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { healthCheck } from './config/health.js';
import { config } from './config/env.js';
import { resolveUploadRoot } from './utils/uploadPaths.js';
import { hotelApp, hotelShareRoutes } from './modules/hotel/index.js';
import { isModuleEnabled } from './core/modules/moduleEnabled.service.js';




const app = express();

// Serve the exact same physical root used by the storage service.
const uploadRoot = resolveUploadRoot();
app.use('/uploads', express.static(uploadRoot, { fallthrough: true, index: false }));
app.use('/api/v1/uploads', express.static(uploadRoot, { fallthrough: true, index: false }));

// Trust first proxy (essential for express-rate-limit if behind a proxy)
app.set('trust proxy', 1);

// Request ID tracing (before other middlewares so all logs can use it)
app.use(requestIdMiddleware);

// Health endpoints (no rate limit, minimal JSON, no secrets)
app.get('/health', async (_req, res) => {
    try {
        const data = await healthCheck();
        // DEGRADED stays 200 so the instance keeps serving traffic while monitoring
        // alerts; only DOWN (no MongoDB) is a non-2xx, which is what the post-deploy
        // gate in .github/workflows/deploy.yml checks.
        res.status(data.status === 'DOWN' ? 503 : 200).json(data);
    } catch (err) {
        res.status(503).json({ status: 'DOWN', error: 'Health check failed' });
    }
});
app.get('/ready', (_req, res) => {
    res.status(200).json({ status: 'ready' });
});

// Security & parsing middlewares
app.use(helmet({
    // Allow Razorpay/bank 3DS popups to talk back to checkout (default same-origin breaks them → about:blank)
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    contentSecurityPolicy: { directives: { defaultSrc: ["'self'"] } },
    hsts: config.nodeEnv === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    xssFilter: true,
    noSniff: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

// ✅ CORS — driven by CORS_ORIGIN (comma-separated, `/regex/` entries allowed for
// vercel preview URLs). Falls back to the historical allow-list when unset.
app.use(cors({
    origin: config.corsOrigins,
    credentials: true
}));

app.use(morgan('dev'));

// Zomzo Hotel (ported from OviStays) has its own body parsing and validation, so it is mounted before Shopyari's.
// The module switch stops guest and owner calls; the admin side stays reachable to manage the module.
app.use('/api/v1/hotel', async (req, res, next) => {
    if (req.path.startsWith('/admin')) return next();
    try {
        if (!(await isModuleEnabled('hotel'))) {
            return res.status(503).json({ success: false, message: 'Zomzo Hotel is not available right now' });
        }
    } catch { /* settings unreadable: let the request through */ }
    return next();
}, hotelApp);
// Shared villa links (/share/villas/:id) answer with a preview for WhatsApp and similar, then open the villa
app.use('/share', hotelShareRoutes);

app.use(express.json({
    limit: config.requestBodyLimit,
    verify: (req, res, buf) => {
        // ✅ Store rawBody for signature verification (Razorpay Webhooks)
        if (req.originalUrl && req.originalUrl.includes('/webhook/razorpay')) {
            req.rawBody = buf;
        }
    }
}));
app.use(express.urlencoded({ extended: true, limit: config.requestBodyLimit }));

// Protect against NoSQL injection and XSS
app.use((req, _res, next) => {
    req.body = mongoSanitize(req.body);
    req.query = mongoSanitize(req.query);
    req.params = mongoSanitize(req.params);
    next();
});
// Developer panel > Environment & Keys saves raw key values ("Shopyari <no-reply@...>", service-account JSON); escaping them
// would corrupt the keys. Those routes need a developer session and never render values as HTML.
const xss = xssClean();
app.use((req, res, next) => (req.path.startsWith('/api/v1/developer/env') ? next() : xss(req, res, next)));

// Optional: log API response time (method, path, status, duration) - no sensitive data
app.use('/api', responseTimeLogger);

// API Routes
app.use('/api', routes);

// Error Handling
app.use(errorHandler);

export default app;
