import { useEffect, useMemo, useRef, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  Skeleton,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type IconName,
} from './accounts/ui';
import {
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  HeroPill,
  Pagination,
  SearchField,
  SegmentedTabs,
  StatCard,
} from './crm/crmUi';
import {
  campaignTypeMeta,
  displayLink,
  externalHref,
  formatNumber,
  formatWallClockDateTime,
  formatWallClockRelative,
} from './crm/crmShared';
import { useTableFilters } from '../hooks/useTableFilters';

type Connection = {
  state: string;
  message: string | null;
  attempt: number;
  max_attempts: number | null;
  qr_visible: boolean;
  next_retry_at: string | null;
  updated_at: string | null;
};

type CurrentTarget = {
  type: string;
  id: number;
  name: string;
  source_name: string | null;
  attempts: number;
  message: string | null;
  status: string;
  failures?: number;
  total_misses?: number;
  daily_count?: number;
  daily_cap?: number;
  is_silenced?: boolean;
};

type RunProduct = { id: number | null; name: string | null; link?: string | null; has_media?: boolean };

type Run = {
  id: number;
  campaign_id: number;
  campaign_name: string | null;
  campaign_type: string | null;
  status: string;
  phase: string;
  product: RunProduct | null;
  source: RunProduct | null;
  current_target: CurrentTarget | null;
  counts: {
    total: number;
    processed: number;
    sent: number;
    failed: number;
    skipped: number;
    remaining: number;
    preview: number;
  };
  skip_requested: boolean;
  cycle_complete: boolean;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  last_update: string | null;
  elapsed_seconds: number | null;
};

type ActiveResponse = {
  active: boolean;
  run: Run | null;
  last_run: Run | null;
  connection: Connection;
};

type RunTarget = {
  id: number;
  target_type: string;
  target_id: number;
  target_name: string | null;
  source_name: string | null;
  status: string;
  attempts: number;
  message: string | null;
  batch_no: number | null;
  started_at: string | null;
  finished_at: string | null;
};

type RunEvent = {
  id: number;
  level: string;
  event_type: string;
  message: string;
  target_name: string | null;
  created_at: string;
};

type PreviewTarget = {
  target_id: number;
  target_name: string | null;
  target_type: string;
  batch_no: number | null;
};

type RemainingResponse = {
  campaign_id: number;
  run_id: number | null;
  current: RunTarget[];
  preview: PreviewTarget[];
  total: number;
};

type SessionQr = {
  available: boolean;
  qr_data_url: string | null;
  message: string | null;
  headless: boolean;
  browser_open: boolean;
  state: string | null;
};

type SessionStatus = {
  session_exists: boolean;
  connected: boolean;
  ever_connected?: boolean;
  headless?: boolean;
  browser_open?: boolean;
  state?: string | null;
  qr_visible?: boolean;
};

type RemainingRow = {
  key: string;
  index: number;
  name: string;
  batch: number | string | null;
  status: string;
  source: string;
  preview: boolean;
};

const CONNECTION_META: Record<
  string,
  { chip: string; dot: string; glow: string; tile: string; icon: IconName; pulse: boolean }
> = {
  connected: {
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    glow: 'bg-emerald-500/15',
    tile: 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    icon: 'wifi',
    pulse: true,
  },
  launching: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    glow: 'bg-amber-500/15',
    tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    icon: 'loader',
    pulse: true,
  },
  loading: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    glow: 'bg-amber-500/15',
    tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    icon: 'loader',
    pulse: true,
  },
  reconnecting: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    glow: 'bg-amber-500/15',
    tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    icon: 'refresh',
    pulse: true,
  },
  waiting_login: {
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
    glow: 'bg-blue-500/15',
    tile: 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    icon: 'phone',
    pulse: true,
  },
  waiting_qr: {
    chip: 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    dot: 'bg-cyan-500',
    glow: 'bg-cyan-500/15',
    tile: 'border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    icon: 'phone',
    pulse: true,
  },
  disconnected: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
    glow: 'bg-rose-500/15',
    tile: 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    icon: 'wifiOff',
    pulse: false,
  },
  error: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
    glow: 'bg-rose-500/15',
    tile: 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    icon: 'wifiOff',
    pulse: false,
  },
  stopped: {
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
    glow: 'bg-slate-500/10',
    tile: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-slate-300',
    icon: 'wifiOff',
    pulse: false,
  },
  unknown: {
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
    glow: 'bg-slate-500/10',
    tile: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-slate-300',
    icon: 'wifiOff',
    pulse: false,
  },
};

const TARGET_STATUS_LABELS: Record<string, string> = {
  pending: 'Remaining',
  current: 'Current',
  sent: 'Sent',
  failed: 'Missed',
  skipped: 'Skipped',
  deferred: 'Deferred',
  upcoming: 'Upcoming',
};

const TARGET_STATUS_STYLES: Record<string, { chip: string; dot: string }> = {
  pending: {
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  current: {
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
  },
  sent: {
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  failed: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  skipped: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  deferred: {
    chip: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    dot: 'bg-purple-500',
  },
  upcoming: {
    chip: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
};

const TARGET_STATUS_OPTIONS = Object.entries(TARGET_STATUS_LABELS).map(([value, label]) => ({ value, label }));

const LEVEL_STYLES: Record<string, string> = {
  error: 'border-rose-400/30 bg-rose-500/10 text-rose-300',
  warning: 'border-amber-400/30 bg-amber-500/10 text-amber-300',
  info: 'border-slate-500/30 bg-slate-500/10 text-slate-300',
};

const DEFAULT_LIVE_POLL_MS = 2000;
const DEFAULT_QR_POLL_MS = 3000;
const TABLE_PAGE_SIZE = 20;

function TargetStatusChip({ status }: { status: string }) {
  const style = TARGET_STATUS_STYLES[status] ?? TARGET_STATUS_STYLES.pending;
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        style.chip,
      )}
    >
      <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', style.dot)} />
      {TARGET_STATUS_LABELS[status] ?? status}
    </span>
  );
}

function RunStatusChip({ status }: { status: string }) {
  const s = (status ?? '').toLowerCase();
  let chip = 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300';
  let dot = 'bg-slate-400';
  let pulse = false;
  if (['running', 'starting', 'isrunning'].includes(s)) {
    chip = 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300';
    dot = 'bg-emerald-500';
    pulse = true;
  } else if (['completed', 'ok', 'sent'].includes(s)) {
    chip = 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300';
    dot = 'bg-emerald-500';
  } else if (['interrupted', 'stopped', 'skipped', 'isbusy'].includes(s)) {
    chip = 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300';
    dot = 'bg-amber-500';
  } else if (['failed', 'error'].includes(s)) {
    chip = 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300';
    dot = 'bg-rose-500';
  }
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', chip)}>
      <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', dot, pulse && 'motion-safe:animate-pulse')} />
      {status || 'unknown'}
    </span>
  );
}

function elapsedLabel(seconds: number | null): string {
  if (seconds === null || seconds === undefined) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m ${secs}s`;
}

function sourceLabel(run: Run | null): string {
  if (!run) return '—';
  if (run.campaign_type === 'myGroupLink') {
    return run.source?.name ?? run.product?.name ?? 'Waiting for link source';
  }
  return run.product?.name ?? (run.campaign_type === 'product_client' ? 'Waiting for product' : 'No product');
}

function formatTimeOrDash(value: string | null | undefined): string {
  if (!value) return '—';
  return formatWallClockDateTime(value);
}

export default function LivePage({ initialCampaignId }: { initialCampaignId?: number | null }) {
  const [livePollMs, setLivePollMs] = useState(DEFAULT_LIVE_POLL_MS);
  const [qrPollMs, setQrPollMs] = useState(DEFAULT_QR_POLL_MS);
  const [active, setActive] = useState<ActiveResponse | null>(null);
  const [scopedRun, setScopedRun] = useState<Run | null>(null);
  const [targets, setTargets] = useState<RunTarget[]>([]);
  const [remaining, setRemaining] = useState<RemainingResponse | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [tab, setTab] = useState<'remaining' | 'missed' | 'targets' | 'events'>('remaining');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'skip' | 'stop' | null>(null);
  const [busyAction, setBusyAction] = useState<'skip' | 'stop' | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [qr, setQr] = useState<SessionQr | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus | null>(null);
  const [tablePage, setTablePage] = useState(1);

  const currentRunId = useRef<number | null>(null);
  const lastEventId = useRef(0);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const stickToBottom = useRef(true);

  // Read the poll cadences from Settings once; clamp to the same bounds used there.
  useEffect(() => {
    let stopped = false;
    api
      .get<{ values: Record<string, number | string | boolean> }>('/settings')
      .then((res) => {
        const live = Number(res.data?.values?.live_poll_ms);
        const qr = Number(res.data?.values?.qr_poll_ms);
        if (stopped) return;
        if (Number.isFinite(live)) setLivePollMs(Math.max(500, Math.min(60000, live)));
        if (Number.isFinite(qr)) setQrPollMs(Math.max(500, Math.min(30000, qr)));
      })
      .catch(() => {
        // Keep defaults.
      });
    return () => {
      stopped = true;
    };
  }, []);

  useEffect(() => {
    let stopped = false;
    // A slow request must not stack up behind the poll interval; skip a tick
    // while the previous one is still in flight.
    let inFlight = false;

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await api.get<ActiveResponse>('/live/active');
        if (stopped) return;
        setActive(res.data);

        let run = res.data.run ?? res.data.last_run;
        // If opened from a campaign's Live button, show that campaign's newest
        // run even when another campaign is active.
        if (initialCampaignId && (!res.data.active || res.data.run?.campaign_id !== initialCampaignId)) {
          try {
            const runs = await api.get<Run[]>('/live/runs', {
              params: { campaign_id: initialCampaignId, limit: 1 },
            });
            if (!stopped && Array.isArray(runs.data) && runs.data.length) run = runs.data[0];
          } catch {
            // Keep the global last run fallback.
          }
        }
        if (!stopped) setScopedRun(run);
        if (!run) {
          if (stopped) return;
          setTargets([]);
          setRemaining(null);
          return;
        }

        if (currentRunId.current !== run.id) {
          currentRunId.current = run.id;
          lastEventId.current = 0;
          setEvents([]);
        }

        const [targetRes, remainingRes, eventRes] = await Promise.all([
          api.get<RunTarget[]>(`/live/runs/${run.id}/targets`),
          api.get<RemainingResponse>(`/live/campaigns/${run.campaign_id}/remaining`),
          api.get<RunEvent[]>(`/live/runs/${run.id}/events`, {
            params: { after_id: lastEventId.current, limit: 200 },
          }),
        ]);
        if (stopped) return;
        setTargets(Array.isArray(targetRes.data) ? targetRes.data : []);
        setRemaining(remainingRes.data);
        const fresh = Array.isArray(eventRes.data) ? eventRes.data : [];
        if (fresh.length) {
          lastEventId.current = Math.max(
            lastEventId.current,
            fresh[fresh.length - 1].id,
          );
          setEvents((prev) => {
            const seen = new Set(prev.map((event) => event.id));
            const added = fresh.filter((event) => !seen.has(event.id));
            return [...prev, ...added].slice(-500);
          });
        }
        setError(null);
      } catch (err) {
        if (!stopped) setError(getErrorMessage(err));
      } finally {
        inFlight = false;
      }
    };

    void tick();
    const timer = window.setInterval(() => void tick(), livePollMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [initialCampaignId, refreshKey, livePollMs]);

  useEffect(() => {
    if (stickToBottom.current && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [events]);

  // Poll the saved-session status so we know whether this machine has ever
  // paired WhatsApp. While headless is on and no session exists yet, the QR
  // panel stays visible instead of only appearing mid-run.
  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      try {
        const res = await api.get<SessionStatus>('/session/status');
        if (!stopped) setSessionStatus(res.data);
      } catch {
        if (!stopped) setSessionStatus(null);
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), livePollMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [livePollMs, refreshKey]);

  const run = active?.run ?? scopedRun ?? active?.last_run ?? null;
  const isActive = Boolean(active?.active && active.run && run && active.run.id === run.id);
  const connection = active?.connection;
  const connectionState = connection?.state ?? 'unknown';
  const connectionMeta = CONNECTION_META[connectionState] ?? CONNECTION_META.unknown;
  const bootLoading = active === null && !error;

  const needsQr = Boolean(
    connection?.qr_visible ||
      connection?.state === 'waiting_qr' ||
      connection?.state === 'waiting_login',
  );
  // Headless + never paired: keep the pairing panel on screen permanently so
  // the user does not have to hunt for it. Once WhatsApp has connected at
  // least once, fall back to showing it only while a login is pending. In
  // headed mode there is no hidden window, so the panel is pointless.
  const pairable = Boolean(sessionStatus?.headless ?? false);
  const showPairPanel = pairable && (needsQr || !sessionStatus?.ever_connected);

  // Fetch the QR snapshot while the pairing panel is shown.
  useEffect(() => {
    if (!showPairPanel) {
      setQr(null);
      return;
    }
    let stopped = false;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await api.get<SessionQr>('/session/qr');
        if (!stopped) setQr(res.data);
      } catch {
        if (!stopped) setQr(null);
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), qrPollMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [showPairPanel, refreshKey, qrPollMs]);

  const skipCurrent = async () => {
    if (!run) return;
    setBusyAction('skip');
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ message?: string }>(`/campaigns/${run.campaign_id}/skip-current`);
      setNotice(res.data?.message ?? 'Skip requested; the runner will move to the next target.');
      setConfirmAction(null);
    } catch (err) {
      setError(getErrorMessage(err));
      setConfirmAction(null);
    } finally {
      setBusyAction(null);
    }
  };

  const stopRun = async () => {
    if (!run) return;
    setBusyAction('stop');
    setError(null);
    setNotice(null);
    try {
      await api.post(`/campaigns/${run.campaign_id}/stop`);
      setNotice('Stop requested; the runner will close out the current step.');
      setConfirmAction(null);
    } catch (err) {
      setError(getErrorMessage(err));
      setConfirmAction(null);
    } finally {
      setBusyAction(null);
    }
  };

  const showBrowser = async () => {
    setQrBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ message?: string }>('/session/show-browser');
      setNotice(res.data?.message ?? 'Opening the WhatsApp browser window…');
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setQrBusy(false);
    }
  };

  const useHeadless = async () => {
    setQrBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ message?: string }>('/session/use-headless');
      setNotice(
        res.data?.message ??
          'Switching WhatsApp to headless mode. Use “Show browser” if you need to scan.',
      );
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setQrBusy(false);
    }
  };

  const useHeaded = async () => {
    setQrBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ message?: string }>('/session/use-headed');
      setNotice(res.data?.message ?? 'Switching WhatsApp to a visible browser window.');
      setRefreshKey((value) => value + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setQrBusy(false);
    }
  };

  const refresh = () => {
    setError(null);
    setRefreshKey((value) => value + 1);
  };

  const missed = useMemo(() => targets.filter((target) => target.status === 'failed'), [targets]);
  const remainingRows = remaining?.current ?? [];
  const previewRows = remaining?.preview ?? [];
  const progressTotal = run?.counts.total ?? 0;
  const progressProcessed = run?.counts.processed ?? 0;
  const progressPercent =
    progressTotal > 0 ? Math.min(100, Math.round((progressProcessed / progressTotal) * 100)) : 0;

  const remainingTableRows: RemainingRow[] = [
    ...remainingRows.map((target, index) => ({
      key: `current-${target.id}`,
      index: index + 1,
      name: target.target_name ?? `#${target.target_id}`,
      batch: target.batch_no ?? '—',
      status: target.status,
      source: target.source_name ?? '—',
      preview: false,
    })),
    ...previewRows.map((target, index) => ({
      key: `preview-${target.target_type}-${target.target_id}`,
      index: remainingRows.length + index + 1,
      name: target.target_name ?? `#${target.target_id}`,
      batch: target.batch_no ?? 'next',
      status: 'upcoming',
      source: '—',
      preview: true,
    })),
  ];

  // Filter state lives in these hooks, so polling refreshes replace rows
  // without resetting whatever the user typed.
  const remainingTable = useTableFilters<RemainingRow>(
    remainingTableRows,
    (row) => `${row.name} ${row.batch ?? ''} ${row.source}`,
    [
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: TARGET_STATUS_OPTIONS,
        getValue: (row) => row.status,
      },
    ],
  );

  const missedTable = useTableFilters<RunTarget>(
    missed,
    (target) =>
      `${target.target_name ?? ''} ${target.batch_no ?? ''} ${target.message ?? ''} ${target.attempts} ${target.finished_at ?? ''}`,
    [],
  );

  const targetsTable = useTableFilters<RunTarget>(
    targets,
    (target) =>
      `${target.target_name ?? ''} ${target.target_type} ${target.batch_no ?? ''} ${target.status} ${target.message ?? ''}`,
    [
      {
        key: 'status',
        label: 'Status',
        type: 'select',
        options: TARGET_STATUS_OPTIONS,
        getValue: (target) => target.status,
      },
    ],
  );

  useEffect(() => {
    setTablePage(1);
  }, [tab, remainingTable.search, remainingTable.values.status, missedTable.search, targetsTable.search, targetsTable.values.status]);

  const activeFilteredRows =
    tab === 'remaining'
      ? remainingTable.filtered
      : tab === 'missed'
        ? missedTable.filtered
        : tab === 'targets'
          ? targetsTable.filtered
          : [];
  const pageCount = Math.max(1, Math.ceil(activeFilteredRows.length / TABLE_PAGE_SIZE));
  const safePage = Math.min(tablePage, pageCount);
  const visibleRows = activeFilteredRows.slice(
    (safePage - 1) * TABLE_PAGE_SIZE,
    safePage * TABLE_PAGE_SIZE,
  );

  const tabs = [
    {
      id: 'remaining',
      label: 'Remaining',
      icon: 'clock' as const,
      count: remainingRows.length + previewRows.length,
    },
    { id: 'missed', label: 'Missed', icon: 'xCircle' as const, count: missed.length },
    { id: 'targets', label: 'All targets', icon: 'target' as const, count: targets.length },
    { id: 'events', label: 'Live events', icon: 'activity' as const, count: events.length },
  ];

  const currentTarget = run?.current_target ?? null;
  const targetLabel = currentTarget?.name ?? 'the current target';
  const campaignLabel = run?.campaign_name ?? 'this campaign';
  const runTypeLabel = run?.campaign_type ? campaignTypeMeta(run.campaign_type).label : 'Campaign';
  const tableEmpty =
    tab === 'remaining'
      ? remainingTable.isFiltered
        ? 'No remaining rows match these filters'
        : 'No remaining targets queued'
      : tab === 'missed'
        ? missedTable.isFiltered
          ? 'No missed rows match this search'
          : 'No missed targets in this run'
        : targetsTable.isFiltered
          ? 'No targets match these filters'
          : 'No targets recorded for this run';
  const tableEmptyDescription =
    tab === 'remaining'
      ? remainingTable.isFiltered
        ? 'Try a different target, batch, source or status.'
        : 'This run has no current or pre-calculated preview targets waiting.'
      : tab === 'missed'
        ? missedTable.isFiltered
          ? 'Clear the search to see every missed target.'
          : 'No failed or unconfirmed posts have been recorded for this run.'
        : targetsTable.isFiltered
          ? 'Try a different search or status filter.'
          : 'Target rows will appear here as the runner records them.';

  const clearActiveTable = () => {
    if (tab === 'remaining') remainingTable.clearFilters();
    else if (tab === 'missed') missedTable.clearFilters();
    else if (tab === 'targets') targetsTable.clearFilters();
  };

  const hasActiveTableFilters =
    tab === 'remaining'
      ? remainingTable.isFiltered
      : tab === 'missed'
        ? missedTable.isFiltered
        : tab === 'targets'
          ? targetsTable.isFiltered
          : false;

  const inputValue = (key: 'status') =>
    tab === 'remaining'
      ? remainingTable.values[key] ?? ''
      : targetsTable.values[key] ?? '';

  const setInputValue = (key: 'status', value: string) => {
    if (tab === 'remaining') remainingTable.setFilter(key, value);
    else if (tab === 'targets') targetsTable.setFilter(key, value);
  };

  const renderEmptyRow = (colSpan: number, icon: IconName) => (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-muted">
            <Icon name={icon} className="h-5 w-5" />
          </div>
          <div className={cx('mt-3 text-sm font-semibold', TEXT_PRIMARY)}>{tableEmpty}</div>
          <div className={cx('mt-1 max-w-md text-xs', TEXT_MUTED)}>{tableEmptyDescription}</div>
          {hasActiveTableFilters && (
            <button
              type="button"
              onClick={clearActiveTable}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-line/[0.16] dark:text-ink-secondary dark:hover:bg-surface-3"
            >
              <Icon name="close" className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </td>
    </tr>
  );

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Execution workspace"
        title="Live"
        description="Monitor the active WhatsApp run, target progress, live events and pairing state. Counts update from the local runner on each poll."
        icon="activity"
        accent="emerald"
        badges={
          <>
            <HeroPill
              icon="activity"
              label="Run"
              value={!run ? 'No runs yet' : isActive ? 'Live now' : 'Last run'}
              accent={isActive ? 'emerald' : run ? 'blue' : 'slate'}
            />
            <HeroPill
              icon={connectionState === 'connected' ? 'wifi' : 'wifiOff'}
              label="WhatsApp"
              value={connectionState}
              accent={connectionState === 'connected' ? 'emerald' : connectionState === 'unknown' ? 'slate' : 'amber'}
            />
            <HeroPill
              icon="clock"
              label="Polling"
              value={`${Math.max(1, Math.round(livePollMs / 1000))}s`}
              accent="purple"
            />
          </>
        }
        actions={
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
          >
            <Icon name="refresh" className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <InlineBanner tone="info" message={notice} onDismiss={() => setNotice(null)} />}

      {/* Connection status */}
      {bootLoading ? (
        <div className={cx(SURFACE, 'p-5')} role="status" aria-label="Loading live connection">
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-72 max-w-full" />
            </div>
          </div>
        </div>
      ) : (
        <section
          aria-label="WhatsApp connection"
          className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
        >
          <div
            aria-hidden
            className={cx('pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full blur-3xl', connectionMeta.glow)}
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className={cx('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border', connectionMeta.tile)}>
                <Icon name={connectionMeta.icon} className="h-5 w-5" />
                <span
                  aria-hidden
                  className={cx(
                    'absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white dark:border-surface-1',
                    connectionMeta.dot,
                    connectionMeta.pulse && 'motion-safe:animate-pulse',
                  )}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>WhatsApp connection</h2>
                  <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold', connectionMeta.chip)}>
                    <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', connectionMeta.dot)} />
                    {connection?.state ?? 'unknown'}
                  </span>
                  {connection && connection.attempt > 0 && (
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                      attempt {connection.attempt}
                      {connection.max_attempts ? ` / ${connection.max_attempts}` : ''}
                    </span>
                  )}
                  {connection?.qr_visible && (
                    <span className="rounded-full border border-cyan-300 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                      QR visible
                    </span>
                  )}
                </div>
                <p className={cx('mt-1.5 text-xs leading-relaxed', TEXT_SECONDARY)}>
                  {connection?.message ?? 'No connection state recorded yet.'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                  <span className={TEXT_MUTED}>
                    Updated{' '}
                    <span className={cx('font-medium', TEXT_SECONDARY)}>
                      {connection?.updated_at ? formatWallClockDateTime(connection.updated_at) : '—'}
                    </span>
                  </span>
                  {connection?.next_retry_at && (
                    <span className={TEXT_MUTED}>
                      Next retry{' '}
                      <span className={cx('font-medium', TEXT_SECONDARY)}>
                        {formatWallClockRelative(connection.next_retry_at) ||
                          formatWallClockDateTime(connection.next_retry_at)}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 lg:shrink-0">
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
                <Icon name="clock" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                <span className={TEXT_MUTED}>Polling</span>
                <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                  every {Math.max(1, Math.round(livePollMs / 1000))}s
                </span>
              </span>
              {sessionStatus && (
                <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
                  <Icon name="settings" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                  <span className={TEXT_MUTED}>Mode</span>
                  <span className={cx('font-semibold', TEXT_PRIMARY)}>
                    {sessionStatus.headless ? 'Headless' : 'Visible browser'}
                  </span>
                </span>
              )}
            </div>
          </div>

          {(connection?.state === 'waiting_qr' || connection?.state === 'waiting_login') && (
            <div className="relative mt-3 flex items-start gap-2.5 rounded-xl border border-cyan-200 bg-cyan-50/70 px-3 py-2.5 text-xs text-cyan-800 dark:border-cyan-500/20 dark:bg-cyan-500/10 dark:text-cyan-200">
              <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Open WhatsApp on your phone → Linked devices → Link a device, then scan the QR code below.
              </span>
            </div>
          )}
        </section>
      )}

      {showPairPanel && (
        <section
          aria-label="Pair this browser"
          className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-cyan-500/15 blur-3xl"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                  <Icon name="phone" className="h-4 w-4" />
                </span>
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Pair this browser</h2>
              </div>
              <p className={cx('mt-2 max-w-2xl text-xs leading-relaxed', TEXT_SECONDARY)}>
                {needsQr
                  ? 'Scan the code with WhatsApp. If the browser window is hidden, the QR below still works — or open the window.'
                  : 'Headless mode hides the Chrome window, and this WhatsApp profile has not been paired yet. Start any campaign run — a visible browser window will open automatically; scan the QR there and it closes itself.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2 lg:shrink-0">
              {qr && !qr.browser_open && (
                <button
                  type="button"
                  onClick={() => void showBrowser()}
                  disabled={qrBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
                >
                  {qrBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="eye" className="h-3.5 w-3.5" />}
                  {qrBusy ? 'Opening…' : 'Show browser'}
                </button>
              )}
              {qr?.headless === false && (
                <button
                  type="button"
                  onClick={() => void useHeadless()}
                  disabled={qrBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
                >
                  {qrBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="settings" className="h-3.5 w-3.5" />}
                  Switch to headless
                </button>
              )}
              {(qr?.headless ?? sessionStatus?.headless) === true && (
                <button
                  type="button"
                  onClick={() => void useHeaded()}
                  disabled={qrBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
                >
                  {qrBusy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="eye" className="h-3.5 w-3.5" />}
                  Switch to headed
                </button>
              )}
              <button
                type="button"
                onClick={refresh}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
              >
                <Icon name="refresh" className="h-3.5 w-3.5" />
                Refresh QR
              </button>
            </div>
          </div>

          <div className="relative mt-4 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
            {qr?.qr_data_url ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_18px_45px_-24px_rgba(15,23,42,0.4)] dark:border-line/[0.16]">
                <img
                  src={qr.qr_data_url}
                  alt="WhatsApp login QR code"
                  className="h-52 w-52 rounded-lg object-contain"
                />
              </div>
            ) : (
              <div className="flex h-56 w-56 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center text-xs text-slate-500 dark:border-line/[0.22] dark:bg-surface-2/70 dark:text-ink-secondary">
                <Icon name="image" className="h-6 w-6 opacity-60" />
                <span>{qr?.message ?? 'Waiting for the QR code…'}</span>
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Can&apos;t scan?</p>
              <ol className={cx('mt-2 space-y-1.5 text-xs leading-relaxed', TEXT_SECONDARY)}>
                <li>1. Open WhatsApp on your phone and go to Linked devices.</li>
                <li>2. Choose Link a device and point your camera at the code.</li>
                <li>3. Keep this page open while the QR refreshes every few seconds.</li>
              </ol>
              <p className={cx('mt-3 text-xs leading-relaxed', TEXT_MUTED)}>
                Show the browser window if you prefer to scan directly in Chrome, or reload the window from the
                Settings page. The QR refreshes every few seconds.
              </p>
              {qr && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium dark:border-line/[0.14] dark:bg-surface-2">
                    <span className={TEXT_MUTED}>Browser</span>
                    <span className={cx('font-semibold', TEXT_PRIMARY)}>{qr.browser_open ? 'open' : 'closed'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium dark:border-line/[0.14] dark:bg-surface-2">
                    <span className={TEXT_MUTED}>Mode</span>
                    <span className={cx('font-semibold', TEXT_PRIMARY)}>{qr.headless ? 'headless' : 'visible'}</span>
                  </span>
                </div>
              )}
              {qr?.message && (
                <p className={cx('mt-2 text-[11px]', TEXT_MUTED)}>{qr.message}</p>
              )}
            </div>
          </div>
        </section>
      )}

      {bootLoading ? (
        <div className={cx(SURFACE, 'p-5')} role="status" aria-label="Loading live run">
          <div className="flex items-center gap-3">
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-3 w-80 max-w-full" />
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
        </div>
      ) : !run ? (
        <div className={cx(SURFACE, 'p-6 sm:p-8')}>
          <EmptyState
            icon="activity"
            title="No campaign runs yet"
            description="Start a campaign from the Campaigns page. Live progress, target counters and events will appear here as soon as the runner records them."
          />
        </div>
      ) : (
        <>
          {/* Run header */}
          <section className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')} aria-label="Run overview">
            <div
              aria-hidden
              className={cx(
                'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r',
                isActive ? 'from-emerald-500 via-teal-400 to-cyan-400' : 'from-slate-400 to-slate-500',
              )}
            />
            <div
              aria-hidden
              className={cx(
                'pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full blur-3xl',
                isActive ? 'bg-emerald-500/15' : 'bg-slate-500/10',
              )}
            />
            <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                    Run #{run.id}
                  </span>
                  <RunStatusChip status={run.status} />
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                    {run.phase}
                  </span>
                  {run.skip_requested && (
                    <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                      Skip requested
                    </span>
                  )}
                  {run.cycle_complete && (
                    <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                      Cycle complete
                    </span>
                  )}
                </div>
                <h2 className={cx('mt-2 text-xl font-bold tracking-tight sm:text-2xl', TEXT_PRIMARY)}>
                  {run.campaign_name ?? `Campaign ${run.campaign_id}`}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="megaphone" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                    <span className={TEXT_SECONDARY}>{runTypeLabel}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5" title={run.started_at ?? undefined}>
                    <Icon name="play" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                    <span className={TEXT_MUTED}>
                      Started{' '}
                      <span className={cx('font-medium', TEXT_SECONDARY)}>
                        {run.started_at ? formatWallClockDateTime(run.started_at) : '—'}
                      </span>
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="clock" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                    <span className={TEXT_MUTED}>
                      Elapsed{' '}
                      <span className={cx('font-medium tabular-nums', TEXT_SECONDARY)}>
                        {elapsedLabel(run.elapsed_seconds)}
                      </span>
                    </span>
                  </span>
                  {run.finished_at && (
                    <span className="inline-flex items-center gap-1.5" title={run.finished_at}>
                      <Icon name="checkCircle" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                      <span className={TEXT_MUTED}>
                        Finished{' '}
                        <span className={cx('font-medium', TEXT_SECONDARY)}>{formatWallClockDateTime(run.finished_at)}</span>
                      </span>
                    </span>
                  )}
                  {run.last_update && (
                    <span className="inline-flex items-center gap-1.5" title={run.last_update}>
                      <Icon name="refresh" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                      <span className={TEXT_MUTED}>
                        Last update{' '}
                        <span className={cx('font-medium', TEXT_SECONDARY)}>
                          {formatWallClockRelative(run.last_update) || formatWallClockDateTime(run.last_update)}
                        </span>
                      </span>
                    </span>
                  )}
                </div>
                {run.error && (
                  <div className="mt-3">
                    <InlineBanner tone="error" message={run.error} />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2 lg:shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmAction('skip')}
                  disabled={Boolean(busyAction) || !isActive || !run.current_target}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
                >
                  {busyAction === 'skip' ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="arrowRight" className="h-3.5 w-3.5" />}
                  Skip current group
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('stop')}
                  disabled={Boolean(busyAction) || !isActive}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-semibold text-orange-700 transition hover:bg-orange-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-orange-500/25 dark:bg-orange-500/10 dark:text-orange-300 dark:hover:bg-orange-500/20"
                >
                  {busyAction === 'stop' ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="stop" className="h-3.5 w-3.5" />}
                  Stop campaign
                </button>
              </div>
            </div>

            <div className="relative mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-line/[0.12] dark:bg-surface-2/60">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={cx('inline-flex items-center gap-1.5 font-semibold', TEXT_SECONDARY)}>
                  <Icon name="activity" className="h-3.5 w-3.5 text-purple-500 dark:text-accent-soft" />
                  Run progress
                </span>
                <span className={cx('font-semibold tabular-nums', TEXT_PRIMARY)}>
                  {formatNumber(progressProcessed)} / {formatNumber(progressTotal)}{' '}
                  <span className={TEXT_MUTED}>({progressPercent}%)</span>
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-surface-3">
                <div
                  className={cx(
                    'h-full rounded-full bg-gradient-to-r transition-[width] duration-500',
                    isActive ? 'from-emerald-500 to-teal-400' : 'from-slate-400 to-slate-500',
                  )}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className={TEXT_MUTED}>
                  {isActive
                    ? `Live updates every ${Math.max(1, Math.round(livePollMs / 1000))}s while this run is active.`
                    : 'Showing the latest recorded state for this run.'}
                </span>
                {isActive && (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-300">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-500 motion-safe:animate-pulse" />
                    Live
                  </span>
                )}
              </div>
            </div>
          </section>

          {/* Counters */}
          <section aria-label="Run counters" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label="Total"
              value={run.counts.total}
              caption="Targets in this run"
              icon="target"
              accent="purple"
            />
            <StatCard
              label="Sent"
              value={run.counts.sent}
              caption="Posts sent successfully"
              icon="checkCircle"
              accent="emerald"
            />
            <StatCard
              label="Missed"
              value={run.counts.failed}
              caption="Failed or unconfirmed posts"
              icon="xCircle"
              accent="rose"
            />
            <StatCard
              label="Skipped"
              value={run.counts.skipped}
              caption="Skipped by the operator"
              icon="arrowRight"
              accent="amber"
            />
            <StatCard
              label="Remaining"
              value={run.counts.remaining}
              caption="Still waiting in the queue"
              icon="clock"
              accent="blue"
            />
            <StatCard
              label="Upcoming"
              value={run.counts.preview}
              caption="Preview targets ahead"
              icon="layers"
              accent="cyan"
            />
          </section>

          {/* Current work */}
          <section className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="Current work">
            <div className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
                  <Icon name="target" className="h-4 w-4" />
                </span>
                <h2 className={cx('text-xs font-bold uppercase tracking-wider', TEXT_MUTED)}>Current group</h2>
              </div>
              {currentTarget ? (
                <>
                  <h3 className={cx('mt-3 text-lg font-semibold', TEXT_PRIMARY)}>{currentTarget.name}</h3>
                  <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                    {currentTarget.type} #{currentTarget.id} · attempt {currentTarget.attempts || 1}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <TargetStatusChip status={currentTarget.status} />
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                      <Icon name="send" className="h-3 w-3" />
                      Daily {currentTarget.daily_count ?? 0} / {currentTarget.daily_cap ?? '—'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                      <Icon name="alert" className="h-3 w-3" />
                      {currentTarget.failures ?? 0} consecutive misses · {currentTarget.total_misses ?? 0} total
                    </span>
                    {currentTarget.is_silenced && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
                        <Icon name="shieldAlert" className="h-3 w-3" />
                        Silenced
                      </span>
                    )}
                  </div>
                  {currentTarget.message && (
                    <p className={cx('mt-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs leading-relaxed', TEXT_SECONDARY, 'dark:border-line/[0.1] dark:bg-surface-2')}>
                      {currentTarget.message}
                    </p>
                  )}
                </>
              ) : (
                <div className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-slate-300 px-3 py-4 text-sm text-slate-500 dark:border-line/[0.2] dark:text-ink-secondary">
                  <Icon name="clock" className="h-4 w-4 shrink-0" />
                  Waiting for the next target…
                </div>
              )}
            </div>

            <div className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600 dark:bg-accent/15 dark:text-accent-pale">
                  <Icon name={run.campaign_type === 'myGroupLink' ? 'link' : 'package'} className="h-4 w-4" />
                </span>
                <h2 className={cx('text-xs font-bold uppercase tracking-wider', TEXT_MUTED)}>
                  {run.campaign_type === 'myGroupLink' ? 'Current link source' : 'Current product'}
                </h2>
              </div>
              <h3 className={cx('mt-3 break-words text-lg font-semibold', TEXT_PRIMARY)}>{sourceLabel(run)}</h3>
              <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                {run.campaign_type === 'myGroupLink'
                  ? 'Promoting this group’s invite link'
                  : 'Product being posted'}
                {' · '}
                {run.product?.has_media ? 'Image attached' : 'Text only'}
              </p>
              {run.product?.link && (
                <a
                  href={externalHref(run.product.link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex max-w-full items-center gap-1.5 rounded-lg text-xs font-medium text-purple-600 transition hover:underline dark:text-accent-soft"
                >
                  <Icon name="link" className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{displayLink(run.product.link)}</span>
                  <Icon name="externalLink" className="h-3.5 w-3.5 shrink-0" />
                </a>
              )}
            </div>
          </section>

          {/* Live tables and events */}
          <div className="space-y-3">
            <SegmentedTabs
              tabs={tabs}
              active={tab}
              onChange={(id) => setTab(id as typeof tab)}
              label="Live run details"
            />

            {tab !== 'events' && (
              <>
                <FilterToolbar>
                  <SearchField
                    value={
                      tab === 'remaining'
                        ? remainingTable.search
                        : tab === 'missed'
                          ? missedTable.search
                          : targetsTable.search
                    }
                    onChange={(value) => {
                      if (tab === 'remaining') remainingTable.setSearch(value);
                      else if (tab === 'missed') missedTable.setSearch(value);
                      else targetsTable.setSearch(value);
                    }}
                    placeholder={
                      tab === 'remaining'
                        ? 'Search remaining targets, batch or source'
                        : tab === 'missed'
                          ? 'Search missed targets, batch, reason or attempts'
                          : 'Search targets, type, batch, status or message'
                    }
                    className="min-w-[220px] sm:min-w-[280px]"
                  />
                  {(tab === 'remaining' || tab === 'targets') && (
                    <select
                      value={inputValue('status')}
                      onChange={(event) => setInputValue('status', event.target.value)}
                      className={FILTER_SELECT}
                      aria-label="Filter targets by status"
                    >
                      <option value="">All statuses</option>
                      {TARGET_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {hasActiveTableFilters && (
                    <button
                      type="button"
                      onClick={clearActiveTable}
                      className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
                    >
                      <Icon name="close" className="h-3.5 w-3.5" />
                      Clear
                    </button>
                  )}
                  <span className={cx('ml-auto hidden items-center gap-1.5 text-xs sm:inline-flex', TEXT_MUTED)}>
                    <Icon name="filter" className="h-3.5 w-3.5" />
                    {hasActiveTableFilters
                      ? `${activeFilteredRows.length.toLocaleString()} shown of ${activeTableTotal(tab, remainingTable.total, missedTable.total, targetsTable.total).toLocaleString()}`
                      : `${activeFilteredRows.length.toLocaleString()} rows`}
                  </span>
                </FilterToolbar>

                <div className={cx(SURFACE, 'overflow-hidden')}>
                  <div className="max-h-[58vh] overflow-auto">
                    {tab === 'remaining' && (
                      <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-surface-2/95">
                          <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                            <th className="w-14 px-4 py-3 font-bold">#</th>
                            <th className="px-4 py-3 font-bold">Target</th>
                            <th className="px-4 py-3 font-bold">Batch</th>
                            <th className="px-4 py-3 font-bold">Status</th>
                            <th className="px-4 py-3 font-bold">Source</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRows.length === 0
                            ? renderEmptyRow(5, hasActiveTableFilters ? 'search' : 'clock')
                            : (visibleRows as RemainingRow[]).map((row) => (
                                <tr
                                  key={row.key}
                                  className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                                >
                                  <td className="px-4 py-3 text-xs tabular-nums text-slate-400 dark:text-ink-muted">
                                    {row.index}
                                  </td>
                                  <td className="px-4 py-3">
                                    <span className={cx('font-medium', row.preview ? TEXT_MUTED : TEXT_PRIMARY)}>
                                      {row.name}
                                    </span>
                                    {row.preview && (
                                      <span className="ml-2 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary">
                                        Preview
                                      </span>
                                    )}
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs tabular-nums', TEXT_SECONDARY)}>{row.batch ?? '—'}</td>
                                  <td className="px-4 py-3">
                                    <TargetStatusChip status={row.status} />
                                  </td>
                                  <td className={cx('max-w-[260px] truncate px-4 py-3 text-xs', TEXT_SECONDARY)} title={row.source}>
                                    {row.source}
                                  </td>
                                </tr>
                              ))}
                        </tbody>
                      </table>
                    )}

                    {tab === 'missed' && (
                      <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-surface-2/95">
                          <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                            <th className="px-4 py-3 font-bold">Target</th>
                            <th className="px-4 py-3 font-bold">Batch</th>
                            <th className="px-4 py-3 font-bold">Reason</th>
                            <th className="px-4 py-3 font-bold">Attempts</th>
                            <th className="px-4 py-3 font-bold">Finished</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRows.length === 0
                            ? renderEmptyRow(5, hasActiveTableFilters ? 'search' : 'checkCircle')
                            : (visibleRows as RunTarget[]).map((target) => (
                                <tr
                                  key={target.id}
                                  className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                                >
                                  <td className={cx('px-4 py-3 font-medium', TEXT_PRIMARY)}>
                                    {target.target_name ?? `#${target.target_id}`}
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs tabular-nums', TEXT_SECONDARY)}>
                                    {target.batch_no ?? '—'}
                                  </td>
                                  <td className="max-w-[320px] px-4 py-3 text-xs text-rose-600 dark:text-rose-300">
                                    <span className="line-clamp-2" title={target.message ?? undefined}>
                                      {target.message ?? 'Post failed or could not be confirmed'}
                                    </span>
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs tabular-nums', TEXT_SECONDARY)}>
                                    {target.attempts}
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs', TEXT_MUTED)} title={target.finished_at ?? undefined}>
                                    {formatTimeOrDash(target.finished_at)}
                                  </td>
                                </tr>
                              ))}
                        </tbody>
                      </table>
                    )}

                    {tab === 'targets' && (
                      <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                        <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-surface-2/95">
                          <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                            <th className="px-4 py-3 font-bold">Target</th>
                            <th className="px-4 py-3 font-bold">Type</th>
                            <th className="px-4 py-3 font-bold">Batch</th>
                            <th className="px-4 py-3 font-bold">Status</th>
                            <th className="px-4 py-3 font-bold">Attempts</th>
                            <th className="px-4 py-3 font-bold">Message</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleRows.length === 0
                            ? renderEmptyRow(6, hasActiveTableFilters ? 'search' : 'target')
                            : (visibleRows as RunTarget[]).map((target) => (
                                <tr
                                  key={target.id}
                                  className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                                >
                                  <td className={cx('px-4 py-3 font-medium', TEXT_PRIMARY)}>
                                    {target.target_name ?? `#${target.target_id}`}
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs', TEXT_SECONDARY)}>{target.target_type}</td>
                                  <td className={cx('px-4 py-3 text-xs tabular-nums', TEXT_SECONDARY)}>
                                    {target.batch_no ?? '—'}
                                  </td>
                                  <td className="px-4 py-3">
                                    <TargetStatusChip status={target.status} />
                                  </td>
                                  <td className={cx('px-4 py-3 text-xs tabular-nums', TEXT_SECONDARY)}>
                                    {target.attempts}
                                  </td>
                                  <td className={cx('max-w-[300px] px-4 py-3 text-xs', TEXT_MUTED)}>
                                    <span className="block truncate" title={target.message ?? undefined}>
                                      {target.message ?? '—'}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
                <Pagination
                  page={safePage}
                  pageSize={TABLE_PAGE_SIZE}
                  total={activeFilteredRows.length}
                  onPageChange={setTablePage}
                />
              </>
            )}

            {tab === 'events' && (
              <div className="overflow-hidden rounded-2xl border border-slate-800 bg-surface-0 shadow-[0_24px_60px_-36px_rgba(0,0,0,0.95)]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <span aria-hidden className="h-2 w-2 rounded-full bg-emerald-400 motion-safe:animate-pulse" />
                    Live event stream
                    <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {formatNumber(events.length)} event{events.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Auto-follows newest events while you stay near the bottom
                  </span>
                </div>
                <div
                  ref={feedRef}
                  onScroll={() => {
                    const element = feedRef.current;
                    if (!element) return;
                    stickToBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 40;
                  }}
                  className="max-h-[55vh] overflow-auto p-3 font-mono text-xs"
                >
                  {events.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-slate-500">
                      <Icon name="activity" className="h-5 w-5 opacity-60" />
                      <span>No live events yet.</span>
                    </div>
                  ) : (
                    events.map((event) => (
                      <div
                        key={event.id}
                        className="flex flex-wrap items-start gap-x-2 gap-y-1 border-b border-white/5 py-1.5 last:border-0"
                      >
                        <span className="shrink-0 text-slate-500" title={event.created_at}>
                          {event.created_at?.slice(11) ?? ''}
                        </span>
                        <span
                          className={cx(
                            'shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                            LEVEL_STYLES[event.level] ?? 'border-slate-500/30 bg-slate-500/10 text-slate-300',
                          )}
                        >
                          {event.level}
                        </span>
                        <span className="shrink-0 text-accent-pale">{event.event_type}</span>
                        <span className="min-w-0 flex-1 break-words text-slate-300">
                          {event.target_name ? (
                            <>
                              <span className="font-semibold text-slate-100">{event.target_name}:</span>{' '}
                            </>
                          ) : null}
                          {event.message}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmAction === 'skip'}
        title="Skip current target?"
        description={`“${targetLabel}” will not be counted as sent or missed. The runner will move to the next target.`}
        confirmLabel="Skip current group"
        tone="primary"
        loading={busyAction === 'skip'}
        onConfirm={() => void skipCurrent()}
        onClose={() => !busyAction && setConfirmAction(null)}
      />

      <ConfirmDialog
        open={confirmAction === 'stop'}
        title="Stop campaign?"
        description={`“${campaignLabel}” will stop after the current step.`}
        confirmLabel="Stop campaign"
        loading={busyAction === 'stop'}
        onConfirm={() => void stopRun()}
        onClose={() => !busyAction && setConfirmAction(null)}
      />
    </div>
  );
}

function activeTableTotal(tab: string, remaining: number, missed: number, targets: number): number {
  if (tab === 'remaining') return remaining;
  if (tab === 'missed') return missed;
  return targets;
}
