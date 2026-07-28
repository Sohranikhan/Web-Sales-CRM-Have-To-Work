import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { addJob, QUEUE_NAMES } from '@/lib/queue';
import { leadRepo } from '@/lib/repositories';

// Trigger lead collection manually
export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json().catch(() => ({}));

    await addJob(QUEUE_NAMES.LEAD_COLLECTION, 'collect-leads', {
      keyword: body.keyword || 'restaurant',
      location: body.location || 'New York, NY',
      source: body.source || 'google_maps',
      limit: body.limit || 20,
    });

    return NextResponse.json({ message: 'Lead collection job enqueued' });
  } catch {
    return apiError('Failed to start lead collection');
  }
}
