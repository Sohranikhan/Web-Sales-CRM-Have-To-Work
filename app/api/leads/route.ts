import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { leadRepo } from '@/lib/repositories';
import { addJob, QUEUE_NAMES } from '@/lib/queue';
import { z } from 'zod';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await leadRepo.list({
      page,
      limit,
      status: searchParams.get('status') || undefined,
      search: searchParams.get('search') || undefined,
      minScore: searchParams.get('minScore') ? parseInt(searchParams.get('minScore')!) : undefined,
      campaignId: searchParams.get('campaignId') || undefined,
      assignedTo: searchParams.get('assignedTo') || undefined,
    });

    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch leads');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const lead = await leadRepo.create({
      companyId: body.companyId,
      status: 'new',
      leadScore: 0,
      assignedTo: body.assignedTo || session.user.id,
    });

    // Enqueue audit job
    await addJob(QUEUE_NAMES.WEBSITE_AUDIT, 'audit-company', { companyId: body.companyId });

    return NextResponse.json(lead, { status: 201 });
  } catch {
    return apiError('Failed to create lead');
  }
}
