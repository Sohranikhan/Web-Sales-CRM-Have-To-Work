'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { LeadStatusBadge, ScoreBadge } from '@/components/badges';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select, SelectContent, SelectItem, SelectValue, SelectTrigger,
} from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Target, Search, Filter, ChevronLeft, ChevronRight, ExternalLink,
  Sparkles, Building2, Globe, Briefcase, Trophy, CircleDot, User, Clock, CalendarPlus, Plus,
} from 'lucide-react';

/* Types --------------------------------------------------------------------- */

interface LeadRow {
  lead: { id: string; status: string; leadScore: number; lastContactedAt: string | null; createdAt: string };
  company: { id: string; name: string; website: string; industry: string | null } | null;
  contact: { id: string; fullName: string; jobTitle: string | null; email: string | null } | null;
  campaign: { id: string; name: string } | null;
}
interface LeadsResponse { items: LeadRow[]; total: number }

/* Constants ----------------------------------------------------------------- */

const PAGE_SIZE = 20;
const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' }, { value: 'new', label: 'New' },
  { value: 'audited', label: 'Audited' }, { value: 'scored', label: 'Scored' },
  { value: 'enriched', label: 'Enriched' }, { value: 'queued', label: 'Queued' },
  { value: 'contacted', label: 'Contacted' }, { value: 'replied', label: 'Replied' },
  { value: 'interested', label: 'Interested' }, { value: 'meeting_booked', label: 'Meeting Booked' },
  { value: 'not_interested', label: 'Not Interested' }, { value: 'bounced', label: 'Bounced' },
  { value: 'unsubscribed', label: 'Unsubscribed' },
];

/* Helpers ------------------------------------------------------------------- */

function fmtDate(v: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function fmtRelative(v: string | null) {
  if (!v) return 'Never';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return 'Never';
  const days = Math.floor((Date.now() - d.getTime()) / 864e5);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return fmtDate(v);
}
function domainOf(url: string) {
  try { return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, ''); } catch { return url; }
}
function ColHead({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <Icon className="h-3.5 w-3.5 text-muted-foreground/70" />
      <span>{label}</span>
    </div>
  );
}

/* Page ---------------------------------------------------------------------- */

export default function LeadsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [minScore, setMinScore] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<LeadsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [collecting, setCollecting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch) p.set('search', debouncedSearch);
      if (status !== 'all') p.set('status', status);
      if (minScore) p.set('minScore', minScore);
      const res = await fetch(`/api/leads?${p}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData({ items: [], total: 0 });
      toast.error('Failed to load leads. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, minScore]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  const handleCollect = async () => {
    setCollecting(true);
    try {
      const res = await fetch('/api/leads/collect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (!res.ok) throw new Error();
      toast.success('Lead collection started', { description: 'The AI agent is searching for new prospects. Fresh leads will appear shortly.' });
      setTimeout(() => fetchLeads(), 1500);
    } catch {
      toast.error('Failed to start lead collection', { description: 'Please try again in a moment.' });
    } finally {
      setCollecting(false);
    }
  };

  const resetFilters = () => { setSearch(''); setStatus('all'); setMinScore(''); setPage(1); };

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = data?.items ?? [];
  const hasFilters = debouncedSearch !== '' || status !== 'all' || minScore !== '';

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <Target className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Leads</h1>
              <p className="text-sm text-muted-foreground mt-0.5">Discover, score, and manage your sales pipeline</p>
            </div>
          </div>
          <Button onClick={handleCollect} disabled={collecting} className="gap-2 shadow-sm">
            {collecting ? (
              <><div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />Collecting…</>
            ) : (
              <><Sparkles className="h-4 w-4" />Collect Leads</>
            )}
          </Button>
        </div>

        {/* Filters */}
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input placeholder="Search by company or website…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-background" />
              </div>
              <div className="flex items-center gap-2">
                <Filter className="h-4 w-4 text-muted-foreground hidden sm:block" />
                <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
                  <SelectTrigger className="w-[180px] bg-background"><SelectValue placeholder="Status" /></SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-muted-foreground hidden sm:block" />
                <Input type="number" min={0} max={100} placeholder="Min score" value={minScore} onChange={(e) => { setMinScore(e.target.value); setPage(1); }} className="w-[130px] bg-background" />
              </div>
              {hasFilters && <Button variant="ghost" size="sm" onClick={resetFilters} className="text-muted-foreground hover:text-foreground">Clear</Button>}
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="border-border/60 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-semibold">{loading ? 'Loading leads…' : `${total} lead${total === 1 ? '' : 's'}`}</h2>
              {hasFilters && !loading && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">filtered</span>}
            </div>
            {!loading && items.length > 0 && <span className="text-xs text-muted-foreground tabular-nums">{Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} of {total}</span>}
          </div>

          {loading ? (
            <Table>
              <TableHeader><TableRow className="hover:bg-transparent border-border/60">
                {['Company', 'Website', 'Industry', 'Score', 'Status', 'Contact', 'Last Contacted', 'Created', ''].map((h, i) => <TableHead key={i} className={i === 0 ? 'pl-5' : i === 8 ? 'pr-5 w-[44px]' : ''}>{h}</TableHead>)}
              </TableRow></TableHeader>
              <TableBody>
                {[...Array(8)].map((_, i) => (
                  <TableRow key={i} className="border-border/50">
                    <TableCell className="pl-5"><div className="flex items-center gap-3"><Skeleton className="h-9 w-9 rounded-lg" /><div className="space-y-1.5"><Skeleton className="h-3.5 w-32" /><Skeleton className="h-2.5 w-20" /></div></div></TableCell>
                    <TableCell><Skeleton className="h-3.5 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-20 rounded-md" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-12" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
                    <TableCell><div className="space-y-1.5"><Skeleton className="h-3.5 w-24" /><Skeleton className="h-2.5 w-16" /></div></TableCell>
                    <TableCell><Skeleton className="h-3.5 w-16" /></TableCell>
                    <TableCell><Skeleton className="h-3.5 w-20" /></TableCell>
                    <TableCell className="pr-5"><Skeleton className="h-4 w-4" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60"><Target className="h-7 w-7 text-muted-foreground/60" /></div>
              <h3 className="mt-5 font-display text-lg font-semibold">{hasFilters ? 'No leads match your filters' : 'No leads yet'}</h3>
              <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{hasFilters ? 'Try adjusting your search criteria or clearing filters to see more leads.' : 'Start by collecting leads — the AI agent will find prospects, audit their websites, and score them automatically.'}</p>
              <div className="mt-6">
                {hasFilters ? (
                  <Button variant="outline" onClick={resetFilters} className="gap-2"><Filter className="h-4 w-4" />Clear filters</Button>
                ) : (
                  <Button onClick={handleCollect} disabled={collecting} className="gap-2"><Plus className="h-4 w-4" />Collect your first leads</Button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader><TableRow className="hover:bg-transparent border-border/60">
                  <TableHead className="pl-5"><ColHead icon={Building2} label="Company" /></TableHead>
                  <TableHead><ColHead icon={Globe} label="Website" /></TableHead>
                  <TableHead><ColHead icon={Briefcase} label="Industry" /></TableHead>
                  <TableHead><ColHead icon={Trophy} label="Score" /></TableHead>
                  <TableHead><ColHead icon={CircleDot} label="Status" /></TableHead>
                  <TableHead><ColHead icon={User} label="Contact" /></TableHead>
                  <TableHead><ColHead icon={Clock} label="Last Contacted" /></TableHead>
                  <TableHead><ColHead icon={CalendarPlus} label="Created" /></TableHead>
                  <TableHead className="w-[44px] pr-5" />
                </TableRow></TableHeader>
                <TableBody>
                  {items.map((row) => {
                    const { lead, company, contact } = row;
                    return (
                      <TableRow key={lead.id} onClick={() => router.push(`/leads/${lead.id}`)} className="cursor-pointer group border-border/50 transition-colors hover:bg-muted/40">
                        <TableCell className="pl-5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground ring-1 ring-border/50"><Building2 className="h-4 w-4" /></div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-sm text-foreground">{company?.name ?? 'Unknown company'}</p>
                              {row.campaign && <p className="truncate text-xs text-muted-foreground">{row.campaign.name}</p>}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          {company?.website ? (
                            <a href={company.website.startsWith('http') ? company.website : `https://${company.website}`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary">
                              <span className="max-w-[160px] truncate">{domainOf(company.website)}</span>
                              <ExternalLink className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                            </a>
                          ) : <span className="text-sm text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell>
                          {company?.industry ? <span className="inline-flex items-center rounded-md bg-muted/60 px-2 py-1 text-xs font-medium text-muted-foreground capitalize">{company.industry}</span> : <span className="text-sm text-muted-foreground/50">—</span>}
                        </TableCell>
                        <TableCell><ScoreBadge score={lead.leadScore} /></TableCell>
                        <TableCell><LeadStatusBadge status={lead.status} /></TableCell>
                        <TableCell>
                          {contact ? (<div className="min-w-0"><p className="truncate text-sm font-medium text-foreground">{contact.fullName}</p>{contact.jobTitle && <p className="truncate text-xs text-muted-foreground">{contact.jobTitle}</p>}</div>) : <span className="text-sm text-muted-foreground/50">No contact yet</span>}
                        </TableCell>
                        <TableCell><span className="text-sm text-muted-foreground">{fmtRelative(lead.lastContactedAt)}</span></TableCell>
                        <TableCell><span className="text-sm text-muted-foreground tabular-nums">{fmtDate(lead.createdAt)}</span></TableCell>
                        <TableCell className="pr-5"><ChevronRight className="h-4 w-4 text-muted-foreground/40 transition-all group-hover:translate-x-0.5 group-hover:text-muted-foreground" /></TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {!loading && items.length > 0 && (
            <div className="flex items-center justify-between border-t border-border/60 px-5 py-3.5">
              <p className="text-xs text-muted-foreground tabular-nums">Page <span className="font-medium text-foreground">{page}</span> of <span className="font-medium text-foreground">{totalPages}</span></p>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="gap-1.5"><ChevronLeft className="h-4 w-4" />Prev</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="gap-1.5">Next<ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
