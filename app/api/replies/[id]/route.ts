import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { replyRepo } from '@/lib/repositories';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const reply = await replyRepo.findById(params.id);
    if (!reply) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(reply);
  } catch {
    return apiError('Failed to fetch reply');
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const reply = await replyRepo.update(params.id, {
      ...body,
      isHandled: true,
      handledById: session.user.id,
      handledAt: new Date(),
    });
    return NextResponse.json(reply);
  } catch {
    return apiError('Failed to update reply');
  }
}
