import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { NextResponse } from 'next/server';
import type { AppSession } from '@/lib/auth';

export async function getSession(): Promise<AppSession | null> {
  const session = await getServerSession(authOptions);
  return session as unknown as AppSession | null;
}

export function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
}

export function forbidden() {
  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export async function requireAuth() {
  const session = await getSession();
  if (!session?.user) return { session: null, error: unauthorized() };
  return { session, error: null };
}

export async function requireRole(roles: string[]) {
  const { session, error } = await requireAuth();
  if (error) return { session: null, error };
  if (!session || !roles.includes(session.user.role)) {
    return { session: null, error: forbidden() };
  }
  return { session, error: null };
}

export function paginate(page: unknown, limit: unknown) {
  const p = Math.max(1, parseInt(String(page || '1'), 10) || 1);
  const l = Math.min(100, Math.max(1, parseInt(String(limit || '50'), 10) || 50));
  return { page: p, limit: l, offset: (p - 1) * l };
}

export function apiError(message: string, status = 500) {
  return NextResponse.json({ error: message }, { status });
}
