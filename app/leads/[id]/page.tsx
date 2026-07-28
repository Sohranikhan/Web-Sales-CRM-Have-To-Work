'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Building2,
  Mail,
  Globe,
  MapPin,
  Phone,
  User,
  Zap,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Send,
  Reply,
  CheckSquare,
  StickyNote,
  Trash2,
} from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import {
  LeadStatusBadge,
  ScoreBadge,
  IntentBadge,
  VerificationBadge,
} from '@/components/badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
interface ScoreReason { reason: string; points: number }
interface AuditIssue { category: string; severity: 'critical' | 'warning' | 'info'; title: string; description: string }

interface LeadData {
  lead: {
    id: string; status: string; leadScore: number; scoreReasons?: ScoreReason[];
    lastContactedAt?: string; repliedAt?: string; meetingBookedAt?: string;
    tags?: string[]; createdAt: string; updatedAt: string;
  } | null;
  company: {
    name: string; website: string; industry?: string; description?: string;
    city?: string; country?: string; phone?: string; employeeCount?: string;
    revenueRange?: string; technologies?: string[]; websiteScore?: number;
    lastScanAt?: string;
  } | null;
  contact: {
    fullName: string; jobTitle?: string; email?: string; phone?: string;
    linkedin?: string; verificationStatus: string; isDecisionMaker?: boolean;
  } | null;
  campaign: { id: string; name: string; status: string } | null;
  emails: Array<{
    id: string; type: string; status: string; subject: string;
    opensCount: number; clicksCount: number; sentAt?: string; createdAt: string;
  }>;
  replies: Array<{
    id: string; subject?: string; body: string; intent?: string;
    sentiment?: string; aiAnalysis?: { summary?: string; keyPoints?: string[] };
    suggestedResponse?: string; receivedAt: string; isHandled: boolean;
  }>;
  tasks: Array<{
    id: string; title: string; description?: string; status: string;
    priority: string; dueDate?: string; completedAt?: string;
  }>;
  notes: Array<{ id: string; content: string; createdAt: string }>;
  activities: Array<{
    id: string; type: string; description: string; createdAt: string;
  }>;
}

/* --------------------------- helpers ----------------------------- */
function fmtDate(v?: string | null) {
  if (!v) return '—';
  try {
    return new Date(v).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return '—';
  }
}
function fmtDateTime(v?: string | null) {
  if (!v) return '—';
  try {
    return new Date(v).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}
const severityStyle: Record<string, string> = {
  critical: 'text-destructive bg-destructive/10 border-destructive/20',
  warning: 'text-warning bg-warning/10 border-warning/20',
  info: 'text-muted-foreground bg-muted/40 border-border',
};
const taskStatusStyle: Record<string, string> = {
  pending: 'bg-amber-500/10 text-amber-600 border-amber-500/20',
  in_progress: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  completed: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  cancelled: 'bg-muted text-muted-foreground border-border',
};
const emailStatusStyle: Record<string, string> = {
  sent: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
  delivered: 'bg-sky-500/10 text-sky-600 border-sky-500/20',
  opened: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20',
  clicked: 'bg-teal-500/10 text-teal-600 border-teal-500/20',
  bounced: 'bg-red-500/10 text-red-600 border-red-500/20',
  failed: 'bg-destructive/10 text-destructive border-destructive/20',
};

/* --------------------------- subviews ---------------------------- */
function EmptyState({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
      <Icon className="h-8 w-8 mb-2 opacity-50" />
      <p className="text-sm">{label}</p>
    </div>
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
        <CardTitle className="text-base font-display flex items-center gap-2">
          <Icon className="h-4 w-4 text-muted-foreground" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/* ----------------------------- page ------------------------------ */
export default function LeadDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id ?? '');

  const [data, setData] = useState<LeadData | null>(null);
  const [loading, setLoading] = useState(true);
  const [newNote, setNewNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/leads/${id}`);
      if (!res.ok) throw new Error('Failed to load lead');
      const json = await res.json();
      setData(json);
    } catch {
      toast.error('Failed to load lead details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) load();
  }, [id, load]);

  async function handleAddNote() {
    if (!newNote.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leadId: id, content: newNote.trim() }),
      });
      if (!res.ok) throw new Error('Failed to add note');
      const note = await res.json();
      setData((prev) =>
        prev ? { ...prev, notes: [note, ...prev.notes] } : prev
      );
      setNewNote('');
      toast.success('Note added');
    } catch {
      toast.error('Failed to add note');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleStatusChange(newStatus: string) {
    setUpdatingStatus(true);
    try {
      const res = await fetch(`/api/leads/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error();
      setData((prev) => prev ? { ...prev, lead: { ...prev.lead!, status: newStatus } } : prev);
      toast.success('Status updated');
    } catch {
      toast.error('Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/leads/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Lead deleted');
      router.push('/leads');
    } catch {
      toast.error('Failed to delete lead');
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <AppShell>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="w-10 h-10 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
        </div>
      </AppShell>
    );
  }

  if (!data?.lead) {
    return (
      <AppShell>
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
          <p className="text-muted-foreground">Lead not found.</p>
          <Button variant="outline" onClick={() => router.push('/dashboard')}>
            <ArrowLeft className="h-4 w-4 mr-2" /> Back to Dashboard
          </Button>
        </div>
      </AppShell>
    );
  }

  const { lead, company, contact, campaign, emails, replies, tasks, notes, activities } = data;
  const reasons = lead.scoreReasons || [];
  const technologies = company?.technologies || [];
  const timeline = [
    { label: 'Created', date: lead.createdAt, done: true },
    { label: 'First Contact', date: lead.lastContactedAt, done: !!lead.lastContactedAt },
    { label: 'Replied', date: lead.repliedAt, done: !!lead.repliedAt },
    { label: 'Meeting Booked', date: lead.meetingBookedAt, done: !!lead.meetingBookedAt },
  ];

  return (
    <AppShell>
      {/* Header */}
      <div className="flex flex-col gap-4 mb-6">
        <Button variant="ghost" size="sm" className="w-fit -ml-2 text-muted-foreground" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight truncate">
              {company?.name || 'Unknown Company'}
            </h1>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <LeadStatusBadge status={lead.status} />
              {campaign && (
                <Badge variant="outline" className="font-medium">
                  {campaign.name}
                </Badge>
              )}
              {contact?.isDecisionMaker && (
                <Badge variant="outline" className="bg-violet-500/10 text-violet-600 border-violet-500/20 font-medium">
                  Decision Maker
                </Badge>
              )}
            </div>
          </div>
          <div className='flex items-end gap-3'>
            <Card className='px-5 py-3'>
              <p className="text-xs text-muted-foreground mb-1">Lead Score</p>
              <ScoreBadge score={lead.leadScore} />
            </Card>
            <div className='flex flex-col gap-2'>
              <div className='flex items-center gap-2'>
                <Select value={lead.status} onValueChange={handleStatusChange} disabled={updatingStatus}>
                  <SelectTrigger className='w-[180px] h-8 text-xs'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['new','audited','scored','enriched','queued','contacted','replied','interested','meeting_booked','not_interested','bounced','unsubscribed'].map((s) => (
                      <SelectItem key={s} value={s} className='capitalize'>{s.replace(/_/g, ' ')}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant='ghost' size='icon' className='h-8 w-8 hover:text-destructive' title='Delete lead'>
                      <Trash2 className='h-4 w-4' />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this lead?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This will permanently remove the lead, its emails, replies, tasks, and notes. This action cannot be undone.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete} disabled={deleting} className='bg-destructive text-destructive-foreground hover:bg-destructive/90'>
                        {deleting ? 'Deleting…' : 'Delete'}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="overview" className="w-full">
        <ScrollArea className="w-full whitespace-nowrap">
          <TabsList className="inline-flex">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="audit">Audit</TabsTrigger>
            <TabsTrigger value="emails">
              Emails <span className="ml-1 text-xs text-muted-foreground">{emails.length}</span>
            </TabsTrigger>
            <TabsTrigger value="replies">
              Replies <span className="ml-1 text-xs text-muted-foreground">{replies.length}</span>
            </TabsTrigger>
            <TabsTrigger value="tasks">
              Tasks <span className="ml-1 text-xs text-muted-foreground">{tasks.length}</span>
            </TabsTrigger>
            <TabsTrigger value="notes">
              Notes <span className="ml-1 text-xs text-muted-foreground">{notes.length}</span>
            </TabsTrigger>
          </TabsList>
        </ScrollArea>

        {/* OVERVIEW */}
        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard title="Company Info" icon={Building2}>
              <InfoRow icon={Globe} label="Website" value={company?.website} />
              <InfoRow icon={Building2} label="Industry" value={company?.industry} />
              <InfoRow icon={MapPin} label="Location" value={[company?.city, company?.country].filter(Boolean).join(', ')} />
              <InfoRow icon={Phone} label="Phone" value={company?.phone} />
              <InfoRow icon={User} label="Employees" value={company?.employeeCount} />
              {company?.description && (
                <p className="text-sm text-muted-foreground pt-3 line-clamp-3">{company.description}</p>
              )}
            </SectionCard>

            <SectionCard title="Contact Info" icon={User}>
              <InfoRow icon={User} label="Name" value={contact?.fullName} />
              <InfoRow icon={FileText} label="Title" value={contact?.jobTitle} />
              <InfoRow icon={Mail} label="Email" value={contact?.email} />
              <InfoRow icon={Phone} label="Phone" value={contact?.phone} />
              {contact?.email && (
                <div className="pt-2">
                  <VerificationBadge status={contact.verificationStatus} />
                </div>
              )}
            </SectionCard>

            <SectionCard title="Lead Score" icon={Zap}>
              <div className="flex items-baseline gap-2 mb-3">
                <ScoreBadge score={lead.leadScore} />
                <span className="text-xs text-muted-foreground">/ 100</span>
              </div>
              <Separator className="my-2" />
              {reasons.length > 0 ? (
                <ul className="space-y-2.5">
                  {reasons.map((r, i) => (
                    <li key={i} className="flex items-start justify-between gap-3 text-sm">
                      <span className="text-muted-foreground">{r.reason}</span>
                      <span className={`font-semibold shrink-0 ${r.points >= 0 ? 'text-emerald-600' : 'text-destructive'}`}>
                        {r.points >= 0 ? '+' : ''}{r.points}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No score reasons recorded.</p>
              )}
            </SectionCard>
          </div>

          {/* Timeline + Activity */}
          <div className="grid gap-4 lg:grid-cols-2 mt-4">
            <SectionCard title="Status Timeline" icon={Clock}>
              <div className="space-y-1">
                {timeline.map((t, i) => (
                  <div key={i} className="flex items-start gap-3 py-2">
                    <div className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-full shrink-0 ${t.done ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}`}>
                      {t.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3 w-3" />}
                    </div>
                    <div className="flex-1 flex items-center justify-between">
                      <span className={`text-sm ${t.done ? 'text-foreground' : 'text-muted-foreground'}`}>{t.label}</span>
                      <span className="text-xs text-muted-foreground">{fmtDate(t.date)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Activity Log" icon={FileText}>
              <ScrollArea className="h-72 pr-4">
                {activities.length > 0 ? (
                  <div className="space-y-3">
                    {activities.map((a) => (
                      <div key={a.id} className="flex gap-3">
                        <div className="h-1.5 w-1.5 rounded-full bg-primary/60 mt-2 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-sm text-foreground">{a.description}</p>
                          <p className="text-xs text-muted-foreground">{fmtDateTime(a.createdAt)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={FileText} label="No activity yet" />
                )}
              </ScrollArea>
            </SectionCard>
          </div>
        </TabsContent>

        {/* AUDIT */}
        <TabsContent value="audit" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <SectionCard title="Tech Stack" icon={Globe}>
              {technologies.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {technologies.map((t) => (
                    <Badge key={t} variant="secondary" className="font-normal">{t}</Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No technologies detected.</p>
              )}
              <Separator className="my-3" />
              <InfoRow icon={Zap} label="Website Score" value={company?.websiteScore != null ? `${company.websiteScore}/100` : '—'} />
              <InfoRow icon={Clock} label="Last Scan" value={fmtDate(company?.lastScanAt)} />
            </SectionCard>

            <SectionCard title="Audit Scores" icon={CheckCircle2}>
              <div className="space-y-2.5">
                {[
                  { label: 'Performance', val: data?.lead?.leadScore },
                ].map((s) => (
                  <div key={s.label} className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="font-medium">{s.val ?? '—'}</span>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="AI Summary" icon={FileText}>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {company?.description || 'No AI summary available for this audit yet.'}
              </p>
            </SectionCard>
          </div>

          <div className="mt-4">
            <SectionCard title="Issues Found" icon={AlertTriangle}>
              {(company && (company as any).issues?.length) ? (
                <div className="space-y-3">
                  {(company as any).issues.map((iss: AuditIssue, i: number) => (
                    <div key={i} className={`rounded-lg border p-3 ${severityStyle[iss.severity] || severityStyle.info}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{iss.title}</span>
                        <Badge variant="outline" className={`capitalize font-normal border-current ${severityStyle[iss.severity] || ''}`}>
                          {iss.severity}
                        </Badge>
                      </div>
                      <p className="text-xs mt-1 opacity-80">{iss.description}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon={CheckCircle2} label="No issues detected" />
              )}
            </SectionCard>
          </div>
        </TabsContent>

        {/* EMAILS */}
        <TabsContent value="emails" className="mt-4">
          <SectionCard title="Sent Emails" icon={Send}>
            {emails.length > 0 ? (
              <div className="space-y-3">
                {emails.map((e) => (
                  <div key={e.id} className="flex items-center justify-between gap-4 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{e.subject}</p>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <Badge variant="outline" className="font-normal capitalize">{e.type.replace('_', ' ')}</Badge>
                        <Badge variant="outline" className={`font-normal capitalize ${emailStatusStyle[e.status] || ''}`}>
                          {e.status}
                        </Badge>
                        <span className="text-xs text-muted-foreground">{fmtDateTime(e.sentAt || e.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground shrink-0">
                      <span className="flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {e.opensCount} opens</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={Send} label="No emails sent yet" />
            )}
          </SectionCard>
        </TabsContent>

        {/* REPLIES */}
        <TabsContent value="replies" className="mt-4">
          <SectionCard title="Replies Received" icon={Reply}>
            {replies.length > 0 ? (
              <div className="space-y-4">
                {replies.map((r) => (
                  <div key={r.id} className="rounded-lg border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <p className="text-sm font-medium">{r.subject || '(no subject)'}</p>
                      <div className="flex items-center gap-2">
                        {r.intent && <IntentBadge intent={r.intent} />}
                        {r.sentiment && (
                          <Badge variant="outline" className="font-normal capitalize">{r.sentiment}</Badge>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap line-clamp-4">{r.body}</p>
                    <p className="text-xs text-muted-foreground mt-2">{fmtDateTime(r.receivedAt)}</p>
                    {r.aiAnalysis?.summary && (
                      <div className="mt-3 rounded-md bg-muted/50 p-3">
                        <p className="text-xs font-medium text-foreground mb-1">AI Analysis</p>
                        <p className="text-xs text-muted-foreground">{r.aiAnalysis.summary}</p>
                      </div>
                    )}
                    {r.suggestedResponse && (
                      <div className="mt-2 rounded-md bg-primary/5 border border-primary/10 p-3">
                        <p className="text-xs font-medium text-foreground mb-1">Suggested Response</p>
                        <p className="text-xs text-muted-foreground whitespace-pre-wrap">{r.suggestedResponse}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={Reply} label="No replies received yet" />
            )}
          </SectionCard>
        </TabsContent>

        {/* TASKS */}
        <TabsContent value="tasks" className="mt-4">
          <SectionCard title="Tasks" icon={CheckSquare}>
            {tasks.length > 0 ? (
              <div className="space-y-3">
                {tasks.map((t) => (
                  <div key={t.id} className="flex items-start justify-between gap-4 rounded-lg border p-3">
                    <div className="min-w-0">
                      <p className={`text-sm font-medium ${t.status === 'completed' ? 'line-through text-muted-foreground' : ''}`}>
                        {t.title}
                      </p>
                      {t.description && <p className="text-xs text-muted-foreground mt-1">{t.description}</p>}
                      <p className="text-xs text-muted-foreground mt-1.5">Due {fmtDate(t.dueDate)}</p>
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <Badge variant="outline" className={`font-normal capitalize ${taskStatusStyle[t.status] || ''}`}>
                        {t.status.replace('_', ' ')}
                      </Badge>
                      <Badge variant="outline" className="font-normal capitalize">{t.priority}</Badge>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState icon={CheckSquare} label="No tasks associated with this lead" />
            )}
          </SectionCard>
        </TabsContent>

        {/* NOTES */}
        <TabsContent value="notes" className="mt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-display flex items-center gap-2">
                  <StickyNote className="h-4 w-4 text-muted-foreground" /> Add Note
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Textarea
                  placeholder="Write a note about this lead..."
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  rows={5}
                  className="resize-none"
                />
                <Button className="mt-3 w-full" onClick={handleAddNote} disabled={savingNote || !newNote.trim()}>
                  {savingNote ? 'Saving...' : 'Save Note'}
                </Button>
              </CardContent>
            </Card>

            <SectionCard title="Notes" icon={StickyNote}>
              <ScrollArea className="h-96 pr-4">
                {notes.length > 0 ? (
                  <div className="space-y-3">
                    {notes.map((n) => (
                      <div key={n.id} className="rounded-lg border p-3 bg-muted/30">
                        <p className="text-sm text-foreground whitespace-pre-wrap">{n.content}</p>
                        <p className="text-xs text-muted-foreground mt-2">{fmtDateTime(n.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={StickyNote} label="No notes yet" />
                )}
              </ScrollArea>
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
