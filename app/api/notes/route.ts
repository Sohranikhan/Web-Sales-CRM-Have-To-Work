import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { noteRepo, activityRepo } from '@/lib/repositories';
import { z } from 'zod';

const createNoteSchema = z.object({
  leadId: z.string().uuid(),
  content: z.string().min(1),
});

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createNoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }

    const note = await noteRepo.create({
      leadId: parsed.data.leadId,
      userId: session.user.id,
      content: parsed.data.content,
    });

    await activityRepo.create({
      userId: session.user.id,
      leadId: parsed.data.leadId,
      type: 'note_added',
      description: 'Added a note',
    });

    return NextResponse.json(note, { status: 201 });
  } catch {
    return apiError('Failed to create note');
  }
}

export async function DELETE(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    await noteRepo.delete(id);
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete note');
  }
}
