import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { runDueChecks } from '../services/checkerService.js';

let task = null;
let running = false;

// Every 30 seconds, check the monitors that are due.
// Tests call the checker service directly, so the scheduler stays off there.
export function startScheduler() {
  if (env.NODE_ENV === 'test' || task) return;

  task = cron.schedule('*/30 * * * * *', async () => {
    // If the previous run is still going (slow sites), skip this tick instead of piling up.
    if (running) return;
    running = true;
    try {
      const count = await runDueChecks();
      if (count > 0) logger.info(`Checked ${count} monitor(s)`);
    } catch (err) {
      // A failed run must never crash the process.
      logger.error('Scheduler run failed:', err);
    } finally {
      running = false;
    }
  });

  logger.info('Scheduler started (every 30s)');
}

export function stopScheduler() {
  task?.stop();
  task = null;
}
