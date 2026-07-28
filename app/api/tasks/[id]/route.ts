import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { taskRepo } from '@/lib/repositories';
import { realtime } from '@/lib/realtime';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const task = await taskRepo.findById(params.id);
    if (!task) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(task);
  } catch {
    return apiError('Failed to fetch task');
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
    const task = await taskRepo.update(params.id, {
      ...body,
      completedAt: body.status === 'completed' ? new Date() : null,
    });
    realtime.activity('task_updated', `Task updated: ${body.status || 'edited'}`, { taskId: params.id });
    return NextResponse.json(task);
  } catch {
    return apiError('Failed to update task');
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    await taskRepo.update(params.id, { status: 'cancelled' });
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete task');
  }
}
