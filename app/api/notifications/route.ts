import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { notificationRepo } from '@/lib/repositories';

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const result = await notificationRepo.listByUser(session.user.id, 20);
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch notifications');
  }
}

export async function PATCH(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (id) {
      await notificationRepo.markRead(id);
    } else {
      await notificationRepo.markAllRead(session.user.id);
    }

    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to update notifications');
  }
}
