import { Resend } from 'resend';
import { config } from '@/lib/config';
import { logger } from '@/lib/logger';
import { emailRepo } from '@/lib/repositories';

const resend = new Resend(config.resend.apiKey);

/**
 * Email Sending Service
 * Sends emails via Resend API. In dev without API key, simulates sending.
 */
export class EmailService {
  async sendEmail(params: {
    to: string;
    subject: string;
    html: string;
    from?: string;
    replyTo?: string;
    emailRecordId?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const from = params.from || `${config.resend.fromName} <${config.resend.fromEmail}>`;

    // Dev mode without API key — simulate
    if (!config.resend.apiKey || config.resend.apiKey === 'dev_placeholder') {
      logger.info('Simulated email send (no Resend API key)', { to: params.to, subject: params.subject });
      const messageId = `dev-${Date.now()}-${Math.random().toString(36).slice(2)}`;

      if (params.emailRecordId) {
        await emailRepo.update(params.emailRecordId, {
          status: 'sent',
          messageId,
          sentAt: new Date(),
          deliveredAt: new Date(),
        });
      }

      return { success: true, messageId };
    }

    try {
      const { data, error } = await resend.emails.send({
        from,
        to: params.to,
        subject: params.subject,
        html: params.html,
        replyTo: params.replyTo,
        headers: {
          'X-Entity-Ref-ID': params.emailRecordId || '',
        },
      });

      if (error) {
        logger.error('Resend send failed', { error: error.message, to: params.to });
        if (params.emailRecordId) {
          await emailRepo.update(params.emailRecordId, {
            status: 'failed',
            bounceReason: error.message,
          });
        }
        return { success: false, error: error.message };
      }

      if (params.emailRecordId) {
        await emailRepo.update(params.emailRecordId, {
          status: 'sent',
          messageId: data?.id,
          sentAt: new Date(),
        });
      }

      logger.info('Email sent', { to: params.to, subject: params.subject, id: data?.id });
      return { success: true, messageId: data?.id };
    } catch (error: any) {
      logger.error('Email send exception', { error: error.message, to: params.to });
      if (params.emailRecordId) {
        await emailRepo.update(params.emailRecordId, {
          status: 'failed',
          bounceReason: error.message,
        });
      }
      return { success: false, error: error.message };
    }
  }

  convertTextToHtml(text: string): string {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => `<p style="margin:0 0 16px 0;line-height:1.6;color:#1a1a1a;">${line}</p>`)
      .join('\n');
  }
}

export const emailService = new EmailService();
