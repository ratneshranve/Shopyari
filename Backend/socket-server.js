/**
 * Dedicated Socket.IO server (port SOCKET_PORT, default 5001).
 *
 * Clients connect here instead of the API. The API process (server.js) still emits
 * order/booking events, through the Redis emitter, so both processes must share
 * REDIS_URL. Without Redis the API keeps Socket.IO itself and this process exits —
 * see shouldUseSeparateSocketServer().
 */
import http from 'http';
import express from 'express';
import { createRequire } from 'module';
import { config } from './src/config/env.js';
import { validateConfig } from './src/config/validateEnv.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { connectRedis, closeRedis } from './src/config/redis.js';
import { initSocket, shouldUseSeparateSocketServer } from './src/config/socket.js';
import { closeBullMQConnection } from './src/queues/index.js';
import { initializeFirebaseRealtime } from './src/config/firebase.js';
import { logger } from './src/utils/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10000;
let server = null;

const app = express();

app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'socket', port: config.socketPort });
});

const shutdown = (signal) => {
    logger.info(`${signal} received, shutting down Socket.IO server`);
    if (!server) {
        process.exit(0);
        return;
    }
    server.close(async () => {
        try {
            await disconnectDB();
            await closeRedis();
            await closeBullMQConnection();
            process.exit(0);
        } catch (err) {
            logger.error(`Socket server shutdown error: ${err.message}`);
            process.exit(1);
        }
    });
    setTimeout(() => {
        logger.error('Socket server shutdown timeout, forcing exit');
        process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
};

const startSocketServer = async () => {
    try {
        if (!shouldUseSeparateSocketServer()) {
            // Exit code 0 is listed in ecosystem.config.cjs `stop_exit_codes`, so PM2
            // does not restart this in a loop.
            logger.warn(
                '[Socket] Dedicated socket server not started: needs SOCKET_SEPARATE!=false, ' +
                'REDIS_ENABLED=true and REDIS_URL. Socket.IO is running on the API server instead.'
            );
            process.exit(0);
        }

        validateConfig();
        initializeFirebaseRealtime();
        await connectDB();

        // Used by the location handlers (hot location buffer) and the Redis adapter.
        await connectRedis();

        const httpServer = http.createServer(app);
        const io = await initSocket(httpServer);

        // Home Service namespace: connection handlers only — its schedulers run in the API.
        const requireCjs = createRequire(import.meta.url);
        requireCjs('./src/modules/home-service/index.js').startHomeServiceRealtime(io, { schedulers: false });

        server = httpServer.listen(config.socketPort, config.host, () => {
            logger.info(`Socket.IO server running on ${config.host}:${config.socketPort}`);
        });

        server.on('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                logger.error(`Socket port ${config.socketPort} is already in use. Set SOCKET_PORT to a free port.`);
            } else {
                logger.error(`Socket server error: ${err.message}`);
            }
            process.exit(1);
        });

        process.on('SIGINT', () => shutdown('SIGINT'));
        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGUSR2', () => shutdown('SIGUSR2')); // nodemon restart
    } catch (err) {
        logger.error(`Socket server startup error: ${err.message}`);
        process.exit(1);
    }
};

startSocketServer();
