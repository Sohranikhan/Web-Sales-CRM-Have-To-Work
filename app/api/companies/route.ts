import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { companyRepo } from '@/lib/repositories';
import { z } from 'zod';

const createCompanySchema = z.object({
  name: z.string().min(1),
  website: z.string().url(),
  industry: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  phone: z.string().optional(),
  source: z.enum(['google_maps', 'google_search', 'apollo', 'manual', 'import', 'referral']).optional(),
});

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await companyRepo.list({
      page,
      limit,
      industry: searchParams.get('industry') || undefined,
      source: searchParams.get('source') || undefined,
      search: searchParams.get('search') || undefined,
      minScore: searchParams.get('minScore') ? parseInt(searchParams.get('minScore')!) : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    return apiError('Failed to fetch companies');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createCompanySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }

    const company = await companyRepo.upsertByWebsite({
      ...parsed.data,
      source: parsed.data.source || 'manual',
    });

    return NextResponse.json(company, { status: 201 });
  } catch (err) {
    return apiError('Failed to create company');
  }
}
