import { config } from '@/lib/config';
import { leadRepo, auditRepo, companyRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import type { ScoreReason, AuditIssue } from '@/lib/db/schema';

/**
 * Lead Scoring Engine
 * Scores leads based on website audit findings.
 * Higher score = more issues = better prospect for a web dev agency.
 */
export class LeadScoringService {
  async scoreLead(leadId: string): Promise<void> {
    const leadData = await leadRepo.findById(leadId);
    if (!leadData) {
      logger.warn('Lead not found for scoring', { leadId });
      return;
    }

    const { lead, company } = leadData;
    if (!company) return;

    const audits = await auditRepo.findByCompany(company.id);
    const latestAudit = audits[0];
    if (!latestAudit) {
      logger.warn('No audit found for scoring', { leadId, companyId: company.id });
      return;
    }

    const reasons: ScoreReason[] = [];
    let totalScore = 0;

    // Score based on audit issues
    for (const issue of (latestAudit.issues || []) as AuditIssue[]) {
      const points = this.getPointsForIssue(issue);
      if (points > 0) {
        reasons.push({ reason: issue.title, points });
        totalScore += points;
      }
    }

    // Score based on tech stack
    const techStack = (latestAudit.techStack || []) as string[];
    const techReasons = this.scoreTechStack(techStack);
    for (const reason of techReasons) {
      reasons.push(reason);
      totalScore += reason.points;
    }

    // Score based on specific audit fields
    if (!latestAudit.hasSsl) {
      reasons.push({ reason: 'No SSL certificate', points: 10 });
      totalScore += 10;
    }

    if (latestAudit.hasCta === false) {
      reasons.push({ reason: 'No clear CTA', points: 15 });
      totalScore += 15;
    }

    if (latestAudit.hasForms === false) {
      reasons.push({ reason: 'No contact form', points: 10 });
      totalScore += 10;
    }

    if (latestAudit.performanceScore !== null && latestAudit.performanceScore < 50) {
      reasons.push({ reason: 'Very slow website', points: 15 });
      totalScore += 15;
    }

    if (latestAudit.seoScore !== null && latestAudit.seoScore < 60) {
      reasons.push({ reason: 'Poor SEO score', points: 10 });
      totalScore += 10;
    }

    const brokenLinks = (latestAudit.brokenLinks || []) as any[];
    if (brokenLinks.length > 5) {
      reasons.push({ reason: 'Multiple broken links', points: 10 });
      totalScore += 10;
    }

    // Cap at max score
    totalScore = Math.min(totalScore, config.scoring.maxScore);

    // Sort reasons by points descending
    reasons.sort((a, b) => b.points - a.points);

    await leadRepo.update(leadId, {
      leadScore: totalScore,
      scoreReasons: reasons,
      status: 'scored',
    });

    logger.info('Lead scored', { leadId, score: totalScore, reasons: reasons.length });
  }

  async runScheduledScoring(limit = 20): Promise<void> {
    const leadsToScore = await leadRepo.findNeedsScoring(limit);
    for (const { lead } of leadsToScore) {
      try {
        await this.scoreLead(lead.id);
      } catch (error) {
        logger.error('Failed to score lead', { leadId: lead.id, error: String(error) });
      }
    }
  }

  private getPointsForIssue(issue: AuditIssue): number {
    const severityPoints: Record<string, number> = {
      critical: 20,
      warning: 10,
      info: 5,
    };

    // Map issue categories to scoring rules from config
    const categoryMap: Record<string, number> = {
      security: 15,
      performance: 15,
      seo: 10,
      conversion: 12,
      maintenance: 8,
      technology: 10,
      accessibility: 8,
      trust: 5,
    };

    const categoryPoints = categoryMap[issue.category] || 5;
    const severityBonus = severityPoints[issue.severity] || 5;

    return Math.min(Math.round((categoryPoints + severityBonus) / 3), 25);
  }

  private scoreTechStack(techStack: string[]): ScoreReason[] {
    const reasons: ScoreReason[] = [];
    const lower = techStack.map((t) => t.toLowerCase());

    if (lower.includes('wordpress')) {
      // Check if it's likely an old version by performance
      reasons.push({ reason: 'Old WordPress site', points: 20 });
    }

    if (lower.includes('jquery') && !lower.includes('react') && !lower.includes('vue')) {
      reasons.push({ reason: 'Outdated frontend (jQuery, no modern framework)', points: 10 });
    }

    if (lower.includes('php') && !lower.includes('laravel')) {
      reasons.push({ reason: 'Legacy PHP stack', points: 8 });
    }

    if (lower.includes('wix') || lower.includes('squarespace')) {
      reasons.push({ reason: 'Website builder (limited customization)', points: 12 });
    }

    if (!lower.includes('google analytics') && !lower.includes('gtag') && !lower.includes('ga4')) {
      reasons.push({ reason: 'No analytics tracking', points: 5 });
    }

    return reasons;
  }
}

export const leadScoringService = new LeadScoringService();
