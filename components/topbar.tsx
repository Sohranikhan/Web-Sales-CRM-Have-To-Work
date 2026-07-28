'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Bell, Menu, Search, LogOut, Settings, Moon, Sun, Command, Wifi, WifiOff } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useRealtime, useRealtimeEvent } from '@/components/realtime-provider';
import { toast } from 'sonner';

const commands = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Leads', href: '/leads' },
  { label: 'Companies', href: '/companies' },
  { label: 'Contacts', href: '/contacts' },
  { label: 'Campaigns', href: '/campaigns' },
  { label: 'Reply Inbox', href: '/replies' },
  { label: 'Tasks', href: '/tasks' },
  { label: 'Website Audits', href: '/audits' },
  { label: 'Analytics', href: '/analytics' },
  { label: 'Workers & Queues', href: '/workers' },
  { label: 'Settings', href: '/settings' },
];

export function Topbar({ onMenuClick }: { onMenuClick: () => void }) {
  const { data: session } = useSession();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [cmdOpen, setCmdOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [notifications, setNotifications] = useState<{ items: any[]; unread: number }>({ items: [], unread: 0 });
  const { connected } = useRealtime();

  // Live notification updates via Socket.io
  useRealtimeEvent('notification', useCallback((data: any) => {
    if (data?.title) {
      toast.success(data.title, { description: data.message, action: data.link ? { label: 'View', onClick: () => router.push(data.link) } : undefined });
    }
    setNotifications((prev) => ({ items: [data, ...prev.items].slice(0, 20), unread: prev.unread + 1 }));
  }, [router]));

  useEffect(() => {
    setMounted(true);
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCmdOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    if (!session) return;
    fetch('/api/notifications')
      .then((r) => r.json())
      .then((data) => setNotifications(data))
      .catch(() => {});
  }, [session]);

  const initials = session?.user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const roleLabel = (session?.user as any)?.role?.replace(/_/g, ' ') || '';

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between h-16 px-4 lg:px-6 bg-background/80 backdrop-blur-md border-b border-border">
        <div className="flex items-center gap-3">
          <button onClick={onMenuClick} className="lg:hidden p-2 hover:bg-muted rounded-lg">
            <Menu className="w-5 h-5" />
          </button>

          <button
            onClick={() => setCmdOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border bg-muted/30 hover:bg-muted text-sm text-muted-foreground transition-colors w-64"
          >
            <Search className="w-4 h-4" />
            <span className="flex-1 text-left">Search or jump to...</span>
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 text-xs border border-border rounded">
              <Command className="w-3 h-3" />K
            </kbd>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium ${connected ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'}`}>
            {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span className="hidden sm:inline">{connected ? 'Live' : 'Offline'}</span>
          </div>
          {mounted && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="h-9 w-9"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="relative h-9 w-9">
                <Bell className="w-4 h-4" />
                {notifications.unread > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-destructive-foreground text-xs font-bold rounded-full flex items-center justify-center">
                    {notifications.unread > 9 ? '9+' : notifications.unread}
                  </span>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <div className="px-2 py-1.5 text-sm font-semibold flex items-center justify-between">
                Notifications
                {notifications.unread > 0 && (
                  <button
                    onClick={async () => {
                      await fetch('/api/notifications', { method: 'PATCH' });
                      setNotifications({ items: notifications.items, unread: 0 });
                    }}
                    className="text-xs text-primary font-normal hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>
              <DropdownMenuSeparator />
              {notifications?.items?.length === 0 ? (
                <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                  No notifications yet
                </div>
              ) : (
                notifications.items.slice(0, 8).map((n) => (
                  <Link key={n.id} href={n.link || '#'}>
                    <DropdownMenuItem className="flex-col items-start py-2 px-3 cursor-pointer">
                      <div className="flex items-center gap-2 w-full">
                        {!n.isRead && <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                        <span className="text-sm font-medium flex-1">{n.title}</span>
                      </div>
                      <span className="text-xs text-muted-foreground mt-0.5">{n.message}</span>
                    </DropdownMenuItem>
                  </Link>
                ))
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-muted transition-colors">
                <Avatar className="w-8 h-8">
                  <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden sm:flex flex-col items-start">
                  <span className="text-sm font-medium leading-tight">{session?.user?.name}</span>
                  <span className="text-xs text-muted-foreground capitalize leading-tight">{roleLabel}</span>
                </div>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <div className="px-2 py-1.5">
                <p className="text-sm font-medium">{session?.user?.name}</p>
                <p className="text-xs text-muted-foreground">{session?.user?.email}</p>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => router.push('/settings')}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => signOut({ callbackUrl: '/login' })}
                className="text-destructive focus:text-destructive"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="Type a command or search..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          <CommandGroup heading="Navigation">
            {commands.map((cmd) => (
              <CommandItem
                key={cmd.href}
                onSelect={() => {
                  router.push(cmd.href);
                  setCmdOpen(false);
                }}
              >
                <Search className="w-4 h-4 mr-2" />
                {cmd.label}
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
