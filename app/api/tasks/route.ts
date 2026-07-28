import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { taskRepo } from '@/lib/repositories';
import { z } from 'zod';

const createTaskSchema = z.object({
  leadId: z.string().uuid().optional(),
  dealId: z.string().uuid().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  dueDate: z.string().optional(),
});

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await taskRepo.list({
      page,
      limit,
      status: searchParams.get('status') || undefined,
      assignedTo: searchParams.get('assignedTo') || session.user.id,
      leadId: searchParams.get('leadId') || undefined,
    });
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch tasks');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }

    const task = await taskRepo.create({
      ...parsed.data,
      status: 'pending',
      priority: parsed.data.priority || 'medium',
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      assignedTo: body.assignedTo || session.user.id,
      createdById: session.user.id,
    });

    return NextResponse.json(task, { status: 201 });
  } catch {
    return apiError('Failed to create task');
  }
}
