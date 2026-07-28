'use client';

import { useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  CheckCircle2,
  CheckSquare,
  Circle,
  Clock,
  Flag,
  Calendar,
  Plus,
} from 'lucide-react';

/* Types --------------------------------------------------------------------- */

type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: string | null;
  assignedUser: { id: string; name: string } | null;
}

interface TasksResponse {
  items: Task[];
  total: number;
}

/* Constants ----------------------------------------------------------------- */

const PAGE_SIZE = 12;

const STATUS_OPTIONS: { value: TaskStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PRIORITY_OPTIONS: { value: TaskPriority | 'all'; label: string }[] = [
  { value: 'all', label: 'All priorities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const PRIORITY_CONFIG: Record<TaskPriority, { label: string; className: string }> = {
  low: { label: 'Low', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  medium: { label: 'Medium', className: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  high: { label: 'High', className: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
  urgent: { label: 'Urgent', className: 'bg-red-500/10 text-red-500 border-red-500/20' },
};

const STATUS_CONFIG: Record<TaskStatus, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
  in_progress: { label: 'In Progress', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  completed: { label: 'Completed', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  cancelled: { label: 'Cancelled', className: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20' },
};

/* Helpers ------------------------------------------------------------------- */

function fmtDate(v: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function isOverdue(v: string | null, status: TaskStatus) {
  if (!v || status === 'completed' || status === 'cancelled') return false;
  return new Date(v).getTime() < Date.now();
}

/* Page ---------------------------------------------------------------------- */

export default function TasksPage() {
  const [status, setStatus] = useState<TaskStatus | 'all'>('all');
  const [priority, setPriority] = useState<TaskPriority | 'all'>('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<TasksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // New task form state
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium');
  const [formDueDate, setFormDueDate] = useState('');

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
      if (status !== 'all') p.set('status', status);
      if (priority !== 'all') p.set('priority', priority);
      const res = await fetch(`/api/tasks?${p}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setData({ items: [], total: 0 });
      toast.error('Failed to load tasks. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [page, status, priority]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleCreate = async () => {
    if (!formTitle.trim()) {
      toast.error('Title is required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          priority: formPriority,
          dueDate: formDueDate || null,
        }),
      });
      if (!res.ok) throw new Error();
      toast.success('Task created', { description: formTitle.trim() });
      setDialogOpen(false);
      setFormTitle('');
      setFormDescription('');
      setFormPriority('medium');
      setFormDueDate('');
      fetchTasks();
    } catch {
      toast.error('Failed to create task');
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (task: Task) => {
    setCompletingId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' }),
      });
      if (!res.ok) throw new Error();
      toast.success('Task marked complete', { description: task.title });
      fetchTasks();
    } catch {
      toast.error('Failed to update task');
    } finally {
      setCompletingId(null);
    }
  };

  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const items = data?.items ?? [];
  const hasFilters = status !== 'all' || priority !== 'all';

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <CheckSquare className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Tasks</h1>
              <p className="text-sm text-muted-foreground mt-0.5">Track and manage your team&apos;s actionable work</p>
            </div>
          </div>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2 shadow-sm">
                <Plus className="h-4 w-4" />
                New Task
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[480px]">
              <DialogHeader>
                <DialogTitle className="font-display">Create a new task</DialogTitle>
                <DialogDescription>Add an actionable item to your team&apos;s task board.</DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="task-title">Title</Label>
                  <Input
                    id="task-title"
                    placeholder="e.g. Follow up with Acme Corp"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="task-description">Description</Label>
                  <Textarea
                    id="task-description"
                    placeholder="Add context, links, or instructions…"
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    rows={4}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Priority</Label>
                    <Select value={formPriority} onValueChange={(v) => setFormPriority(v as TaskPriority)}>
                      <SelectTrigger className="bg-background">
                        <SelectValue placeholder="Select priority" />
                      </SelectTrigger>
                      <SelectContent>
                        {PRIORITY_OPTIONS.filter((o) => o.value !== 'all').map((o) => (
                          <SelectItem key={o.value} value={o.value as string}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="task-due-date">Due date</Label>
                    <Input
                      id="task-due-date"
                      type="date"
                      value={formDueDate}
                      onChange={(e) => setFormDueDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={submitting}>
                  Cancel
                </Button>
                <Button onClick={handleCreate} disabled={submitting} className="gap-2">
                  {submitting ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                      Creating…
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4" />
                      Create task
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Filters */}
        <Card className="border-border/60 shadow-sm">
          <CardContent className="p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2 flex-1">
                <Flag className="h-4 w-4 text-muted-foreground" />
                <Select value={priority} onValueChange={(v) => { setPriority(v as TaskPriority | 'all'); setPage(1); }}>
                  <SelectTrigger className="w-full sm:w-[180px] bg-background">
                    <SelectValue placeholder="Priority" />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-2 flex-1">
                <Circle className="h-4 w-4 text-muted-foreground" />
                <Select value={status} onValueChange={(v) => { setStatus(v as TaskStatus | 'all'); setPage(1); }}>
                  <SelectTrigger className="w-full sm:w-[180px] bg-background">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => { setStatus('all'); setPriority('all'); setPage(1); }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  Clear
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Task list header */}
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold">
            {loading ? 'Loading tasks…' : `${total} task${total === 1 ? '' : 's'}`}
          </h2>
          {!loading && items.length > 0 && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {Math.min((page - 1) * PAGE_SIZE + 1, total)}–{Math.min(page * PAGE_SIZE, total)} of {total}
            </span>
          )}
        </div>

        {/* Task cards */}
        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="border-border/60">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <div className="flex items-center justify-between pt-2">
                    <div className="flex gap-2">
                      <Skeleton className="h-5 w-20 rounded-full" />
                      <Skeleton className="h-5 w-24 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-24" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : items.length === 0 ? (
          <Card className="border-border/60">
            <CardContent className="flex flex-col items-center justify-center px-6 py-20 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 ring-1 ring-border/60">
                <CheckSquare className="h-7 w-7 text-muted-foreground/60" />
              </div>
              <h3 className="mt-5 font-display text-lg font-semibold">
                {hasFilters ? 'No tasks match your filters' : 'No tasks yet'}
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">
                {hasFilters
                  ? 'Try adjusting your filters to see more tasks.'
                  : 'Create your first task to start tracking actionable work for your team.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((task) => {
              const pConfig = PRIORITY_CONFIG[task.priority] ?? { label: task.priority, className: 'bg-muted text-muted-foreground border-border' };
              const sConfig = STATUS_CONFIG[task.status] ?? { label: task.status, className: 'bg-muted text-muted-foreground border-border' };
              const overdue = isOverdue(task.dueDate, task.status);
              const done = task.status === 'completed';
              const canComplete = task.status === 'pending' || task.status === 'in_progress';
              const completing = completingId === task.id;
              return (
                <Card
                  key={task.id}
                  className="border-border/60 shadow-sm transition-colors hover:border-primary/40 hover:shadow-md cursor-pointer group"
                  onClick={() => canComplete && handleComplete(task)}
                  role="button"
                  tabIndex={canComplete ? 0 : undefined}
                  aria-label={canComplete ? `Mark ${task.title} complete` : undefined}
                  onKeyDown={(e) => {
                    if (canComplete && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      handleComplete(task);
                    }
                  }}
                >
                  <CardContent className="p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {done ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0 text-green-500 mt-0.5" />
                        ) : (
                          <Circle className="h-5 w-5 shrink-0 text-muted-foreground mt-0.5" />
                        )}
                        <h3 className={`font-display font-semibold leading-tight ${done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                          {task.title}
                        </h3>
                      </div>
                      <Badge variant="outline" className={`shrink-0 ${sConfig.className}`}>
                        {sConfig.label}
                      </Badge>
                    </div>

                    {task.description && (
                      <p className={`text-sm ${done ? 'text-muted-foreground/60' : 'text-muted-foreground'}`}>
                        {task.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={`gap-1 ${pConfig.className}`}>
                          <Flag className="h-3 w-3" />
                          {pConfig.label}
                        </Badge>
                        <span className={`inline-flex items-center gap-1.5 text-xs ${overdue ? 'text-red-500 font-medium' : 'text-muted-foreground'}`}>
                          <Calendar className="h-3.5 w-3.5" />
                          {fmtDate(task.dueDate)}
                          {overdue && ' · overdue'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {task.assignedUser ? (
                          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                              {task.assignedUser.name.charAt(0).toUpperCase()}
                            </div>
                            {task.assignedUser.name}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground/50">Unassigned</span>
                        )}
                        {canComplete && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground/0 transition-colors group-hover:text-primary">
                            {completing ? (
                              <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {!loading && items.length > 0 && (
          <div className="flex items-center justify-between">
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
                <Clock className="h-4 w-4 rotate-90" />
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
                <Clock className="h-4 w-4 -rotate-90" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
