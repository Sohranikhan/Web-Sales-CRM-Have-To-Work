import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { companyRepo, auditRepo, contactRepo, leadRepo } from '@/lib/repositories';
import { realtime } from '@/lib/realtime';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const company = await companyRepo.findById(params.id);
    if (!company) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const [contacts, audits, leads] = await Promise.all([
      contactRepo.listByCompany(params.id),
      auditRepo.findByCompany(params.id),
      leadRepo.list({ page: 1, limit: 100, search: company.name }),
    ]);

    return NextResponse.json({ company, contacts, audits, leads: leads.items });
  } catch {
    return apiError('Failed to fetch company');
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    await companyRepo.delete(params.id);
    realtime.activity('company_deleted', `Company deleted`, { companyId: params.id });
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete company');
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
    const company = await companyRepo.update(params.id, body);
    return NextResponse.json(company);
  } catch {
    return apiError('Failed to update company');
  }
}
