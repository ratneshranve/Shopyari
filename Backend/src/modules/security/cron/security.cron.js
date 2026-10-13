import cron from 'node-cron';
import { endStaleSessions } from '../services/driver.service.js';
import { logger } from '../../../utils/logger.js';

/**
 * Ends duty sessions whose phone went silent for 30 minutes (screen locked,
 * browser closed, no signal). Without this the owner would watch a frozen
 * marker and think the driver is parked. Runs regardless of the module switch:
 * a disabled module must still be able to stop tracking.
 */
export function startSecurityCron() {
  cron.schedule('*/5 * * * *', async () => {
    try {
      const { ended } = await endStaleSessions(30);
      if (ended) logger.info(`[security] ended ${ended} stale duty session(s)`);
    } catch (error) {
      logger.error(`[security] stale session sweep failed: ${error.message}`);
    }
  });
  logger.info('[security] stale duty-session cron scheduled (every 5 min)');
}
