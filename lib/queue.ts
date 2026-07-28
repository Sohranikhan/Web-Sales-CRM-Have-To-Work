import { db } from '@/lib/db';
import { workerJobs, deadLetterQueue } from '@/lib/db/schema';
import { eq, and, sql, desc, inArray, lte } from 'drizzle-orm';
import { logger } from '@/lib/logger';
import { config } from '@/lib/config';

export const QUEUE_NAMES = {
  LEAD_COLLECTION: 'lead-collection',
  WEBSITE_AUDIT: 'website-audit',
  CONTACT_FINDER: 'contact-finder',
  LEAD_SCORING: 'lead-scoring',
  EMAIL_GENERATION: 'email-generation',
  CAMPAIGN_SENDER: 'campaign-sender',
  FOLLOWUP: 'followup',
  REPLY_PROCESSOR: 'reply-processor',
  METRICS: 'metrics',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export interface JobPayload {
  queueName: string;
  jobName: string;
  payload?: any;
  priority?: number;
  maxAttempts?: number;
  runAt?: Date;
}

/**
 * PostgreSQL-native job queue.
 * Uses FOR UPDATE SKIP LOCKED for atomic, concurrent-safe job claiming.
 * No Redis required.
 */
export class PgQueue {
  /**
   * Enqueue a job. Returns the job row id.
   */
  async add(job: JobPayload): Promise<string> {
    const [row] = await db
      .insert(workerJobs)
      .values({
        queueName: job.queueName,
        jobName: job.jobName,
        status: 'waiting',
        payload: job.payload,
        priority: job.priority ?? 0,
        maxAttempts: job.maxAttempts ?? config.worker.maxAttempts,
        scheduledAt: job.runAt ?? new Date(),
      })
      .returning({ id: workerJobs.id });

    logger.debug('Job enqueued', { queue: job.queueName, job: job.jobName, id: row.id });
    return row.id;
  }

  /**
   * Atomically claim the next available job from a set of queues.
   * Uses FOR UPDATE SKIP LOCKED so multiple workers don't grab the same job.
   */
  async claimNext(queues: string[], workerId: string): Promise<any | null> {
    if (queues.length === 0) return null;

    // Atomic claim using a CTE with SKIP LOCKED
    const result = await db.execute(sql`
      WITH claimed AS (
        SELECT id FROM worker_jobs
        WHERE queue_name = ANY(${sql.raw(`ARRAY[${queues.map((q) => `'${q}'`).join(',')}]`)})
          AND status = 'waiting'
          AND scheduled_at <= NOW()
        ORDER BY priority DESC, scheduled_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE worker_jobs
      SET status = 'active',
          started_at = NOW(),
          attempts = attempts + 1
      WHERE id IN (SELECT id FROM claimed)
      RETURNING *
    `);

    const rows = result.rows as any[];
    return rows[0] ?? null;
  }

  /**
   * Mark a job as completed.
   */
  async complete(jobId: string, result: any): Promise<void> {
    await db
      .update(workerJobs)
      .set({
        status: 'completed',
        result: result ? JSON.parse(JSON.stringify(result)) : null,
        progress: 100,
        completedAt: new Date(),
      })
      .where(eq(workerJobs.id, jobId));
  }

  /**
   * Mark a job as failed. If attempts remain, requeue with backoff.
   * Otherwise, move to dead letter queue.
   */
  async fail(jobId: string, error: string, errorStack?: string): Promise<void> {
    const [job] = await db
      .select()
      .from(workerJobs)
      .where(eq(workerJobs.id, jobId))
      .limit(1);

    if (!job) return;

    const maxAttempts = job.maxAttempts || config.worker.maxAttempts;

    if (job.attempts < maxAttempts) {
      // Requeue with exponential backoff
      const backoffMs = Math.min(30000, 2000 * Math.pow(2, job.attempts - 1));
      const runAt = new Date(Date.now() + backoffMs);

      await db
        .update(workerJobs)
        .set({
          status: 'waiting',
          error,
          scheduledAt: runAt,
        })
        .where(eq(workerJobs.id, jobId));

      logger.warn('Job requeued with backoff', {
        jobId,
        attempt: job.attempts,
        nextRun: runAt.toISOString(),
      });
    } else {
      // Max attempts exhausted — move to DLQ
      await db
        .update(workerJobs)
        .set({
          status: 'dead',
          error,
          failedAt: new Date(),
        })
        .where(eq(workerJobs.id, jobId));

      await db.insert(deadLetterQueue).values({
        originalJobId: jobId,
        queueName: job.queueName,
        jobName: job.jobName,
        payload: job.payload,
        error,
        errorStack,
        attempts: job.attempts,
        lastErrorAt: new Date(),
      });

      logger.error('Job moved to dead letter queue', {
        jobId,
        queue: job.queueName,
        job: job.jobName,
      });
    }
  }

  /**
   * Get queue statistics grouped by queue name and status.
   */
  async getStats(): Promise<Record<string, { waiting: number; active: number; completed: number; failed: number; dead: number }>> {
    const rows = await db
      .select({
        queueName: workerJobs.queueName,
        status: workerJobs.status,
        count: sql<number>`count(*)::int`,
      })
      .from(workerJobs)
      .where(sql`created_at > NOW() - INTERVAL '24 hours'`)
      .groupBy(workerJobs.queueName, workerJobs.status);

    const stats: Record<string, any> = {};
    for (const row of rows) {
      if (!stats[row.queueName]) {
        stats[row.queueName] = { waiting: 0, active: 0, completed: 0, failed: 0, dead: 0 };
      }
      if (stats[row.queueName][row.status] !== undefined) {
        stats[row.queueName][row.status] = row.count;
      }
    }
    return stats;
  }

  /**
   * Clean up old completed jobs (older than 7 days).
   */
  async cleanup(): Promise<void> {
    await db.execute(sql`
      DELETE FROM worker_jobs
      WHERE status = 'completed' AND created_at < NOW() - INTERVAL '7 days'
    `);
    logger.info('Cleaned up old completed jobs');
  }
}

export const pgQueue = new PgQueue();

/**
 * Convenience function to enqueue a job (replaces the old addJob from BullMQ).
 */
export async function addJob(queueName: QueueName, jobName: string, data?: any, opts?: { priority?: number; runAt?: Date; maxAttempts?: number }): Promise<string> {
  return pgQueue.add({
    queueName,
    jobName,
    payload: data,
    priority: opts?.priority,
    runAt: opts?.runAt,
    maxAttempts: opts?.maxAttempts,
  });
}

/**
 * Convenience function to get queue stats (replaces the old getQueueStats).
 */
export async function getQueueStats() {
  return pgQueue.getStats();
}
