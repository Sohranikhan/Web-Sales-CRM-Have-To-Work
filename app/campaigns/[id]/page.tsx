'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft, Mail, Play, Pause, Archive, Users, Clock, Send,
  Settings, Eye, Reply, AlertTriangle,
} from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { CampaignStatusBadge } from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function SimpleProgress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={`w-full bg-muted rounded-full overflow-hidden ${className || 'h-2'}`}>
      <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

interface CampaignLead {
  id: string; status: string; leadScore: number | null; lastContactedAt: string | null;
  companyName?: string | null; contactName?: string | null;
  company?: { name?: string | null } | null; contact?: { fullName?: string | null } | null;
}
interface FollowUpStep { step: number; type: string; delayDays: number; subject?: string }
interface CampaignStats { total: number; sent: number; opened: number; replied: number; bounced: number }
interface CampaignData {
  campaign: {
    id: string; name: string; description: string | null; status: string;
    maxDailyEmails: number; emailsSentToday: number; sendingHoursStart: number;
    sendingHoursEnd: number; sendingDays: number[] | null; fromName: string | null;
    fromEmail: string | null; warmupEnabled: boolean; followupSequence: FollowUpStep[] | null;
    createdAt: string;
  } | null;
  leads: CampaignLead[];
  stats: CampaignStats;
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtHour = (v?: number | null) => (v == null || Number.isNaN(v) ? '—' : `${v % 12 === 0 ? 12 : v % 12} ${v >= 12 ? 'PM' : 'AM'}`);
const fmtDate = (v?: string | null) => { try { return v ? new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'; } catch { return '—'; } };
const leadCompany = (l: CampaignLead) => l.companyName || l.company?.name || '—';
const leadContact = (l: CampaignLead) => l.contactName || l.contact?.fullName || '—';

function StatTile({ icon: Icon, label, value, accent }: { icon: React.ElementType; label: string; value: number; accent: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${accent}`}><Icon className="h-5 w-5" /></div>
        <div>
          <p className="text-2xl font-display font-bold tabular-nums">{value.toLocaleString()}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </div>
    </Card>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm text-foreground truncate">{value || '—'}</p>
      </div>
    </div>
  );
}

function SectionCard({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-display flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" />{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Spinner() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>
  );
}

export default function CampaignDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id ?? '');

  const [data, setData] = useState<CampaignData | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/campaigns/${id}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load campaign');
      setData(await res.json());
    } catch {
      toast.error('Failed to load campaign details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { if (id) load(); }, [id, load]);

  async function patchStatus(status: string, label: string) {
    setActing(true);
    try {
      const res = await fetch(`/api/campaigns/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error(`Failed to ${label.toLowerCase()} campaign`);
      toast.success(`Campaign ${label.toLowerCase()}`);
      setData((prev) => prev && prev.campaign ? { ...prev, campaign: { ...prev.campaign, status } } : prev);
    } catch {
      toast.error(`Failed to ${label.toLowerCase()} campaign`);
    } finally {
      setActing(false);
    }
  }

  if (loading) return <AppShell><Spinner /></AppShell>;

  if (!data?.campaign) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <p className="text-muted-foreground">Campaign not found.</p>
          <Button variant="outline" onClick={() => router.push('/campaigns')}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Campaigns
          </Button>
        </div>
      </AppShell>
    );
  }

  const { campaign, leads, stats } = data;
  const totalSent = stats.sent ?? stats.total ?? 0;
  const isActive = campaign.status === 'active';
  const isPaused = campaign.status === 'paused';
  const isArchived = campaign.status === 'archived';
  const sentTodayPct = campaign.maxDailyEmails > 0 ? Math.min(100, Math.round((campaign.emailsSentToday / campaign.maxDailyEmails) * 100)) : 0;
  const openRate = totalSent > 0 ? Math.round((stats.opened / totalSent) * 100) : 0;
  const replyRate = totalSent > 0 ? Math.round((stats.replied / totalSent) * 100) : 0;
  const bounceRate = totalSent > 0 ? Math.round((stats.bounced / totalSent) * 100) : 0;
  const sendingDays = campaign.sendingDays || [];
  const sequence = campaign.followupSequence || [];

  return (
    <AppShell>
      <div className="flex flex-col gap-4 mb-6">
        <Button variant="ghost" size="sm" className="w-fit -ml-2 text-muted-foreground" onClick={() => router.push('/campaigns')}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Campaigns
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight truncate">{campaign.name}</h1>
            {campaign.description && <p className="mt-1.5 text-sm text-muted-foreground max-w-2xl">{campaign.description}</p>}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <CampaignStatusBadge status={campaign.status} />
              <Badge variant="outline" className="font-normal"><Users className="h-3 w-3 mr-1" />{leads.length} leads</Badge>
              <Badge variant="outline" className="font-normal">Created {fmtDate(campaign.createdAt)}</Badge>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isActive && !isArchived && (
              <Button onClick={() => patchStatus('active', isPaused ? 'Resumed' : 'Started')} disabled={acting} className="gap-2">
                <Play className="h-4 w-4" />{isPaused ? 'Resume' : 'Start'}
              </Button>
            )}
            {isActive && (
              <Button variant="outline" onClick={() => patchStatus('paused', 'Paused')} disabled={acting} className="gap-2">
                <Pause className="h-4 w-4" /> Pause
              </Button>
            )}
            {!isArchived && (
              <Button variant="outline" onClick={() => patchStatus('archived', 'Archived')} disabled={acting} className="gap-2 text-muted-foreground">
                <Archive className="h-4 w-4" /> Archive
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6 lg:grid-cols-4">
        <StatTile icon={Send} label="Emails Sent" value={totalSent} accent="bg-blue-500/10 text-blue-500" />
        <StatTile icon={Eye} label={`Opened · ${openRate}%`} value={stats.opened} accent="bg-emerald-500/10 text-emerald-500" />
        <StatTile icon={Reply} label={`Replied · ${replyRate}%`} value={stats.replied} accent="bg-teal-500/10 text-teal-500" />
        <StatTile icon={AlertTriangle} label={`Bounced · ${bounceRate}%`} value={stats.bounced} accent="bg-red-500/10 text-red-500" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard title="Campaign Settings" icon={Settings}>
          <InfoRow icon={Send} label="Daily Limit" value={`${campaign.maxDailyEmails} / day`} />
          <div className="py-2.5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-muted-foreground">Sent today</span>
              <span className="tabular-nums text-muted-foreground">{campaign.emailsSentToday} / {campaign.maxDailyEmails}</span>
            </div>
            <SimpleProgress value={sentTodayPct} className="h-2" />
          </div>
          <Separator className="my-1" />
          <InfoRow icon={Clock} label="Sending Hours" value={`${fmtHour(campaign.sendingHoursStart)} – ${fmtHour(campaign.sendingHoursEnd)}`} />
          <InfoRow icon={Clock} label="Sending Days" value={sendingDays.length ? [...sendingDays].sort((a, b) => a - b).map((d) => DAY_LABELS[d] || `Day ${d}`).join(', ') : '—'} />
          <Separator className="my-1" />
          <InfoRow icon={Mail} label="From Name" value={campaign.fromName} />
          <InfoRow icon={Mail} label="From Email" value={campaign.fromEmail} />
          <Separator className="my-1" />
          <div className="flex items-center justify-between py-2.5">
            <div className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Warmup Status</p>
                <p className="text-sm text-foreground">{campaign.warmupEnabled ? 'Enabled' : 'Disabled'}</p>
              </div>
            </div>
            <Badge variant="outline" className={campaign.warmupEnabled ? 'bg-green-500/10 text-green-500 border-green-500/20 font-medium' : 'bg-muted text-muted-foreground border-border font-medium'}>
              {campaign.warmupEnabled ? 'Active' : 'Off'}
            </Badge>
          </div>
        </SectionCard>

        <SectionCard title="Follow-up Sequence" icon={Mail}>
          {sequence.length > 0 ? (
            <div className="space-y-3">
              {sequence.map((s, i) => (
                <div key={i} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium">Step {s.step} · <span className="capitalize">{s.type.replace('_', ' ')}</span></span>
                    <Badge variant="secondary" className="font-normal">+{s.delayDays} day{s.delayDays === 1 ? '' : 's'}</Badge>
                  </div>
                  {s.subject && <p className="text-xs text-muted-foreground truncate">{s.subject}</p>}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground py-8 text-center">No follow-up sequence configured.</p>
          )}
        </SectionCard>

        <div className="lg:col-span-3">
          <SectionCard title="Leads" icon={Users}>
            {leads.length > 0 ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-11">Company</TableHead>
                      <TableHead className="h-11">Contact</TableHead>
                      <TableHead className="h-11">Status</TableHead>
                      <TableHead className="h-11 text-right">Score</TableHead>
                      <TableHead className="h-11">Last Contacted</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {leads.map((l) => (
                      <TableRow key={l.id} className="cursor-pointer" onClick={() => router.push(`/leads/${l.id}`)}>
                        <TableCell className="font-medium">{leadCompany(l)}</TableCell>
                        <TableCell className="text-muted-foreground">{leadContact(l)}</TableCell>
                        <TableCell><CampaignStatusBadge status={l.status} /></TableCell>
                        <TableCell className="text-right tabular-nums">{l.leadScore != null ? l.leadScore : '—'}</TableCell>
                        <TableCell className="text-muted-foreground">{fmtDate(l.lastContactedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                <Users className="h-8 w-8 mb-2 opacity-50" />
                <p className="text-sm">No leads assigned to this campaign yet.</p>
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </AppShell>
  );
}
