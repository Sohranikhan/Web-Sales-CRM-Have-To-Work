import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { contactRepo } from '@/lib/repositories';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const contact = await contactRepo.findById(params.id);
    if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(contact);
  } catch {
    return apiError('Failed to fetch contact');
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const contact = await contactRepo.update(params.id, body);
    return NextResponse.json(contact);
  } catch {
    return apiError('Failed to update contact');
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    await contactRepo.delete(params.id);
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete contact');
  }
}
