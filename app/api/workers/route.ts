import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { workerJobRepo, dlqRepo } from '@/lib/repositories';
import { getQueueStats, addJob, QUEUE_NAMES } from '@/lib/queue';
import { realtime } from '@/lib/realtime';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);

  try {
    const [queueStats, jobStats, recentJobs, dlq] = await Promise.all([
      getQueueStats().catch(() => ({})),
      workerJobRepo.stats(),
      workerJobRepo.list({
        page: parseInt(searchParams.get('page') || '1', 10),
        limit: parseInt(searchParams.get('limit') || '50', 10),
        queue: searchParams.get('queue') || undefined,
        status: searchParams.get('status') || undefined,
      }),
      dlqRepo.list({
        page: 1,
        limit: 20,
        queue: searchParams.get('queue') || undefined,
      }),
    ]);

    return NextResponse.json({
      queueStats,
      jobStats,
      recentJobs,
      deadLetterQueue: dlq,
    });
  } catch {
    return apiError('Failed to fetch worker status');
  }
}

// Manually enqueue a job
export async function POST(req: Request) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const { queueName, jobName, payload } = body;

    if (!queueName || !jobName) {
      return NextResponse.json({ error: 'queueName and jobName are required' }, { status: 400 });
    }

    const validQueues = Object.values(QUEUE_NAMES);
    if (!validQueues.includes(queueName)) {
      return NextResponse.json({ error: 'Invalid queue name' }, { status: 400 });
    }

    const jobId = await addJob(queueName, jobName, payload);
    realtime.activity('job_enqueued', `Job enqueued: ${jobName}`, { queueName, jobName, jobId });
    return NextResponse.json({ success: true, jobId });
  } catch {
    return apiError('Failed to enqueue job');
  }
}
