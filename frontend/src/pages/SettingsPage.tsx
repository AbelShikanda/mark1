import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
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
import { CrmHero, HeroPill, SegmentedTabs, StatCard } from './crm/crmUi';
import { formatNumber, formatWallClockDateTime } from './crm/crmShared';
import { THEMES, THEME_BY_ID, useTheme } from '../theme';
import { useUpdateStatus } from '../hooks/useUpdateStatus';
import { InstallAppCard } from '../components/InstallApp';
import { RELEASES_URL, checkedAtLabel, releaseDateLabel, versionLabel } from '../updates';

type SettingType = 'int' | 'float' | 'bool' | 'str';

type SettingDef = {
  key: string;
  label: string;
  description: string;
  type: SettingType;
  default: number | boolean | string;
  min?: number | null;
  max?: number | null;
  category: string;
  unit?: string;
};

type SettingValue = number | boolean | string;

type SettingsResponse = {
  values: Record<string, SettingValue>;
  schema: SettingDef[];
};

type SessionStatus = {
  used: number;
  limit: number;
  session_exists: boolean;
  connected: boolean;
  headless?: boolean;
  browser_open?: boolean;
  state?: string | null;
  qr_visible?: boolean;
};

type MaintenanceStats = {
  logs: number;
  campaign_runs: number;
  active_runs: number;
  finished_runs: number;
  run_targets: number;
  run_events: number;
  debug_files: number;
  debug_bytes: number;
  database_bytes: number;
  session_bytes: number;
  database_path: string;
  session_path: string;
  last_retention_run: string | null;
};

type MaintenanceKind = 'logs' | 'runs' | 'debug' | 'all' | 'cleanup';
type SessionAction = 'show' | 'headless' | 'headed';

const MAINTENANCE_PROMPTS: Record<MaintenanceKind, string> = {
  logs: 'Clear every log entry? Products, groups, campaigns and analytics are untouched.',
  runs: 'Clear finished run history (targets and events)? Active runs and analytics are untouched.',
  debug: 'Delete saved screenshots, DOM dumps and trace files from data/debug?',
  all: 'Clear logs, finished run history and debug files? Configuration, analytics and the saved WhatsApp session are kept.',
  cleanup: 'Run the retention cleanup now using the configured retention window?',
};

const MAINTENANCE_TITLES: Record<MaintenanceKind, string> = {
  cleanup: 'Run retention cleanup?',
  logs: 'Clear all logs?',
  runs: 'Clear finished runs?',
  debug: 'Clear debug files?',
  all: 'Clear all safe data?',
};

const MAINTENANCE_CONFIRM_LABELS: Record<MaintenanceKind, string> = {
  cleanup: 'Run cleanup',
  logs: 'Clear logs',
  runs: 'Clear finished runs',
  debug: 'Clear debug files',
  all: 'Clear all safe data',
};

const MAINTENANCE_ACTIONS: Array<{
  kind: MaintenanceKind;
  label: string;
  busyLabel: string;
  variant: 'primary' | 'secondary' | 'danger';
  icon: IconName;
}> = [
  {
    kind: 'cleanup',
    label: 'Run retention cleanup now',
    busyLabel: 'Cleaning…',
    variant: 'primary',
    icon: 'refresh',
  },
  { kind: 'logs', label: 'Clear logs', busyLabel: 'Clearing…', variant: 'secondary', icon: 'fileText' },
  { kind: 'runs', label: 'Clear finished runs', busyLabel: 'Clearing…', variant: 'secondary', icon: 'layers' },
  { kind: 'debug', label: 'Clear debug files', busyLabel: 'Clearing…', variant: 'secondary', icon: 'trash' },
  { kind: 'all', label: 'Clear all safe data', busyLabel: 'Clearing…', variant: 'danger', icon: 'xCircle' },
];

type CategoryStyle = { icon: IconName; tile: string; glow: string };

const DEFAULT_CATEGORY_STYLE: CategoryStyle = {
  icon: 'sliders',
  tile: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary',
  glow: 'bg-slate-500/10',
};

const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Session: {
    icon: 'shield',
    tile: 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    glow: 'bg-blue-500/10',
  },
  Live: {
    icon: 'activity',
    tile: 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    glow: 'bg-emerald-500/10',
  },
  Campaigns: {
    icon: 'megaphone',
    tile: 'border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    glow: 'bg-accent/10',
  },
  Data: {
    icon: 'layers',
    tile: 'border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    glow: 'bg-amber-500/10',
  },
  Groups: {
    icon: 'users',
    tile: 'border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    glow: 'bg-cyan-500/10',
  },
  Sending: {
    icon: 'send',
    tile: 'border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    glow: 'bg-purple-500/10',
  },
  Navigation: {
    icon: 'arrowRight',
    tile: 'border-sky-200 bg-sky-50 text-sky-600 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300',
    glow: 'bg-sky-500/10',
  },
  Diagnostics: {
    icon: 'fileText',
    tile: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary',
    glow: 'bg-slate-500/10',
  },
};

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatPollMs(raw: string | undefined): string {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1000) {
    const seconds = value / 1000;
    return `${seconds % 1 === 0 ? seconds : seconds.toFixed(1)}s`;
  }
  return `${Math.round(value)}ms`;
}

function statsValue(value: number | undefined): string {
  return typeof value === 'number' ? formatNumber(value) : '—';
}

function SettingsSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading settings">
      <div className="flex items-center gap-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <Skeleton key={index} className="h-9 w-24 rounded-xl" />
        ))}
      </div>
      {Array.from({ length: 2 }).map((_, panel) => (
        <div key={panel} className={cx(SURFACE, 'p-5')}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, field) => (
              <div key={field} className="rounded-xl border border-slate-200 p-3.5 dark:border-line/[0.12]">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-2 h-3 w-full" />
                <Skeleton className="mt-1.5 h-3 w-4/5" />
                <Skeleton className="mt-3 h-9 w-36 rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const [schema, setSchema] = useState<SettingDef[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [savedValues, setSavedValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<SessionStatus | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [sessionAction, setSessionAction] = useState<SessionAction | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmSessionReset, setConfirmSessionReset] = useState(false);
  const [stats, setStats] = useState<MaintenanceStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [clearing, setClearing] = useState<MaintenanceKind | null>(null);
  const [confirmMaintenance, setConfirmMaintenance] = useState<MaintenanceKind | null>(null);
  const [categoryTab, setCategoryTab] = useState('all');
  const { theme, setTheme } = useTheme();
  const {
    data: updateInfo,
    loading: updateLoading,
    error: updateError,
    refresh: refreshUpdates,
  } = useUpdateStatus();

  const apply = (defs: SettingDef[], vals: Record<string, SettingValue>) => {
    const nextValues = Object.fromEntries(defs.map((def) => [def.key, String(vals[def.key] ?? def.default)]));
    setSchema(defs);
    setValues(nextValues);
    setSavedValues(nextValues);
  };

  const loadSettings = async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    try {
      const res = await api.get<SettingsResponse>('/settings');
      const defs = Array.isArray(res.data?.schema) ? res.data.schema : [];
      apply(defs, res.data?.values ?? {});
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
    }
  };

  const loadSession = async () => {
    try {
      const res = await api.get<SessionStatus>('/session/status');
      setSession(res.data);
    } catch {
      // The session card is supplementary; the settings form stays usable.
    } finally {
      setSessionLoading(false);
    }
  };

  const loadStats = async () => {
    setStatsLoading(true);
    try {
      const res = await api.get<MaintenanceStats>('/maintenance/stats');
      setStats(res.data);
    } catch {
      // Maintenance stats failing must not block the rest of the page.
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings('initial');
    void loadSession();
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshAll = async () => {
    setRefreshing(true);
    setError(null);
    setFormError(null);
    try {
      await Promise.all([loadSettings('silent'), loadSession(), loadStats()]);
    } finally {
      setRefreshing(false);
    }
  };

  const categories = useMemo(() => {
    const order: string[] = [];
    const grouped = new Map<string, SettingDef[]>();
    for (const def of schema) {
      if (!grouped.has(def.category)) {
        grouped.set(def.category, []);
        order.push(def.category);
      }
      grouped.get(def.category)!.push(def);
    }
    return order.map((name) => ({ name, items: grouped.get(name)! }));
  }, [schema]);

  const activeCategory =
    categoryTab === 'all' || categories.some((category) => category.name === categoryTab) ? categoryTab : 'all';
  const visibleCategories = activeCategory === 'all' ? categories : categories.filter((c) => c.name === activeCategory);
  const categoryTabs = [
    { id: 'all', label: 'All', icon: 'sliders' as const, count: schema.length },
    ...categories.map((category) => ({
      id: category.name,
      label: category.name,
      icon: (CATEGORY_STYLES[category.name] ?? DEFAULT_CATEGORY_STYLE).icon,
      count: category.items.length,
    })),
  ];

  const dirty = useMemo(
    () => schema.some((def) => (values[def.key] ?? '') !== (savedValues[def.key] ?? '')),
    [schema, values, savedValues],
  );

  const update = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setError(null);
    setNotice(null);

    const payload: Record<string, SettingValue> = {};
    for (const def of schema) {
      const raw = values[def.key] ?? '';
      if (def.type === 'bool') {
        payload[def.key] = raw === 'true';
        continue;
      }
      if (def.type === 'int' || def.type === 'float') {
        const num = Number(raw);
        if (!Number.isFinite(num)) {
          setFormError(`${def.label} must be a number.`);
          return;
        }
        payload[def.key] = def.type === 'int' ? Math.trunc(num) : num;
        continue;
      }
      payload[def.key] = raw;
    }

    setSaving(true);
    try {
      const res = await api.patch<SettingsResponse>('/settings', { values: payload });
      const defs = Array.isArray(res.data?.schema) ? res.data.schema : schema;
      apply(defs, res.data?.values ?? payload);
      setNotice('Settings saved. The bot uses them immediately.');
      void loadSession();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const resetToDefaults = () => {
    setValues(Object.fromEntries(schema.map((def) => [def.key, String(def.default)])));
    setFormError(null);
    setNotice('Defaults loaded into the form. Choose “Save settings” to apply them.');
  };

  const confirmResetSession = async () => {
    setResetting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<SessionStatus>('/session/reset');
      setSession(res.data);
      setNotice('Saved session cleared. The next campaign run will show a QR code.');
      setConfirmSessionReset(false);
    } catch (err) {
      setError(getErrorMessage(err));
      setConfirmSessionReset(false);
    } finally {
      setResetting(false);
    }
  };

  const runSessionAction = async (action: SessionAction) => {
    setSessionAction(action);
    setError(null);
    setNotice(null);
    try {
      if (action === 'show') {
        const res = await api.post<{ message?: string }>('/session/show-browser');
        setNotice(res.data?.message ?? 'Opening the WhatsApp browser window…');
      } else if (action === 'headless') {
        const res = await api.post<{ message?: string }>('/session/use-headless');
        setNotice(res.data?.message ?? 'Switching WhatsApp to headless mode.');
      } else {
        const res = await api.post<{ message?: string }>('/session/use-headed');
        setNotice(res.data?.message ?? 'Switching WhatsApp to a visible browser window.');
      }
      await loadSession();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSessionAction(null);
    }
  };

  const performMaintenance = async () => {
    if (!confirmMaintenance) return;
    const kind = confirmMaintenance;
    setClearing(kind);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<Record<string, number | string>>(
        `/maintenance/${kind === 'cleanup' ? 'cleanup-now' : `clear-${kind}`}`,
      );
      const data = res.data ?? {};
      const parts = Object.entries(data)
        .filter(([key]) => !key.endsWith('_bytes') && key !== 'cutoff' && key !== 'ran_at' && key !== 'days')
        .map(([key, value]) => `${value} ${key.replace(/_/g, ' ')}`);
      setNotice(`${kind === 'cleanup' ? 'Retention cleanup finished' : 'Cleared'}: ${parts.join(', ') || 'nothing to remove'}.`);
      setConfirmMaintenance(null);
      await Promise.all([loadStats(), loadSettings('silent')]);
    } catch (err) {
      setError(getErrorMessage(err));
      setConfirmMaintenance(null);
    } finally {
      setClearing(null);
    }
  };

  const browserMode = session ? (session.headless ? 'Headless' : 'Visible browser') : '—';
  const browserState = session
    ? session.browser_open
      ? 'browser window open'
      : session.headless
        ? 'browser window hidden'
        : 'browser window not open'
    : 'Session status unavailable.';
  const sessionBusy = Boolean(sessionAction) || resetting;
  const saveBusy = Boolean(clearing);

  const statsCards = [
    { label: 'Log entries', value: statsValue(stats?.logs) },
    { label: 'Run history', value: statsValue(stats?.campaign_runs) },
    { label: 'Active runs', value: statsValue(stats?.active_runs) },
    { label: 'Finished runs', value: statsValue(stats?.finished_runs) },
    { label: 'Run targets', value: statsValue(stats?.run_targets) },
    { label: 'Run events', value: statsValue(stats?.run_events) },
    { label: 'Debug files', value: statsValue(stats?.debug_files) },
    { label: 'Debug size', value: stats ? formatBytes(stats.debug_bytes) : '—' },
  ];

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="System workspace"
        title="Settings"
        description="Automation parameters, WhatsApp session, browser mode, retention and appearance. Changes apply after you save."
        icon="sliders"
        accent="purple"
        badges={
          <>
            <HeroPill icon="sliders" label="Parameters" value={loading ? '—' : schema.length} accent="purple" />
            <HeroPill
              icon="wifi"
              label="WhatsApp"
              value={sessionLoading ? '—' : session?.state ?? (session ? 'unknown' : '—')}
              accent={session?.connected ? 'emerald' : 'amber'}
            />
            <HeroPill icon="eye" label="Theme" value={THEME_BY_ID[theme].label} accent="cyan" />
            <HeroPill
              icon="bell"
              label="Version"
              value={updateInfo ? versionLabel(updateInfo.current_version) : '—'}
              accent={updateInfo?.update_available ? 'amber' : 'emerald'}
            />
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loading || refreshing}
              className={SECONDARY_BTN}
            >
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Reload
            </button>
            <button
              type="button"
              onClick={resetToDefaults}
              disabled={schema.length === 0 || saving}
              className={SECONDARY_BTN}
            >
              <Icon name="refresh" className="h-4 w-4" />
              Load defaults
            </button>
            <button
              type="submit"
              form="settings-form"
              disabled={saving || schema.length === 0 || saveBusy}
              className={PRIMARY_BTN}
            >
              {saving ? <Spinner /> : <Icon name="check" className="h-4 w-4" />}
              Save settings
            </button>
          </>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <InlineBanner tone="info" message={notice} onDismiss={() => setNotice(null)} />}

      <section aria-label="Settings summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active parameters"
          value={schema.length}
          caption="Schema fields returned by /settings"
          icon="sliders"
          accent="purple"
          loading={loading}
        />
        <StatCard
          label="Live polling"
          value={formatPollMs(values.live_poll_ms)}
          caption="Current live_poll_ms interval in the form"
          icon="activity"
          accent="emerald"
          loading={loading}
        />
        <StatCard
          label="Session usage"
          value={session ? `${session.used}/${session.limit}` : '—'}
          caption="Saved-session runs used of the allowed limit"
          icon="shield"
          accent="amber"
          loading={sessionLoading}
        />
        <StatCard
          label="Database size"
          value={stats ? formatBytes(stats.database_bytes) : '—'}
          caption="Database file size from maintenance stats"
          icon="layers"
          accent="blue"
          loading={statsLoading && !stats}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section
          aria-label="Session and browser"
          className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl"
          />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
                <Icon name="shield" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Session &amp; browser</h2>
                <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                  Saved WhatsApp profile and browser mode.
                </p>
              </div>
            </div>
            {session?.state && (
              <span
                className={cx(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                  session.connected
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                    : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
                )}
              >
                <span
                  aria-hidden
                  className={cx(
                    'h-1.5 w-1.5 rounded-full',
                    session.connected ? 'bg-emerald-500' : 'bg-amber-500',
                  )}
                />
                {session.state}
              </span>
            )}
          </div>

          <div className="relative mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
              <div className="flex items-center justify-between gap-2">
                <span className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                  Saved session
                </span>
                {session && (
                  <span
                    className={cx(
                      'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                      session.session_exists
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
                        : 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
                    )}
                  >
                    {session.session_exists ? 'Present' : 'Missing'}
                  </span>
                )}
              </div>
              {sessionLoading ? (
                <div className="mt-2 space-y-2">
                  <Skeleton className="h-6 w-28" />
                  <Skeleton className="h-1.5 w-full rounded-full" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              ) : (
                <>
                  <div className={cx('mt-1.5 text-lg font-bold tabular-nums', TEXT_PRIMARY)}>
                    {session ? `used ${session.used} of ${session.limit}` : '—'}{' '}
                    <span className={cx('text-xs font-medium', TEXT_MUTED)}>runs</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-surface-3">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                      style={{
                        width: session && session.limit > 0
                          ? `${Math.min(100, Math.max(0, (session.used / session.limit) * 100))}%`
                          : '0%',
                      }}
                    />
                  </div>
                  <p className={cx('mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>
                    {session
                      ? `${session.session_exists ? 'A saved WhatsApp profile is present.' : 'No saved WhatsApp profile.'} ${
                          session.connected ? 'WhatsApp is connected.' : 'WhatsApp is not connected.'
                        }`
                      : 'Session status unavailable.'}
                  </p>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
              <div className="flex items-center justify-between gap-2">
                <span className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                  Browser mode
                </span>
                {session?.qr_visible && (
                  <span className="rounded-full border border-cyan-300 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                    QR waiting
                  </span>
                )}
              </div>
              <div className={cx('mt-1.5 text-sm font-semibold', TEXT_PRIMARY)}>{browserMode}</div>
              <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                {browserState}
                {session?.state ? ` · WhatsApp: ${session.state}` : ''}
                {session?.qr_visible ? ' · QR waiting to be scanned' : ''}
              </div>
              <p className={cx('mt-2 text-[11px] leading-relaxed', TEXT_MUTED)}>
                Headless runs keep the Chrome window hidden. If a run needs to pair WhatsApp, a visible browser
                opens automatically for the scan and closes itself once connected.
              </p>
            </div>
          </div>

          <div className="relative mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runSessionAction('show')}
              disabled={sessionBusy}
              className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
            >
              {sessionAction === 'show' ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="eye" className="h-3.5 w-3.5" />}
              {sessionAction === 'show' ? 'Working…' : 'Show browser'}
            </button>
            <button
              type="button"
              onClick={() => void runSessionAction('headless')}
              disabled={sessionBusy || session?.headless}
              className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
            >
              {sessionAction === 'headless' ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <Icon name="settings" className="h-3.5 w-3.5" />
              )}
              {sessionAction === 'headless' ? 'Working…' : 'Switch to headless'}
            </button>
            <button
              type="button"
              onClick={() => void runSessionAction('headed')}
              disabled={sessionBusy || !session?.headless}
              className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
            >
              {sessionAction === 'headed' ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <Icon name="eye" className="h-3.5 w-3.5" />
              )}
              {sessionAction === 'headed' ? 'Working…' : 'Switch to headed'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmSessionReset(true)}
              disabled={sessionBusy}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
            >
              {resetting ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="trash" className="h-3.5 w-3.5" />}
              {resetting ? 'Forgetting…' : 'Forget session & show QR'}
            </button>
          </div>
        </section>

        <section aria-label="Appearance" className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent/10 blur-3xl"
          />
          <div className="relative flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300">
              <Icon name="eye" className="h-5 w-5" />
            </span>
            <div>
              <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Appearance</h2>
              <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                Theme is stored in this browser and applies immediately. Choose a dark variation or the soft
                light theme.
              </p>
            </div>
          </div>

          <div className="relative mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {THEMES.map((item) => {
              const active = theme === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTheme(item.id)}
                  aria-pressed={active}
                  className={cx(
                    'rounded-xl border p-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
                    active
                      ? 'border-accent/60 bg-accent/5 shadow-[0_12px_28px_-20px_rgb(var(--accent-rgb)/0.8)] dark:bg-accent/10'
                      : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.14] dark:hover:border-line/[0.26]',
                  )}
                >
                  <span
                    className="flex h-20 w-full overflow-hidden rounded-lg border"
                    style={{ backgroundColor: item.preview.bg, borderColor: item.preview.border }}
                  >
                    <span
                      className="flex w-1/4 flex-col gap-1.5 border-r p-1.5"
                      style={{ backgroundColor: item.preview.sidebar, borderColor: item.preview.border }}
                    >
                      <span
                        className="h-1.5 w-3/4 rounded-full"
                        style={{ backgroundColor: item.preview.text, opacity: 0.8 }}
                      />
                      <span
                        className="h-1 w-full rounded-full"
                        style={{ backgroundColor: item.preview.muted, opacity: 0.45 }}
                      />
                      <span
                        className="h-1 w-5/6 rounded-full"
                        style={{ backgroundColor: item.preview.muted, opacity: 0.45 }}
                      />
                    </span>
                    <span className="flex flex-1 flex-col gap-1.5 p-2">
                      <span
                        className="h-2 w-1/2 rounded-full"
                        style={{ backgroundColor: item.preview.accent }}
                      />
                      <span className="grid grid-cols-2 gap-1">
                        <span
                          className="h-7 rounded-md border"
                          style={{ backgroundColor: item.preview.surface, borderColor: item.preview.border }}
                        />
                        <span
                          className="h-7 rounded-md border"
                          style={{ backgroundColor: item.preview.surface, borderColor: item.preview.border }}
                        />
                      </span>
                      <span className="flex items-center gap-1">
                        <span
                          className="h-1 w-2/3 rounded-full"
                          style={{ backgroundColor: item.preview.accentSoft, opacity: 0.75 }}
                        />
                        <span
                          className="h-1 w-1/5 rounded-full"
                          style={{ backgroundColor: item.preview.accent2, opacity: 0.8 }}
                        />
                      </span>
                    </span>
                  </span>
                  <span className="mt-2 flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className={cx('truncate text-xs font-semibold', TEXT_PRIMARY)}>{item.label}</span>
                        <span className="rounded-full border border-slate-200 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink-muted dark:border-line/[0.14]">
                          {item.mode === 'dark' ? 'Dark' : 'Light'}
                        </span>
                      </span>
                      <span className={cx('mt-0.5 block text-[10px] leading-snug', TEXT_MUTED)}>
                        {item.description}
                      </span>
                    </span>
                    {active && (
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent text-white">
                        <Icon name="check" className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <p className={cx('relative mt-3 text-xs', TEXT_MUTED)}>
            Use the theme picker in the sidebar to switch without visiting this page.
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <section aria-label="Application updates" className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl"
          />
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Icon name="bell" className="h-5 w-5" />
              </span>
              <div>
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>App updates</h2>
                <p className={cx('mt-1 max-w-xl text-xs leading-relaxed', TEXT_MUTED)}>
                  Checks the latest GitHub Release for Marketing Bot. Updates are entirely manual: nothing is
                  downloaded, installed or restarted until you choose to update.
                </p>
              </div>
            </div>
            {updateInfo?.update_available && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent-soft">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-accent-soft" />
                New release
              </span>
            )}
          </div>

          <div className="relative mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
              <div className={cx('text-[10px] font-bold uppercase tracking-[0.12em]', TEXT_MUTED)}>
                Running version
              </div>
              <div className={cx('mt-1 text-lg font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
                {updateInfo ? versionLabel(updateInfo.current_version) : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
              <div className={cx('text-[10px] font-bold uppercase tracking-[0.12em]', TEXT_MUTED)}>
                Latest GitHub release
              </div>
              <div className={cx('mt-1 text-lg font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
                {updateInfo?.status === 'ok' && updateInfo.latest_version
                  ? versionLabel(updateInfo.latest_version)
                  : '—'}
              </div>
            </div>
          </div>

          <div className="relative mt-3">
            {updateLoading && !updateInfo && (
              <div
                role="status"
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-line/[0.1] dark:bg-surface-2 dark:text-ink-secondary"
              >
                <Spinner className="h-4 w-4 text-accent-soft" />
                Checking GitHub Releases for the latest version.
              </div>
            )}

            {updateError && !updateInfo && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                <div className="flex items-start gap-2.5">
                  <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                  <p className="text-xs leading-relaxed text-amber-800 dark:text-amber-200">{updateError}</p>
                </div>
              </div>
            )}

            {updateInfo?.update_available && (
              <div className="rounded-xl border border-accent/30 bg-accent/5 p-3.5 dark:bg-accent/10">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-accent-strong text-white">
                    <Icon name="download" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className={cx('text-sm font-semibold', TEXT_PRIMARY)}>
                      {versionLabel(updateInfo.latest_version)} is available
                    </div>
                    <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                      {updateInfo.release_name && updateInfo.release_name !== updateInfo.latest_version
                        ? updateInfo.release_name
                        : 'Published release'}
                      {updateInfo.published_at ? ` · ${releaseDateLabel(updateInfo.published_at)}` : ''}
                    </div>
                    {updateInfo.notes && (
                      <p
                        className={cx(
                          'mt-2 max-h-36 overflow-y-auto whitespace-pre-line rounded-lg border border-slate-200 bg-white/70 p-2.5 text-[11px] leading-relaxed dark:border-line/[0.1] dark:bg-surface-2/70',
                          TEXT_SECONDARY,
                        )}
                      >
                        {updateInfo.notes}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {updateInfo && !updateInfo.update_available && updateInfo.status === 'ok' && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <div className="flex items-start gap-2.5">
                  <Icon name="checkCircle" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                  <div>
                    <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                      You&apos;re up to date
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-emerald-700/90 dark:text-emerald-200/80">
                      Running {versionLabel(updateInfo.current_version)}; latest published release is{' '}
                      {versionLabel(updateInfo.latest_version)}.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {updateInfo && !updateInfo.update_available && updateInfo.status === 'no_releases' && (
              <div className="rounded-xl border border-blue-300 bg-blue-50/80 p-3.5 dark:border-blue-500/25 dark:bg-blue-500/10">
                <div className="flex items-start gap-2.5">
                  <Icon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-300" />
                  <div>
                    <div className="text-sm font-semibold text-blue-800 dark:text-blue-200">
                      No releases published yet
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-blue-700/90 dark:text-blue-200/80">
                      When GitHub Releases publishes a new version, it appears here and the update bell shows a dot.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {updateInfo &&
              !updateInfo.update_available &&
              (updateInfo.status === 'unavailable' || Boolean(updateError)) && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/10">
                  <div className="flex items-start gap-2.5">
                    <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div>
                      <div className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                        Update check unavailable
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-amber-700/90 dark:text-amber-200/80">
                        {updateError || updateInfo.message || 'GitHub Releases could not be reached right now.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
          </div>

          <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-line/[0.1]">
            <span className={cx('text-[11px]', TEXT_MUTED)}>
              {updateInfo?.checked_at ? `Checked ${checkedAtLabel(updateInfo.checked_at)}` : 'Manual updates only'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshUpdates(true)}
                disabled={updateLoading}
                className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
              >
                {updateLoading ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" className="h-3.5 w-3.5" />}
                {updateLoading ? 'Checking…' : 'Check now'}
              </button>
              <a
                href={updateInfo?.release_url || RELEASES_URL}
                target="_blank"
                rel="noreferrer noopener"
                className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}
              >
                <Icon name="externalLink" className="h-3.5 w-3.5" />
                {updateInfo?.update_available ? 'View release' : 'Releases'}
              </a>
            </div>
          </div>
        </section>

        <InstallAppCard showWhenInstalled />
      </div>

      <section aria-label="Data and maintenance" className={cx(SURFACE, 'p-4 sm:p-5')}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
              <Icon name="layers" className="h-5 w-5" />
            </span>
            <div>
              <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Data &amp; maintenance</h2>
              <p className={cx('mt-1 max-w-3xl text-xs leading-relaxed', TEXT_MUTED)}>
                Clear operational history to reclaim space. Products, groups, clients, campaigns, schedules,
                analytics, settings and the saved WhatsApp session are never deleted here.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadStats()}
            disabled={statsLoading}
            className={cx(SECONDARY_BTN, 'shrink-0 px-3 py-1.5 text-xs')}
          >
            {statsLoading ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" className="h-3.5 w-3.5" />}
            {statsLoading ? 'Refreshing…' : 'Refresh stats'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {statsLoading && !stats
            ? Array.from({ length: 8 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2"
                >
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="mt-2 h-6 w-16" />
                </div>
              ))
            : statsCards.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2"
                >
                  <div className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                    {item.label}
                  </div>
                  <div className={cx('mt-1.5 text-xl font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>
                    {item.value}
                  </div>
                </div>
              ))}
        </div>

        <div className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-line/[0.1] dark:bg-surface-2">
          <div className={TEXT_SECONDARY}>
            <span className={cx('font-semibold', TEXT_PRIMARY)}>Database:</span>{' '}
            {stats ? formatBytes(stats.database_bytes) : '—'}
            {stats?.database_path && (
              <span className={TEXT_MUTED}>
                {' · '}
                <span className="break-all font-mono text-[11px]">{stats.database_path}</span>
              </span>
            )}
          </div>
          <div className={TEXT_SECONDARY}>
            <span className={cx('font-semibold', TEXT_PRIMARY)}>Session files:</span>{' '}
            {stats ? formatBytes(stats.session_bytes) : '—'}
            {stats?.session_path && (
              <span className={TEXT_MUTED}>
                {' · '}
                <span className="break-all font-mono text-[11px]">{stats.session_path}</span>
              </span>
            )}
          </div>
          <div className={TEXT_SECONDARY}>
            <span className={cx('font-semibold', TEXT_PRIMARY)}>Retention window:</span>{' '}
            {values['retention_days'] ?? '30'} day(s)
            {' · '}
            Last automatic cleanup:{' '}
            <span className={cx('font-semibold', TEXT_PRIMARY)} title={stats?.last_retention_run ?? undefined}>
              {stats?.last_retention_run ? formatWallClockDateTime(stats.last_retention_run) : 'not run yet'}
            </span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {MAINTENANCE_ACTIONS.map((action) => {
            const busy = clearing === action.kind;
            const disabled = Boolean(clearing);
            const base =
              action.variant === 'primary'
                ? PRIMARY_BTN
                : action.variant === 'secondary'
                  ? SECONDARY_BTN
                  : 'inline-flex items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20';
            return (
              <button
                key={action.kind}
                type="button"
                onClick={() => setConfirmMaintenance(action.kind)}
                disabled={disabled}
                className={cx(base, 'px-3 py-1.5 text-xs')}
              >
                {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={action.icon} className="h-3.5 w-3.5" />}
                {busy ? action.busyLabel : action.label}
              </button>
            );
          })}
        </div>
      </section>

      {loading && schema.length === 0 ? (
        <SettingsSkeleton />
      ) : schema.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon={error ? 'alert' : 'sliders'}
            title={error ? 'Could not load settings' : 'No settings parameters available'}
            description={
              error ?? 'The /settings endpoint returned an empty schema, so there are no parameters to edit.'
            }
            action={
              <button type="button" onClick={() => void refreshAll()} disabled={refreshing} className={SECONDARY_BTN}>
                {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
                Try again
              </button>
            }
          />
        </div>
      ) : (
        <form id="settings-form" onSubmit={save} className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Automation parameters</h2>
              <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                Schema-driven settings grouped by category. Changes are sent together when you save.
              </p>
            </div>
            {dirty && (
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                Unsaved changes
              </span>
            )}
          </div>

          <SegmentedTabs
            tabs={categoryTabs}
            active={activeCategory}
            onChange={setCategoryTab}
            label="Settings categories"
          />

          <div className="space-y-4">
            {visibleCategories.map((category) => {
              const style = CATEGORY_STYLES[category.name] ?? DEFAULT_CATEGORY_STYLE;
              return (
                <section
                  key={category.name}
                  className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}
                >
                  <div
                    aria-hidden
                    className={cx(
                      'pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full blur-3xl',
                      style.glow,
                    )}
                  />
                  <div className="relative flex items-center gap-3">
                    <span
                      className={cx(
                        'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                        style.tile,
                      )}
                    >
                      <Icon name={style.icon} className="h-4 w-4" />
                    </span>
                    <div>
                      <h3 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>{category.name}</h3>
                      <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>
                        {category.items.length} parameter{category.items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>

                  <div className="relative mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {category.items.map((def) => {
                      const currentValue = values[def.key] ?? '';
                      const changed = currentValue !== (savedValues[def.key] ?? '');
                      const rangeText =
                        (def.min !== null && def.min !== undefined) ||
                        (def.max !== null && def.max !== undefined)
                          ? ` · Range: ${def.min ?? '…'}–${def.max ?? '…'}${def.unit ? ` ${def.unit}` : ''}`
                          : '';
                      return (
                        <label
                          key={def.key}
                          className={cx(
                            'block cursor-pointer rounded-xl border p-3.5 transition',
                            changed
                              ? 'border-accent/50 bg-accent/5 dark:bg-accent/10'
                              : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 dark:border-line/[0.1] dark:bg-surface-2/60 dark:hover:border-line/[0.22]',
                          )}
                        >
                          {def.type === 'bool' ? (
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={cx('text-sm font-semibold', TEXT_PRIMARY)}>{def.label}</span>
                                  {changed && (
                                    <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-purple-700 dark:text-accent-pale">
                                      Changed
                                    </span>
                                  )}
                                </div>
                                <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                                  {def.description}
                                </p>
                                <p className={cx('mt-1.5 text-[11px]', TEXT_MUTED)}>
                                  Default: {String(def.default)}
                                </p>
                              </div>
                              <span className="relative mt-0.5 inline-flex shrink-0">
                                <input
                                  type="checkbox"
                                  checked={currentValue === 'true'}
                                  onChange={(event) =>
                                    update(def.key, event.target.checked ? 'true' : 'false')
                                  }
                                  className="peer sr-only"
                                />
                                <span
                                  aria-hidden
                                  className="h-6 w-11 rounded-full bg-slate-300 ring-1 ring-inset ring-slate-900/10 transition peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50 dark:bg-line-strong dark:ring-white/10"
                                />
                                <span
                                  aria-hidden
                                  className={cx(
                                    'pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                                    currentValue === 'true' ? 'translate-x-5' : 'translate-x-0',
                                  )}
                                />
                              </span>
                            </div>
                          ) : (
                            <>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={cx('text-sm font-semibold', TEXT_PRIMARY)}>{def.label}</span>
                                {changed && (
                                  <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-purple-700 dark:text-accent-pale">
                                    Changed
                                  </span>
                                )}
                              </div>
                              <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                                {def.description}
                              </p>
                              <div className="mt-3 flex flex-wrap items-center gap-2">
                                {def.type === 'str' ? (
                                  <input
                                    type="text"
                                    className={cx(INPUT, 'max-w-[280px] text-sm')}
                                    value={currentValue}
                                    onChange={(event) => update(def.key, event.target.value)}
                                  />
                                ) : (
                                  <input
                                    className={cx(INPUT, 'max-w-[140px] tabular-nums')}
                                    type="number"
                                    step={def.type === 'float' ? '0.1' : '1'}
                                    min={def.min ?? undefined}
                                    max={def.max ?? undefined}
                                    value={currentValue}
                                    onChange={(event) => update(def.key, event.target.value)}
                                  />
                                )}
                                {def.unit && (
                                  <span className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary">
                                    {def.unit}
                                  </span>
                                )}
                                <span className={cx('text-[11px]', TEXT_MUTED)}>
                                  Default: {String(def.default)}
                                  {def.unit ? ` ${def.unit}` : ''}
                                  {rangeText}
                                </span>
                              </div>
                            </>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          {formError && <InlineBanner tone="error" message={formError} onDismiss={() => setFormError(null)} />}

          <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_18px_45px_-24px_rgba(15,23,42,0.35)] backdrop-blur dark:border-line/[0.16] dark:bg-surface-2/95">
            <div className="flex items-center gap-2 text-xs">
              {saving ? (
                <Spinner className="h-3.5 w-3.5" />
              ) : (
                <span
                  aria-hidden
                  className={cx('h-2 w-2 rounded-full', dirty ? 'bg-amber-500' : 'bg-emerald-500')}
                />
              )}
              <span className={cx('font-medium', TEXT_SECONDARY)}>
                {saving ? 'Saving settings…' : dirty ? 'Unsaved changes' : 'All changes saved'}
              </span>
              <span className={cx('hidden sm:inline', TEXT_MUTED)}>· {schema.length} parameters</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={resetToDefaults} disabled={saving} className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}>
                <Icon name="refresh" className="h-3.5 w-3.5" />
                Load defaults
              </button>
              <button type="submit" disabled={saving} className={cx(PRIMARY_BTN, 'px-3 py-1.5 text-xs')}>
                {saving ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="check" className="h-3.5 w-3.5" />}
                {saving ? 'Saving…' : 'Save settings'}
              </button>
            </div>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmSessionReset}
        title="Forget saved WhatsApp session?"
        description="Forget the saved WhatsApp session? The next campaign run will show a QR code to scan."
        confirmLabel="Forget session"
        loading={resetting}
        onConfirm={() => void confirmResetSession()}
        onClose={() => !resetting && setConfirmSessionReset(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmMaintenance)}
        title={confirmMaintenance ? MAINTENANCE_TITLES[confirmMaintenance] : 'Maintenance'}
        description={confirmMaintenance ? MAINTENANCE_PROMPTS[confirmMaintenance] : undefined}
        confirmLabel={confirmMaintenance ? MAINTENANCE_CONFIRM_LABELS[confirmMaintenance] : 'Confirm'}
        tone={confirmMaintenance === 'cleanup' ? 'primary' : 'danger'}
        loading={Boolean(clearing)}
        onConfirm={() => void performMaintenance()}
        onClose={() => !clearing && setConfirmMaintenance(null)}
      />
    </div>
  );
}
