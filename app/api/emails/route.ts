import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { emailRepo } from '@/lib/repositories';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await emailRepo.list({
      page,
      limit,
      campaignId: searchParams.get('campaignId') || undefined,
      status: searchParams.get('status') || undefined,
    });
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch emails');
  }
}
