import { NextResponse } from 'next/server';
import { requireAuth, requireRole, apiError } from '@/lib/api-utils';
import { settingRepo } from '@/lib/repositories';

export async function GET() {
  const { session, error } = await requireAuth();
  if (error) return error;

  try {
    const settings = await settingRepo.getAll();
    const result: Record<string, any> = {};
    for (const s of settings) {
      result[s.key] = s.value;
    }
    return NextResponse.json(result);
  } catch {
    return apiError('Failed to fetch settings');
  }
}

export async function PUT(req: Request) {
  const { session, error } = await requireRole(['super_admin', 'admin']);
  if (error) return error;

  try {
    const body = await req.json();
    const results = [];

    for (const [key, value] of Object.entries(body)) {
      const setting = await settingRepo.set(key, value, undefined, session.user.id);
      results.push(setting);
    }

    return NextResponse.json({ success: true, updated: results.length });
  } catch {
    return apiError('Failed to update settings');
  }
}
