'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { VerificationBadge } from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Users,
  Search,
  Shield,
  Star,
  Mail,
  Linkedin,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

/* Types --------------------------------------------------------------------- */

interface Contact {
  id: string;
  fullName: string;
  jobTitle: string | null;
  email: string | null;
  linkedin: string | null;
  verificationStatus: string;
  confidenceScore: number;
  isDecisionMaker: boolean;
  companyId: string | null;
  company?: { id: string; name: string } | null;
}

interface ContactsResponse {
  items: Contact[];
  total: number;
}

/* Constants ----------------------------------------------------------------- */

const PAGE_SIZE = 20;

/* Helpers ------------------------------------------------------------------- */

function scoreColor(score: number) {
  if (score >= 70) return 'text-green-600';
  if (score >= 40) return 'text-amber-600';
  return 'text-muted-foreground';
}

function scoreBg(score: number) {
  if (score >= 70) return 'bg-green-500/10 text-green-600 border-green-500/20';
  if (score >= 40) return 'bg-amber-500/10 text-amber-600 border-amber-500/20';
  return 'bg-muted/60 text-muted-foreground border-border/60';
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

export default function ContactsPage() {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [decisionMakersOnly, setDecisionMakersOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ContactsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(search); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (debouncedSearch) p.set('search', debouncedSearch);
      if (decisionMakersOnly) p.set('decisionMakers', 'true');
      const res = await fetch(`/api/contacts?${p}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData({ items: [], total: 0 });
      toast.error('Failed to load contacts. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, decisionMakersOnly]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = data?.items ?? [];
  const hasFilters = debouncedSearch !== '' || decisionMakersOnly;

  const resetFilters = () => {
    setSearch('');
    setDecisionMakersOnly(false);
    setPage(1);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
            <Users className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">Contacts</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Browse and verify your enriched contact database</p>
          </div>
        </div>

        {/* Filters */}
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, title, or email…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 bg-background"
                />
              </div>

              <div className="flex items-center gap-3 rounded-md border border-border/60 bg-background px-3 py-2">
                <Star className="h-4 w-4 text-amber-500" />
                <div className="flex items-center gap-2">
                  <Switch
                    checked={decisionMakersOnly}
                    onCheckedChange={(v) => { setDecisionMakersOnly(v); setPage(1); }}
                    aria-label="Decision makers only"
                  />
                  <span className="text-sm font-medium text-foreground whitespace-nowrap">Decision Makers Only</span>
                </div>
              </div>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Clear
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="border-border/60 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-semibold">
                {loading ? 'Loading contacts…' : `${total} contact${total === 1 ? '' : 's'}`}
              </h2>
              {hasFilters && !loading && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">filtered</span>
              )}
            </div>
            {!loading && items.length > 0 && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} of {total}
              </span>
            )}
          </div>

          {loading ? (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/60">
                  {['Name', 'Job Title', 'Email', 'Company', 'Verification', 'Score', 'DM'].map((h, i) => (
                    <TableHead key={i} className={i === 0 ? 'pl-5' : i === 6 ? 'pr-5' : ''}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...Array(8)].map((_, i) => (
                  <TableRow key={i} className="border-border/50">
                    <TableCell className="pl-5">
                      <div className="flex items-center gap-3">
                        <Skeleton className="h-9 w-9 rounded-full" />
                        <Skeleton className="h-3.5 w-32" />
                      </div>
                    </TableCell>
                    <TableCell><Skeleton className="h-3.5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-3.5 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-3.5 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-12 rounded-md" /></TableCell>
                    <TableCell className="pr-5"><Skeleton className="h-4 w-4" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60">
                <Users className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">
                {hasFilters ? 'No contacts match your filters' : 'No contacts yet'}
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                {hasFilters
                  ? 'Try adjusting your search or clearing filters to see more contacts.'
                  : 'Contacts will appear here once leads are enriched by the AI agent.'}
              </p>
              {hasFilters && (
                <div className="mt-6">
                  <Button variant="outline" onClick={resetFilters} className="gap-2">
                    <Search className="h-4 w-4" />
                    Clear filters
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-border/60">
                    <TableHead className="pl-5"><ColHead icon={Users} label="Name" /></TableHead>
                    <TableHead><ColHead icon={Shield} label="Job Title" /></TableHead>
                    <TableHead><ColHead icon={Mail} label="Email" /></TableHead>
                    <TableHead><ColHead icon={Users} label="Company" /></TableHead>
                    <TableHead><ColHead icon={Shield} label="Verification" /></TableHead>
                    <TableHead><ColHead icon={Star} label="Confidence" /></TableHead>
                    <TableHead className="pr-5"><ColHead icon={Star} label="Decision Maker" /></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((contact) => (
                    <TableRow key={contact.id} className="border-border/50 transition-colors hover:bg-muted/40">
                      <TableCell className="pl-5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary ring-1 ring-primary/20">
                            {contact.fullName.charAt(0).toUpperCase()}
                          </div>
                          <span className="truncate text-sm font-medium text-foreground">{contact.fullName}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">{contact.jobTitle ?? '—'}</span>
                      </TableCell>
                      <TableCell>
                        {contact.email ? (
                          <a
                            href={`mailto:${contact.email}`}
                            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0" />
                            <span className="max-w-[200px] truncate">{contact.email}</span>
                          </a>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {contact.company?.name ?? '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <VerificationBadge status={contact.verificationStatus} />
                      </TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${scoreBg(contact.confidenceScore)}`}>
                          {contact.confidenceScore}
                        </span>
                      </TableCell>
                      <TableCell className="pr-5">
                        {contact.isDecisionMaker ? (
                          <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600 border-amber-500/20">
                            <Star className="h-3 w-3 fill-current" />
                            Yes
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground/50">No</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination */}
          {!loading && items.length > 0 && (
            <div className="flex items-center justify-between border-t border-border/60 px-5 py-3.5">
              <p className="text-xs text-muted-foreground tabular-nums">
                Page <span className="font-medium text-foreground">{page}</span> of{' '}
                <span className="font-medium text-foreground">{totalPages}</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="gap-1.5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="gap-1.5"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
