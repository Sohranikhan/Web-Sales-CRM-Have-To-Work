import cron from 'node-cron';
import { addJob, QUEUE_NAMES } from '@/lib/queue';
import { logger } from '@/lib/logger';
import { campaignRepo } from '@/lib/repositories';
import { pgQueue } from '@/lib/queue';

/**
 * Cron Scheduler — PostgreSQL-native.
 * Runs scheduled jobs at defined intervals, enqueuing work into the
 * PostgreSQL job queue (worker_jobs table). No Redis required.
 */
export function startScheduler() {
  logger.info('Starting cron scheduler (PostgreSQL queue mode)...');

  /* 06:00 Daily — Collect Leads */
  cron.schedule('0 6 * * *', async () => {
    logger.info('Cron: scheduled-collect-leads');
    await addJob(QUEUE_NAMES.LEAD_COLLECTION, 'scheduled-collect-leads', {});
  });

  /* Every 30 Minutes — Audit Websites */
  cron.schedule('*/30 * * * *', async () => {
    logger.info('Cron: scheduled-audit');
    await addJob(QUEUE_NAMES.WEBSITE_AUDIT, 'scheduled-audit', { limit: 20 });
  });

  /* Every 30 Minutes — Find Contacts */
  cron.schedule('*/30 * * * *', async () => {
    logger.info('Cron: scheduled-find-contacts');
    await addJob(QUEUE_NAMES.CONTACT_FINDER, 'scheduled-find-contacts', {});
  });

  /* Every 30 Minutes — Score Leads */
  cron.schedule('*/30 * * * *', async () => {
    logger.info('Cron: scheduled-score-leads');
    await addJob(QUEUE_NAMES.LEAD_SCORING, 'scheduled-score-leads', {});
  });

  /* Business Hours (9-17, Mon-Fri) — Send Campaign Emails */
  cron.schedule('*/10 9-17 * * 1-5', async () => {
    logger.info('Cron: send-campaign-emails');
    await addJob(QUEUE_NAMES.CAMPAIGN_SENDER, 'send-campaign-emails', { limit: 20 });
  });

  /* Hourly — Send Follow-ups */
  cron.schedule('0 * * * 1-5', async () => {
    logger.info('Cron: process-followups');
    await addJob(QUEUE_NAMES.FOLLOWUP, 'process-followups', {});
  });

  /* Every 15 Minutes — Retry Failed Emails */
  cron.schedule('*/15 * * * *', async () => {
    logger.info('Cron: retry-failed-emails');
    await addJob(QUEUE_NAMES.CAMPAIGN_SENDER, 'retry-failed-emails', {});
  });

  /* Every 6 Hours — Collect Metrics */
  cron.schedule('0 */6 * * *', async () => {
    logger.info('Cron: collect-metrics');
    await addJob(QUEUE_NAMES.METRICS, 'collect-metrics', {});
  });

  /* Midnight — Reset Daily Campaign Counters + Cleanup Old Jobs */
  cron.schedule('0 0 * * *', async () => {
    logger.info('Cron: reset daily campaign counters + cleanup');
    await campaignRepo.resetDailyCounters();
    await pgQueue.cleanup();
  });

  /* 18:00 Daily — Generate Reports */
  cron.schedule('0 18 * * *', async () => {
    logger.info('Cron: generate-report');
    await addJob(QUEUE_NAMES.METRICS, 'generate-report', {});
  });

  logger.info('Cron scheduler started with 10 jobs (PostgreSQL queue)');
}

if (require.main === module) {
  startScheduler();
  process.on('SIGTERM', () => process.exit(0));
  process.on('SIGINT', () => process.exit(0));
}
