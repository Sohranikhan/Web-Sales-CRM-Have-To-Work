import { leadRepo, replyRepo, emailRepo, contactRepo, companyRepo, taskRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { analyzeReply } from '@/lib/services/openai-service';
import { notificationService } from '@/lib/services/notification-service';
import { db } from '@/lib/db';
import { leads, campaigns } from '@/lib/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import type { ReplyAnalysisInput } from '@/lib/services/openai-service';

/**
 * Reply Processor Service
 * Detects replies via email webhooks, analyzes them with AI,
 * stops campaigns, updates leads, and creates CRM tasks.
 */
export class ReplyProcessorService {
  async processIncomingReply(params: {
    fromEmail: string;
    toEmail: string;
    subject: string;
    body: string;
    messageId?: string;
    inReplyTo?: string;
  }): Promise<void> {
    logger.info('Processing incoming reply', { from: params.fromEmail, subject: params.subject });

    // Find the contact by email
    const contact = await contactRepo.findByEmail(params.fromEmail);
    if (!contact) {
      logger.warn('Reply from unknown contact', { email: params.fromEmail });
      return;
    }

    // Find the lead for this contact
    const leadData = await db
      .select()
      .from(leads)
      .where(eq(leads.contactId, contact.id))
      .limit(1);

    if (leadData.length === 0) {
      logger.warn('No lead found for contact', { contactId: contact.id });
      return;
    }

    const lead = leadData[0];
    const company = await companyRepo.findById(lead.companyId);

    // Find original email if we have inReplyTo
    let originalEmail = null;
    if (params.inReplyTo) {
      originalEmail = await emailRepo.findByMessageId(params.inReplyTo);
    }

    if (!originalEmail) {
      // Find the most recent email to this contact
      const emails = await emailRepo.findByLead(lead.id);
      originalEmail = emails[0];
    }

    // Analyze the reply with AI
    const analysisInput: ReplyAnalysisInput = {
      replyBody: params.body,
      replySubject: params.subject,
      originalEmailSubject: originalEmail?.subject || '',
      companyName: company?.name || '',
      contactName: contact.fullName,
    };

    let analysis;
    try {
      analysis = await analyzeReply(analysisInput);
    } catch (error) {
      logger.error('Reply analysis failed', { error: String(error) });
      analysis = {
        intent: 'interested',
        sentiment: 'neutral',
        urgency: 'medium',
        hasMeetingRequest: false,
        budget: null,
        timeline: null,
        isDecisionMaker: null,
        suggestedResponse: 'Thank you for your reply. I will follow up with more information.',
        summary: 'Reply received but analysis failed.',
      };
    }

    // Save the reply
    const reply = await replyRepo.create({
      leadId: lead.id,
      contactId: contact.id,
      emailId: originalEmail?.id,
      subject: params.subject,
      body: params.body,
      fromEmail: params.fromEmail,
      receivedAt: new Date(),
      intent: analysis.intent as any,
      sentiment: analysis.sentiment,
      urgency: analysis.urgency,
      hasMeetingRequest: analysis.hasMeetingRequest,
      budget: analysis.budget,
      timeline: analysis.timeline,
      isDecisionMaker: analysis.isDecisionMaker,
      aiAnalysis: analysis,
      suggestedResponse: analysis.suggestedResponse,
      isHandled: false,
    });

    // Update lead status based on intent
    const leadStatusMap: Record<string, string> = {
      interested: 'interested',
      meeting: 'meeting_booked',
      need_later: 'replied',
      not_interested: 'not_interested',
      wrong_contact: 'replied',
      out_of_office: 'contacted',
      auto_reply: 'contacted',
    };

    const newStatus = leadStatusMap[analysis.intent] || 'replied';
    await leadRepo.update(lead.id, {
      status: newStatus as any,
      repliedAt: new Date(),
    });

    // Stop the campaign for this lead (pause follow-ups)
    if (lead.campaignId) {
      await db
        .update(leads)
        .set({ campaignId: null, updatedAt: new Date() })
        .where(eq(leads.id, lead.id));
    }

    // Create CRM tasks based on intent
    if (analysis.intent === 'interested' || analysis.intent === 'meeting') {
      await taskRepo.create({
        leadId: lead.id,
        title: analysis.hasMeetingRequest
          ? `Schedule meeting with ${contact.fullName} at ${company?.name}`
          : `Follow up with ${contact.fullName} at ${company?.name}`,
        description: `Reply intent: ${analysis.intent}. Suggested response: ${analysis.suggestedResponse}`,
        status: 'pending',
        priority: analysis.urgency === 'high' ? 'urgent' : 'high',
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      if (analysis.hasMeetingRequest) {
        await notificationService.notifyMeeting(
          company?.name || 'Unknown',
          contact.fullName,
          lead.id
        );
      }
    }

    // Notify the team
    await notificationService.notifyReply(
      reply.id,
      company?.name || 'Unknown',
      contact.fullName,
      analysis.intent,
      lead.id
    );

    // Mark the original email as replied
    if (originalEmail) {
      await emailRepo.update(originalEmail.id, { status: 'replied' });
    }

    logger.info('Reply processed', {
      leadId: lead.id,
      intent: analysis.intent,
      sentiment: analysis.sentiment,
      hasMeeting: analysis.hasMeetingRequest,
    });
  }

  async handleWebhook(payload: any): Promise<void> {
    // Handle Resend webhook payload
    // Resend sends: { type: 'email.delivered', data: { ... } }
    const type = payload.type || payload.event;
    const data = payload.data || payload;

    if (type === 'email.bounced' || type === 'bounce') {
      const messageId = data.message_id || data.messageId;
      const reason = data.bounce_reason || data.reason || 'Unknown bounce reason';
      if (messageId) {
        const email = await emailRepo.findByMessageId(messageId);
        if (email) {
          await import('@/lib/services/campaign-sender-service').then((m) =>
            m.campaignSenderService.handleBounce(email.id, reason)
          );
        }
      }
    } else if (type === 'email.opened' || type === 'open') {
      const messageId = data.message_id || data.messageId;
      if (messageId) {
        const email = await emailRepo.findByMessageId(messageId);
        if (email) {
          await import('@/lib/services/campaign-sender-service').then((m) =>
            m.campaignSenderService.handleOpen(email.id)
          );
        }
      }
    } else if (type === 'email.replied' || type === 'reply') {
      await this.processIncomingReply({
        fromEmail: data.from || data.sender,
        toEmail: data.to || data.recipient,
        subject: data.subject,
        body: data.text || data.html || '',
        messageId: data.message_id || data.messageId,
        inReplyTo: data.in_reply_to || data.inReplyTo,
      });
    }
  }
}

export const replyProcessorService = new ReplyProcessorService();
