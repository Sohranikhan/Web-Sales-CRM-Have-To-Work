import { config } from '@/lib/config';
import { leadRepo, emailRepo, auditRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { generateEmail } from '@/lib/services/openai-service';
import { emailService } from '@/lib/services/email-service';
import { db } from '@/lib/db';
import { leads, companies, contacts, emailHistory, campaigns } from '@/lib/db/schema';
import { eq, and, sql, inArray, desc } from 'drizzle-orm';
import type { EmailGenerationInput } from '@/lib/services/openai-service';

/**
 * Follow-up Engine
 * Automatically sends AI-generated follow-up emails based on the configured sequence:
 * Email 1 → 3 days → Email 2 → 5 days → Email 3 → 7 days → Email 4 → 10 days → Breakup
 * Every follow-up is AI-generated, never repeats wording, and references previous emails.
 */
export class FollowupEngine {
  async processFollowups(limit = 20): Promise<number> {
    // Find leads that have been contacted and need a follow-up
    const rows = await db
      .select({
        lead: leads,
        company: companies,
        contact: contacts,
        campaign: campaigns,
      })
      .from(leads)
      .leftJoin(companies, eq(leads.companyId, companies.id))
      .leftJoin(contacts, eq(leads.contactId, contacts.id))
      .leftJoin(campaigns, eq(leads.campaignId, campaigns.id))
      .where(
        and(
          inArray(leads.status, ['contacted', 'queued']),
          sql`${leads.lastContactedAt} IS NOT NULL`,
          sql`NOT EXISTS (SELECT 1 FROM replies WHERE replies.lead_id = leads.id)`,
          sql`NOT EXISTS (SELECT 1 FROM email_history eh WHERE eh.lead_id = leads.id AND eh.status = 'bounced')`
        )
      )
      .limit(limit);

    let sent = 0;

    for (const { lead, company, contact, campaign } of rows) {
      if (!company || !contact?.email) continue;
      if (!campaign) continue;

      // Get all emails sent to this lead in this campaign
      const previousEmails = await db
        .select()
        .from(emailHistory)
        .where(
          and(
            eq(emailHistory.leadId, lead.id),
            eq(emailHistory.campaignId, campaign.id),
            inArray(emailHistory.status, ['sent', 'delivered', 'opened'])
          )
        )
        .orderBy(desc(emailHistory.sentAt));

      if (previousEmails.length === 0) continue;

      const lastEmail = previousEmails[0];
      if (!lastEmail.sentAt) continue;

      // Determine which follow-up step we're on
      const followupSequence = (campaign.followupSequence ||
        config.campaigns.defaultFollowupSequence) as any[];

      const currentStepIndex = previousEmails.length - 1; // 0 = initial
      const nextStep = followupSequence[currentStepIndex + 1];

      if (!nextStep) {
        // All follow-ups sent — mark as not interested
        await leadRepo.update(lead.id, { status: 'not_interested' });
        continue;
      }

      // Check if enough time has passed since last email
      const daysSinceLast = (Date.now() - new Date(lastEmail.sentAt).getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceLast < nextStep.delayDays) {
        continue;
      }

      // Check business hours
      if (!this.isWithinBusinessHours(campaign)) continue;

      try {
        const audits = await auditRepo.findByCompany(company.id);
        const latestAudit = audits[0];

        const input: EmailGenerationInput = {
          companyName: company.name,
          website: company.website,
          industry: company.industry || '',
          city: company.city || undefined,
          contactName: contact.fullName,
          contactTitle: contact.jobTitle || undefined,
          auditSummary: latestAudit?.aiSummary || '',
          auditIssues: (latestAudit?.issues || []) as any,
          leadScore: lead.leadScore,
          agencyName: config.app.name,
          senderName: campaign.fromName || config.resend.fromName,
          emailType: nextStep.type,
          previousEmails: previousEmails.map((e) => ({
            subject: e.subject,
            body: e.body,
            type: e.type,
          })),
        };

        const generated = await generateEmail(input);

        const emailRecord = await emailRepo.create({
          leadId: lead.id,
          contactId: contact.id,
          campaignId: campaign.id,
          type: nextStep.type as any,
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
            lastContactedAt: new Date(),
          });
          sent++;

          if (nextStep.type === 'breakup') {
            await leadRepo.update(lead.id, { status: 'not_interested' });
          }
        } else {
          await emailRepo.update(emailRecord.id, {
            status: 'failed',
            bounceReason: result.error,
            retryCount: 1,
            nextRetryAt: new Date(Date.now() + 3600000),
          });
        }
      } catch (error) {
        logger.error('Follow-up failed', { leadId: lead.id, error: String(error) });
      }
    }

    logger.info('Follow-up processing complete', { sent });
    return sent;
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

export const followupEngine = new FollowupEngine();
