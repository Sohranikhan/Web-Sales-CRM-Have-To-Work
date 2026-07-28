'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AppShell } from '@/components/app-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Settings,
  Save,
  Target,
  Mail,
  Server,
  ToggleLeft,
} from 'lucide-react';

/* Types --------------------------------------------------------------------- */

interface SettingsData {
  lead_collection_enabled: boolean;
  lead_collection_keywords: string[];
  lead_collection_locations: string[];
  email_warmup_days: number;
  max_concurrent_workers: number;
  bounce_rate_threshold: number;
}

/* Helpers ------------------------------------------------------------------- */

function joinList(items: string[]) {
  return items.join(', ');
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/* Page ---------------------------------------------------------------------- */

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Editable form state
  const [keywords, setKeywords] = useState('');
  const [locations, setLocations] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [warmupDays, setWarmupDays] = useState('');
  const [maxWorkers, setMaxWorkers] = useState('');
  const [bounceThreshold, setBounceThreshold] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await fetch('/api/settings');
        if (!res.ok) throw new Error();
        const data: SettingsData = await res.json();
        if (!mounted) return;
        setSettings(data);
        setEnabled(data.lead_collection_enabled);
        setKeywords(joinList(data.lead_collection_keywords));
        setLocations(joinList(data.lead_collection_locations));
        setWarmupDays(String(data.email_warmup_days));
        setMaxWorkers(String(data.max_concurrent_workers));
        setBounceThreshold(String(data.bounce_rate_threshold));
      } catch {
        toast.error('Failed to load settings. Please try again.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};
      if (settings) {
        if (enabled !== settings.lead_collection_enabled) body.lead_collection_enabled = enabled;
        const kw = splitList(keywords);
        const loc = splitList(locations);
        if (kw.join(',') !== settings.lead_collection_keywords.join(',')) body.lead_collection_keywords = kw;
        if (loc.join(',') !== settings.lead_collection_locations.join(',')) body.lead_collection_locations = loc;
        if (Number(warmupDays) !== settings.email_warmup_days) body.email_warmup_days = Number(warmupDays);
        if (Number(maxWorkers) !== settings.max_concurrent_workers) body.max_concurrent_workers = Number(maxWorkers);
        if (Number(bounceThreshold) !== settings.bounce_rate_threshold) body.bounce_rate_threshold = Number(bounceThreshold);
      }

      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error();
      const updated: SettingsData = await res.json();
      setSettings(updated);
      setEnabled(updated.lead_collection_enabled);
      setKeywords(joinList(updated.lead_collection_keywords));
      setLocations(joinList(updated.lead_collection_locations));
      setWarmupDays(String(updated.email_warmup_days));
      setMaxWorkers(String(updated.max_concurrent_workers));
      setBounceThreshold(String(updated.bounce_rate_threshold));
      toast.success('Settings saved', { description: 'Your configuration has been updated.' });
    } catch {
      toast.error('Failed to save settings', { description: 'Please try again in a moment.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6 max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 ring-1 ring-primary/20">
              <Settings className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">Settings</h1>
              <p className="text-sm text-muted-foreground mt-0.5">Configure your AI SDR platform behavior</p>
            </div>
          </div>
          <Button onClick={handleSave} disabled={saving || loading} className="gap-2 shadow-sm">
            {saving ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                Saving…
              </>
            ) : (
              <>
                <Save className="h-4 w-4" />
                Save changes
              </>
            )}
          </Button>
        </div>

        {loading ? (
          <div className="space-y-6">
            {[0, 1, 2].map((i) => (
              <Card key={i} className="border-border/60">
                <CardHeader>
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-64" />
                </CardHeader>
                <CardContent className="space-y-4">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-20 w-full" />
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <>
            {/* Lead Collection */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Target className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="font-display text-lg">Lead Collection</CardTitle>
                    <CardDescription>Control how the AI agent discovers and collects new leads.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between rounded-lg border border-border/60 bg-background px-4 py-3">
                  <div className="flex items-center gap-3">
                    <ToggleLeft className="h-4 w-4 text-muted-foreground" />
                    <div>
                      <Label htmlFor="lead-enabled" className="text-sm font-medium cursor-pointer">Lead collection enabled</Label>
                      <p className="text-xs text-muted-foreground mt-0.5">When on, the agent will actively search for prospects.</p>
                    </div>
                  </div>
                  <Switch id="lead-enabled" checked={enabled} onCheckedChange={setEnabled} />
                </div>

                <Separator />

                <div className="space-y-2">
                  <Label htmlFor="keywords">Keywords</Label>
                  <Textarea
                    id="keywords"
                    placeholder="SaaS, CRM, sales automation, lead generation…"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">Comma-separated. The agent uses these to target relevant companies and prospects.</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="locations">Locations</Label>
                  <Textarea
                    id="locations"
                    placeholder="United States, United Kingdom, Canada, Germany…"
                    value={locations}
                    onChange={(e) => setLocations(e.target.value)}
                    rows={3}
                  />
                  <p className="text-xs text-muted-foreground">Comma-separated. Geographic regions to scope lead collection.</p>
                </div>
              </CardContent>
            </Card>

            {/* Email Configuration */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Mail className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="font-display text-lg">Email Configuration</CardTitle>
                    <CardDescription>Tune email warmup and deliverability safeguards.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="warmup-days">Warmup days</Label>
                    <Input
                      id="warmup-days"
                      type="number"
                      min={0}
                      placeholder="7"
                      value={warmupDays}
                      onChange={(e) => setWarmupDays(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">Number of days to warm up a mailbox before sending campaigns.</p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bounce-threshold">Bounce rate threshold (%)</Label>
                    <Input
                      id="bounce-threshold"
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="3"
                      value={bounceThreshold}
                      onChange={(e) => setBounceThreshold(e.target.value)}
                    />
                    <p className="text-xs text-muted-foreground">Campaigns pause automatically above this bounce rate.</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* System */}
            <Card className="border-border/60 shadow-sm">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <Server className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="font-display text-lg">System</CardTitle>
                    <CardDescription>Manage platform-wide concurrency and throughput.</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="max-workers">Max concurrent workers</Label>
                  <Input
                    id="max-workers"
                    type="number"
                    min={1}
                    placeholder="5"
                    value={maxWorkers}
                    onChange={(e) => setMaxWorkers(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">Maximum number of parallel workers processing leads and outreach.</p>
                </div>
              </CardContent>
            </Card>

            {/* Sticky save bar on mobile */}
            <div className="flex justify-end pt-2">
              <Button onClick={handleSave} disabled={saving || loading} className="gap-2 shadow-sm">
                {saving ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save changes
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
