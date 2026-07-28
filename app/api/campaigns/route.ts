import { NextResponse } from 'next/server';
import { requireAuth, paginate, apiError } from '@/lib/api-utils';
import { campaignRepo } from '@/lib/repositories';
import { config } from '@/lib/config';
import { z } from 'zod';

const createCampaignSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  targetIndustries: z.array(z.string()).optional(),
  minLeadScore: z.number().min(0).max(100).optional(),
  maxDailyEmails: z.number().min(1).max(500).optional(),
  sendingHoursStart: z.number().min(0).max(23).optional(),
  sendingHoursEnd: z.number().min(1).max(24).optional(),
  sendingDays: z.array(z.number().min(0).max(6)).optional(),
  fromName: z.string().optional(),
  fromEmail: z.string().email().optional(),
  replyTo: z.string().email().optional(),
  warmupEnabled: z.boolean().optional(),
  randomDelayMin: z.number().optional(),
  randomDelayMax: z.number().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export async function GET(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  const { searchParams } = new URL(req.url);
  const { page, limit } = paginate(searchParams.get('page'), searchParams.get('limit'));

  try {
    const result = await campaignRepo.list({
      page,
      limit,
      status: searchParams.get('status') || undefined,
    });
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch campaigns');
  }
}

export async function POST(req: Request) {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const body = await req.json();
    const parsed = createCampaignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
    }

    const campaign = await campaignRepo.create({
      ...parsed.data,
      status: 'draft',
      followupSequence: config.campaigns.defaultFollowupSequence,
      sendingDays: parsed.data.sendingDays || config.campaigns.defaultSendingDays,
      sendingHoursStart: parsed.data.sendingHoursStart || config.campaigns.defaultSendingHoursStart,
      sendingHoursEnd: parsed.data.sendingHoursEnd || config.campaigns.defaultSendingHoursEnd,
      sendingTimezone: 'UTC',
      emailsSentToday: 0,
      createdById: session.user.id,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
    } as any);

    return NextResponse.json(campaign, { status: 201 });
  } catch {
    return apiError('Failed to create campaign');
  }
}
