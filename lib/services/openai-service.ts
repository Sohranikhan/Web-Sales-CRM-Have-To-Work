import OpenAI from 'openai';
import { config } from '@/lib/config';
import { logger } from '@/lib/logger';

const client = new OpenAI({ apiKey: config.openai.apiKey });

export interface EmailGenerationInput {
  companyName: string;
  website: string;
  industry: string;
  city?: string;
  contactName: string;
  contactTitle?: string;
  auditSummary: string;
  auditIssues: { title: string; severity: string }[];
  leadScore: number;
  agencyName: string;
  senderName: string;
  emailType: string;
  previousEmails?: { subject: string; body: string; type: string }[];
}

export interface EmailGenerationOutput {
  subject: string;
  body: string;
}

export interface ReplyAnalysisInput {
  replyBody: string;
  replySubject: string;
  originalEmailSubject: string;
  companyName: string;
  contactName: string;
}

export interface ReplyAnalysisOutput {
  intent: string;
  sentiment: string;
  urgency: string;
  hasMeetingRequest: boolean;
  budget: string | null;
  timeline: string | null;
  isDecisionMaker: boolean | null;
  suggestedResponse: string;
  summary: string;
}

export interface AuditSummaryInput {
  companyName: string;
  website: string;
  techStack: string[];
  performanceScore: number | null;
  seoScore: number | null;
  accessibilityScore: number | null;
  issues: { title: string; severity: string; description: string }[];
  hasSsl: boolean;
  hasCta: boolean;
  hasForms: boolean;
  brokenLinksCount: number;
}

export async function generateEmail(
  input: EmailGenerationInput
): Promise<EmailGenerationOutput> {
  const isFollowup = input.emailType !== 'initial';

  const systemPrompt = `You are an expert sales copywriter for ${input.agencyName}, a premium web development agency. Write cold emails that are natural, human, professional, and never sound AI-generated. Keep emails under 140 words. Be specific and reference real website issues. Never use buzzwords like "revolutionize", "cutting-edge", "game-changer", "synergy", or "leverage". Write as if a real person typed it.`;

  let userPrompt: string;

  if (isFollowup && input.previousEmails && input.previousEmails.length > 0) {
    const emailHistory = input.previousEmails
      .map(
        (e, i) =>
          `Email ${i + 1} (${e.type}) — Subject: "${e.subject}"\nBody: ${e.body}`
      )
      .join('\n\n---\n\n');

    const stepMap: Record<string, string> = {
      followup_1: 'a gentle nudge referencing the first email',
      followup_2: 'add new value — share a specific insight about their website',
      followup_3: 'create urgency — mention competitors or lost opportunity',
      followup_4: 'be more direct — ask if they are the right person to talk to',
      breakup: 'this is the breakup email — acknowledge they may not be interested, leave the door open, keep it very short',
    };

    userPrompt = `Write ${input.emailType.replace('_', ' ')} — ${stepMap[input.emailType] || 'a follow-up'}.

Company: ${input.companyName} (${input.website})
Industry: ${input.industry}
Contact: ${input.contactName}${input.contactTitle ? `, ${input.contactTitle}` : ''}
City: ${input.city || 'N/A'}

Website issues found:
${input.auditIssues.map((i) => `- ${i.title} (${i.severity})`).join('\n')}

Previous emails in this thread:
${emailHistory}

CRITICAL RULES:
- Never repeat wording from previous emails
- Reference the previous email naturally (e.g. "quick follow-up on my note about...")
- Keep under 140 words
- Sound human, not AI
- Include a clear but soft call-to-action
- Do NOT use the subject line from any previous email
- For breakup emails: keep it under 80 words, acknowledge their silence respectfully

Return JSON: {"subject": "...", "body": "..."}`;
  } else {
    userPrompt = `Write a personalized cold outreach email.

Company: ${input.companyName} (${input.website})
Industry: ${input.industry}
Contact: ${input.contactName}${input.contactTitle ? `, ${input.contactTitle}` : ''}
City: ${input.city || 'N/A'}

Website audit summary: ${input.auditSummary}

Key website issues:
${input.auditIssues.slice(0, 3).map((i) => `- ${i.title}`).join('\n')}

Lead score: ${input.leadScore}/100

CRITICAL RULES:
- Under 140 words total
- Open by mentioning a SPECIFIC real issue with their website (not generic)
- Naturally mention how ${input.agencyName} can help
- Professional but conversational tone
- No buzzwords (revolutionize, cutting-edge, game-changer, etc.)
- Include one clear call-to-action
- Sign off as ${input.senderName}
- Do NOT mention AI or automation

Return JSON: {"subject": "...", "body": "..."}`;
  }

  try {
    const completion = await client.chat.completions.create({
      model: config.openai.emailModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.8,
      max_tokens: 500,
      response_format: { type: 'json_object' },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error('No response from OpenAI');

    const parsed = JSON.parse(content);
    return {
      subject: parsed.subject,
      body: parsed.body,
    };
  } catch (error) {
    logger.error('OpenAI email generation failed', { error: String(error) });
    throw error;
  }
}

export async function analyzeReply(
  input: ReplyAnalysisInput
): Promise<ReplyAnalysisOutput> {
  const systemPrompt = `You are an AI sales assistant that analyzes email replies from cold outreach campaigns. Extract structured data from replies to help sales teams prioritize and respond effectively. Always return valid JSON.`;

  const userPrompt = `Analyze this reply to a cold outreach email.

Original email subject: "${input.originalEmailSubject}"
Company: ${input.companyName}
Contact: ${input.contactName}

Reply subject: "${input.replySubject}"
Reply body:
"""
${input.replyBody}
"""

Extract and return as JSON:
{
  "intent": one of ["interested", "meeting", "need_later", "not_interested", "wrong_contact", "out_of_office", "auto_reply"],
  "sentiment": one of ["positive", "neutral", "negative"],
  "urgency": one of ["high", "medium", "low", "none"],
  "hasMeetingRequest": boolean,
  "budget": string or null (extract any budget mentioned, e.g. "$5k-10k"),
  "timeline": string or null (extract any timeline mentioned, e.g. "next quarter"),
  "isDecisionMaker": boolean or null (null if unclear),
  "suggestedResponse": a draft reply that is professional and under 120 words,
  "summary": one sentence summary of the reply
}`;

  try {
    const completion = await client.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 800,
      response_format: { type: 'json_object' },
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error('No response from OpenAI');

    return JSON.parse(content);
  } catch (error) {
    logger.error('OpenAI reply analysis failed', { error: String(error) });
    throw error;
  }
}

export async function generateAuditSummary(
  input: AuditSummaryInput
): Promise<string> {
  const systemPrompt = `You are a website auditor for a web development agency. Write concise, professional summaries of website audit findings. Be specific and actionable. Keep it under 100 words.`;

  const userPrompt = `Write a summary of this website audit.

Company: ${input.companyName} (${input.website})
Tech Stack: ${input.techStack.join(', ') || 'Unknown'}
Performance Score: ${input.performanceScore ?? 'N/A'}/100
SEO Score: ${input.seoScore ?? 'N/A'}/100
Accessibility Score: ${input.accessibilityScore ?? 'N/A'}/100
SSL: ${input.hasSsl ? 'Yes' : 'No'}
CTA Present: ${input.hasCta ? 'Yes' : 'No'}
Contact Form: ${input.hasForms ? 'Yes' : 'No'}
Broken Links: ${input.brokenLinksCount}

Issues found:
${input.issues.map((i) => `- [${i.severity}] ${i.title}: ${i.description}`).join('\n')}

Write a concise summary highlighting the most impactful issues. Be specific and professional. Do not use buzzwords.`;

  try {
    const completion = await client.chat.completions.create({
      model: config.openai.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 300,
    });

    return completion.choices[0]?.message?.content || '';
  } catch (error) {
    logger.error('OpenAI audit summary failed', { error: String(error) });
    throw error;
  }
}
