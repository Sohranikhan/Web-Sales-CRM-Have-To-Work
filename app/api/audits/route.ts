import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { auditRepo } from '@/lib/repositories';
import { addJob, QUEUE_NAMES } from '@/lib/queue';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const companyId = searchParams.get('companyId');

  try {
    if (companyId) {
      const audits = await auditRepo.findByCompany(companyId);
      return NextResponse.json({ items: audits });
    }
    return NextResponse.json({ error: 'companyId required' }, { status: 400 });
  } catch {
    return apiError('Failed to fetch audits');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    await addJob(QUEUE_NAMES.WEBSITE_AUDIT, 'audit-company', {
      companyId: body.companyId,
    });
    return NextResponse.json({ message: 'Audit job enqueued' });
  } catch {
    return apiError('Failed to start audit');
  }
}
