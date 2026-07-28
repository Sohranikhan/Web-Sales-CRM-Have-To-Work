'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  FileSearch,
  Search,
  Globe,
  Shield,
  Zap,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Server,
} from 'lucide-react';

function SimpleProgress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={`w-full bg-muted rounded-full overflow-hidden ${className || 'h-2'}`}>
      <div className="h-full bg-primary rounded-full transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

interface Company {
  id: string; name: string; website: string | null; industry: string | null; websiteScore: number | null;
}
interface SecurityHeader { header: string; status: 'present' | 'missing' | 'weak'; value?: string; }
interface AuditIssue { category: string; severity: 'critical' | 'warning' | 'info'; title: string; description: string; }
interface BrokenLink { url: string; statusCode: number; context: string; }
interface Audit {
  id: string; companyId: string; auditDate: string; techStack: string[] | null; cms: string | null;
  hosting: string | null; framework: string | null; hasSsl: boolean | null; sslExpiry: string | null;
  performanceScore: number | null; accessibilityScore: number | null; bestPracticesScore: number | null;
  seoScore: number | null; brokenLinks: BrokenLink[] | null; hasForms: boolean | null; hasCta: boolean | null;
  securityHeaders: SecurityHeader[] | null; aiSummary: string | null; overallScore: number | null;
  issues: AuditIssue[] | null; createdAt: string;
}

const SEVERITY_STYLES: Record<string, { badge: string; icon: React.ElementType }> = {
  critical: { badge: 'bg-destructive/10 text-destructive border-destructive/20', icon: XCircle },
  warning: { badge: 'bg-warning/10 text-warning border-warning/20', icon: AlertTriangle },
  info: { badge: 'bg-primary/10 text-primary border-primary/20', icon: CheckCircle2 },
};

const scoreColor = (s: number) => (s >= 80 ? 'hsl(var(--success))' : s >= 50 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))');
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const domainOf = (url: string | null) => (url ? url.replace(/^https?:\/\//, '').replace(/\/$/, '') : '');
const hdrBadge = (st: string) => st === 'present' ? 'bg-success/10 text-success border-success/20' : st === 'missing' ? 'bg-destructive/10 text-destructive border-destructive/20' : 'bg-warning/10 text-warning border-warning/20';

export default function AuditsPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companiesLoading, setCompaniesLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [audits, setAudits] = useState<Audit[]>([]);
  const [auditsLoading, setAuditsLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setCompaniesLoading(true);
    const params = new URLSearchParams({ limit: '100' });
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    fetch(`/api/companies?${params}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        setCompanies(d.items ?? []);
        if (!selectedId && (d.items ?? []).length > 0) setSelectedId(d.items[0].id);
      })
      .catch(() => toast.error('Failed to load companies'))
      .finally(() => setCompaniesLoading(false));
  }, [debouncedSearch]);

  const fetchAudits = useCallback(async (companyId: string) => {
    setAuditsLoading(true);
    try {
      const res = await fetch(`/api/audits?companyId=${companyId}`, { cache: 'no-store' });
      const json = await res.json();
      setAudits(json.items ?? []);
    } catch {
      toast.error('Failed to load audits');
      setAudits([]);
    } finally {
      setAuditsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) fetchAudits(selectedId);
    else setAudits([]);
  }, [selectedId, fetchAudits]);

  const selectedCompany = useMemo(() => companies.find((c) => c.id === selectedId) ?? null, [companies, selectedId]);
  const latestAudit = audits[0] ?? null;

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold">Website Audits</h1>
          <p className="text-sm text-muted-foreground mt-1">AI-powered technical audits of prospect websites</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
          <Card className="p-0 overflow-hidden flex flex-col max-h-[calc(100vh-220px)]">
            <div className="p-4 border-b border-border relative">
              <Search className="absolute left-7 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search companies..." className="pl-9" />
            </div>
            <ScrollArea className="flex-1">
              {companiesLoading ? (
                <div className="p-3 space-y-2">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-md" />)}</div>
              ) : companies.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">No companies found</div>
              ) : (
                <div className="divide-y divide-border">
                  {companies.map((c) => (
                    <button key={c.id} onClick={() => setSelectedId(c.id)}
                      className={`w-full text-left p-3 transition-colors hover:bg-muted/50 ${selectedId === c.id ? 'bg-primary/5 border-l-2 border-primary' : ''}`}
                    >
                      <p className="text-sm font-medium truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{domainOf(c.website)}</p>
                      {c.industry && <Badge variant="outline" className="mt-1 text-[10px] capitalize">{c.industry}</Badge>}
                    </button>
                  ))}
                </div>
              )}
            </ScrollArea>
          </Card>

          <div className="space-y-6">
            {!selectedCompany ? (
              <Card className="p-12 text-center">
                <FileSearch className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">Select a company to view its audit reports</p>
              </Card>
            ) : auditsLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-48 w-full rounded-xl" />
                <Skeleton className="h-48 w-full rounded-xl" />
              </div>
            ) : !latestAudit ? (
              <Card className="p-12 text-center">
                <Globe className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm text-muted-foreground">No audits yet for {selectedCompany.name}</p>
              </Card>
            ) : (
              <AuditDetail company={selectedCompany} audit={latestAudit} auditCount={audits.length} />
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function AuditDetail({ company, audit, auditCount }: { company: Company; audit: Audit; auditCount: number }) {
  const techStack = audit.techStack ?? [];
  const securityHeaders = audit.securityHeaders ?? [];
  const issues = audit.issues ?? [];
  const brokenLinks = audit.brokenLinks ?? [];
  const scores = [
    ['Performance', audit.performanceScore], ['SEO', audit.seoScore], ['Accessibility', audit.accessibilityScore], ['Best Practices', audit.bestPracticesScore],
  ] as const;

  return (
    <>
      <Card className="p-5">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold">{company.name}</h2>
            <a href={company.website ?? '#'} target="_blank" rel="noreferrer" className="text-sm text-primary hover:underline flex items-center gap-1">
              <Globe className="w-3.5 h-3.5" />
              {domainOf(company.website)}
            </a>
            <p className="text-xs text-muted-foreground mt-1">Audited {fmtDate(audit.auditDate)} - {auditCount} audit{auditCount !== 1 ? 's' : ''}</p>
          </div>
          {audit.overallScore != null && (
            <div className="text-right">
              <p className="text-3xl font-display font-bold" style={{ color: scoreColor(audit.overallScore) }}>{audit.overallScore}</p>
              <p className="text-xs text-muted-foreground">Overall Score</p>
            </div>
          )}
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-5 h-5 text-accent" />
          <h3 className="font-display font-semibold">Lighthouse Scores</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {scores.map(([label, value]) => (
            <div key={label}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm text-muted-foreground">{label}</span>
                <span className="text-sm font-bold tabular-nums" style={{ color: scoreColor(value ?? 0) }}>{value ?? '—'}</span>
              </div>
              <SimpleProgress value={value ?? 0} className="h-2" />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Server className="w-4 h-4 text-primary" />
            <h3 className="font-display font-semibold text-sm">Tech Stack</h3>
          </div>
          {techStack.length > 0 ? (
            <div className="flex flex-wrap gap-2">{techStack.map((t, i) => <Badge key={i} variant="outline" className="bg-primary/5">{t}</Badge>)}</div>
          ) : (
            <p className="text-sm text-muted-foreground">No technologies detected</p>
          )}
          <Separator className="my-4" />
          <div className="grid grid-cols-2 gap-3 text-sm">
            <InfoRow label="CMS" value={audit.cms} />
            <InfoRow label="Hosting" value={audit.hosting} />
            <InfoRow label="Framework" value={audit.framework} />
            <InfoRow label="Broken Links" value={String(brokenLinks.length)} icon={AlertTriangle} />
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <Shield className="w-4 h-4 text-success" />
            <h3 className="font-display font-semibold text-sm">Status Checks</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <StatusCheck label="SSL Certificate" ok={audit.hasSsl} detail={audit.sslExpiry ? `Exp ${fmtDate(audit.sslExpiry)}` : undefined} />
            <StatusCheck label="CTA Present" ok={audit.hasCta} />
            <StatusCheck label="Forms Present" ok={audit.hasForms} />
            <StatusCheck label="Broken Links" ok={brokenLinks.length === 0} detail={brokenLinks.length > 0 ? `${brokenLinks.length} found` : 'None'} />
          </div>
          <Separator className="my-4" />
          <div>
            <p className="text-xs text-muted-foreground mb-2">Security Headers</p>
            {securityHeaders.length > 0 ? (
              <div className="space-y-1.5">
                {securityHeaders.slice(0, 6).map((h, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="font-mono text-muted-foreground">{h.header}</span>
                    <Badge variant="outline" className={hdrBadge(h.status)}>{h.status}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No security header data</p>
            )}
          </div>
        </Card>
      </div>

      {audit.aiSummary && (
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-3">
            <FileSearch className="w-4 h-4 text-primary" />
            <h3 className="font-display font-semibold text-sm">AI Summary</h3>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">{audit.aiSummary}</p>
        </Card>
      )}

      <Card className="p-5">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-4 h-4 text-warning" />
          <h3 className="font-display font-semibold text-sm">Issues ({issues.length})</h3>
        </div>
        {issues.length > 0 ? (
          <div className="space-y-2">
            {issues.map((iss, i) => {
              const style = SEVERITY_STYLES[iss.severity] ?? SEVERITY_STYLES.info;
              const Icon = style.icon;
              return (
                <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
                  <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.badge}`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">{iss.title}</span>
                      <Badge variant="outline" className={style.badge}>{iss.severity}</Badge>
                      <Badge variant="outline" className="text-[10px]">{iss.category}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">{iss.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No issues detected</p>
        )}
      </Card>
    </>
  );
}

function InfoRow({ label, value, icon: Icon }: { label: string; value: string | null; icon?: React.ElementType }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-medium flex items-center gap-1">
        {Icon && <Icon className="w-3.5 h-3.5 text-muted-foreground" />}
        {value || '—'}
      </p>
    </div>
  );
}

function StatusCheck({ label, ok, detail }: { label: string; ok: boolean | null; detail?: string }) {
  const Icon = ok === null ? Clock : ok ? CheckCircle2 : XCircle;
  const color = ok === null ? 'text-muted-foreground' : ok ? 'text-success' : 'text-destructive';
  return (
    <div className="flex items-center gap-2">
      <Icon className={`w-4 h-4 ${color}`} />
      <div>
        <p className="text-sm font-medium">{label}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </div>
    </div>
  );
}
