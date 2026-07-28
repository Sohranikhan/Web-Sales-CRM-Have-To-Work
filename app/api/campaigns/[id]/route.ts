import { NextResponse } from 'next/server';
import { requireAuth, apiError } from '@/lib/api-utils';
import { campaignRepo, leadRepo } from '@/lib/repositories';
import { db } from '@/lib/db';
import { leads } from '@/lib/db/schema';
import { eq, and, gte, sql } from 'drizzle-orm';

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const campaign = await campaignRepo.findById(params.id);
    if (!campaign) return NextResponse.json({ error: 'Not found' }, { status: 404 });

    const leadsResult = await leadRepo.list({ campaignId: params.id, limit: 100 });

    // Get email stats for this campaign
    const stats = await db
      .select({
        total: sql<number>`count(*)`,
        sent: sql<number>`count(CASE WHEN status IN ('sent','delivered','opened','replied') THEN 1 END)`,
        opened: sql<number>`count(CASE WHEN opens_count > 0 THEN 1 END)`,
        replied: sql<number>`count(CASE WHEN status = 'replied' THEN 1 END)`,
        bounced: sql<number>`count(CASE WHEN status = 'bounced' THEN 1 END)`,
      })
      .from(sql`email_history`)
      .where(sql`campaign_id = ${params.id}`);

    return NextResponse.json({
      campaign,
      leads: leadsResult.items,
      stats: stats[0],
    });
  } catch {
    return apiError('Failed to fetch campaign');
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
    const campaign = await campaignRepo.update(params.id, body);
    return NextResponse.json(campaign);
  } catch {
    return apiError('Failed to update campaign');
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const { error } = await requireAuth();
  if (error) return error;

  try {
    await campaignRepo.delete(params.id);
    return NextResponse.json({ success: true });
  } catch {
    return apiError('Failed to delete campaign');
  }
}
