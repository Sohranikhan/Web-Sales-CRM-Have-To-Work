import { pgQueue, QUEUE_NAMES, QueueName } from '@/lib/queue';
import { logger } from '@/lib/logger';
import { dlqRepo } from '@/lib/repositories';
import { notificationService } from '@/lib/services/notification-service';
import { realtime } from '@/lib/realtime';
import { config } from '@/lib/config';

import { leadCollectionService } from '@/lib/services/lead-collection-service';
import { websiteAuditService } from '@/lib/services/website-audit-service';
import { contactFinderService } from '@/lib/services/contact-finder-service';
import { leadScoringService } from '@/lib/services/lead-scoring-service';
import { campaignSenderService } from '@/lib/services/campaign-sender-service';
import { followupEngine } from '@/lib/services/followup-engine';
import { replyProcessorService } from '@/lib/services/reply-processor-service';
import { metricsService } from '@/lib/services/metrics-service';
import { leadRepo } from '@/lib/repositories';

interface PgJob {
  id: string;
  queue_name: string;
  job_name: string;
  payload: any;
  attempts: number;
  max_attempts: number;
}

const jobHandlers: Record<string, (job: PgJob) => Promise<any>> = {
  'collect-leads': async (job) => leadCollectionService.collectLeads(job.payload),
  'scheduled-collect-leads': async () => leadCollectionService.runScheduledCollection(),
  'audit-company': async (job) => websiteAuditService.auditCompany(job.payload.companyId),
  'scheduled-audit': async (job) => {
    const leads = await leadRepo.findNeedsAudit(job.payload?.limit || 20);
    for (const { lead } of leads) await websiteAuditService.auditCompany(lead.companyId);
    return { audited: leads.length };
  },
  'find-contacts': async (job) => contactFinderService.findContactsForCompany(job.payload.companyId),
  'scheduled-find-contacts': async () => contactFinderService.runScheduledDiscovery(20),
  'score-lead': async (job) => leadScoringService.scoreLead(job.payload.leadId),
  'scheduled-score-leads': async () => leadScoringService.runScheduledScoring(20),
  'send-campaign-emails': async (job) => campaignSenderService.processCampaignEmails(job.payload?.limit || 20),
  'retry-failed-emails': async () => campaignSenderService.retryFailedEmails(20),
  'process-followups': async () => followupEngine.processFollowups(20),
  'process-reply': async (job) => replyProcessorService.processIncomingReply(job.payload),
  'process-reply-webhook': async (job) => replyProcessorService.handleWebhook(job.payload),
  'collect-metrics': async () => metricsService.collectDailyMetrics(),
  'generate-report': async () => metricsService.generateReport(),
};

const ALL_QUEUES = Object.values(QUEUE_NAMES);

/**
 * PostgreSQL-native worker process.
 * Polls the worker_jobs table for available jobs and executes them.
 * No Redis/BullMQ required — everything runs on PostgreSQL.
 */
class WorkerRunner {
  private running = false;
  private workerId: string;

  constructor() {
    this.workerId = `worker-${process.pid}-${Date.now()}`;
  }

  async start() {
    this.running = true;
    logger.info('Worker process starting', { workerId: this.workerId });

    // Process jobs concurrently up to maxConcurrentJobs
    const concurrency = config.worker.maxConcurrentJobs;
    const pollInterval = config.worker.pollIntervalMs;

    for (let i = 0; i < concurrency; i++) {
      this.pollLoop(i);
    }

    logger.info(`Worker started with ${concurrency} concurrent pollers`, { workerId: this.workerId });
  }

  async stop() {
    this.running = false;
    logger.info('Worker process stopping', { workerId: this.workerId });
  }

  private async pollLoop(slot: number) {
    while (this.running) {
      try {
        const job = await pgQueue.claimNext(ALL_QUEUES as string[], this.workerId);

        if (!job) {
          await this.sleep(config.worker.pollIntervalMs);
          continue;
        }

        logger.info('Processing job', {
          slot,
          queue: job.queue_name,
          job: job.job_name,
          id: job.id,
          attempt: job.attempts,
        });

        realtime.jobStatusChanged({
          id: job.id,
          queue: job.queue_name,
          name: job.job_name,
          status: 'active',
          attempt: job.attempts,
        });

        await this.processJob(job);
      } catch (error: any) {
        logger.error('Poll loop error', { slot, error: error.message });
        await this.sleep(config.worker.pollIntervalMs);
      }
    }
  }

  private async processJob(job: PgJob) {
    const handler = jobHandlers[job.job_name];
    if (!handler) {
      logger.error('No handler for job', { job: job.job_name });
      await pgQueue.fail(job.id, `No handler found for job: ${job.job_name}`);
      return;
    }

    try {
      const result = await handler(job);
      await pgQueue.complete(job.id, result);

      realtime.jobStatusChanged({
        id: job.id,
        queue: job.queue_name,
        name: job.job_name,
        status: 'completed',
        result: result ? JSON.parse(JSON.stringify(result)) : null,
      });

      logger.info('Job completed', {
        queue: job.queue_name,
        job: job.job_name,
        id: job.id,
      });
    } catch (error: any) {
      logger.error('Job failed', {
        queue: job.queue_name,
        job: job.job_name,
        id: job.id,
        error: error.message,
        attempt: job.attempts,
      });

      await pgQueue.fail(job.id, error.message, error.stack);

      realtime.jobStatusChanged({
        id: job.id,
        queue: job.queue_name,
        name: job.job_name,
        status: 'failed',
        error: error.message,
      });

      // Check if job is now dead (moved to DLQ)
      if (job.attempts >= job.max_attempts) {
        await notificationService.notifyWorkerError(
          job.queue_name,
          `${job.job_name}: ${error.message}`
        );
      }
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

const runner = new WorkerRunner();

export function startAllWorkers() {
  return runner.start();
}

export function stopAllWorkers() {
  return runner.stop();
}

export { WorkerRunner };

if (require.main === module) {
  startAllWorkers();

  process.on('SIGTERM', async () => {
    await stopAllWorkers();
    process.exit(0);
  });
  process.on('SIGINT', async () => {
    await stopAllWorkers();
    process.exit(0);
  });
}
