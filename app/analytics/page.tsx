'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { StatCard } from '@/components/stat-card';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  BarChart3,
  TrendingUp,
  Target,
  Mail,
  Reply,
  Eye,
  CalendarCheck,
  AlertTriangle,
} from 'lucide-react';

const PIE_COLORS = [
  'hsl(var(--chart-1))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
];

const RANGES = [
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
];

const tooltipStyle = {
  backgroundColor: 'hsl(var(--card))',
  border: '1px solid hsl(var(--border))',
  borderRadius: '8px',
  fontSize: '12px',
};

export default function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(async (range: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?days=${range}`, { cache: 'no-store' });
      const json = await res.json();
      setData(json);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard(days);
  }, [days, fetchDashboard]);

  const timeline = data?.chartData?.timeline ?? [];
  const campaignPerformance = data?.chartData?.campaignPerformance ?? [];
  const conversionFunnel = data?.chartData?.conversionFunnel ?? [];
  const topIndustries = data?.topIndustries ?? [];
  const topSources = data?.topSources ?? [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header + range selector */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">Analytics</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Deep-dive into pipeline performance and conversion metrics
            </p>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-card p-1">
            {RANGES.map((r) => (
              <Button
                key={r.days}
                size="sm"
                variant={days === r.days ? 'default' : 'ghost'}
                onClick={() => setDays(r.days)}
                className="h-8"
              >
                {r.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {loading ? (
            [...Array(6)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)
          ) : (
            <>
              <StatCard label="Leads Today" value={data?.leadsToday ?? 0} icon={Target} color="primary" />
              <StatCard label="Emails Sent" value={data?.emailsSent ?? 0} icon={Mail} color="accent" />
              <StatCard label="Reply Rate" value={`${data?.replyRate ?? 0}%`} icon={Reply} color="success" />
              <StatCard label="Open Rate" value={`${data?.openRate ?? 0}%`} icon={Eye} color="primary" />
              <StatCard label="Meetings Booked" value={data?.meetingsBooked ?? 0} icon={CalendarCheck} color="success" />
              <StatCard label="Bounce Rate" value={`${data?.bounceRate ?? 0}%`} icon={AlertTriangle} color="destructive" />
            </>
          )}
        </div>

        {/* Area chart */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold">Pipeline Activity</h2>
              <p className="text-xs text-muted-foreground">Leads, emails, and replies over the last {days} days</p>
            </div>
            <TrendingUp className="w-5 h-5 text-primary" />
          </div>
          {loading ? (
            <Skeleton className="h-[320px] w-full rounded-lg" />
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <AreaChart data={timeline}>
                <defs>
                  <linearGradient id="aLeads" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aEmails" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="aReplies" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-3))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Area type="monotone" dataKey="leads" stroke="hsl(var(--chart-1))" fill="url(#aLeads)" strokeWidth={2} />
                <Area type="monotone" dataKey="emails" stroke="hsl(var(--chart-2))" fill="url(#aEmails)" strokeWidth={2} />
                <Area type="monotone" dataKey="replies" stroke="hsl(var(--chart-3))" fill="url(#aReplies)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Card>

        {/* Campaign performance + conversion funnel */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Campaign Performance</h2>
                <p className="text-xs text-muted-foreground">Emails sent vs replies per campaign</p>
              </div>
              <BarChart3 className="w-5 h-5 text-accent" />
            </div>
            {loading ? (
              <Skeleton className="h-[280px] w-full rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={campaignPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} angle={-15} textAnchor="end" height={50} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="sent" fill="hsl(var(--chart-2))" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="replies" fill="hsl(var(--chart-3))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Conversion Funnel</h2>
                <p className="text-xs text-muted-foreground">Lead progression by stage</p>
              </div>
              <Target className="w-5 h-5 text-primary" />
            </div>
            {loading ? (
              <Skeleton className="h-[280px] w-full rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={conversionFunnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <YAxis type="category" dataKey="stage" stroke="hsl(var(--muted-foreground))" fontSize={11} width={110} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </div>

        {/* Top industries + top sources */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">Top Industries</h2>
            </div>
            {loading ? (
              <Skeleton className="h-[280px] w-full rounded-lg" />
            ) : (
              <>
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={topIndustries} dataKey="count" nameKey="industry" cx="50%" cy="50%" outerRadius={80} innerRadius={45} paddingAngle={3}>
                      {topIndustries.map((_: any, i: number) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-2">
                  {topIndustries.slice(0, 5).map((ind: any, i: number) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span className="capitalize">{ind.industry}</span>
                      </div>
                      <span className="font-medium">{ind.count}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-semibold">Top Sources</h2>
              <BarChart3 className="w-5 h-5 text-accent" />
            </div>
            {loading ? (
              <Skeleton className="h-[280px] w-full rounded-lg" />
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={topSources}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="source" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="count" fill="hsl(var(--chart-2))" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
