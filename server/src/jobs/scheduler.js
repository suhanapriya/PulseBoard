import cron from 'node-cron';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let task = null;

// Runs every 30 seconds and checks the monitors that are due.
// Tests call the checker service directly, so the scheduler stays off there.
export function startScheduler() {
  if (env.NODE_ENV === 'test' || task) return;

  task = cron.schedule('*/30 * * * * *', async () => {
    try {
      // TODO: await checkerService.runDueChecks();
    } catch (err) {
      // A failed run must never crash the process.
      logger.error('Scheduler run failed:', err);
    }
  });

  logger.info('Scheduler started (every 30s)');
}

export function stopScheduler() {
  task?.stop();
  task = null;
}
