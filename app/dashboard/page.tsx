'use client';

import { useEffect, useState, useCallback } from 'react';
import { AppShell } from '@/components/app-shell';
import { useRealtimeEvent } from '@/components/realtime-provider';
import { StatCard } from '@/components/stat-card';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { LeadStatusBadge, CampaignStatusBadge } from '@/components/badges';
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
  FunnelChart,
  Funnel,
  LabelList,
} from 'recharts';
import {
  Target,
  Mail,
  Reply,
  Eye,
  CalendarCheck,
  AlertTriangle,
  TrendingUp,
  Building2,
  Activity,
  Server,
  Zap,
} from 'lucide-react';

const PIE_COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [liveActivity, setLiveActivity] = useState<any[]>([]);

  // Realtime activity feed updates
  useRealtimeEvent('activity', useCallback((evt: any) => {
    setLiveActivity((prev) => [evt, ...prev].slice(0, 10));
  }, []));

  // Realtime lead updates — refresh stats
  useRealtimeEvent('lead:updated', useCallback(() => {
    fetch('/api/dashboard').then((r) => r.json()).then((d) => setData(d)).catch(() => {});
  }, []));

  // Realtime reply notifications — refresh stats
  useRealtimeEvent('reply:new', useCallback(() => {
    fetch('/api/dashboard').then((r) => r.json()).then((d) => setData(d)).catch(() => {});
  }, []));

  useEffect(() => {
    fetch('/api/dashboard')
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold">Dashboard</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Real-time overview of your AI sales development pipeline
            </p>
          </div>
          <Badge className="bg-success/10 text-success border-success/20">
            <div className="w-1.5 h-1.5 rounded-full bg-success mr-1.5 animate-pulse-soft" />
            All systems running
          </Badge>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          <StatCard label="Leads Today" value={data?.leadsToday ?? 0} icon={Target} color="primary" />
          <StatCard label="Emails Sent" value={data?.emailsSent ?? 0} icon={Mail} color="accent" />
          <StatCard label="Reply Rate" value={`${data?.replyRate ?? 0}%`} icon={Reply} color="success" />
          <StatCard label="Open Rate" value={`${data?.openRate ?? 0}%`} icon={Eye} color="primary" />
          <StatCard label="Meetings Booked" value={data?.meetingsBooked ?? 0} icon={CalendarCheck} color="success" />
          <StatCard label="Bounce Rate" value={`${data?.bounceRate ?? 0}%`} icon={AlertTriangle} color="destructive" />
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Timeline chart */}
          <Card className="lg:col-span-2 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Pipeline Activity</h2>
                <p className="text-xs text-muted-foreground">Leads, emails, and replies over time</p>
              </div>
              <TrendingUp className="w-5 h-5 text-primary" />
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data?.chartData?.timeline || []}>
                <defs>
                  <linearGradient id="colorLeads" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-1))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorEmails" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-2))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-2))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorReplies" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--chart-3))" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(var(--chart-3))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area type="monotone" dataKey="leads" stroke="hsl(var(--chart-1))" fill="url(#colorLeads)" strokeWidth={2} />
                <Area type="monotone" dataKey="emails" stroke="hsl(var(--chart-2))" fill="url(#colorEmails)" strokeWidth={2} />
                <Area type="monotone" dataKey="replies" stroke="hsl(var(--chart-3))" fill="url(#colorReplies)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          {/* Top industries */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Top Industries</h2>
                <p className="text-xs text-muted-foreground">By lead count</p>
              </div>
              <Building2 className="w-5 h-5 text-accent" />
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={data?.topIndustries || []}
                  dataKey="count"
                  nameKey="industry"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  innerRadius={50}
                  paddingAngle={3}
                >
                  {(data?.topIndustries || []).map((_: any, i: number) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 mt-2">
              {(data?.topIndustries || []).slice(0, 4).map((ind: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <span className="capitalize">{ind.industry}</span>
                  </div>
                  <span className="font-medium">{ind.count}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Second row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Conversion funnel */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Conversion Funnel</h2>
                <p className="text-xs text-muted-foreground">Lead progression</p>
              </div>
              <Activity className="w-5 h-5 text-primary" />
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={data?.chartData?.conversionFunnel || []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis type="category" dataKey="stage" stroke="hsl(var(--muted-foreground))" fontSize={11} width={100} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          {/* AI Activity Feed */}
          <Card className="lg:col-span-2 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-semibold">AI Activity Feed</h2>
                  <p className="text-xs text-muted-foreground">Latest automated actions</p>
                </div>
              </div>
            </div>
            <ScrollArea className="h-[300px] pr-4">
              <div className="space-y-3">
                {loading ? (
                  <div className="space-y-3">
                    {[...Array(5)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3 animate-pulse">
                        <div className="w-8 h-8 rounded-lg bg-muted" />
                        <div className="flex-1 space-y-1.5">
                          <div className="h-3 bg-muted rounded w-3/4" />
                          <div className="h-2 bg-muted rounded w-1/2" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : ([...liveActivity.map((a) => ({ log: { id: a.id, description: a.description || a.data?.description || 'Activity', createdAt: a.timestamp }, userName: 'AI' })), ...(data?.activity || [])]).length > 0 ? (
                  [...liveActivity.map((a) => ({ log: { id: a.id, description: a.description || a.data?.description || 'Activity', createdAt: a.timestamp }, userName: 'AI', live: true })), ...(data?.activity || [])].map((act: any) => (
                    <div key={act.log.id} className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${act.live ? 'bg-accent/10' : 'bg-primary/10'}`}>
                        <Activity className={`w-3.5 h-3.5 ${act.live ? 'text-accent' : 'text-primary'}`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{act.log.description}</p>
                        <div className="flex items-center gap-2 mt-0.5">
                          {act.userName && <span className="text-xs text-muted-foreground">{act.userName}</span>}
                          <span className="text-xs text-muted-foreground">
                            {new Date(act.log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8 text-sm text-muted-foreground">
                    No recent activity
                  </div>
                )}
              </div>
            </ScrollArea>
          </Card>
        </div>

        {/* Queue & Worker status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Server className="w-5 h-5 text-accent" />
                <h2 className="font-display text-lg font-semibold">Queue Status</h2>
              </div>
            </div>
            <div className="space-y-2">
              {data?.queues && Object.entries(data.queues).map(([name, stats]: any) => (
                <div key={name} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                  <span className="text-sm font-medium capitalize">{name.replace(/-/g, ' ')}</span>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-blue-500">Waiting: {stats.waiting}</span>
                    <span className="text-amber-500">Active: {stats.active}</span>
                    <span className="text-success">Done: {stats.completed}</span>
                    {stats.failed > 0 && <span className="text-destructive">Failed: {stats.failed}</span>}
                  </div>
                </div>
              ))}
              {!data?.queues && (
                <div className="text-sm text-muted-foreground text-center py-4">
                  Queue data unavailable (PostgreSQL queue not connected)
                </div>
              )}
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" />
                <h2 className="font-display text-lg font-semibold">Top Sources</h2>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={data?.topSources || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="source" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="hsl(var(--chart-2))" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
