import { NextResponse } from 'next/server';
import { replyProcessorService } from '@/lib/services/reply-processor-service';
import { addJob, QUEUE_NAMES } from '@/lib/queue';
import { logger } from '@/lib/logger';

// Webhook endpoint for Resend email events (replies, bounces, opens)
export async function POST(req: Request) {
  try {
    const payload = await req.json();

    // Verify webhook signature in production
    // const signature = req.headers.get('resend-signature');
    // TODO: verify signature

    logger.info('Webhook received', { type: payload.type || payload.event });

    // Enqueue for processing by the reply processor worker
    await addJob(QUEUE_NAMES.REPLY_PROCESSOR, 'process-reply-webhook', payload);

    return NextResponse.json({ received: true });
  } catch (error) {
    logger.error('Webhook processing failed', { error: String(error) });
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
