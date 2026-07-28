import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { pgQueue } from '@/lib/queue';
import { workerJobRepo, dlqRepo } from '@/lib/repositories';
import { db } from '@/lib/db';
import { workerJobs } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';
import { realtime } from '@/lib/realtime';

// Retry a failed/dead job — resets it to waiting
export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action as string | undefined;

    if (action === 'retry') {
      // Reset job to waiting so the worker picks it up again
      await db
        .update(workerJobs)
        .set({
          status: 'waiting',
          error: null,
          scheduledAt: new Date(),
          startedAt: null,
          completedAt: null,
        })
        .where(eq(workerJobs.id, params.id));

      const [job] = await db
        .select()
        .from(workerJobs)
        .where(eq(workerJobs.id, params.id))
        .limit(1);

      realtime.jobStatusChanged({
        id: params.id,
        queue: job?.queueName,
        name: job?.jobName,
        status: 'waiting',
        action: 'retry',
      });

      return NextResponse.json({ success: true, message: 'Job requeued' });
    }

    if (action === 'cancel') {
      // Cancel a waiting or active job
      await db
        .update(workerJobs)
        .set({
          status: 'failed',
          error: 'Cancelled by user',
          completedAt: new Date(),
        })
        .where(eq(workerJobs.id, params.id));

      realtime.jobStatusChanged({
        id: params.id,
        status: 'failed',
        action: 'cancelled',
      });

      return NextResponse.json({ success: true, message: 'Job cancelled' });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch {
    return apiError('Failed to update job');
  }
}

// Delete a job from the queue or DLQ
export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const fromDlq = searchParams.get('dlq') === 'true';

    if (fromDlq) {
      await dlqRepo.delete(params.id);
    } else {
      await db.delete(workerJobs).where(eq(workerJobs.id, params.id));
    }

    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete job');
  }
}
