'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft, Building2, Globe, MapPin, Users, FileSearch, Zap,
  Mail, Phone, Linkedin, ExternalLink, Calendar, Shield, Trash2,
} from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { LeadStatusBadge, ScoreBadge, VerificationBadge } from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

/* ----------------------------- types ----------------------------- */
interface Company {
  id: string; name: string; website: string | null; industry: string | null;
  description: string | null; city: string | null; country: string | null;
  source: string | null; websiteScore: number | null; lastScanAt: string | null;
  technologies?: string[] | null;
}
interface Contact {
  id: string; fullName: string; jobTitle: string | null; email: string | null;
  phone: string | null; linkedin: string | null; verificationStatus: string;
  isDecisionMaker: boolean | null;
}
interface AuditIssue { category: string; severity: 'critical' | 'warning' | 'info'; title: string; description: string }
interface Audit {
  id: string; auditDate: string; techStack: string[] | null; aiSummary: string | null;
  overallScore: number | null; performanceScore: number | null; seoScore: number | null;
  accessibilityScore: number | null; issues: AuditIssue[] | null; createdAt: string;
}
interface CompanyLead { id: string; status: string; leadScore: number; createdAt: string }
interface CompanyData { company: Company | null; contacts: Contact[]; audits: Audit[]; leads: CompanyLead[] }

/* --------------------------- helpers ----------------------------- */
const fmtDate = (v?: string | null) => { try { return v ? new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'; } catch { return '—'; } };
const fmtDateTime = (v?: string | null) => { try { return v ? new Date(v).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; } catch { return '—'; } };
const normalizeUrl = (url: string | null) => !url ? null : url.startsWith('http') ? url : `https://${url}`;
const displayDomain = (url: string | null) => !url ? null : url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const sourceLabel: Record<string, string> = { google_maps: 'Google Maps', google_search: 'Google Search', apollo: 'Apollo', manual: 'Manual', import: 'Import', referral: 'Referral' };
const severityStyle: Record<string, string> = {
  critical: 'text-destructive bg-destructive/10 border-destructive/20',
  warning: 'text-warning bg-warning/10 border-warning/20',
  info: 'text-muted-foreground bg-muted/40 border-border',
};

/* --------------------------- subviews ---------------------------- */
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

function SectionCard({ title, icon: Icon, action, children }: { title: string; icon: React.ElementType; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-base font-display flex items-center gap-2"><Icon className="h-4 w-4 text-muted-foreground" />{title}</CardTitle>
          {action}
        </div>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function EmptyState({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
      <Icon className="h-8 w-8 mb-2 opacity-50" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>
  );
}

/* ----------------------------- page ------------------------------ */
export default function CompanyDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id ?? '');

  const [data, setData] = useState<CompanyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/companies/${id}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load company');
      setData(await res.json());
    } catch {
      toast.error('Failed to load company details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { if (id) load(); }, [id, load]);

  async function triggerAudit() {
    setTriggering(true);
    try {
      const res = await fetch('/api/audits', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyId: id }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || 'Failed to trigger audit');
      }
      toast.success('Audit triggered', { description: 'The website audit has been queued and will appear shortly.' });
      load();
    } catch (err) {
      toast.error('Failed to trigger audit', { description: err instanceof Error ? err.message : 'Please try again.' });
    } finally {
      setTriggering(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/companies/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Company deleted');
      router.push('/companies');
    } catch {
      toast.error('Failed to delete company');
      setDeleting(false);
    }
  }

  if (loading) return <AppShell><Spinner /></AppShell>;

  if (!data?.company) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <p className="text-muted-foreground">Company not found.</p>
          <Button variant="outline" onClick={() => router.push('/companies')}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Companies
          </Button>
        </div>
      </AppShell>
    );
  }

  const { company, contacts, audits, leads } = data;
  const website = normalizeUrl(company.website);
  const domain = displayDomain(company.website);
  const latestAudit = audits.length > 0 ? audits[0] : null;
  const techStack = latestAudit?.techStack || company.technologies || [];
  const auditIssues = latestAudit?.issues || [];

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col gap-4 mb-6">
        <Button variant="ghost" size="sm" className="w-fit -ml-2 text-muted-foreground" onClick={() => router.push('/companies')}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Companies
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20 shrink-0">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight truncate">{company.name}</h1>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  {company.source && (
                    <Badge variant="outline" className="font-normal capitalize">
                      <Shield className="h-3 w-3 mr-1" />{sourceLabel[company.source] || company.source.replace(/_/g, ' ')}
                    </Badge>
                  )}
                  {company.industry && <Badge variant="secondary" className="font-normal">{company.industry}</Badge>}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-muted-foreground">
              {website && (
                <a href={website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                  <Globe className="h-4 w-4" />{domain}<ExternalLink className="h-3 w-3" />
                </a>
              )}
              {(company.city || company.country) && (
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4" />{[company.city, company.country].filter(Boolean).join(', ')}</span>
              )}
            </div>
          </div>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive shrink-0">
                <Trash2 className="h-4 w-4 mr-1" /> Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this company?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently remove the company and all its associated data (contacts, audits, leads). This cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                  {deleting ? 'Deleting…' : 'Delete'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Contacts */}
        <SectionCard title={`Contacts · ${contacts.length}`} icon={Users}>
          {contacts.length > 0 ? (
            <ScrollArea className="h-80 pr-4">
              <div className="space-y-3">
                {contacts.map((c) => (
                  <div key={c.id} className="rounded-lg border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{c.fullName}</p>
                        {c.jobTitle && <p className="text-xs text-muted-foreground truncate">{c.jobTitle}</p>}
                      </div>
                      {c.isDecisionMaker && (
                        <Badge variant="outline" className="bg-violet-500/10 text-violet-600 border-violet-500/20 font-medium shrink-0">
                          Decision Maker
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-col gap-1 mt-2 text-xs text-muted-foreground">
                      {c.email && <span className="inline-flex items-center gap-1.5 truncate"><Mail className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{c.email}</span></span>}
                      {c.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5 shrink-0" />{c.phone}</span>}
                      {c.linkedin && (
                        <a href={c.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                          <Linkedin className="h-3.5 w-3.5 shrink-0" />LinkedIn
                        </a>
                      )}
                    </div>
                    {c.email && <div className="mt-2"><VerificationBadge status={c.verificationStatus} /></div>}
                  </div>
                ))}
              </div>
            </ScrollArea>
          ) : (
            <EmptyState icon={Users} label="No contacts found" />
          )}
        </SectionCard>

        {/* Latest audit summary */}
        <div className="lg:col-span-2 space-y-4">
          <SectionCard
            title="Latest Audit"
            icon={FileSearch}
            action={
              <Button size="sm" onClick={triggerAudit} disabled={triggering} className="gap-2">
                <Zap className="h-3.5 w-3.5" />{triggering ? 'Triggering…' : 'Trigger Audit'}
              </Button>
            }
          >
            {latestAudit ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <p className="text-xs text-muted-foreground">Website Score</p>
                      <ScoreBadge score={latestAudit.overallScore ?? company.websiteScore ?? 0} />
                    </div>
                  </div>
                  <Separator orientation="vertical" className="h-10" />
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Calendar className="h-4 w-4" />{fmtDateTime(latestAudit.auditDate || latestAudit.createdAt)}
                  </div>
                </div>
                {techStack.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-2">Tech Stack</p>
                    <div className="flex flex-wrap gap-1.5">
                      {techStack.map((t) => <Badge key={t} variant="secondary" className="font-normal">{t}</Badge>)}
                    </div>
                  </div>
                )}
                {latestAudit.aiSummary && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5">AI Summary</p>
                    <p className="text-sm text-foreground leading-relaxed">{latestAudit.aiSummary}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 gap-3">
                <EmptyState icon={FileSearch} label="No audit has been run yet" />
                <Button size="sm" onClick={triggerAudit} disabled={triggering} className="gap-2">
                  <Zap className="h-3.5 w-3.5" /> Run First Audit
                </Button>
              </div>
            )}
          </SectionCard>

          {/* Key issues */}
          {latestAudit && auditIssues.length > 0 && (
            <SectionCard title="Key Issues" icon={Shield}>
              <div className="space-y-3">
                {auditIssues.slice(0, 6).map((iss, i) => (
                  <div key={i} className={`rounded-lg border p-3 ${severityStyle[iss.severity] || severityStyle.info}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">{iss.title}</span>
                      <Badge variant="outline" className={`capitalize font-normal border-current ${severityStyle[iss.severity] || ''}`}>{iss.severity}</Badge>
                    </div>
                    <p className="text-xs mt-1 opacity-80">{iss.description}</p>
                  </div>
                ))}
                {auditIssues.length > 6 && <p className="text-xs text-muted-foreground text-center pt-1">+ {auditIssues.length - 6} more issues</p>}
              </div>
            </SectionCard>
          )}
        </div>
      </div>

      {/* Leads associated */}
      <div className="mt-4">
        <SectionCard title={`Leads · ${leads.length}`} icon={Zap}>
          {leads.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-11">Status</TableHead>
                    <TableHead className="h-11">Score</TableHead>
                    <TableHead className="h-11">Created</TableHead>
                    <TableHead className="h-11" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {leads.map((l) => (
                    <TableRow key={l.id} className="cursor-pointer" onClick={() => router.push(`/leads/${l.id}`)}>
                      <TableCell><LeadStatusBadge status={l.status} /></TableCell>
                      <TableCell><ScoreBadge score={l.leadScore} /></TableCell>
                      <TableCell className="text-muted-foreground">{fmtDate(l.createdAt)}</TableCell>
                      <TableCell className="text-right"><span className="text-xs text-primary">View →</span></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <EmptyState icon={Zap} label="No leads associated with this company" />
          )}
        </SectionCard>
      </div>
    </AppShell>
  );
}
