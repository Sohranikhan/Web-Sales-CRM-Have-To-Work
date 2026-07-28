import { config } from '@/lib/config';
import { notificationRepo, userRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { realtime } from '@/lib/realtime';

/**
 * Notification Service
 * Sends notifications via in-app (Socket.io realtime + DB), Slack, and email.
 */
export class NotificationService {
  async notify(params: {
    userId?: string;
    type: 'reply' | 'bounce' | 'meeting' | 'task' | 'campaign' | 'worker' | 'system';
    title: string;
    message: string;
    link?: string;
    metadata?: any;
    notifyAllAdmins?: boolean;
    slackChannel?: string;
  }): Promise<void> {
    // In-app notification (persisted to DB)
    if (params.userId) {
      const notif = await notificationRepo.create({
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        link: params.link,
        metadata: params.metadata,
      });
      realtime.notify(params.userId, notif);
    }

    if (params.notifyAllAdmins) {
      const users = await userRepo.list();
      for (const user of users) {
        if (user.role === 'super_admin' || user.role === 'admin') {
          const notif = await notificationRepo.create({
            userId: user.id,
            type: params.type,
            title: params.title,
            message: params.message,
            link: params.link,
            metadata: params.metadata,
          });
          realtime.notify(user.id, notif);
        }
      }
    }

    // Broadcast activity event
    realtime.activity(params.type, params.title, { message: params.message, ...params.metadata });

    // Slack notification
    await this.sendSlackNotification(params);
  }

  async sendSlackNotification(params: {
    title: string;
    message: string;
    type: string;
    slackChannel?: string;
  }): Promise<void> {
    if (!config.slack.webhookUrl) return;

    try {
      const colors: Record<string, string> = {
        reply: '#22c55e',
        bounce: '#ef4444',
        meeting: '#3b82f6',
        task: '#f59e0b',
        campaign: '#06b6d4',
        worker: '#8b5cf6',
        system: '#6b7280',
      };

      await fetch(config.slack.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attachments: [
            {
              color: colors[params.type] || '#6b7280',
              fields: [{ title: params.title, value: params.message, short: false }],
              footer: 'PixelForge SDR',
              ts: Math.floor(Date.now() / 1000),
            },
          ],
        }),
      });
    } catch (error) {
      logger.error('Slack notification failed', { error: String(error) });
    }
  }

  async notifyReply(replyId: string, companyName: string, contactName: string, intent: string, leadId: string): Promise<void> {
    await this.notify({
      type: 'reply',
      title: `New reply from ${contactName} at ${companyName}`,
      message: `Intent: ${intent.replace(/_/g, ' ')}. Click to view and respond.`,
      link: `/replies?id=${replyId}`,
      metadata: { replyId, leadId, intent },
      notifyAllAdmins: true,
    });

    realtime.replyReceived({ replyId, companyName, contactName, intent, leadId });
  }

  async notifyBounce(email: string, companyName: string, leadId: string): Promise<void> {
    await this.notify({
      type: 'bounce',
      title: `Email bounced for ${companyName}`,
      message: `Email to ${email} bounced. Lead has been updated.`,
      link: `/leads/${leadId}`,
      metadata: { email, leadId },
      notifyAllAdmins: true,
    });
  }

  async notifyMeeting(companyName: string, contactName: string, leadId: string): Promise<void> {
    await this.notify({
      type: 'meeting',
      title: `Meeting request from ${contactName} at ${companyName}`,
      message: `A prospect has requested a meeting. Follow up immediately!`,
      link: `/leads/${leadId}`,
      metadata: { leadId },
      notifyAllAdmins: true,
    });
  }

  async notifyWorkerError(workerName: string, error: string): Promise<void> {
    await this.notify({
      type: 'worker',
      title: `Worker error: ${workerName}`,
      message: error,
      metadata: { workerName },
      notifyAllAdmins: true,
    });
  }
}

export const notificationService = new NotificationService();
