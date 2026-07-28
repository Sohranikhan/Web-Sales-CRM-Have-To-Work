'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { IntentBadge } from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Inbox, Mail, User, Building2, Clock, CheckCircle2, Sparkles, AlertTriangle,
  ChevronLeft, ChevronRight, CircleDot,
} from 'lucide-react';

/* Types --------------------------------------------------------------------- */

interface AiAnalysis {
  summary?: string;
  sentiment?: string;
  urgency?: string;
  meetingRequested?: boolean;
  budget?: string | null;
  timeline?: string | null;
  keyPoints?: string[];
}
interface ReplyRow {
  reply: {
    id: string; subject?: string; body: string; intent?: string;
    sentiment?: string; aiAnalysis?: AiAnalysis; suggestedResponse?: string;
    receivedAt: string; isHandled: boolean;
  };
  lead: { id: string; status?: string } | null;
  contact: { id: string; fullName: string; jobTitle?: string | null; email?: string | null } | null;
  company: { id: string; name: string } | null;
}
interface RepliesResponse { items: ReplyRow[]; total: number }

/* Constants ----------------------------------------------------------------- */

const PAGE_SIZE = 15;
const INTENT_OPTIONS = [
  { value: 'all', label: 'All intents' },
  { value: 'interested', label: 'Interested' },
  { value: 'meeting', label: 'Meeting Request' },
  { value: 'need_later', label: 'Need Later' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'wrong_contact', label: 'Wrong Contact' },
  { value: 'out_of_office', label: 'Out of Office' },
  { value: 'auto_reply', label: 'Auto Reply' },
];
const URGENCY_STYLE: Record<string, string> = {
  high: 'bg-red-500/10 text-red-600 border-red-500/20',
  medium: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  low: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
};
const SENTIMENT_STYLE: Record<string, string> = {
  positive: 'bg-green-500/10 text-green-600 border-green-500/20',
  neutral: 'bg-muted text-muted-foreground border-border',
  negative: 'bg-red-500/10 text-red-600 border-red-500/20',
};

/* Helpers ------------------------------------------------------------------- */

function fmtRelative(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 6e4);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
function fmtDateTime(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function initials(name?: string | null) {
  if (!name) return '??';
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '??';
}

/* Small presentational helpers --------------------------------------------- */

function AnalysisRow({ label, value }: { label: string; value?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
      <span className="text-sm text-foreground text-right truncate">{value || '—'}</span>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="divide-y divide-border/50">
      {[...Array(7)].map((_, i) => (
        <div key={i} className="flex gap-3 px-4 py-3.5">
          <Skeleton className="h-9 w-9 rounded-full shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="flex justify-between">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-3.5 w-12" />
            </div>
            <Skeleton className="h-3 w-40" />
            <div className="flex gap-2">
              <Skeleton className="h-5 w-24 rounded-full" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <Card className="border-border/60 shadow-sm">
      <CardHeader><Skeleton className="h-5 w-48" /></CardHeader>
      <CardContent className="space-y-4">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-4/6" />
        <Separator />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Separator />
        <Skeleton className="h-40 w-full rounded-lg" />
      </CardContent>
    </Card>
  );
}

/* Page ---------------------------------------------------------------------- */

export default function RepliesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [intent, setIntent] = useState('all');
  const [unhandledOnly, setUnhandledOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RepliesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [marking, setMarking] = useState(false);

  /* Fetch list ------------------------------------------------------------- */
  const fetchReplies = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (intent !== 'all') p.set('intent', intent);
      if (unhandledOnly) p.set('unhandled', 'true');
      const res = await fetch(`/api/replies?${p}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData({ items: [], total: 0 });
      toast.error('Failed to load replies. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, intent, unhandledOnly]);

  useEffect(() => { fetchReplies(); }, [fetchReplies]);

  /* Auto-select from ?id= query param -------------------------------------- */
  const items = data?.items ?? [];
  useEffect(() => {
    const qp = searchParams.get('id');
    if (qp) {
      setSelectedId(qp);
      return;
    }
    if (!selectedId && items.length > 0) setSelectedId(items[0].reply.id);
  }, [searchParams, items, selectedId]);

  const selected = useMemo(
    () => items.find((r) => r.reply.id === selectedId) ?? null,
    [items, selectedId]
  );

  /* Keep URL in sync with selection (light-touch, no refetch) -------------- */
  useEffect(() => {
    const qp = searchParams.get('id');
    if (selectedId && qp !== selectedId) {
      const next = new URLSearchParams(searchParams.toString());
      next.set('id', selectedId);
      router.replace(`/replies?${next.toString()}`, { scroll: false });
    }
  }, [selectedId, searchParams, router]);

  /* Mark as handled -------------------------------------------------------- */
  const handleMarkHandled = async () => {
    if (!selectedId) return;
    setMarking(true);
    try {
      const res = await fetch(`/api/replies/${selectedId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isHandled: true }),
      });
      if (!res.ok) throw new Error();
      setData((prev) => prev ? {
        ...prev,
        items: prev.items.map((r) => r.reply.id === selectedId ? { ...r, reply: { ...r.reply, isHandled: true } } : r),
      } : prev);
      toast.success('Reply marked as handled', { description: 'It will no longer appear under Unhandled Only.' });
    } catch {
      toast.error('Failed to update reply', { description: 'Please try again.' });
    } finally {
      setMarking(false);
    }
  };

  /* Derived ---------------------------------------------------------------- */
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = intent !== 'all' || unhandledOnly;
  const unhandledCount = items.filter((r) => !r.reply.isHandled).length;

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <Inbox className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Reply Inbox</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {loading ? 'Loading…' : `${total} repl${total === 1 ? 'y' : 'ies'}`}
                {unhandledCount > 0 && <span className="text-amber-600"> · {unhandledCount} unhandled</span>}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Select value={intent} onValueChange={(v) => { setIntent(v); setPage(1); setSelectedId(null); }}>
              <SelectTrigger className="w-[180px] bg-background"><SelectValue /></SelectTrigger>
              <SelectContent>
                {INTENT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-2">
              <Switch checked={unhandledOnly} onCheckedChange={(c) => { setUnhandledOnly(c); setPage(1); setSelectedId(null); }} />
              <span className="text-sm text-muted-foreground whitespace-nowrap">Unhandled Only</span>
            </div>
          </div>
        </div>

        {/* Two-column layout */}
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          {/* List column */}
          <Card className="border-border/60 shadow-sm flex flex-col max-h-[calc(100vh-220px)]">
            <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
              <span className="font-display text-sm font-semibold">Replies</span>
              {hasFilters && <Badge variant="secondary" className="text-xs font-normal">filtered</Badge>}
            </div>

            {loading ? (
              <ListSkeleton />
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60">
                  <Inbox className="h-6 w-6 text-muted-foreground/60" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold">
                  {hasFilters ? 'No replies match your filters' : 'No replies yet'}
                </h3>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  {hasFilters ? 'Try adjusting the intent filter or toggling off Unhandled Only.' : 'Replies from your campaigns will show up here automatically.'}
                </p>
              </div>
            ) : (
              <ScrollArea className="flex-1">
                <div className="divide-y divide-border/50">
                  {items.map((row) => {
                    const { reply, contact, company } = row;
                    const active = reply.id === selectedId;
                    return (
                      <button
                        key={reply.id}
                        onClick={() => setSelectedId(reply.id)}
                        className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${active ? 'bg-primary/5' : 'hover:bg-muted/40'}`}
                      >
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ring-1 ${active ? 'bg-primary text-primary-foreground ring-primary' : 'bg-muted text-muted-foreground ring-border/50'}`}>
                          {initials(contact?.fullName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-medium text-foreground">{contact?.fullName ?? 'Unknown'}</span>
                            <span className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                              <Clock className="h-3 w-3" />{fmtRelative(reply.receivedAt)}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted-foreground mt-0.5">{company?.name ?? 'Unknown company'}</p>
                          <p className="truncate text-sm text-foreground/80 mt-1">{reply.subject || '(no subject)'}</p>
                          <div className="flex items-center gap-2 mt-2">
                            {reply.intent && <IntentBadge intent={reply.intent} />}
                            {reply.isHandled ? (
                              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-medium gap-1">
                                <CheckCircle2 className="h-3 w-3" />Handled
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 font-medium gap-1">
                                <CircleDot className="h-3 w-3" />New
                              </Badge>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}

            {/* Pagination */}
            {!loading && items.length > 0 && (
              <div className="flex items-center justify-between border-t border-border/60 px-4 py-2.5">
                <p className="text-xs text-muted-foreground tabular-nums">
                  {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
                </p>
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-8 w-8 p-0">
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-8 w-8 p-0">
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Detail column */}
          {loading ? (
            <DetailSkeleton />
          ) : !selected ? (
            <Card className="border-border/60 shadow-sm">
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60">
                  <Mail className="h-7 w-7 text-muted-foreground/60" />
                </div>
                <h3 className="mt-5 font-display text-lg font-semibold">Select a reply</h3>
                <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                  Choose a reply from the list to view its full content and AI analysis.
                </p>
              </div>
            </Card>
          ) : (
            <ReplyDetail
              row={selected}
              marking={marking}
              onMarkHandled={handleMarkHandled}
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}

/* Detail panel ------------------------------------------------------------- */

function ReplyDetail({
  row, marking, onMarkHandled,
}: {
  row: ReplyRow;
  marking: boolean;
  onMarkHandled: () => void;
}) {
  const { reply, contact, company } = row;
  const analysis = reply.aiAnalysis;
  const sentiment = reply.sentiment || analysis?.sentiment;

  return (
    <Card className="border-border/60 shadow-sm">
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <CardTitle className="font-display text-lg leading-snug">{reply.subject || '(no subject)'}</CardTitle>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><User className="h-4 w-4" />{contact?.fullName ?? 'Unknown'}</span>
              {company?.name && <span className="flex items-center gap-1.5"><Building2 className="h-4 w-4" />{company.name}</span>}
              <span className="flex items-center gap-1.5"><Clock className="h-4 w-4" />{fmtDateTime(reply.receivedAt)}</span>
            </div>
            {contact?.email && <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground"><Mail className="h-4 w-4" />{contact.email}</p>}
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            {reply.intent && <IntentBadge intent={reply.intent} />}
            {reply.isHandled ? (
              <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-medium gap-1">
                <CheckCircle2 className="h-3 w-3" />Handled
              </Badge>
            ) : (
              <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/20 font-medium gap-1">
                <AlertTriangle className="h-3 w-3" />Awaiting action
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* Reply body */}
        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Reply Body</p>
          <div className="rounded-lg border border-border/60 bg-muted/20 p-4">
            <p className="whitespace-pre-wrap text-sm text-foreground leading-relaxed">{reply.body}</p>
          </div>
        </div>

        <Separator />

        {/* AI Analysis */}
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <p className="font-display text-sm font-semibold">AI Analysis</p>
          </div>

          {analysis?.summary && (
            <p className="mb-4 rounded-lg bg-primary/5 border border-primary/10 p-3 text-sm text-foreground/90 leading-relaxed">
              {analysis.summary}
            </p>
          )}

          <div className="rounded-lg border border-border/60 divide-y divide-border/40">
            <AnalysisRow label="Intent" value={reply.intent ? <IntentBadge intent={reply.intent} /> : '—'} />
            <AnalysisRow
              label="Sentiment"
              value={sentiment ? (
                <Badge variant="outline" className={`font-medium capitalize ${SENTIMENT_STYLE[sentiment] ?? ''}`}>{sentiment}</Badge>
              ) : '—'}
            />
            <AnalysisRow
              label="Urgency"
              value={analysis?.urgency ? (
                <Badge variant="outline" className={`font-medium capitalize ${URGENCY_STYLE[analysis.urgency] ?? ''}`}>{analysis.urgency}</Badge>
              ) : '—'}
            />
            <AnalysisRow
              label="Meeting Request"
              value={analysis?.meetingRequested != null ? (
                <span className={analysis.meetingRequested ? 'text-emerald-600 font-medium' : 'text-muted-foreground'}>
                  {analysis.meetingRequested ? 'Yes' : 'No'}
                </span>
              ) : '—'}
            />
            <AnalysisRow label="Budget" value={analysis?.budget ?? '—'} />
            <AnalysisRow label="Timeline" value={analysis?.timeline ?? '—'} />
          </div>

          {analysis?.keyPoints && analysis.keyPoints.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {analysis.keyPoints.map((k, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <CircleDot className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/60" />
                  <span>{k}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Suggested response */}
        {reply.suggestedResponse && (
          <>
            <Separator />
            <div>
              <div className="mb-2 flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <p className="font-display text-sm font-semibold">Suggested Response</p>
              </div>
              <Textarea
                defaultValue={reply.suggestedResponse}
                readOnly
                className="resize-none bg-muted/20 text-sm leading-relaxed"
                rows={7}
              />
            </div>
          </>
        )}

        {/* Action */}
        <div className="flex items-center gap-3 pt-1">
          <Button onClick={onMarkHandled} disabled={marking || reply.isHandled} className="gap-2 shadow-sm">
            {marking ? (
              <><div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />Marking…</>
            ) : reply.isHandled ? (
              <><CheckCircle2 className="h-4 w-4" />Handled</>
            ) : (
              <><CheckCircle2 className="h-4 w-4" />Mark as Handled</>
            )}
          </Button>
          {reply.isHandled && <span className="text-xs text-muted-foreground">This reply has been addressed.</span>}
        </div>
      </CardContent>
    </Card>
  );
}
