import { logger } from '../../../utils/logger.js';
import { canWatch, recordLocations, watchRoom } from '../services/driver.service.js';

/**
 * Per-connection QR Security socket handlers.
 *
 * - Owners join a driver's watch room only after the server confirms they own
 *   that link. Clients never choose arbitrary rooms.
 * - Drivers stream location; the service rejects fixes unless the sender has an
 *   open duty session on an active link.
 */
export function registerSecuritySocketHandlers(socket) {
  const userId = socket.user?.userId;
  if (!userId || socket.user?.role !== 'USER') return;

  socket.on('security:watch', async (payload, ack) => {
    const linkId = payload?.linkId;
    try {
      const ok = await canWatch(userId, linkId);
      if (ok) socket.join(watchRoom(linkId));
      if (typeof ack === 'function') ack({ ok });
    } catch (error) {
      logger.warn(`[security] watch failed: ${error.message}`);
      if (typeof ack === 'function') ack({ ok: false });
    }
  });

  socket.on('security:unwatch', (payload) => {
    if (payload?.linkId) socket.leave(watchRoom(payload.linkId));
  });

  // Light per-socket throttle on top of the service's own filtering.
  let lastAt = 0;
  socket.on('security:driver-location', async (payload, ack) => {
    const now = Date.now();
    const isBatch = Array.isArray(payload?.points); // offline buffer flush — never drop it
    if (!isBatch && now - lastAt < 2000) {
      if (typeof ack === 'function') ack({ ok: true, throttled: true });
      return;
    }
    lastAt = now;
    try {
      const points = Array.isArray(payload?.points) ? payload.points.slice(0, 100) : [payload];
      const result = await recordLocations(userId, points);
      if (typeof ack === 'function') ack({ ok: true, ...result });
    } catch (error) {
      logger.warn(`[security] location failed: ${error.message}`);
      if (typeof ack === 'function') ack({ ok: false });
    }
  });
}
