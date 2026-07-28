'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/app-shell';
import { ScoreBadge } from '@/components/badges';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Building2,
  Search,
  Globe,
  MapPin,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

interface Company {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  city: string | null;
  country: string | null;
  source: string | null;
  websiteScore: number | null;
  lastScanAt: string | null;
}

interface CompaniesResponse {
  items: Company[];
  total: number;
}

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 25;

const INDUSTRIES = [
  'Technology',
  'Finance',
  'Healthcare',
  'Manufacturing',
  'Retail',
  'Education',
  'Real Estate',
  'Construction',
  'Logistics',
  'Energy',
  'Media',
  'Hospitality',
  'Legal',
  'Consulting',
  'Non-profit',
] as const;

const SOURCES = [
  'website_scan',
  'linkedin',
  'apollo',
  'crunchbase',
  'manual',
  'import',
] as const;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function formatLocation(city: string | null, country: string | null): string | null {
  if (city && country) return `${city}, ${country}`;
  return city || country || null;
}

function formatRelativeDate(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return 'Never';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

function normalizeUrl(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith('http') ? url : `https://${url}`;
}

function displayDomain(url: string | null): string | null {
  if (!url) return null;
  return url.replace(/^https?:\/\//, '').replace(/\/$/, '');
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function CompaniesPage() {
  const router = useRouter();

  // Filters / pagination state
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState<string>('all');
  const [source, setSource] = useState<string>('all');
  const [minScore, setMinScore] = useState<string>('');
  const [page, setPage] = useState(0);

  // Data state
  const [data, setData] = useState<CompaniesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Debounce search input
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Reset to first page whenever a filter changes
  useEffect(() => {
    setPage(0);
  }, [debouncedSearch, industry, source, minScore]);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (industry !== 'all') params.set('industry', industry);
    if (source !== 'all') params.set('source', source);
    if (minScore.trim()) params.set('minScore', minScore.trim());
    params.set('page', String(page));
    params.set('pageSize', String(PAGE_SIZE));
    return params.toString();
  }, [debouncedSearch, industry, source, minScore, page]);

  const fetchCompanies = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/companies?${queryParams}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const json = (await res.json()) as CompaniesResponse;
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load companies');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [queryParams]);

  useEffect(() => {
    fetchCompanies();
  }, [fetchCompanies]);

  const total = data?.total ?? 0;
  const items = data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rangeStart = total === 0 ? 0 : page * PAGE_SIZE + 1;
  const rangeEnd = Math.min((page + 1) * PAGE_SIZE, total);

  const hasActiveFilters =
    debouncedSearch.trim() !== '' ||
    industry !== 'all' ||
    source !== 'all' ||
    minScore.trim() !== '';

  const resetFilters = () => {
    setSearch('');
    setIndustry('all');
    setSource('all');
    setMinScore('');
    setPage(0);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold">Companies</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Discover and manage prospect companies in your pipeline
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <Building2 className="w-4 h-4 text-primary" />
            <span className="text-sm font-medium tabular-nums">
              {total.toLocaleString()} total
            </span>
          </div>
        </div>

        {/* Filters */}
        <Card className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or website..."
                className="pl-9"
                aria-label="Search companies"
              />
            </div>

            {/* Industry filter */}
            <Select value={industry} onValueChange={setIndustry}>
              <SelectTrigger aria-label="Filter by industry">
                <SelectValue placeholder="Industry" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All industries</SelectItem>
                {INDUSTRIES.map((ind) => (
                  <SelectItem key={ind} value={ind.toLowerCase()}>
                    {ind}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Source filter */}
            <Select value={source} onValueChange={setSource}>
              <SelectTrigger aria-label="Filter by source">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sources</SelectItem>
                {SOURCES.map((src) => (
                  <SelectItem key={src} value={src}>
                    {src.replace(/_/g, ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Min score */}
            <Input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(e.target.value)}
              placeholder="Min score (0-100)"
              aria-label="Minimum website score"
            />
          </div>

          {hasActiveFilters && (
            <div className="flex items-center justify-end mt-3">
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Clear filters
              </Button>
            </div>
          )}
        </Card>

        {/* Table */}
        <Card className="p-0 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-11">Name</TableHead>
                <TableHead className="h-11">Website</TableHead>
                <TableHead className="h-11">Industry</TableHead>
                <TableHead className="h-11">Location</TableHead>
                <TableHead className="h-11">Source</TableHead>
                <TableHead className="h-11 text-right">Website Score</TableHead>
                <TableHead className="h-11">Last Scan</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {/* Loading skeletons */}
              {loading ? (
                Array.from({ length: 8 }).map((_, i) => (
                  <TableRow key={`skeleton-${i}`} className="hover:bg-transparent">
                    <TableCell>
                      <Skeleton className="h-4 w-40" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-32" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-24" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-28" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-5 w-24 rounded-full" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Skeleton className="h-6 w-12 ml-auto" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-20" />
                    </TableCell>
                  </TableRow>
                ))
              ) : error ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="h-40 text-center">
                    <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
                      <span className="text-destructive">{error}</span>
                      <Button variant="outline" size="sm" onClick={fetchCompanies}>
                        Retry
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : items.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={7} className="h-40 text-center">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <Building2 className="w-8 h-8 opacity-40" />
                      <div>
                        <p className="text-sm font-medium text-foreground">No companies found</p>
                        <p className="text-xs mt-0.5">
                          {hasActiveFilters
                            ? 'Try adjusting your filters or search query.'
                            : 'Companies will appear here once scans start finding prospects.'}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((company) => {
                  const domain = displayDomain(company.website);
                  const url = normalizeUrl(company.website);
                  const location = formatLocation(company.city, company.country);

                  return (
                    <TableRow
                      key={company.id}
                      className="cursor-pointer"
                      onClick={() => router.push(`/companies/${company.id}`)}
                    >
                      {/* Name */}
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 shrink-0 rounded-lg bg-primary/10 flex items-center justify-center">
                            <Building2 className="w-4 h-4 text-primary" />
                          </div>
                          <span className="truncate">{company.name}</span>
                        </div>
                      </TableCell>

                      {/* Website */}
                      <TableCell>
                        {domain ? (
                          <a
                            href={url ?? '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary transition-colors"
                          >
                            <Globe className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[180px]">{domain}</span>
                            <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                          </a>
                        ) : (
                          <span className="text-sm text-muted-foreground/60">—</span>
                        )}
                      </TableCell>

                      {/* Industry */}
                      <TableCell>
                        {company.industry ? (
                          <span className="text-sm capitalize">{company.industry}</span>
                        ) : (
                          <span className="text-sm text-muted-foreground/60">—</span>
                        )}
                      </TableCell>

                      {/* Location */}
                      <TableCell>
                        {location ? (
                          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
                            <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" />
                            <span className="truncate max-w-[160px]">{location}</span>
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground/60">—</span>
                        )}
                      </TableCell>

                      {/* Source */}
                      <TableCell>
                        {company.source ? (
                          <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium capitalize text-secondary-foreground">
                            {company.source.replace(/_/g, ' ')}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground/60">—</span>
                        )}
                      </TableCell>

                      {/* Website Score */}
                      <TableCell className="text-right">
                        {company.websiteScore != null ? (
                          <ScoreBadge score={company.websiteScore} />
                        ) : (
                          <span className="text-sm text-muted-foreground/60">—</span>
                        )}
                      </TableCell>

                      {/* Last Scan */}
                      <TableCell>
                        <span className="text-sm text-muted-foreground whitespace-nowrap">
                          {formatRelativeDate(company.lastScanAt)}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </Card>

        {/* Pagination */}
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            {loading ? (
              <span className="inline-flex items-center gap-2">
                <Skeleton className="h-4 w-32" />
              </span>
            ) : total === 0 ? (
              'No results'
            ) : (
              <>
                Showing <span className="font-medium text-foreground tabular-nums">{rangeStart}</span>
                {'–'}
                <span className="font-medium text-foreground tabular-nums">{rangeEnd}</span> of{' '}
                <span className="font-medium text-foreground tabular-nums">{total.toLocaleString()}</span>
              </>
            )}
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={loading || page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>
            <span className="text-sm text-muted-foreground tabular-nums px-1">
              {page + 1} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={loading || page >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
