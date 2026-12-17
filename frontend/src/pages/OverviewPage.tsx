import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  Icon,
  InlineBanner,
  PRIMARY_BTN,
  SECONDARY_BTN,
  Skeleton,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
} from './accounts/ui';
import { CrmHero, HeroPill, StatCard, type Accent } from './crm/crmUi';
import {
  formatNumber,
  formatWallClockDateTime,
  formatWallClockRelative,
  parseWallClock,
} from './crm/crmShared';
import { InstallAppCard } from '../components/InstallApp';
import { versionLabel } from '../updates';
import type { ScopeInfo } from '../scope';

export type OverviewPageKey =
  | 'accounts'
  | 'products'
  | 'targets'
  | 'clients'
  | 'campaigns'
  | 'live'
  | 'schedules'
  | 'analytics'
  | 'logs'
  | 'dataflow'
  | 'feedback'
  | 'settings'
  | 'market';

type ProductLite = { id: number; status: string };
type TargetLite = { id: number; is_active?: boolean; is_silenced?: boolean };
type CampaignLite = {
  id: number;
  name: string;
  status: string;
  next_run_at?: string | null;
  scheduled_time?: string | null;
  repeatPost?: boolean;
  frequency?: string | null;
};
type ScheduleLite = {
  id: number;
  campaign_id: number;
  campaign_name?: string | null;
  start_time: string;
  end_time?: string | null;
  repeatPost?: boolean;
  frequency?: string | null;
};
type ClientLite = { id: number };
type FeedbackLite = { id: number; status: string };
type LogLite = { id: number; level: string };
type AnalyticsLite = {
  total_posts: number;
  total_groups_reached: number;
  campaigns_run: number;
  recent?: unknown[];
};

type LivePool = {
  id: string;
  label: string;
  status: string;
  percent: number;
  detail: string;
};

type LiveRun = {
  active: boolean;
  run_id: number | null;
  campaign_name: string | null;
  status: string | null;
  phase: string | null;
  total: number;
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  remaining: number;
  preview: number;
};

type LiveDbEvent = {
  id: number | null;
  level: string;
  event_type: string;
  message: string;
  created_at: string | null;
};

type LiveDbPayload = {
  v: number;
  ts: string;
  pools: LivePool[];
  events: LiveDbEvent[];
  runs: LiveRun;
};

type OverviewData = {
  version: string | null;
  analytics: AnalyticsLite | null;
  products: ProductLite[] | null;
  targets: TargetLite[] | null;
  campaigns: CampaignLite[] | null;
  schedules: ScheduleLite[] | null;
  clients: ClientLite[] | null;
  feedback: FeedbackLite[] | null;
  logs: LogLite[] | null;
  live: LiveDbPayload | null;
};

const EMPTY_DATA: OverviewData = {
  version: null,
  analytics: null,
  products: null,
  targets: null,
  campaigns: null,
  schedules: null,
  clients: null,
  feedback: null,
  logs: null,
  live: null,
};

type FetchResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function getJson<T>(url: string, timeout = 15000): Promise<FetchResult<T>> {
  try {
    const response = await api.get<T>(url, { timeout });
    return { ok: true, data: response.data };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

function hasNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const POOL_TONES: Record<
  string,
  { chip: string; dot: string; tile: string; label: string }
> = {
  ok: {
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    tile: 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    label: 'Connected',
  },
  warning: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    label: 'Needs attention',
  },
  critical: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
    tile: 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    label: 'Unavailable',
  },
  idle: {
    chip: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
    tile: 'border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-muted',
    label: 'Idle',
  },
};

function poolTone(status?: string) {
  return POOL_TONES[(status || '').toLowerCase()] ?? POOL_TONES.idle;
}

function connectionAccentFor(status?: string): Accent {
  const key = (status || '').toLowerCase();
  if (key === 'ok') return 'emerald';
  if (key === 'critical') return 'rose';
  if (key === 'idle') return 'slate';
  return 'amber';
}

function connectionLabel(pool: LivePool | null): string {
  if (!pool) return 'Checking';
  const key = (pool.status || '').toLowerCase();
  if (key === 'ok') return 'Connected';
  if (key === 'critical') return 'Unavailable';
  if (key === 'idle') return 'Idle';
  if (key === 'warning') return 'Needs attention';
  return pool.label || 'Unknown';
}

type RunTone = { label: string; chip: string; dot: string };

function runStatusInfo(status: string | null | undefined, active = false): RunTone {
  const key = (status || '').toLowerCase();
  if (key === 'running' || key === 'starting' || key === 'reconnecting') {
    return {
      label: key === 'starting' ? 'Starting' : key === 'reconnecting' ? 'Reconnecting' : 'Running',
      chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
      dot: 'bg-emerald-500',
    };
  }
  if (key === 'paused' || key === 'waiting_login' || key === 'waiting_qr' || active) {
    const waiting = key === 'waiting_login' || key === 'waiting_qr';
    return {
      label: waiting ? 'Waiting for WhatsApp' : key === 'paused' ? 'Paused' : 'Active',
      chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
      dot: 'bg-amber-500',
    };
  }
  if (key === 'completed') {
    return {
      label: 'Completed',
      chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
      dot: 'bg-emerald-500',
    };
  }
  if (key === 'failed' || key === 'error') {
    return {
      label: 'Failed',
      chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
      dot: 'bg-rose-500',
    };
  }
  if (key === 'interrupted' || key === 'stopped' || key === 'cancelled' || key === 'canceled') {
    return {
      label: key === 'interrupted' ? 'Interrupted' : 'Stopped',
      chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
      dot: 'bg-amber-500',
    };
  }
  if (key === 'idle') {
    return {
      label: 'Idle',
      chip: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
      dot: 'bg-slate-400',
    };
  }
  return {
    label: key ? key.replace(/_/g, ' ') : 'Unknown',
    chip: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  };
}

function humanize(value: string | null | undefined): string {
  if (!value) return '—';
  const text = value.replace(/_/g, ' ').trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '—';
}

function eventDot(level: string, eventType: string): string {
  const lvl = (level || '').toLowerCase();
  if (lvl === 'error' || lvl === 'critical') return 'bg-rose-500';
  if (lvl === 'warning' || lvl === 'warn') return 'bg-amber-500';
  const type = (eventType || '').toLowerCase();
  if (type.includes('sent') || type.includes('success')) return 'bg-emerald-500';
  if (type.includes('opening') || type.includes('start')) return 'bg-accent-soft';
  return 'bg-blue-500';
}

function logLevelCounts(logs: LogLite[] | null) {
  const list = logs ?? [];
  let errors = 0;
  let warnings = 0;
  for (const item of list) {
    const level = (item.level || '').toLowerCase();
    if (level === 'error' || level === 'critical') errors += 1;
    else if (level === 'warning' || level === 'warn') warnings += 1;
  }
  return { errors, warnings };
}

type UpcomingItem = {
  key: string;
  title: string;
  start: string;
  ts: number;
  meta: string;
  page: OverviewPageKey;
};

function cadenceLabel(repeatPost?: boolean, frequency?: string | null): string {
  if (!repeatPost) return 'One-off';
  const freq = (frequency || '').toLowerCase();
  if (!freq) return 'Repeating';
  return `${freq.charAt(0).toUpperCase()}${freq.slice(1)} repeat`;
}

function UpcomingDateTile({ ts }: { ts: number }) {
  const date = new Date(ts);
  const month = date.toLocaleDateString(undefined, { month: 'short' });
  const day = date.toLocaleDateString(undefined, { day: 'numeric' });
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return (
    <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-accent/20 bg-accent/5 text-center">
      <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-accent-soft">{month}</span>
      <span className={cx('text-sm font-bold leading-tight tabular-nums', TEXT_PRIMARY)}>{day}</span>
      <span className={cx('text-[9px] leading-none tabular-nums', TEXT_MUTED)}>{time}</span>
    </span>
  );
}

function RunMetric({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
      <div className={cx('text-[10px] font-bold uppercase tracking-[0.12em]', TEXT_MUTED)}>{label}</div>
      <div className={cx('mt-1 text-xl font-bold tabular-nums tracking-tight', tone)}>
        {formatNumber(value)}
      </div>
    </div>
  );
}

export default function OverviewPage({
  onNavigate,
  scopeInfo,
}: {
  onNavigate: (page: OverviewPageKey) => void;
  scopeInfo: ScopeInfo | null;
}) {
  const [data, setData] = useState<OverviewData>(EMPTY_DATA);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [dismissedErrors, setDismissedErrors] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const mounted = useRef(true);
  const allSeq = useRef(0);
  const liveSeq = useRef(0);

  const loadAll = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    const seq = ++allSeq.current;
    if (mode === 'initial') setLoading(true);
    else setRefreshing(true);
    const [ver, analytics, products, targets, campaigns, schedules, clients, feedback, logsRes, live] =
      await Promise.all([
        getJson<{ version?: string }>('/version', 8000),
        getJson<AnalyticsLite>('/analytics'),
        getJson<ProductLite[]>('/products'),
        getJson<TargetLite[]>('/targets'),
        getJson<CampaignLite[]>('/campaigns'),
        getJson<ScheduleLite[]>('/schedules'),
        getJson<ClientLite[]>('/clients'),
        getJson<FeedbackLite[]>('/feedback'),
        getJson<LogLite[]>('/logs?limit=100'),
        getJson<LiveDbPayload>('/live/db', 9000),
      ]);
    if (!mounted.current || seq !== allSeq.current) return;

    const next: Partial<OverviewData> = {};
    const failed: string[] = [];

    if (ver.ok && typeof ver.data?.version === 'string') next.version = ver.data.version;
    else failed.push('version');

    if (analytics.ok && analytics.data && typeof analytics.data === 'object') {
      next.analytics = {
        total_posts: hasNumber(analytics.data.total_posts) ? analytics.data.total_posts : 0,
        total_groups_reached: hasNumber(analytics.data.total_groups_reached)
          ? analytics.data.total_groups_reached
          : 0,
        campaigns_run: hasNumber(analytics.data.campaigns_run) ? analytics.data.campaigns_run : 0,
        recent: Array.isArray(analytics.data.recent) ? analytics.data.recent : [],
      };
    } else failed.push('delivery totals');

    if (products.ok && Array.isArray(products.data)) next.products = products.data;
    else failed.push('products');
    if (targets.ok && Array.isArray(targets.data)) next.targets = targets.data;
    else failed.push('targets');
    if (campaigns.ok && Array.isArray(campaigns.data)) next.campaigns = campaigns.data;
    else failed.push('campaigns');
    if (schedules.ok && Array.isArray(schedules.data)) next.schedules = schedules.data;
    else failed.push('schedules');
    if (clients.ok && Array.isArray(clients.data)) next.clients = clients.data;
    else failed.push('clients');
    if (feedback.ok && Array.isArray(feedback.data)) next.feedback = feedback.data;
    else failed.push('feedback');
    if (logsRes.ok && Array.isArray(logsRes.data)) next.logs = logsRes.data;
    else failed.push('logs');

    if (live.ok && live.data && typeof live.data === 'object' && live.data.runs) {
      next.live = live.data;
      setLiveError(null);
    } else {
      failed.push('live run');
      if (!live.ok) setLiveError(live.error);
    }

    setData((prev) => ({ ...prev, ...next }));
    setErrors(failed);
    setDismissedErrors(false);
    setLastUpdated(new Date());
    setLoading(false);
    setRefreshing(false);
  }, []);

  const loadLive = useCallback(async () => {
    const seq = ++liveSeq.current;
    const res = await getJson<LiveDbPayload>('/live/db', 9000);
    if (!mounted.current || seq !== liveSeq.current) return;
    if (res.ok && res.data && typeof res.data === 'object' && res.data.runs) {
      setData((prev) => ({ ...prev, live: res.data }));
      setLiveError(null);
      setLastUpdated(new Date());
      setErrors((prev) => prev.filter((item) => item !== 'live run'));
    } else if (!res.ok) {
      setLiveError(res.error);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadAll('initial');
    return () => {
      mounted.current = false;
    };
  }, [loadAll]);

  useEffect(() => {
    let cancelled = false;
    const tick = () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      void loadLive();
    };
    const timer = window.setInterval(tick, 8000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadLive]);

  const liveRun = data.live?.runs ?? null;
  const activeRun = Boolean(liveRun?.active);
  const connectionPool = data.live?.pools.find((pool) => pool.id === 'whatsapp') ?? null;
  const connectionTone = poolTone(connectionPool?.status);
  const connectionAccent = connectionAccentFor(connectionPool?.status);
  const runPool = data.live?.pools.find((pool) => pool.id === 'run_queue') ?? null;

  const productCounts = useMemo(() => {
    const list = data.products ?? [];
    let posted = 0;
    let pending = 0;
    let notPosted = 0;
    for (const product of list) {
      if (product.status === 'isPosted') posted += 1;
      else if (product.status === 'isPending') pending += 1;
      else notPosted += 1;
    }
    return { total: list.length, posted, pending, notPosted };
  }, [data.products]);

  const targetCounts = useMemo(() => {
    const list = data.targets ?? [];
    const active = list.filter((target) => Boolean(target.is_active) && !target.is_silenced).length;
    const silenced = list.filter((target) => Boolean(target.is_silenced)).length;
    return { total: list.length, active, silenced };
  }, [data.targets]);

  const campaignCounts = useMemo(() => {
    const list = data.campaigns ?? [];
    const running = list.filter((campaign) => campaign.status === 'isRunning').length;
    const scheduled = list.filter((campaign) => campaign.status === 'isScheduledFor').length;
    return { total: list.length, running, scheduled };
  }, [data.campaigns]);

  const feedbackCounts = useMemo(() => {
    const list = data.feedback ?? [];
    const open = list.filter((item) => item.status === 'new').length;
    return { total: list.length, open };
  }, [data.feedback]);

  const logCounts = useMemo(() => logLevelCounts(data.logs), [data.logs]);

  const upcoming = useMemo<UpcomingItem[]>(() => {
    const scheduleList = data.schedules;
    const campaignList = data.campaigns;
    if (scheduleList === null && campaignList === null) return [];
    const now = Date.now();
    const items: UpcomingItem[] = [];
    const coveredCampaigns = new Set<number>();

    for (const schedule of scheduleList ?? []) {
      const ts = parseWallClock(schedule.start_time);
      if (!ts || ts < now - 60_000) continue;
      coveredCampaigns.add(schedule.campaign_id);
      items.push({
        key: `schedule-${schedule.id}`,
        title: schedule.campaign_name || `Campaign #${schedule.campaign_id}`,
        start: schedule.start_time,
        ts,
        meta: cadenceLabel(schedule.repeatPost, schedule.frequency),
        page: 'schedules',
      });
    }

    for (const campaign of campaignList ?? []) {
      if (campaign.status !== 'isScheduledFor' && campaign.status !== 'isBusy') continue;
      if (coveredCampaigns.has(campaign.id)) continue;
      const start = campaign.next_run_at || campaign.scheduled_time;
      if (!start) continue;
      const ts = parseWallClock(start);
      if (!ts || ts < now - 60_000) continue;
      items.push({
        key: `campaign-${campaign.id}`,
        title: campaign.name,
        start,
        ts,
        meta: cadenceLabel(campaign.repeatPost, campaign.frequency),
        page: 'campaigns',
      });
    }

    return items.sort((a, b) => a.ts - b.ts).slice(0, 3);
  }, [data.schedules, data.campaigns]);

  type AttentionItem = {
    key: string;
    icon: IconName;
    label: string;
    caption: string;
    page: OverviewPageKey;
    tile: string;
  };

  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    const failed = liveRun?.failed ?? 0;
    if (failed > 0) {
      items.push({
        key: 'failed-run',
        icon: 'xCircle',
        label: `${formatNumber(failed)} failed in the latest run`,
        caption: 'Review the run targets and events in Live.',
        page: 'live',
        tile: 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
      });
    }
    if (targetCounts.silenced > 0) {
      items.push({
        key: 'silenced',
        icon: 'target',
        label: `${formatNumber(targetCounts.silenced)} silenced target${targetCounts.silenced === 1 ? '' : 's'}`,
        caption: 'Silenced targets are skipped until you unsilence them.',
        page: 'targets',
        tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
      });
    }
    if (feedbackCounts.open > 0) {
      items.push({
        key: 'feedback',
        icon: 'messageQuestion',
        label: `${formatNumber(feedbackCounts.open)} new feedback item${feedbackCounts.open === 1 ? '' : 's'}`,
        caption: 'Feedback that has not been triaged yet.',
        page: 'feedback',
        tile: 'border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/25 dark:bg-accent/10 dark:text-accent-soft',
      });
    }
    if (logCounts.errors > 0) {
      items.push({
        key: 'log-errors',
        icon: 'fileText',
        label: `${formatNumber(logCounts.errors)} error line${logCounts.errors === 1 ? '' : 's'} in recent logs`,
        caption: 'From the latest 100 log entries loaded here.',
        page: 'logs',
        tile: 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
      });
    }
    if (logCounts.warnings > 0) {
      items.push({
        key: 'log-warnings',
        icon: 'alert',
        label: `${formatNumber(logCounts.warnings)} warning line${logCounts.warnings === 1 ? '' : 's'} in recent logs`,
        caption: 'From the latest 100 log entries loaded here.',
        page: 'logs',
        tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
      });
    }
    return items.slice(0, 4);
  }, [liveRun?.failed, targetCounts.silenced, feedbackCounts.open, logCounts.errors, logCounts.warnings]);

  const recentEvents = useMemo(() => {
    const events = data.live?.events ?? [];
    return events.slice(-5).reverse();
  }, [data.live?.events]);

  const runPercent =
    liveRun && liveRun.total > 0
      ? Math.min(100, Math.max(0, Math.round((liveRun.processed / liveRun.total) * 100)))
      : 0;
  const runStatus = runStatusInfo(liveRun?.status, activeRun);
  const phaseLabel = humanize(liveRun?.phase);
  const liveLoading = loading && !data.live;
  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })
    : null;

  const errorMessage =
    errors.length > 0 ? `Some overview data could not be loaded: ${errors.join(', ')}.` : '';

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Command centre"
        title="Overview"
        description="A quick glance at what the bot is doing, what is queued next, and where attention may be needed. Data comes straight from the running backend."
        icon="grid"
        accent="purple"
        badges={
          <>
            <HeroPill
              icon="building"
              label="Workspace"
              value={scopeInfo ? `${scopeInfo.workspace_name} · ${scopeInfo.account_label}` : 'Loading'}
              accent="purple"
            />
            <HeroPill
              icon="wifi"
              label="Connection"
              value={data.live ? connectionLabel(connectionPool) : liveError ? 'Unavailable' : 'Checking'}
              accent={connectionAccent}
            />
            <HeroPill
              icon="download"
              label="Version"
              value={data.version ? versionLabel(data.version) : '—'}
              accent="cyan"
            />
            {updatedLabel && (
              <span className={cx('inline-flex items-center gap-1.5 px-1 text-[11px]', TEXT_MUTED)}>
                <Icon name="refresh" className="h-3 w-3" />
                Updated {updatedLabel}
              </span>
            )}
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void loadAll('refresh')}
              disabled={loading || refreshing}
              className={SECONDARY_BTN}
            >
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Refresh
            </button>
            <button type="button" onClick={() => onNavigate('live')} className={PRIMARY_BTN}>
              <Icon name="activity" className="h-4 w-4" />
              Open Live
            </button>
          </>
        }
      />

      {errorMessage && !dismissedErrors && (
        <InlineBanner
          tone="error"
          message={errorMessage}
          onDismiss={() => setDismissedErrors(true)}
        />
      )}

      <section aria-label="Operations summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Products"
          value={data.products ? productCounts.total : '—'}
          caption={
            data.products
              ? `${formatNumber(productCounts.posted)} posted · ${formatNumber(productCounts.pending)} pending · ${formatNumber(productCounts.notPosted)} not posted`
              : 'Catalog unavailable'
          }
          icon="package"
          accent="purple"
          loading={loading && data.products === null}
          onClick={() => onNavigate('products')}
        />
        <StatCard
          label="Active targets"
          value={data.targets ? targetCounts.active : '—'}
          caption={
            data.targets
              ? `${formatNumber(targetCounts.total)} total · ${formatNumber(targetCounts.silenced)} silenced`
              : 'Targets unavailable'
          }
          icon="target"
          accent="blue"
          loading={loading && data.targets === null}
          onClick={() => onNavigate('targets')}
        />
        <StatCard
          label="Campaigns"
          value={data.campaigns ? campaignCounts.total : '—'}
          caption={
            data.campaigns
              ? `${formatNumber(campaignCounts.running)} running · ${formatNumber(campaignCounts.scheduled)} scheduled`
              : 'Campaigns unavailable'
          }
          icon="megaphone"
          accent="cyan"
          loading={loading && data.campaigns === null}
          onClick={() => onNavigate('campaigns')}
        />
        <StatCard
          label="Posts delivered"
          value={data.analytics ? data.analytics.total_posts : '—'}
          caption={
            data.analytics
              ? `${formatNumber(data.analytics.total_groups_reached)} group reaches · ${formatNumber(data.analytics.campaigns_run)} campaigns run`
              : 'Delivery totals unavailable'
          }
          icon="send"
          accent="emerald"
          loading={loading && data.analytics === null}
          onClick={() => onNavigate('analytics')}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section
            aria-label="Live operations"
            className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
          >
            <div
              aria-hidden
              className={cx(
                'pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full blur-3xl',
                activeRun ? 'bg-emerald-500/10' : 'bg-accent/10',
              )}
            />
            <div className="relative flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span
                  className={cx(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
                    activeRun
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                      : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary',
                  )}
                >
                  <Icon name="activity" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Live operations</h2>
                  <p className={cx('mt-0.5 text-xs leading-relaxed', TEXT_MUTED)}>
                    {activeRun
                      ? 'A campaign run is active right now.'
                      : 'No campaign is running. The latest recorded run is shown below.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
              >
                <Icon name="eye" className="h-3.5 w-3.5" />
                Open Live
              </button>
            </div>

            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              {data.live && connectionPool ? (
                <>
                  <span
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                      connectionTone.chip,
                    )}
                  >
                    <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', connectionTone.dot)} />
                    {connectionPool.detail || connectionLabel(connectionPool)}
                  </span>
                  {runPool && (
                    <span className={cx('inline-flex items-center gap-1.5 text-[11px]', TEXT_MUTED)}>
                      <Icon name="layers" className="h-3.5 w-3.5" />
                      {runPool.detail}
                    </span>
                  )}
                </>
              ) : liveError ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-300">
                  <Icon name="alert" className="h-3.5 w-3.5" />
                  {liveError}
                </span>
              ) : (
                <Skeleton className="h-6 w-52 rounded-full" />
              )}
              {data.live?.ts && (
                <span className={cx('ml-auto text-[11px]', TEXT_MUTED)}>
                  Live snapshot {formatWallClockDateTime(data.live.ts)}
                </span>
              )}
            </div>

            {liveLoading ? (
              <div className="relative mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-line/[0.1] dark:bg-surface-2/60">
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-5 w-20 rounded-full" />
                </div>
                <Skeleton className="h-2.5 w-full rounded-full" />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-16 rounded-xl" />
                  ))}
                </div>
              </div>
            ) : !data.live ? (
              <div className="relative mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-center dark:border-line/[0.1] dark:bg-surface-2/60">
                <p className={cx('text-sm font-medium', TEXT_PRIMARY)}>Live run status unavailable</p>
                <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                  The dashboard could not read <span className="font-mono">/live/db</span>.
                </p>
                <button
                  type="button"
                  onClick={() => void loadLive()}
                  className={cx(SECONDARY_BTN, 'mt-3 px-3 py-1.5 text-xs')}
                >
                  <Icon name="refresh" className="h-3.5 w-3.5" />
                  Try again
                </button>
              </div>
            ) : liveRun ? (
              <div className="relative mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-line/[0.1] dark:bg-surface-2/60">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className={cx('text-[10px] font-bold uppercase tracking-[0.14em]', TEXT_MUTED)}>
                      {activeRun ? 'Run in progress' : 'Latest recorded run'}
                    </div>
                    <div className={cx('mt-1 truncate text-base font-semibold', TEXT_PRIMARY)}>
                      {liveRun.campaign_name || `Run #${liveRun.run_id ?? '—'}`}
                    </div>
                    <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                      Phase: {phaseLabel}
                      {liveRun.run_id ? ` · Run #${liveRun.run_id}` : ''}
                    </div>
                  </div>
                  <span
                    className={cx(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                      runStatus.chip,
                    )}
                  >
                    <span
                      aria-hidden
                      className={cx(
                        'h-1.5 w-1.5 rounded-full',
                        runStatus.dot,
                        activeRun && 'motion-safe:animate-pulse',
                      )}
                    />
                    {runStatus.label}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={cx('font-medium', TEXT_SECONDARY)}>
                      {formatNumber(liveRun.processed)} of {formatNumber(liveRun.total)} targets processed
                    </span>
                    <span className={cx('font-bold tabular-nums', TEXT_PRIMARY)}>{runPercent}%</span>
                  </div>
                  <div
                    className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-surface-3"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={runPercent}
                    aria-label="Latest run progress"
                  >
                    <div
                      className={cx(
                        'h-full rounded-full bg-gradient-to-r transition-[width] duration-500',
                        activeRun
                          ? 'from-emerald-500 to-teal-400'
                          : runStatus.label === 'Failed'
                            ? 'from-rose-500 to-red-400'
                            : 'from-accent to-accent-soft',
                      )}
                      style={{ width: `${runPercent}%` }}
                    />
                  </div>
                  {liveRun.preview > 0 && (
                    <p className={cx('mt-1.5 text-[11px]', TEXT_MUTED)}>
                      Preview queue: {formatNumber(liveRun.preview)} more target{liveRun.preview === 1 ? '' : 's'} in
                      the remaining coverage preview.
                    </p>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <RunMetric
                    label="Sent"
                    value={liveRun.sent}
                    tone="text-emerald-600 dark:text-emerald-300"
                  />
                  <RunMetric
                    label="Failed"
                    value={liveRun.failed}
                    tone={
                      liveRun.failed > 0
                        ? 'text-rose-600 dark:text-rose-300'
                        : TEXT_PRIMARY
                    }
                  />
                  <RunMetric label="Skipped" value={liveRun.skipped} tone={TEXT_PRIMARY} />
                  <RunMetric
                    label="Remaining"
                    value={liveRun.remaining}
                    tone="text-amber-600 dark:text-amber-300"
                  />
                </div>
              </div>
            ) : (
              <div className="relative mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-line/[0.16]">
                <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary">
                  <Icon name="megaphone" className="h-5 w-5" />
                </span>
                <p className={cx('mt-2.5 text-sm font-semibold', TEXT_PRIMARY)}>No campaign run yet</p>
                <p className={cx('mx-auto mt-1 max-w-md text-xs leading-relaxed', TEXT_MUTED)}>
                  Start a campaign from the Campaigns page. Its progress, counters and recent events will appear
                  here as soon as the runner picks it up.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('campaigns')}
                  className={cx(SECONDARY_BTN, 'mt-3 px-3 py-1.5 text-xs')}
                >
                  <Icon name="megaphone" className="h-3.5 w-3.5" />
                  Open Campaigns
                </button>
              </div>
            )}
          </section>

          <section
            aria-label="Latest run events"
            className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                  <Icon name="zap" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Latest run events</h2>
                  <p className={cx('mt-0.5 text-xs leading-relaxed', TEXT_MUTED)}>
                    The newest entries from the latest campaign run, newest first.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onNavigate('logs')}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
                >
                  Logs
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('dataflow')}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
                >
                  Dataflow
                </button>
              </div>
            </div>

            <div className="mt-4">
              {loading && !data.live ? (
                <div role="status" aria-label="Loading recent events" className="space-y-3">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <Skeleton className="mt-1 h-2.5 w-2.5 rounded-full" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3 w-4/5" />
                        <Skeleton className="h-2.5 w-24" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : recentEvents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 px-4 py-7 text-center dark:border-line/[0.16]">
                  <p className={cx('text-sm font-medium', TEXT_PRIMARY)}>No run events recorded yet</p>
                  <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                    Events appear here, in Live and in Dataflow once a campaign run reports activity.
                  </p>
                </div>
              ) : (
                <ol className="divide-y divide-slate-100 dark:divide-line/[0.08]">
                  {recentEvents.map((event, index) => (
                    <li
                      key={event.id ?? `${event.created_at}-${index}`}
                      className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span
                        aria-hidden
                        className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', eventDot(event.level, event.event_type))}
                      />
                      <div className="min-w-0 flex-1">
                        <p className={cx('line-clamp-2 text-xs leading-relaxed', TEXT_SECONDARY)}>
                          {event.message || 'Run event'}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-ink-muted dark:text-ink-muted">
                          <span className="font-mono">{event.event_type || 'event'}</span>
                          {event.created_at && (
                            <>
                              <span aria-hidden>·</span>
                              <span title={formatWallClockDateTime(event.created_at)}>
                                {formatWallClockRelative(event.created_at)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>
        </div>

        <div className="space-y-4">
          <section
            aria-label="Upcoming schedule"
            className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                  <Icon name="calendar" className="h-5 w-5" />
                </span>
                <div>
                  <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Upcoming schedule</h2>
                  <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>The next scheduled campaign starts.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('schedules')}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-accent-soft transition hover:bg-accent/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                View all
              </button>
            </div>

            <div className="mt-4">
              {loading && data.schedules === null && data.campaigns === null ? (
                <div className="space-y-3">
                  {Array.from({ length: 2 }).map((_, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <Skeleton className="h-12 w-12 rounded-xl" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-3/4" />
                        <Skeleton className="h-2.5 w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : upcoming.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center dark:border-line/[0.16]">
                  <p className={cx('text-sm font-medium', TEXT_PRIMARY)}>No upcoming schedules</p>
                  <p className={cx('mx-auto mt-1 max-w-xs text-xs leading-relaxed', TEXT_MUTED)}>
                    {data.schedules === null && data.campaigns === null
                      ? 'Schedules could not be loaded.'
                      : 'No scheduled campaign starts are queued for the future.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('schedules')}
                    className={cx(SECONDARY_BTN, 'mt-3 px-3 py-1.5 text-xs')}
                  >
                    <Icon name="calendar" className="h-3.5 w-3.5" />
                    Open Schedules
                  </button>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {upcoming.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.page)}
                        className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-accent/35 hover:bg-accent/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.1] dark:bg-surface-2/60 dark:hover:border-accent/35 dark:hover:bg-accent/10"
                      >
                        <UpcomingDateTile ts={item.ts} />
                        <span className="min-w-0 flex-1">
                          <span className={cx('block truncate text-sm font-semibold', TEXT_PRIMARY)}>
                            {item.title}
                          </span>
                          <span className={cx('mt-0.5 block truncate text-[11px]', TEXT_MUTED)}>
                            {item.meta} · {formatWallClockRelative(item.start)}
                          </span>
                          <span className={cx('mt-0.5 block truncate text-[10px]', TEXT_MUTED)}>
                            {formatWallClockDateTime(item.start)}
                          </span>
                        </span>
                        <Icon name="chevronRight" className="h-4 w-4 shrink-0 text-slate-400 dark:text-ink-subtle" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section
            aria-label="Needs attention"
            className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
                <Icon name="shieldAlert" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Needs attention</h2>
                <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>Items surfaced by the loaded data.</p>
              </div>
            </div>

            <div className="mt-4">
              {loading && !data.live && data.feedback === null && data.targets === null ? (
                <div className="space-y-3">
                  {Array.from({ length: 2 }).map((_, index) => (
                    <div key={index} className="flex items-center gap-3">
                      <Skeleton className="h-8 w-8 rounded-lg" />
                      <div className="flex-1 space-y-1.5">
                        <Skeleton className="h-3.5 w-3/4" />
                        <Skeleton className="h-2.5 w-1/2" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : attention.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-5 text-center dark:border-emerald-500/20 dark:bg-emerald-500/5">
                  <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <Icon name="checkCircle" className="h-4 w-4" />
                  </span>
                  <p className={cx('mt-2 text-sm font-semibold', TEXT_PRIMARY)}>Nothing flagged</p>
                  <p className={cx('mx-auto mt-1 max-w-xs text-xs leading-relaxed', TEXT_MUTED)}>
                    {data.feedback === null && data.targets === null && data.logs === null
                      ? 'The checks that feed this card could not be loaded.'
                      : 'No failed run targets, silenced targets, new feedback, or recent log errors in the loaded data.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {attention.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.page)}
                        className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-accent/35 hover:bg-accent/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.1] dark:bg-surface-2/60 dark:hover:border-accent/35 dark:hover:bg-accent/10"
                      >
                        <span
                          className={cx(
                            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                            item.tile,
                          )}
                        >
                          <Icon name={item.icon} className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={cx('block text-xs font-semibold', TEXT_PRIMARY)}>{item.label}</span>
                          <span className={cx('mt-0.5 block text-[11px] leading-relaxed', TEXT_MUTED)}>
                            {item.caption}
                          </span>
                        </span>
                        <Icon name="chevronRight" className="mt-1 h-4 w-4 shrink-0 text-slate-400 dark:text-ink-subtle" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section
            aria-label="Workspace snapshot"
            className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/25 dark:bg-accent/10 dark:text-accent-soft">
                <Icon name="layers" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Workspace snapshot</h2>
                <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>Catalog progress and saved workspace items.</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-line/[0.1] dark:bg-surface-2/60">
              <div className="flex items-center justify-between gap-2">
                <span className={cx('text-[10px] font-bold uppercase tracking-[0.12em]', TEXT_MUTED)}>
                  Product posting status
                </span>
                <span className={cx('text-[11px] font-semibold tabular-nums', TEXT_PRIMARY)}>
                  {data.products ? `${formatNumber(productCounts.total)} total` : '—'}
                </span>
              </div>
              {data.products ? (
                <>
                  <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-surface-3">
                    {productCounts.posted > 0 && (
                      <span
                        className="h-full bg-emerald-500"
                        style={{ width: `${(productCounts.posted / Math.max(1, productCounts.total)) * 100}%` }}
                        title={`${productCounts.posted} posted`}
                      />
                    )}
                    {productCounts.pending > 0 && (
                      <span
                        className="h-full bg-blue-500"
                        style={{ width: `${(productCounts.pending / Math.max(1, productCounts.total)) * 100}%` }}
                        title={`${productCounts.pending} pending`}
                      />
                    )}
                    {productCounts.notPosted > 0 && (
                      <span
                        className="h-full bg-slate-400 dark:bg-slate-500"
                        style={{ width: `${(productCounts.notPosted / Math.max(1, productCounts.total)) * 100}%` }}
                        title={`${productCounts.notPosted} not posted`}
                      />
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-500" />
                      <span className={TEXT_SECONDARY}>Posted</span>
                      <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                        {formatNumber(productCounts.posted)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="h-2 w-2 rounded-full bg-blue-500" />
                      <span className={TEXT_SECONDARY}>Pending</span>
                      <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                        {formatNumber(productCounts.pending)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span aria-hidden className="h-2 w-2 rounded-full bg-slate-400" />
                      <span className={TEXT_SECONDARY}>Not posted</span>
                      <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                        {formatNumber(productCounts.notPosted)}
                      </span>
                    </span>
                  </div>
                </>
              ) : (
                <p className={cx('mt-2 text-xs', TEXT_MUTED)}>Product catalog unavailable.</p>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('clients')}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-accent/35 hover:bg-accent/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.1] dark:bg-surface-2/60"
              >
                <span className={cx('flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide', TEXT_MUTED)}>
                  <Icon name="users" className="h-3 w-3" />
                  Clients
                </span>
                <span className={cx('mt-1 block text-lg font-bold tabular-nums', TEXT_PRIMARY)}>
                  {data.clients ? formatNumber(data.clients.length) : '—'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('schedules')}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-accent/35 hover:bg-accent/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.1] dark:bg-surface-2/60"
              >
                <span className={cx('flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide', TEXT_MUTED)}>
                  <Icon name="calendar" className="h-3 w-3" />
                  Schedules
                </span>
                <span className={cx('mt-1 block text-lg font-bold tabular-nums', TEXT_PRIMARY)}>
                  {data.schedules ? formatNumber(data.schedules.length) : '—'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('feedback')}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 text-left transition hover:border-accent/35 hover:bg-accent/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.1] dark:bg-surface-2/60"
              >
                <span className={cx('flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide', TEXT_MUTED)}>
                  <Icon name="messageQuestion" className="h-3 w-3" />
                  Feedback
                </span>
                <span className={cx('mt-1 block text-lg font-bold tabular-nums', TEXT_PRIMARY)}>
                  {data.feedback ? formatNumber(feedbackCounts.open) : '—'}
                </span>
                <span className={cx('mt-0.5 block text-[10px]', TEXT_MUTED)}>
                  {data.feedback ? `new of ${formatNumber(feedbackCounts.total)}` : 'unavailable'}
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>

      <InstallAppCard />

      {data.version && (
        <p className={cx('px-1 text-center text-[11px]', TEXT_MUTED)}>
          Marketing Bot {versionLabel(data.version)} · Updates are manual — the bell in the sidebar shows new GitHub
          releases, and nothing installs unless you choose it.
        </p>
      )}
    </div>
  );
}
