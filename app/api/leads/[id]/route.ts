import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { leadRepo, emailRepo, replyRepo, taskRepo, noteRepo, activityRepo } from '@/lib/repositories';
import { addJob, QUEUE_NAMES } from '@/lib/queue';
import { realtime } from '@/lib/realtime';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const leadData = await leadRepo.findById(params.id);
    if (!leadData?.lead) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const [emails, replies, tasks, notes, activities] = await Promise.all([
      emailRepo.findByLead(params.id),
      replyRepo.findByLead(params.id),
      taskRepo.list({ leadId: params.id, limit: 100 }),
      noteRepo.listByLead(params.id),
      activityRepo.listByLead(params.id),
    ]);

    return NextResponse.json({
      ...leadData,
      emails,
      replies,
      tasks: tasks.items,
      notes,
      activities,
    });
  } catch {
    return apiError('Failed to fetch lead');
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
    const lead = await leadRepo.update(params.id, body);

    if (session?.user) {
      await activityRepo.create({
        userId: session.user.id,
        leadId: params.id,
        type: 'lead_updated',
        description: `Updated lead: ${Object.keys(body).join(', ')}`,
        metadata: body,
      });
    }

    realtime.leadUpdated(params.id, { status: body.status || 'updated' });
    return NextResponse.json(lead);
  } catch {
    return apiError('Failed to update lead');
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    await leadRepo.delete(params.id);
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete lead');
  }
}
