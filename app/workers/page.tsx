'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
  Server,
  Activity,
  AlertCircle,
  RotateCw,
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Play,
  StopCircle,
  RefreshCw,
  Plus,
} from 'lucide-react';

const QUEUES = [
  'lead-collection',
  'website-audit',
  'contact-finder',
  'lead-scoring',
  'email-generation',
  'campaign-sender',
  'followup',
  'reply-processor',
  'metrics',
] as const;

const QUEUE_LABELS: Record<string, string> = {
  'lead-collection': 'Lead Collection',
  'website-audit': 'Website Audit',
  'contact-finder': 'Contact Finder',
  'lead-scoring': 'Lead Scoring',
  'email-generation': 'Email Generation',
  'campaign-sender': 'Campaign Sender',
  'followup': 'Follow-up',
  'reply-processor': 'Reply Processor',
  'metrics': 'Metrics',
};

const STATUS_VARIANTS: Record<string, { className: string; icon: React.ElementType }> = {
  waiting: { className: 'bg-blue-500/10 text-blue-500 border-blue-500/20', icon: Clock },
  active: { className: 'bg-amber-500/10 text-amber-500 border-amber-500/20', icon: Activity },
  completed: { className: 'bg-success/10 text-success border-success/20', icon: CheckCircle2 },
  failed: { className: 'bg-destructive/10 text-destructive border-destructive/20', icon: XCircle },
  delayed: { className: 'bg-purple-500/10 text-purple-500 border-purple-500/20', icon: Clock },
  dead: { className: 'bg-muted text-muted-foreground border-border', icon: AlertCircle },
};

interface QueueStats {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
}

interface WorkerJob {
  id: string;
  queueName: string;
  jobName: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  startedAt: string | null;
  completedAt: string | null;
}

interface DlqItem {
  id: string;
  queueName: string;
  jobName: string;
  error: string;
  attempts: number;
  createdAt: string;
}

interface WorkersData {
  queueStats: Record<string, QueueStats>;
  jobStats: { queueName: string; status: string; count: number }[];
  recentJobs: { items: WorkerJob[]; total: number };
  deadLetterQueue: { items: DlqItem[]; total: number };
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function WorkersPage() {
  const [data, setData] = useState<WorkersData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterQueue, setFilterQueue] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showTriggerDialog, setShowTriggerDialog] = useState(false);
  const [triggerQueue, setTriggerQueue] = useState<string>('lead-collection');
  const [triggerJob, setTriggerJob] = useState<string>('collect-leads');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchWorkers = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterQueue !== 'all') params.set('queue', filterQueue);
      if (filterStatus !== 'all') params.set('status', filterStatus);
      const res = await fetch(`/api/workers?${params}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      const json = (await res.json()) as WorkersData;
      setData(json);
    } catch {
      if (!silent) toast.error('Failed to load worker status');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filterQueue, filterStatus]);

  useEffect(() => {
    fetchWorkers();
  }, [fetchWorkers]);

  useEffect(() => {
    const id = setInterval(() => fetchWorkers(true), 5_000);
    return () => clearInterval(id);
  }, [fetchWorkers]);

  const queueStats = data?.queueStats ?? {};
  const recentJobs = data?.recentJobs?.items ?? [];
  const dlqItems = data?.deadLetterQueue?.items ?? [];

  const handleRetry = async (jobId: string) => {
    setActionLoading(jobId);
    try {
      const res = await fetch(`/api/workers/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry' }),
      });
      if (!res.ok) throw new Error();
      toast.success('Job requeued');
      fetchWorkers(true);
    } catch {
      toast.error('Failed to retry job');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancel = async (jobId: string) => {
    setActionLoading(jobId);
    try {
      const res = await fetch(`/api/workers/${jobId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      if (!res.ok) throw new Error();
      toast.success('Job cancelled');
      fetchWorkers(true);
    } catch {
      toast.error('Failed to cancel job');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (jobId: string) => {
    setActionLoading(jobId);
    try {
      const res = await fetch(`/api/workers/${jobId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Job deleted');
      fetchWorkers(true);
    } catch {
      toast.error('Failed to delete job');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteDlq = async (dlqId: string) => {
    setActionLoading(dlqId);
    try {
      const res = await fetch(`/api/workers/${dlqId}?dlq=true`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      toast.success('Removed from dead letter queue');
      fetchWorkers(true);
    } catch {
      toast.error('Failed to delete DLQ item');
    } finally {
      setActionLoading(null);
    }
  };

  const handleTriggerJob = async () => {
    setShowTriggerDialog(false);
    setActionLoading('trigger');
    try {
      const payload: Record<string, any> = {};
      if (triggerJob === 'collect-leads') {
        payload.keyword = 'restaurant';
        payload.location = 'New York, NY';
        payload.source = 'google_maps';
        payload.limit = 20;
      }
      const res = await fetch('/api/workers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ queueName: triggerQueue, jobName: triggerJob, payload }),
      });
      if (!res.ok) throw new Error();
      toast.success('Job enqueued successfully');
      fetchWorkers(true);
    } catch {
      toast.error('Failed to enqueue job');
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">Workers &amp; Queues</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Monitor and manage background job queues, retry failed jobs, and trigger work manually
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => fetchWorkers()} disabled={refreshing}>
              <RotateCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setShowTriggerDialog(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Trigger Job
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading
            ? [...Array(9)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)
            : QUEUES.map((q) => {
                const s = queueStats[q] ?? { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0 };
                return (
                  <Card key={q} className="p-5 hover:shadow-md transition-shadow">
                    <div className="flex items-center gap-2 mb-3">
                      <Server className="w-4 h-4 text-primary" />
                      <h3 className="font-display text-sm font-semibold">{QUEUE_LABELS[q]}</h3>
                    </div>
                    <div className="grid grid-cols-4 gap-2 text-center">
                      <Stat label="Wait" value={s.waiting} color="text-blue-500" />
                      <Stat label="Active" value={s.active} color="text-amber-500" />
                      <Stat label="Done" value={s.completed} color="text-success" />
                      <Stat label="Failed" value={s.failed} color="text-destructive" />
                    </div>
                  </Card>
                );
              })}
        </div>

        <Card className="p-0 overflow-hidden">
          <div className="flex items-center justify-between gap-3 p-5 border-b border-border flex-wrap">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-accent" />
              <h2 className="font-display text-lg font-semibold">Recent Jobs</h2>
            </div>
            <div className="flex items-center gap-2">
              <Select value={filterQueue} onValueChange={setFilterQueue}>
                <SelectTrigger className="w-[140px] h-8 text-xs">
                  <SelectValue placeholder="Queue" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Queues</SelectItem>
                  {QUEUES.map((q) => (
                    <SelectItem key={q} value={q}>{QUEUE_LABELS[q]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-[120px] h-8 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="waiting">Waiting</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                  <SelectItem value="dead">Dead</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-10 w-full rounded-md" />)}
            </div>
          ) : recentJobs.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No recent jobs</div>
          ) : (
            <ScrollArea className="h-[420px]">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-11">Queue</TableHead>
                    <TableHead className="h-11">Job</TableHead>
                    <TableHead className="h-11">Status</TableHead>
                    <TableHead className="h-11">Attempts</TableHead>
                    <TableHead className="h-11">Started</TableHead>
                    <TableHead className="h-11 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentJobs.map((job) => {
                    const sv = STATUS_VARIANTS[job.status] ?? STATUS_VARIANTS.dead;
                    const SIcon = sv.icon;
                    return (
                      <TableRow key={job.id}>
                        <TableCell className="capitalize font-medium text-sm">{job.queueName.replace(/-/g, ' ')}</TableCell>
                        <TableCell className="text-sm text-muted-foreground font-mono">{job.jobName}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={sv.className}>
                            <SIcon className="w-3 h-3 mr-1" />
                            {job.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="tabular-nums text-sm">{job.attempts}/{job.maxAttempts}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{fmtDate(job.startedAt)}</TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            {(job.status === 'failed' || job.status === 'dead') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={() => handleRetry(job.id)}
                                disabled={actionLoading === job.id}
                                title="Retry"
                              >
                                <RefreshCw className={`w-3.5 h-3.5 ${actionLoading === job.id ? 'animate-spin' : ''}`} />
                              </Button>
                            )}
                            {(job.status === 'waiting' || job.status === 'active') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 hover:text-destructive"
                                onClick={() => handleCancel(job.id)}
                                disabled={actionLoading === job.id}
                                title="Cancel"
                              >
                                <StopCircle className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {(job.status === 'completed' || job.status === 'failed' || job.status === 'dead') && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 hover:text-destructive"
                                onClick={() => handleDelete(job.id)}
                                disabled={actionLoading === job.id}
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </Card>

        <Card className="p-0 overflow-hidden">
          <div className="flex items-center justify-between p-5 border-b border-border">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-destructive" />
              <h2 className="font-display text-lg font-semibold">Dead Letter Queue</h2>
              {dlqItems.length > 0 && (
                <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">
                  {dlqItems.length}
                </Badge>
              )}
            </div>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-md" />)}
            </div>
          ) : dlqItems.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">No dead-lettered jobs</div>
          ) : (
            <ScrollArea className="h-[360px]">
              <div className="divide-y divide-border">
                {dlqItems.map((item) => (
                  <div key={item.id} className="p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center shrink-0">
                      <AlertCircle className="w-4 h-4 text-destructive" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium capitalize">{item.queueName.replace(/-/g, ' ')}</span>
                        <span className="text-sm text-muted-foreground font-mono">· {item.jobName}</span>
                        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20 text-xs">
                          {item.attempts} attempts
                        </Badge>
                      </div>
                      <p className="text-sm text-destructive mt-1 break-words">{item.error}</p>
                      <p className="text-xs text-muted-foreground mt-1">{fmtDate(item.createdAt)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0 hover:text-destructive"
                      onClick={() => handleDeleteDlq(item.id)}
                      disabled={actionLoading === item.id}
                      title="Remove from DLQ"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </Card>

        <Dialog open={showTriggerDialog} onOpenChange={setShowTriggerDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Trigger a Job Manually</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Queue</label>
                <Select value={triggerQueue} onValueChange={(v) => { setTriggerQueue(v); setTriggerJob(JOB_OPTIONS[v][0]); }}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUEUES.map((q) => (
                      <SelectItem key={q} value={q}>{QUEUE_LABELS[q]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Job Type</label>
                <Select value={triggerJob} onValueChange={setTriggerJob}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(JOB_OPTIONS[triggerQueue] || []).map((j) => (
                      <SelectItem key={j} value={j}>{j.replace(/-/g, ' ')}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowTriggerDialog(false)}>Cancel</Button>
              <Button onClick={handleTriggerJob} disabled={actionLoading === 'trigger'}>
                {actionLoading === 'trigger' ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                Enqueue Job
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}

const JOB_OPTIONS: Record<string, string[]> = {
  'lead-collection': ['collect-leads', 'scheduled-collect-leads'],
  'website-audit': ['audit-company', 'scheduled-audit'],
  'contact-finder': ['find-contacts', 'scheduled-find-contacts'],
  'lead-scoring': ['score-lead', 'scheduled-score-leads'],
  'email-generation': ['generate-email'],
  'campaign-sender': ['send-campaign-emails', 'retry-failed-emails'],
  'followup': ['process-followups'],
  'reply-processor': ['process-reply', 'process-reply-webhook'],
  'metrics': ['collect-metrics', 'generate-report'],
};

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-lg bg-muted/30 py-2">
      <p className={`text-lg font-bold tabular-nums ${color}`}>{value}</p>
      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</p>
    </div>
  );
}
