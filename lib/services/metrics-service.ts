import { metricRepo, leadRepo, emailRepo, replyRepo, campaignRepo } from '@/lib/repositories';
import { logger } from '@/lib/logger';
import { db } from '@/lib/db';
import { leads, emailHistory, replies, companies, campaigns } from '@/lib/db/schema';
import { eq, gte, lte, and, sql, count } from 'drizzle-orm';
import { startOfDay, endOfDay, subDays, format } from 'date-fns';

/**
 * Metrics Service
 * Collects and stores daily metrics, generates reports.
 */
export class MetricsService {
  async collectDailyMetrics(): Promise<void> {
    const today = new Date();
    const start = startOfDay(today);
    const end = endOfDay(today);

    // Leads today
    const [{ count: leadsToday }] = await db
      .select({ count: count() })
      .from(leads)
      .where(and(gte(leads.createdAt, start), lte(leads.createdAt, end)));

    await metricRepo.upsert(today, 'leads_today', leadsToday);

    // Emails sent today
    const [{ count: emailsSent }] = await db
      .select({ count: count() })
      .from(emailHistory)
      .where(
        and(
          gte(emailHistory.sentAt, start),
          lte(emailHistory.sentAt, end),
          sql`${emailHistory.status} IN ('sent', 'delivered', 'opened', 'replied')`
        )
      );

    await metricRepo.upsert(today, 'emails_sent_today', emailsSent);

    // Replies today
    const [{ count: repliesToday }] = await db
      .select({ count: count() })
      .from(replies)
      .where(and(gte(replies.receivedAt, start), lte(replies.receivedAt, end)));

    await metricRepo.upsert(today, 'replies_today', repliesToday);

    // Bounces today
    const [{ count: bouncesToday }] = await db
      .select({ count: count() })
      .from(emailHistory)
      .where(
        and(
          gte(emailHistory.bouncedAt, start),
          lte(emailHistory.bouncedAt, end),
          eq(emailHistory.status, 'bounced')
        )
      );

    await metricRepo.upsert(today, 'bounces_today', bouncesToday);

    // Reply rate
    const totalEmails = await db
      .select({ count: count() })
      .from(emailHistory)
      .where(sql`${emailHistory.status} IN ('sent', 'delivered', 'opened', 'replied')`);

    const totalReplies = await db.select({ count: count() }).from(replies);

    const replyRate =
      totalEmails[0].count > 0
        ? (Number(totalReplies[0].count) / Number(totalEmails[0].count)) * 100
        : 0;

    await metricRepo.upsert(today, 'reply_rate', parseFloat(replyRate.toFixed(2)));

    // Open rate
    const openedEmails = await db
      .select({ count: count() })
      .from(emailHistory)
      .where(sql`${emailHistory.status} = 'opened' OR ${emailHistory.opensCount} > 0`);

    const openRate =
      totalEmails[0].count > 0
        ? (Number(openedEmails[0].count) / Number(totalEmails[0].count)) * 100
        : 0;

    await metricRepo.upsert(today, 'open_rate', parseFloat(openRate.toFixed(2)));

    // Bounce rate
    const bounceRate =
      totalEmails[0].count > 0
        ? (Number(bouncesToday) / Number(totalEmails[0].count)) * 100
        : 0;

    await metricRepo.upsert(today, 'bounce_rate', parseFloat(bounceRate.toFixed(2)));

    // Meetings booked
    const [{ count: meetings }] = await db
      .select({ count: count() })
      .from(leads)
      .where(eq(leads.status, 'meeting_booked'));

    await metricRepo.upsert(today, 'meetings_booked', meetings);

    logger.info('Daily metrics collected', { date: format(today, 'yyyy-MM-dd') });
  }

  async generateReport(): Promise<void> {
    const today = new Date();
    const weekStart = subDays(today, 7);

    // Weekly summary
    const weekMetrics = await metricRepo.getRange(weekStart, today);

    const summary: Record<string, number[]> = {};
    for (const m of weekMetrics) {
      if (!summary[m.metricKey]) summary[m.metricKey] = [];
      summary[m.metricKey].push(parseFloat(m.metricValue || '0'));
    }

    const report = {
      date: format(today, 'yyyy-MM-dd'),
      weeklySummary: Object.entries(summary).map(([key, values]) => ({
        metric: key,
        total: values.reduce((a, b) => a + b, 0),
        average: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0,
      })),
    };

    await metricRepo.upsert(today, 'weekly_report', 1, report);
    logger.info('Weekly report generated', { date: report.date });
  }

  async getDashboardStats(): Promise<{
    leadsToday: number;
    emailsSent: number;
    replyRate: number;
    openRate: number;
    meetingsBooked: number;
    bounceRate: number;
    totalLeads: number;
    activeCampaigns: number;
    topIndustries: { industry: string; count: number }[];
    topSources: { source: string; count: number }[];
  }> {
    const today = new Date();
    const start = startOfDay(today);
    const end = endOfDay(today);

    const [leadsTodayResult, emailsResult, repliesResult, bouncesResult, openedResult] = await Promise.all([
      db.select({ count: count() }).from(leads).where(and(gte(leads.createdAt, start), lte(leads.createdAt, end))),
      db.select({ count: count() }).from(emailHistory).where(sql`${emailHistory.status} IN ('sent', 'delivered', 'opened', 'replied')`),
      db.select({ count: count() }).from(replies),
      db.select({ count: count() }).from(emailHistory).where(eq(emailHistory.status, 'bounced')),
      db.select({ count: count() }).from(emailHistory).where(sql`${emailHistory.opensCount} > 0`),
    ]);

    const [totalLeadsResult, activeCampaignsResult] = await Promise.all([
      db.select({ count: count() }).from(leads),
      db.select({ count: count() }).from(campaigns).where(eq(campaigns.status, 'active')),
    ]);

    const [meetingsResult] = await db
      .select({ count: count() })
      .from(leads)
      .where(eq(leads.status, 'meeting_booked'));

    const topIndustries = await db
      .select({ industry: companies.industry, count: count() })
      .from(companies)
      .where(sql`${companies.industry} IS NOT NULL`)
      .groupBy(companies.industry)
      .orderBy(sql`count(*) DESC`)
      .limit(5);

    const topSources = await db
      .select({ source: companies.source, count: count() })
      .from(companies)
      .groupBy(companies.source)
      .orderBy(sql`count(*) DESC`)
      .limit(5);

    const totalEmails = Number(emailsResult[0].count);
    const totalReplies = Number(repliesResult[0].count);
    const totalBounces = Number(bouncesResult[0].count);
    const totalOpened = Number(openedResult[0].count);

    return {
      leadsToday: Number(leadsTodayResult[0].count),
      emailsSent: totalEmails,
      replyRate: totalEmails > 0 ? parseFloat(((totalReplies / totalEmails) * 100).toFixed(1)) : 0,
      openRate: totalEmails > 0 ? parseFloat(((totalOpened / totalEmails) * 100).toFixed(1)) : 0,
      meetingsBooked: Number(meetingsResult.count),
      bounceRate: totalEmails > 0 ? parseFloat(((totalBounces / totalEmails) * 100).toFixed(1)) : 0,
      totalLeads: Number(totalLeadsResult[0].count),
      activeCampaigns: Number(activeCampaignsResult[0].count),
      topIndustries: topIndustries.map((r) => ({ industry: r.industry || 'Unknown', count: Number(r.count) })),
      topSources: topSources.map((r) => ({ source: r.source || 'manual', count: Number(r.count) })),
    };
  }

  async getChartData(days = 30): Promise<{
    timeline: { date: string; leads: number; emails: number; replies: number }[];
    campaignPerformance: { name: string; sent: number; replies: number; openRate: number }[];
    conversionFunnel: { stage: string; count: number }[];
  }> {
    const startDate = subDays(new Date(), days);
    const metricsData = await metricRepo.getRange(startDate, new Date());

    const timeline: { date: string; leads: number; emails: number; replies: number }[] = [];
    const byDate: Record<string, any> = {};

    for (const m of metricsData) {
      const dateKey = format(new Date(m.date), 'yyyy-MM-dd');
      if (!byDate[dateKey]) {
        byDate[dateKey] = { date: dateKey, leads: 0, emails: 0, replies: 0 };
      }
      if (m.metricKey === 'leads_today') byDate[dateKey].leads = parseFloat(m.metricValue || '0');
      if (m.metricKey === 'emails_sent_today') byDate[dateKey].emails = parseFloat(m.metricValue || '0');
      if (m.metricKey === 'replies_today') byDate[dateKey].replies = parseFloat(m.metricValue || '0');
    }

    for (const key of Object.keys(byDate).sort()) {
      timeline.push(byDate[key]);
    }

    // Campaign performance
    const campaignStats = await db
      .select({
        name: campaigns.name,
        sent: sql<number>`count(CASE WHEN ${emailHistory.status} IN ('sent','delivered','opened','replied') THEN 1 END)`,
        replies: sql<number>`count(${replies.id})`,
      })
      .from(campaigns)
      .leftJoin(emailHistory, eq(emailHistory.campaignId, campaigns.id))
      .leftJoin(replies, eq(replies.leadId, emailHistory.leadId))
      .groupBy(campaigns.id, campaigns.name)
      .limit(10);

    const conversionFunnel = await db
      .select({
        status: leads.status,
        count: count(),
      })
      .from(leads)
      .groupBy(leads.status);

    const funnelOrder = ['new', 'audited', 'scored', 'enriched', 'contacted', 'replied', 'interested', 'meeting_booked'];
    const funnelMap: Record<string, number> = {};
    conversionFunnel.forEach((f) => {
      funnelMap[f.status] = Number(f.count);
    });
    const funnel = funnelOrder
      .filter((s) => funnelMap[s] !== undefined)
      .map((stage) => ({
        stage: stage.replace(/_/g, ' '),
        count: funnelMap[stage],
      }));

    return {
      timeline,
      campaignPerformance: campaignStats.map((c) => ({
        name: c.name,
        sent: Number(c.sent),
        replies: Number(c.replies),
        openRate: 0,
      })),
      conversionFunnel: funnel,
    };
  }
}

export const metricsService = new MetricsService();
