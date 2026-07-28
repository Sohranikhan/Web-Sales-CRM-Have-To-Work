'use client';

import { cn } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { ArrowUp, ArrowDown } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ElementType;
  change?: number;
  changeLabel?: string;
  color?: 'primary' | 'accent' | 'success' | 'warning' | 'destructive';
}

const colorClasses = {
  primary: 'bg-primary/10 text-primary',
  accent: 'bg-accent/10 text-accent',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  destructive: 'bg-destructive/10 text-destructive',
};

export function StatCard({ label, value, icon: Icon, change, changeLabel, color = 'primary' }: StatCardProps) {
  return (
    <Card className="p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-display font-bold tracking-tight">{value}</p>
        </div>
        <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center', colorClasses[color])}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {change !== undefined && (
        <div className="flex items-center gap-1.5 mt-3 text-xs">
          <span
            className={cn(
              'flex items-center gap-0.5 font-medium',
              change >= 0 ? 'text-success' : 'text-destructive'
            )}
          >
            {change >= 0 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
            {Math.abs(change)}%
          </span>
          <span className="text-muted-foreground">{changeLabel || 'vs last period'}</span>
        </div>
      )}
    </Card>
  );
}
