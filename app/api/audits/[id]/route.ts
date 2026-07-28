import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { auditRepo } from '@/lib/repositories';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const audit = await auditRepo.findById(params.id);
    if (!audit) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(audit);
  } catch {
    return apiError('Failed to fetch audit');
  }
}
