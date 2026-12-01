/**
 * PM2 process definition for the SMS Pro backend.
 *
 *  - `smspro-api`      HTTP API (PORT)
 *  - `smspro-socket`   Socket.IO (SOCKET_PORT). With REDIS_ENABLED=false the API keeps
 *                      Socket.IO itself and this process exits 0 (a stop code, so PM2
 *                      leaves it stopped).
 *  - `smspro-worker-*` One BullMQ consumer per queue. Producers in the API only enqueue;
 *                      without these running the queues grow and dispatch retries,
 *                      scheduled orders and subscription expiry silently stop.
 *
 * API instances: server.js starts crons and setInterval sweeps (dispatch resend, outbox,
 * offer/FSSAI expiry). Under cluster mode every instance runs them, so dispatches and
 * notifications fire N times. Keep API_INSTANCES=1 until those jobs are moved out or
 * guarded by distributed locks.
 *
 * `.cjs`: package.json sets "type": "module", and PM2 loads config files with require().
 *
 * Usage on the VPS:
 *   pm2 start ecosystem.config.cjs
 *   pm2 reload ecosystem.config.cjs   # zero-downtime for the API
 *   pm2 save
 */
const API_INSTANCES = process.env.API_INSTANCES || 1;

module.exports = {
    apps: [
        {
            name: 'smspro-api',
            script: './server.js',
            cwd: __dirname,
            instances: API_INSTANCES,
            exec_mode: String(API_INSTANCES) === '1' ? 'fork' : 'cluster',
            instance_var: 'API_INSTANCE_ID',
            autorestart: true,
            watch: false,
            max_memory_restart: '600M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            // server.js drains in-flight requests on SIGTERM with its own 10s ceiling.
            kill_timeout: 12000,
            // A crash-on-boot counts as a failure instead of an endless restart loop,
            // and backoff keeps the first error readable instead of flooding the logs.
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-socket',
            script: './socket-server.js',
            cwd: __dirname,
            // One instance: more would need sticky sessions in nginx for the polling
            // transport (the Redis adapter already handles the fan-out).
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '500M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 12000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-worker-otp',
            script: './src/queues/workers/otp.worker.js',
            cwd: __dirname,
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '300M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 20000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            // With BULLMQ_ENABLED=false a worker exits 0 with nothing to do; don't respawn it.
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-worker-order',
            script: './src/queues/workers/order.worker.js',
            cwd: __dirname,
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '300M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 20000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-worker-tracking',
            script: './src/queues/workers/tracking.worker.js',
            cwd: __dirname,
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '300M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 20000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-worker-payment',
            script: './src/queues/workers/payment.worker.js',
            cwd: __dirname,
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '300M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 20000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
        {
            name: 'smspro-worker-subscription',
            script: './src/queues/workers/subscription.worker.js',
            cwd: __dirname,
            // Must stay at 1: the expiry sweep is a single batch pass and overlapping
            // runs would process the same subscriptions twice.
            instances: 1,
            exec_mode: 'fork',
            autorestart: true,
            watch: false,
            max_memory_restart: '300M',
            merge_logs: true,
            log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
            kill_timeout: 20000,
            min_uptime: '20s',
            max_restarts: 10,
            exp_backoff_restart_delay: 1000,
            stop_exit_codes: [0],
            env: { NODE_ENV: 'production' },
        },
    ],
};
