import { config } from '@/lib/config';
import { companyRepo, auditRepo, leadRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { generateAuditSummary } from '@/lib/services/openai-service';
import { eq, and, isNotNull } from 'drizzle-orm';
import { db } from '@/lib/db';
import { leads } from '@/lib/db/schema';
import type {
  AuditIssue,
  BrokenLink,
  ImageIssue,
  SecurityHeader,
  CoreWebVitals,
} from '@/lib/db/schema';

/**
 * Website Audit Service
 * Audits company websites using Google PageSpeed Insights, BuiltWith,
 * and Firecrawl. Collects tech stack, performance, SEO, security, etc.
 */
export class WebsiteAuditService {
  async auditCompany(companyId: string): Promise<void> {
    const company = await companyRepo.findById(companyId);
    if (!company) {
      logger.warn('Company not found for audit', { companyId });
      return;
    }

    logger.info('Starting website audit', { company: company.name, website: company.website });

    const [pageSpeed, techStack, securityHeaders] = await Promise.all([
      this.runPageSpeedInsights(company.website),
      this.lookupTechStack(company.website),
      this.checkSecurityHeaders(company.website),
    ]);

    const issues: AuditIssue[] = [];
    let hasSsl = company.website.startsWith('https://');
    let hasCta = false;
    let hasForms = false;
    let brokenLinks: BrokenLink[] = [];
    let imageIssues: ImageIssue[] = [];
    let trustSignals: string[] = [];

    // Parse PageSpeed data
    const performanceScore = pageSpeed?.performance ?? null;
    const seoScore = pageSpeed?.seo ?? null;
    const accessibilityScore = pageSpeed?.accessibility ?? null;
    const bestPracticesScore = pageSpeed?.bestPractices ?? null;
    const coreWebVitals = pageSpeed?.coreWebVitals;
    const cms = techStack.find((t) => t.toLowerCase().includes('wordpress'))
      ? 'WordPress'
      : techStack.find((t) => t.toLowerCase().includes('shopify'))
      ? 'Shopify'
      : techStack.find((t) => t.toLowerCase().includes('wix'))
      ? 'Wix'
      : techStack.find((t) => t.toLowerCase().includes('squarespace'))
      ? 'Squarespace'
      : null;

    // Build issues list
    if (!hasSsl) {
      issues.push({
        category: 'security',
        severity: 'critical',
        title: 'No SSL Certificate',
        description: 'The website is not served over HTTPS, which is a security risk and hurts SEO rankings.',
      });
    }

    if (performanceScore !== null && performanceScore < 50) {
      issues.push({
        category: 'performance',
        severity: 'critical',
        title: 'Very Slow Website',
        description: `Performance score is ${performanceScore}/100. Slow load times increase bounce rates and hurt conversions.`,
      });
    } else if (performanceScore !== null && performanceScore < 70) {
      issues.push({
        category: 'performance',
        severity: 'warning',
        title: 'Slow Website',
        description: `Performance score is ${performanceScore}/100. There is room for improvement in load times.`,
      });
    }

    if (seoScore !== null && seoScore < 70) {
      issues.push({
        category: 'seo',
        severity: 'warning',
        title: 'Poor SEO',
        description: `SEO score is ${seoScore}/100. Missing meta tags, structured data, or other SEO fundamentals.`,
      });
    }

    if (accessibilityScore !== null && accessibilityScore < 70) {
      issues.push({
        category: 'accessibility',
        severity: 'warning',
        title: 'Accessibility Issues',
        description: `Accessibility score is ${accessibilityScore}/100. The site may not be usable by people with disabilities.`,
      });
    }

    if (cms === 'WordPress') {
      issues.push({
        category: 'technology',
        severity: 'info',
        title: 'WordPress Detected',
        description: 'Site runs on WordPress. Check if plugins and themes are up to date.',
      });
    }

    if (securityHeaders.filter((h) => h.status === 'missing').length > 3) {
      issues.push({
        category: 'security',
        severity: 'warning',
        title: 'Missing Security Headers',
        description: `${securityHeaders.filter((h) => h.status === 'missing').length} important security headers are missing.`,
      });
    }

    // Detect CTA, forms, broken links, trust signals from page content
    const pageContent = await this.scrapePage(company.website);
    if (pageContent) {
      hasCta = pageContent.hasCta;
      hasForms = pageContent.hasForms;
      brokenLinks = pageContent.brokenLinks;
      imageIssues = pageContent.imageIssues;
      trustSignals = pageContent.trustSignals;

      if (!hasCta) {
        issues.push({
          category: 'conversion',
          severity: 'warning',
          title: 'No Clear Call-to-Action',
          description: 'No prominent call-to-action buttons detected. Visitors may not know what to do next.',
        });
      }

      if (!hasForms) {
        issues.push({
          category: 'conversion',
          severity: 'warning',
          title: 'No Contact Form',
          description: 'No contact form found. Makes it harder for potential customers to reach out.',
        });
      }

      if (brokenLinks.length > 0) {
        issues.push({
          category: 'maintenance',
          severity: brokenLinks.length > 5 ? 'warning' : 'info',
          title: `${brokenLinks.length} Broken Link${brokenLinks.length !== 1 ? 's' : ''} Found`,
          description: 'Broken links create poor user experience and hurt SEO.',
        });
      }

      if (imageIssues.length > 3) {
        issues.push({
          category: 'performance',
          severity: 'info',
          title: 'Image Optimization Issues',
          description: `${imageIssues.length} images need optimization (missing alt text, oversized, etc).`,
        });
      }

      if (trustSignals.length < 2) {
        issues.push({
          category: 'trust',
          severity: 'info',
          title: 'Few Trust Signals',
          description: 'Limited trust signals (testimonials, certifications, reviews) detected.',
        });
      }
    }

    // Calculate overall score (0-100, higher = more issues = better lead)
    const overallScore = this.calculateOverallScore({
      performanceScore,
      seoScore,
      accessibilityScore,
      hasSsl,
      hasCta,
      hasForms,
      brokenLinksCount: brokenLinks.length,
      issueCount: issues.length,
    });

    // Generate AI summary
    let aiSummary = '';
    try {
      aiSummary = await generateAuditSummary({
        companyName: company.name,
        website: company.website,
        techStack,
        performanceScore,
        seoScore,
        accessibilityScore,
        issues,
        hasSsl,
        hasCta,
        hasForms,
        brokenLinksCount: brokenLinks.length,
      });
    } catch {
      aiSummary = 'AI summary unavailable. See audit details for issues.';
    }

    // Save audit
    await auditRepo.create({
      companyId,
      auditDate: new Date(),
      techStack,
      cms,
      hosting: techStack.find((t) => t.toLowerCase().includes('cloudflare'))
        ? 'Cloudflare'
        : null,
      framework: techStack.find((t) => ['react', 'vue', 'angular', 'next.js'].some((f) => t.toLowerCase().includes(f))) || null,
      hasSsl,
      coreWebVitals,
      performanceScore,
      accessibilityScore,
      bestPracticesScore,
      seoScore,
      brokenLinks,
      imageIssues,
      hasForms,
      hasCta,
      securityHeaders,
      trustSignals,
      aiSummary,
      overallScore,
      issues,
    });

    // Update company
    await companyRepo.update(companyId, {
      websiteScore: overallScore,
      lastScanAt: new Date(),
      technologies: techStack,
    });

    // Update lead status
    await db
      .update(leads)
      .set({ status: 'audited', updatedAt: new Date() })
      .where(
        and(
          eq(leads.companyId, companyId),
          eq(leads.status, 'new')
        )
      );

    logger.info('Website audit complete', { company: company.name, score: overallScore, issues: issues.length });
  }

  private async runPageSpeedInsights(website: string) {
    if (!config.google.pageSpeedApiKey || config.google.pageSpeedApiKey === 'dev_placeholder') {
      // Return mock data
      return {
        performance: Math.floor(Math.random() * 40) + 30,
        seo: Math.floor(Math.random() * 40) + 40,
        accessibility: Math.floor(Math.random() * 40) + 50,
        bestPractices: Math.floor(Math.random() * 40) + 50,
        coreWebVitals: {
          lcp: Math.random() * 4 + 2,
          cls: Math.random() * 0.3,
          fcp: Math.random() * 3 + 1,
          ttfb: Math.random() * 1 + 0.5,
        } as CoreWebVitals,
      };
    }

    try {
      const url = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(website)}&key=${config.google.pageSpeedApiKey}&strategy=mobile`;
      const res = await fetch(url);
      const data = await res.json();

      const cats = data.lighthouseResult?.categories || {};
      const audits = data.lighthouseResult?.audits || {};

      return {
        performance: Math.round((cats.performance?.score || 0) * 100),
        seo: Math.round((cats.seo?.score || 0) * 100),
        accessibility: Math.round((cats.accessibility?.score || 0) * 100),
        bestPractices: Math.round((cats['best-practices']?.score || 0) * 100),
        coreWebVitals: {
          lcp: audits['largest-contentful-paint']?.numericValue
            ? audits['largest-contentful-paint'].numericValue / 1000
            : undefined,
          cls: audits['cumulative-layout-shift']?.numericValue,
          fcp: audits['first-contentful-paint']?.numericValue
            ? audits['first-contentful-paint'].numericValue / 1000
            : undefined,
          ttfb: audits['server-response-time']?.numericValue
            ? audits['server-response-time'].numericValue / 1000
            : undefined,
        } as CoreWebVitals,
      };
    } catch (error) {
      logger.error('PageSpeed Insights failed', { website, error: String(error) });
      return null;
    }
  }

  private async lookupTechStack(website: string): Promise<string[]> {
    if (!config.builtwith.apiKey || config.builtwith.apiKey === 'dev_placeholder') {
      // Return realistic mock tech stack
      const stacks = ['WordPress', 'Google Analytics', 'jQuery', 'PHP', 'Apache', 'Cloudflare', 'React', 'Nginx'];
      const count = Math.floor(Math.random() * 4) + 2;
      return stacks.sort(() => Math.random() - 0.5).slice(0, count);
    }

    try {
      const domain = new URL(website).hostname;
      const url = `https://api.builtwith.com/v21/api.json?KEY=${config.builtwith.apiKey}&LOOKUP=${domain}`;
      const res = await fetch(url);
      const data = await res.json();

      const technologies: string[] = [];
      (data.Paths || []).forEach((path: any) => {
        (path.Technologies || []).forEach((tech: any) => {
          technologies.push(tech.Name);
        });
      });
      return Array.from(new Set(technologies)).slice(0, 20);
    } catch (error) {
      logger.error('BuiltWith lookup failed', { website, error: String(error) });
      return [];
    }
  }

  private async checkSecurityHeaders(website: string): Promise<SecurityHeader[]> {
    try {
      const res = await fetch(website, { method: 'HEAD' });
      const headers: SecurityHeader[] = [
        { header: 'Strict-Transport-Security', status: res.headers.get('strict-transport-security') ? 'present' : 'missing' },
        { header: 'X-Content-Type-Options', status: res.headers.get('x-content-type-options') ? 'present' : 'missing' },
        { header: 'X-Frame-Options', status: res.headers.get('x-frame-options') ? 'present' : 'missing' },
        { header: 'Content-Security-Policy', status: res.headers.get('content-security-policy') ? 'present' : 'missing' },
        { header: 'X-XSS-Protection', status: res.headers.get('x-xss-protection') ? 'present' : 'missing' },
        { header: 'Referrer-Policy', status: res.headers.get('referrer-policy') ? 'present' : 'missing' },
      ];
      return headers;
    } catch {
      return [
        { header: 'Strict-Transport-Security', status: 'missing' },
        { header: 'X-Content-Type-Options', status: 'missing' },
        { header: 'X-Frame-Options', status: 'missing' },
        { header: 'Content-Security-Policy', status: 'missing' },
        { header: 'X-XSS-Protection', status: 'missing' },
        { header: 'Referrer-Policy', status: 'missing' },
      ];
    }
  }

  private async scrapePage(website: string) {
    try {
      const res = await fetch(website, {
        signal: AbortSignal.timeout(10000),
      });
      const html = await res.text();

      const lowerHtml = html.toLowerCase();
      const hasCta =
        lowerHtml.includes('get started') ||
        lowerHtml.includes('contact us') ||
        lowerHtml.includes('book now') ||
        lowerHtml.includes('request a quote') ||
        lowerHtml.includes('schedule') ||
        lowerHtml.includes('call now');
      const hasForms =
        lowerHtml.includes('<form') ||
        lowerHtml.includes('type="email"') ||
        lowerHtml.includes('type="submit"');

      const trustSignals: string[] = [];
      if (lowerHtml.includes('testimonial')) trustSignals.push('testimonials');
      if (lowerHtml.includes('review') || lowerHtml.includes('rating')) trustSignals.push('reviews');
      if (lowerHtml.includes('certificate') || lowerHtml.includes('certified')) trustSignals.push('certifications');
      if (lowerHtml.includes('award')) trustSignals.push('awards');
      if (lowerHtml.includes('guarantee')) trustSignals.push('guarantee');
      if (lowerHtml.includes('since 19') || lowerHtml.includes('since 20')) trustSignals.push('years in business');

      const brokenLinks: BrokenLink[] = [];
      const imageIssues: ImageIssue[] = [];

      // Count images without alt
      const imgMatches = html.match(/<img[^>]*>/gi) || [];
      for (const imgTag of imgMatches) {
        if (!/alt\s*=\s*["'][^"']+["']/i.test(imgTag)) {
          const srcMatch = imgTag.match(/src\s*=\s*["']([^"']+)["']/i);
          imageIssues.push({
            src: srcMatch?.[1] || 'unknown',
            issue: 'Missing alt text',
            altMissing: true,
          });
        }
      }

      return { hasCta, hasForms, brokenLinks, imageIssues, trustSignals };
    } catch (error) {
      logger.warn('Page scrape failed', { website, error: String(error) });
      return null;
    }
  }

  private calculateOverallScore(params: {
    performanceScore: number | null;
    seoScore: number | null;
    accessibilityScore: number | null;
    hasSsl: boolean;
    hasCta: boolean;
    hasForms: boolean;
    brokenLinksCount: number;
    issueCount: number;
  }): number {
    let score = 0;

    if (!params.hasSsl) score += 10;
    if (params.performanceScore !== null && params.performanceScore < 50) score += 20;
    else if (params.performanceScore !== null && params.performanceScore < 70) score += 15;
    if (params.seoScore !== null && params.seoScore < 70) score += 10;
    if (!params.hasCta) score += 15;
    if (!params.hasForms) score += 10;
    if (params.brokenLinksCount > 5) score += 10;
    else if (params.brokenLinksCount > 0) score += 5;
    if (params.accessibilityScore !== null && params.accessibilityScore < 70) score += 5;
    score += Math.min(params.issueCount * 2, 15);

    return Math.min(score, 100);
  }
}

export const websiteAuditService = new WebsiteAuditService();
