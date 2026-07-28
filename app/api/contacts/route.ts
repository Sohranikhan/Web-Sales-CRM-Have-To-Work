import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { contactRepo } from '@/lib/repositories';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await contactRepo.list({
      page,
      limit,
      search: searchParams.get('search') || undefined,
      decisionMakersOnly: searchParams.get('dm') === 'true',
    });
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch contacts');
  }
}

export async function POST(req: Request) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const contact = await contactRepo.create(body);
    return NextResponse.json(contact, { status: 201 });
  } catch {
    return apiError('Failed to create contact');
  }
}
