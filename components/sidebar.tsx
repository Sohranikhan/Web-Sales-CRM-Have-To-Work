'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  LayoutDashboard,
  Building2,
  Users,
  Target,
  Mail,
  Inbox,
  CheckSquare,
  BarChart3,
  Settings,
  Zap,
  Server,
  FileSearch,
  X,
} from 'lucide-react';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/leads', label: 'Leads', icon: Target },
  { href: '/companies', label: 'Companies', icon: Building2 },
  { href: '/contacts', label: 'Contacts', icon: Users },
  { href: '/campaigns', label: 'Campaigns', icon: Mail },
  { href: '/replies', label: 'Reply Inbox', icon: Inbox, badge: true },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/audits', label: 'Website Audits', icon: FileSearch },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/workers', label: 'Workers & Queues', icon: Server },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  open,
  onClose,
  replyCount = 0,
}: {
  open: boolean;
  onClose: () => void;
  replyCount?: number;
}) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={cn(
          'fixed lg:static inset-y-0 left-0 z-50 w-64 bg-sidebar text-sidebar-foreground flex flex-col transition-transform duration-300',
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo */}
        <div className="flex items-center justify-between h-16 px-6 border-b border-white/10 shrink-0">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
              <Zap className="w-4 h-4 text-white" />
            </div>
            <span className="font-display font-bold text-lg">PixelForge</span>
          </Link>
          <button onClick={onClose} className="lg:hidden text-sidebar-foreground/60 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation */}
        <ScrollArea className="flex-1 px-3 py-4">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active = pathname === item.href || pathname.startsWith(item.href + '/');
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => onClose()}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all group',
                    active
                      ? 'bg-primary text-white'
                      : 'text-sidebar-foreground/60 hover:bg-white/10 hover:text-white'
                  )}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && replyCount > 0 && (
                    <span className="bg-accent text-white text-xs font-bold px-2 py-0.5 rounded-full">
                      {replyCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </ScrollArea>

        {/* Footer */}
        <div className="p-4 border-t border-white/10 shrink-0">
          <div className="flex items-center gap-2 text-xs text-sidebar-foreground/40">
            <div className="w-2 h-2 rounded-full bg-success animate-pulse-soft" />
            <span>System Operational</span>
          </div>
        </div>
      </aside>
    </>
  );
}
