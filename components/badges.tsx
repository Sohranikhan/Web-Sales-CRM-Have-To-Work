'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const statusConfig: Record<string, { label: string; className: string }> = {
  new: { label: 'New', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  audited: { label: 'Audited', className: 'bg-cyan-500/10 text-cyan-500 border-cyan-500/20' },
  scored: { label: 'Scored', className: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20' },
  enriched: { label: 'Enriched', className: 'bg-violet-500/10 text-violet-500 border-violet-500/20' },
  queued: { label: 'Queued', className: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  contacted: { label: 'Contacted', className: 'bg-sky-500/10 text-sky-500 border-sky-500/20' },
  replied: { label: 'Replied', className: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' },
  interested: { label: 'Interested', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  meeting_booked: { label: 'Meeting Booked', className: 'bg-teal-500/10 text-teal-500 border-teal-500/20' },
  not_interested: { label: 'Not Interested', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
  bounced: { label: 'Bounced', className: 'bg-red-500/10 text-red-500 border-red-500/20' },
  unsubscribed: { label: 'Unsubscribed', className: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20' },
};

export function LeadStatusBadge({ status }: { status: string }) {
  const config = statusConfig[status] || { label: status, className: 'bg-muted text-muted-foreground border-border' };
  return (
    <Badge variant="outline" className={cn('font-medium capitalize', config.className)}>
      {config.label}
    </Badge>
  );
}

const campaignStatusConfig: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
  active: { label: 'Active', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  paused: { label: 'Paused', className: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  completed: { label: 'Completed', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  archived: { label: 'Archived', className: 'bg-zinc-500/10 text-zinc-500 border-zinc-500/20' },
};

export function CampaignStatusBadge({ status }: { status: string }) {
  const config = campaignStatusConfig[status] || { label: status, className: 'bg-muted text-muted-foreground border-border' };
  return (
    <Badge variant="outline" className={cn('font-medium capitalize', config.className)}>
      {config.label}
    </Badge>
  );
}

const intentConfig: Record<string, { label: string; className: string }> = {
  interested: { label: 'Interested', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  meeting: { label: 'Meeting Request', className: 'bg-teal-500/10 text-teal-500 border-teal-500/20' },
  need_later: { label: 'Need Later', className: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  not_interested: { label: 'Not Interested', className: 'bg-red-500/10 text-red-500 border-red-500/20' },
  wrong_contact: { label: 'Wrong Contact', className: 'bg-orange-500/10 text-orange-500 border-orange-500/20' },
  out_of_office: { label: 'Out of Office', className: 'bg-blue-500/10 text-blue-500 border-blue-500/20' },
  auto_reply: { label: 'Auto Reply', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
};

export function IntentBadge({ intent }: { intent: string }) {
  const config = intentConfig[intent] || { label: intent, className: 'bg-muted text-muted-foreground border-border' };
  return (
    <Badge variant="outline" className={cn('font-medium capitalize', config.className)}>
      {config.label}
    </Badge>
  );
}

const verificationConfig: Record<string, { label: string; className: string }> = {
  valid: { label: 'Verified', className: 'bg-green-500/10 text-green-500 border-green-500/20' },
  invalid: { label: 'Invalid', className: 'bg-red-500/10 text-red-500 border-red-500/20' },
  catch_all: { label: 'Catch-All', className: 'bg-amber-500/10 text-amber-500 border-amber-500/20' },
  unverified: { label: 'Unverified', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
  unknown: { label: 'Unknown', className: 'bg-gray-500/10 text-gray-500 border-gray-500/20' },
};

export function VerificationBadge({ status }: { status: string }) {
  const config = verificationConfig[status] || { label: status, className: 'bg-muted text-muted-foreground border-border' };
  return (
    <Badge variant="outline" className={cn('font-medium', config.className)}>
      {config.label}
    </Badge>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  const color = score >= 70 ? 'text-destructive' : score >= 40 ? 'text-warning' : 'text-muted-foreground';
  return (
    <span className={cn('font-display font-bold text-lg', color)}>
      {score}
      <span className="text-xs text-muted-foreground font-normal">/100</span>
    </span>
  );
}
