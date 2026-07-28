'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { CampaignStatusBadge } from '@/components/badges';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Mail, Plus, Search, Users, Clock, Send, Target, Settings, ChevronLeft, ChevronRight } from 'lucide-react';

interface Campaign {
  id: string;
  name: string;
  description: string | null;
  status: string;
  maxDailyEmails: number;
  emailsSentToday: number;
  sendingHoursStart: string;
  sendingHoursEnd: string;
  targetIndustries: string[];
  fromName: string;
  fromEmail: string;
  createdAt: string;
}
interface CampaignsResponse { items: Campaign[]; total: number }
interface NewCampaignForm {
  name: string; description: string; fromName: string; fromEmail: string;
  maxDailyEmails: string; sendingHoursStart: string; sendingHoursEnd: string;
}

const PAGE_SIZE = 9;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' }, { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' }, { value: 'archived', label: 'Archived' },
];
const EMPTY_FORM: NewCampaignForm = {
  name: '', description: '', fromName: '', fromEmail: '',
  maxDailyEmails: '50', sendingHoursStart: '09:00', sendingHoursEnd: '17:00',
};

function fmtTime(v: string) {
  if (!v) return '—';
  const [hStr, mStr] = v.split(':');
  const h = Number(hStr); const m = Number(mStr ?? 0);
  if (Number.isNaN(h) || Number.isNaN(m)) return v;
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

export default function CampaignsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<CampaignsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<NewCampaignForm>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
      if (status !== 'all') params.set('status', status);
      const res = await fetch(`/api/campaigns?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      setData(await res.json());
    } catch {
      setData({ items: [], total: 0 });
      toast.error('Failed to load campaigns. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status]);

  useEffect(() => { fetchCampaigns(); }, [fetchCampaigns]);

  const updateField = <K extends keyof NewCampaignForm>(key: K, value: NewCampaignForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const openNewDialog = () => { setForm(EMPTY_FORM); setDialogOpen(true); };

  const handleCreate = async () => {
    if (!form.name.trim()) { toast.error('Campaign name is required.'); return; }
    if (!form.fromEmail.trim()) { toast.error('From email is required.'); return; }
    setSubmitting(true);
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name.trim(),
          description: form.description.trim() || null,
          fromName: form.fromName.trim() || null,
          fromEmail: form.fromEmail.trim(),
          maxDailyEmails: Number(form.maxDailyEmails) || 50,
          sendingHoursStart: form.sendingHoursStart,
          sendingHoursEnd: form.sendingHoursEnd,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || `Request failed (${res.status})`);
      }
      const created = await res.json();
      toast.success('Campaign created', { description: `${form.name.trim()} is ready to configure.` });
      setDialogOpen(false);
      router.push(`/campaigns/${created.id ?? created.campaign?.id}`);
    } catch (err) {
      toast.error('Failed to create campaign', { description: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const total = data?.total ?? 0;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min((page + 1) * PAGE_SIZE, total);
  const hasFilters = debouncedSearch.trim() !== '' || status !== 'all';
  const resetFilters = () => { setSearch(''); setStatus('all'); setPage(0); };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <Mail className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Campaigns</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">Launch and manage your AI outbound email sequences</p>
            </div>
          </div>
          <Button onClick={openNewDialog} className="gap-2 shadow-sm">
            <Plus className="h-4 w-4" />New Campaign
          </Button>
        </div>

        {/* Filters */}
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search campaigns…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-background" aria-label="Search campaigns" />
              </div>
              <div className="flex items-center gap-2">
                <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
                  <SelectTrigger className="w-[180px] bg-background" aria-label="Filter by status">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                {hasFilters && (
                  <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground hover:text-foreground">Clear</Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Result summary */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-sm font-semibold">
              {loading ? 'Loading campaigns…' : `${total} campaign${total === 1 ? '' : 's'}`}
            </h2>
            {hasFilters && !loading && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">filtered</span>}
          </div>
          {!loading && items.length > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">{rangeStart}–{rangeEnd} of {total}</span>
          )}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Card key={i} className="border-border/60 shadow-sm">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-24" /></div>
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" />
                  <div className="space-y-2 pt-1">
                    <Skeleton className="h-2 w-full rounded-full" />
                    <div className="flex justify-between"><Skeleton className="h-3 w-16" /><Skeleton className="h-3 w-16" /></div>
                  </div>
                  <div className="flex gap-2 pt-1"><Skeleton className="h-5 w-20 rounded-full" /><Skeleton className="h-5 w-20 rounded-full" /></div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card className="border-border/60 shadow-sm">
            <CardContent className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60">
                <Mail className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">
                {hasFilters ? 'No campaigns match your filters' : 'No campaigns yet'}
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                {hasFilters
                  ? 'Try adjusting your search or clearing filters to see more campaigns.'
                  : 'Create your first campaign to start sending AI-personalized outbound emails.'}
              </p>
              <div className="mt-6">
                {hasFilters ? (
                  <Button variant="outline" onClick={resetFilters} className="gap-2"><Search className="h-4 w-4" />Clear filters</Button>
                ) : (
                  <Button onClick={openNewDialog} className="gap-2"><Plus className="h-4 w-4" />Create campaign</Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {items.map((c) => {
              const sentPct = c.maxDailyEmails > 0
                ? Math.min(100, Math.round((c.emailsSentToday / c.maxDailyEmails) * 100)) : 0;
              return (
                <Card key={c.id} onClick={() => router.push(`/campaigns/${c.id}`)}
                  className="group cursor-pointer border-border/60 shadow-sm transition-all hover:shadow-md hover:border-primary/30">
                  <CardContent className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-semibold text-foreground">{c.name}</h3>
                        {c.fromName && <p className="mt-0.5 truncate text-xs text-muted-foreground">from {c.fromName} · {c.fromEmail}</p>}
                      </div>
                      <CampaignStatusBadge status={c.status} />
                    </div>

                    <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">
                      {c.description || 'No description provided.'}
                    </p>

                    <div className="mt-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-muted-foreground"><Send className="h-3.5 w-3.5" />Today</span>
                        <span className="tabular-nums text-muted-foreground">{c.emailsSentToday} / {c.maxDailyEmails}</span>
                      </div>
                      <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${sentPct}%` }} />
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                        <span className="truncate">{fmtTime(c.sendingHoursStart)}–{fmtTime(c.sendingHoursEnd)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Settings className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70" />
                        <span className="truncate">{c.maxDailyEmails}/day limit</span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-muted-foreground/70" />
                      {c.targetIndustries?.length ? (
                        <>
                          {c.targetIndustries.slice(0, 4).map((ind) => (
                            <Badge key={ind} variant="secondary" className="bg-secondary/60 text-xs font-normal capitalize">{ind}</Badge>
                          ))}
                          {c.targetIndustries.length > 4 && (
                            <Badge variant="outline" className="text-xs font-normal">+{c.targetIndustries.length - 4}</Badge>
                          )}
                        </>
                      ) : <span className="text-xs text-muted-foreground/60">No targeting set</span>}
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-border/60 pt-4">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="h-3.5 w-3.5" />Sequences</span>
                      <span className="text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">Manage →</span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && items.length > 0 && (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              Showing <span className="font-medium text-foreground tabular-nums">{rangeStart}</span>–
              <span className="font-medium text-foreground tabular-nums">{rangeEnd}</span> of{' '}
              <span className="font-medium text-foreground tabular-nums">{total}</span>
            </p>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={loading || page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))} className="gap-1.5">
                <ChevronLeft className="h-4 w-4" />Previous
              </Button>
              <span className="px-1 text-sm text-muted-foreground tabular-nums">{page + 1} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={loading || page >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} className="gap-1.5">
                Next<ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* New Campaign Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="font-display">New Campaign</DialogTitle>
            <DialogDescription>Set up the basics — you can refine targeting and sequences after creating.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label htmlFor="camp-name">Name</Label>
              <Input id="camp-name" placeholder="Q3 SaaS outreach" value={form.name} onChange={(e) => updateField('name', e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="camp-desc">Description</Label>
              <Textarea id="camp-desc" placeholder="Brief summary of who you're targeting and the goal…" value={form.description}
                onChange={(e) => updateField('description', e.target.value)} rows={3} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="camp-fromName">From name</Label>
                <Input id="camp-fromName" placeholder="Jane Doe" value={form.fromName} onChange={(e) => updateField('fromName', e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="camp-fromEmail">From email</Label>
                <Input id="camp-fromEmail" type="email" placeholder="jane@company.com" value={form.fromEmail}
                  onChange={(e) => updateField('fromEmail', e.target.value)} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="camp-max">Max daily emails</Label>
              <Input id="camp-max" type="number" min={1} max={500} value={form.maxDailyEmails}
                onChange={(e) => updateField('maxDailyEmails', e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="camp-start">Sending hours start</Label>
                <Input id="camp-start" type="time" value={form.sendingHoursStart}
                  onChange={(e) => updateField('sendingHoursStart', e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="camp-end">Sending hours end</Label>
                <Input id="camp-end" type="time" value={form.sendingHoursEnd}
                  onChange={(e) => updateField('sendingHoursEnd', e.target.value)} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>Cancel</Button>
            <Button onClick={handleCreate} disabled={submitting} className="gap-2">
              {submitting ? (
                <><div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />Creating…</>
              ) : (
                <><Plus className="h-4 w-4" />Create campaign</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
