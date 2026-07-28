import { config } from '@/lib/config';
import { leadRepo, campaignRepo, emailRepo, auditRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { generateEmail } from '@/lib/services/openai-service';
import { emailService } from '@/lib/services/email-service';
import { notificationService } from '@/lib/services/notification-service';
import { db } from '@/lib/db';
import { campaigns, leads, companies, contacts, emailHistory } from '@/lib/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import type { EmailGenerationInput } from '@/lib/services/openai-service';

/**
 * Campaign Sender Service
 * Manages email campaign sending with daily limits, business hours,
 * random delays, warmup, and retry logic.
 */
export class CampaignSenderService {
  async processCampaignEmails(limit = 20): Promise<number> {
    const activeCampaigns = await campaignRepo.listActive();
    if (activeCampaigns.length === 0) {
      logger.info('No active campaigns');
      return 0;
    }

    let sent = 0;

    for (const campaign of activeCampaigns) {
      if (!this.isWithinBusinessHours(campaign)) {
        continue;
      }

      if (campaign.emailsSentToday >= campaign.maxDailyEmails) {
        logger.info('Campaign daily limit reached', { campaign: campaign.name, sent: campaign.emailsSentToday });
        continue;
      }

      const remaining = campaign.maxDailyEmails - campaign.emailsSentToday;
      const toSend = Math.min(limit - sent, remaining);
      if (toSend <= 0) continue;

      const count = await this.sendInitialEmails(campaign, toSend);
      sent += count;
    }

    logger.info('Campaign sending complete', { sent });
    return sent;
  }

  async sendInitialEmails(campaign: any, limit: number): Promise<number> {
    const rows = await db
      .select({
        lead: leads,
        company: companies,
        contact: contacts,
      })
      .from(leads)
      .leftJoin(companies, eq(leads.companyId, companies.id))
      .leftJoin(contacts, eq(leads.contactId, contacts.id))
      .where(
        and(
          eq(leads.campaignId, campaign.id),
          eq(leads.status, 'enriched'),
          sql`${leads.contactId} IS NOT NULL`,
          sql`NOT EXISTS (
            SELECT 1 FROM email_history eh
            WHERE eh.lead_id = leads.id AND eh.campaign_id = ${campaign.id}
              AND eh.type = 'initial'
          )`
        )
      )
      .limit(limit);

    let sent = 0;

    for (const { lead, company, contact } of rows) {
      if (!contact?.email || contact.verificationStatus !== 'valid') continue;
      if (!company) continue;

      try {
        const audits = await auditRepo.findByCompany(company.id);
        const latestAudit = audits[0];

        if (!latestAudit) {
          logger.warn('No audit data for email generation', { leadId: lead.id });
          continue;
        }

        const input: EmailGenerationInput = {
          companyName: company.name,
          website: company.website,
          industry: company.industry || '',
          city: company.city || undefined,
          contactName: contact.fullName,
          contactTitle: contact.jobTitle || undefined,
          auditSummary: latestAudit.aiSummary || '',
          auditIssues: (latestAudit.issues || []) as any,
          leadScore: lead.leadScore,
          agencyName: config.app.name,
          senderName: campaign.fromName || config.resend.fromName,
          emailType: 'initial',
        };

        const generated = await generateEmail(input);

        const emailRecord = await emailRepo.create({
          leadId: lead.id,
          contactId: contact.id,
          campaignId: campaign.id,
          type: 'initial',
          status: 'queued',
          subject: generated.subject,
          body: generated.body,
          fromEmail: campaign.fromEmail || config.resend.fromEmail,
          toEmail: contact.email,
        });

        const delayMs = this.getRandomDelay(campaign);
        await this.sleep(delayMs);

        const html = emailService.convertTextToHtml(generated.body);
        const result = await emailService.sendEmail({
          to: contact.email,
          subject: generated.subject,
          html,
          from: `${campaign.fromName || config.resend.fromName} <${campaign.fromEmail || config.resend.fromEmail}>`,
          replyTo: campaign.replyTo || campaign.fromEmail || undefined,
          emailRecordId: emailRecord.id,
        });

        if (result.success) {
          await leadRepo.update(lead.id, {
            status: 'contacted',
            lastContactedAt: new Date(),
          });

          await db
            .update(campaigns)
            .set({
              emailsSentToday: sql`${campaigns.emailsSentToday} + 1`,
              updatedAt: new Date(),
            })
            .where(eq(campaigns.id, campaign.id));

          sent++;
        } else {
          await emailRepo.update(emailRecord.id, {
            status: 'failed',
            bounceReason: result.error,
            retryCount: 1,
            nextRetryAt: new Date(Date.now() + 3600000),
          });
        }
      } catch (error) {
        logger.error('Failed to send campaign email', { leadId: lead.id, error: String(error) });
      }
    }

    return sent;
  }

  async retryFailedEmails(limit = 20): Promise<number> {
    const failedEmails = await emailRepo.findFailedForRetry(limit);
    let retried = 0;

    for (const email of failedEmails) {
      try {
        const html = emailService.convertTextToHtml(email.body);
        const result = await emailService.sendEmail({
          to: email.toEmail,
          subject: email.subject,
          html,
          from: email.fromEmail,
          emailRecordId: email.id,
        });

        if (result.success) {
          await emailRepo.update(email.id, {
            status: 'sent',
            sentAt: new Date(),
            retryCount: email.retryCount + 1,
            nextRetryAt: null,
          });
          retried++;
        } else {
          await emailRepo.update(email.id, {
            retryCount: email.retryCount + 1,
            nextRetryAt: new Date(Date.now() + 3600000 * (email.retryCount + 1)),
          });
        }
      } catch (error) {
        logger.error('Email retry failed', { emailId: email.id, error: String(error) });
      }
    }

    return retried;
  }

  async handleBounce(emailId: string, reason: string): Promise<void> {
    await emailRepo.update(emailId, {
      status: 'bounced',
      bouncedAt: new Date(),
      bounceReason: reason,
    });

    const email = await emailRepo.findById(emailId);
    if (email) {
      await leadRepo.update(email.leadId, {
        status: 'bounced',
      });

      const leadData = await leadRepo.findById(email.leadId);
      if (leadData?.company) {
        await notificationService.notifyBounce(email.toEmail, leadData.company.name, email.leadId);
      }
    }
  }

  async handleOpen(emailId: string): Promise<void> {
    const email = await emailRepo.findById(emailId);
    if (!email) return;

    await db
      .update(emailHistory)
      .set({
        status: 'opened',
        openedAt: new Date(),
        opensCount: sql`${emailHistory.opensCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(emailHistory.id, emailId));
  }

  isWithinBusinessHours(campaign: any): boolean {
    const now = new Date();
    const day = now.getDay();
    const hour = now.getHours();

    const sendingDays = (campaign.sendingDays || config.campaigns.defaultSendingDays) as number[];
    if (!sendingDays.includes(day)) return false;

    const start = campaign.sendingHoursStart || 9;
    const end = campaign.sendingHoursEnd || 17;
    if (hour < start || hour >= end) return false;

    return true;
  }

  private getRandomDelay(campaign: any): number {
    const min = campaign.randomDelayMin || 30;
    const max = campaign.randomDelayMax || 180;
    return (Math.random() * (max - min) + min) * 1000;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const campaignSenderService = new CampaignSenderService();
