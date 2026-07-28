import { NextResponse } from 'next/server';
import { z } from 'zod';
import { userRepo } from '@/lib/repositories';

const schema = z.object({
  email: z.string().email(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
    }

    // Always return success to prevent email enumeration
    // In production, this would send a reset email via Resend
    const user = await userRepo.findByEmail(parsed.data.email);
    if (user) {
      // TODO: generate reset token and send email via Resend
    }

    return NextResponse.json({ message: 'If the email exists, a reset link has been sent' });
  } catch {
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
