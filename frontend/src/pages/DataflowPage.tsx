import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { api, getErrorMessage } from '../api';
import ErrorBoundary from '../components/ErrorBoundary';
import {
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
} from './accounts/ui';
import { CrmHero, FilterToolbar, HeroPill, SearchField, StatCard } from './crm/crmUi';
import { formatNumber, formatWallClockDateTime } from './crm/crmShared';
import { useTableFilters } from '../hooks/useTableFilters';
import { parseLiveDb } from '../dataflow/guard';
import { METRICS } from '../dataflow/registry';
import { ConclusionsPanel, ControlsPanel, LegendPanel } from '../dataflow/panels';
import { DENSITIES, DENSITY_STORAGE_KEY, readDensity, type DensityKey } from '../dataflow/density';
import type { LiveDbPayload } from '../dataflow/types';

const CanvasSection = lazy(() => import('../dataflow/CanvasSection'));

const DEFAULT_CADENCE_MS = 2000;
const MAX_THROUGHPUT_SAMPLES = 60;

const EVENT_LEVEL_META: Record<string, string> = {
  error: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
  warning:
    'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  warn: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  info: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
  debug:
    'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
};

function formatBytes(bytes?: number): string {
  const n = Number(bytes ?? 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Canvas fallback: the same metrics as a plain, always-readable table. */
function MetricsTable({ payload }: { payload: LiveDbPayload | null }) {
  const rows = useMemo(
    () =>
      METRICS.map((metric) => ({
        key: metric.key,
        metric: metric.label,
        value: payload ? String(metric.read(payload) ?? '—') : '—',
        why: metric.plainEnglish,
      })),
    [payload],
  );
  const table = useTableFilters(
    rows,
    (row) => `${row.key} ${row.metric} ${row.value} ${row.why}`,
    [],
  );

  return (
    <div className="space-y-3">
      <FilterToolbar>
        <SearchField
          value={table.search}
          onChange={table.setSearch}
          placeholder="Search metrics, readings or explanations"
          className="min-w-[220px] sm:min-w-[280px]"
        />
        {table.isFiltered && (
          <button
            type="button"
            onClick={table.clearFilters}
            className="inline-flex items-center rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
          >
            Clear filter
          </button>
        )}
        <span className={cx('ml-auto hidden items-center gap-1.5 text-xs sm:inline-flex', TEXT_MUTED)}>
          <Icon name="filter" className="h-3.5 w-3.5" />
          {formatNumber(table.count)} of {formatNumber(table.total)} metrics
        </span>
      </FilterToolbar>

      {table.filtered.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="search"
            title="No metrics match this filter"
            description="Try a different metric name, reading or explanation."
            action={
              <button
                type="button"
                onClick={table.clearFilters}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-secondary dark:hover:bg-surface-3"
              >
                <Icon name="close" className="h-4 w-4" />
                Clear filter
              </button>
            }
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-line/[0.1]">
          <div className="max-h-[55vh] overflow-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-surface-2/95">
                <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                  <th className="px-4 py-3 font-bold">Metric</th>
                  <th className="w-[200px] px-4 py-3 font-bold">Reading</th>
                  <th className="px-4 py-3 font-bold">Why it exists</th>
                </tr>
              </thead>
              <tbody>
                {table.filtered.map((row) => (
                  <tr
                    key={row.key}
                    className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                  >
                    <td className="px-4 py-3 align-top">
                      <div className={cx('font-medium', TEXT_PRIMARY)}>{row.metric}</div>
                      <div className="mt-0.5 font-mono text-[10px] text-ink-muted">{row.key}</div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <span className="font-mono text-xs font-semibold text-ink-secondary">{row.value}</span>
                    </td>
                    <td className={cx('px-4 py-3 align-top text-xs leading-relaxed', TEXT_MUTED)}>{row.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div
      className="flex h-[470px] flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-slate-300 dark:border-line/[0.18]"
      role="status"
      aria-label="Loading flow board"
    >
      <Skeleton className="h-24 w-24 rotate-45 rounded-2xl" />
      <div className="space-y-2 text-center">
        <Skeleton className="mx-auto h-4 w-40" />
        <Skeleton className="mx-auto h-3 w-56 max-w-[70vw]" />
      </div>
    </div>
  );
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  );
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export default function DataflowPage() {
  const [view, setView] = useState<'canvas' | 'table'>('canvas');
  const [cadenceMs, setCadenceMs] = useState(DEFAULT_CADENCE_MS);
  const [paused, setPaused] = useState(false);
  const [density, setDensity] = useState<DensityKey>(() => readDensity());
  const [layoutResetKey, setLayoutResetKey] = useState(0);
  const [payload, setPayload] = useState<LiveDbPayload | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [compatNotice, setCompatNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [throughputHistory, setThroughputHistory] = useState<number[]>([]);
  const lastGood = useRef<LiveDbPayload | null>(null);
  const inFlight = useRef(false);
  const history = useRef<number[]>([]);
  const reducedMotion = usePrefersReducedMotion();
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  // Persist the canvas density choice so it survives reloads and restarts.
  useEffect(() => {
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, density);
    } catch {
      // localStorage unavailable; density still works for this session.
    }
  }, [density]);

  // Cadence comes from Settings with the same clamp as the other poll rates.
  useEffect(() => {
    let stopped = false;
    api
      .get<{ values: Record<string, number | string | boolean> }>('/settings')
      .then((res) => {
        const raw = res.data?.values?.dataflow_poll_ms;
        const value = typeof raw === 'number' ? raw : Number(raw);
        if (!stopped && Number.isFinite(value)) setCadenceMs(Math.max(500, Math.min(30000, value)));
      })
      .catch(() => {
        // Keep the default.
      });
    return () => {
      stopped = true;
    };
  }, []);

  const poll = async () => {
    if (pausedRef.current || inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await api.get('/live/db', { transformResponse: [(data) => data] });
      const parsed = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
      const result = parseLiveDb(parsed);
      if (!result.ok || !result.value) {
        // Last-good state stays on screen; show a non-blocking banner.
        setBanner(
          result.errors.length
            ? `Dataflow payload unreadable: ${result.errors.join('; ')}`
            : 'Dataflow payload unreadable; showing the last known state.',
        );
        return;
      }
      setPayload(result.value);
      lastGood.current = result.value;
      setCompatNotice(result.compat);
      setBanner(null);
      setError(null);

      const rate = result.value.flows[0]?.sent_per_min ?? 0;
      history.current = [...history.current, rate].slice(-MAX_THROUGHPUT_SAMPLES);
      setThroughputHistory(history.current);
    } catch (err) {
      // Never crash the page; keep last-good and say so.
      setError(getErrorMessage(err));
      if (!lastGood.current) {
        setBanner('The /live/db endpoint is not reachable yet. Start the backend with the new build.');
      }
    } finally {
      inFlight.current = false;
    }
  };

  useEffect(() => {
    void poll();
    const timer = window.setInterval(() => void poll(), cadenceMs);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cadenceMs]);

  const initialLoading = payload === null && !error && !banner;
  const run = payload?.runs;
  const latestEvents = useMemo(
    () => [...(payload?.events ?? [])].slice(-5).reverse(),
    [payload],
  );

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Telemetry workspace"
        title="Dataflow"
        description="Inner workings of the bot as data — health, throughput and where targets are failing. Every node maps to a registered metric."
        icon="activity"
        accent="cyan"
        badges={
          <>
            <HeroPill
              icon="activity"
              label="Feed"
              value={paused ? 'Paused' : error ? 'Degraded' : payload ? 'Live' : 'Connecting'}
              accent={paused ? 'amber' : error ? 'rose' : payload ? 'emerald' : 'slate'}
            />
            <HeroPill
              icon="clock"
              label="Polling"
              value={paused ? 'Paused' : `${cadenceMs} ms`}
              accent="purple"
            />
            <HeroPill
              icon="layers"
              label="Payload"
              value={payload ? `v${payload.v}` : '—'}
              accent="blue"
            />
          </>
        }
      />

      {compatNotice && (
        <InlineBanner
          tone="info"
          message="The /live/db payload version differs from this build; showing best-effort values."
          onDismiss={() => setCompatNotice(false)}
        />
      )}
      {banner && <InlineBanner tone="info" message={banner} onDismiss={() => setBanner(null)} />}
      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <ControlsPanel
        paused={paused}
        onTogglePaused={() => setPaused((value) => !value)}
        view={view}
        onToggleView={() => setView((value) => (value === 'canvas' ? 'table' : 'canvas'))}
        onViewChange={setView}
        cadenceMs={cadenceMs}
        density={density}
        onDensityChange={setDensity}
        onResetLayout={() => setLayoutResetKey((value) => value + 1)}
      />

      <section aria-label="Dataflow summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Run progress"
          value={run && run.run_id ? `${formatNumber(run.processed)}/${formatNumber(run.total)}` : '—'}
          caption={
            run && run.run_id
              ? `${run.campaign_name ?? `Run #${run.run_id}`} · ${run.status ?? 'unknown'}`
              : 'No campaign run recorded yet'
          }
          icon="target"
          accent="blue"
          loading={initialLoading}
        />
        <StatCard
          label="Sent (run)"
          value={run?.sent ?? 0}
          caption="Targets confirmed sent in this run"
          icon="checkCircle"
          accent="emerald"
          loading={initialLoading}
        />
        <StatCard
          label="Missed (run)"
          value={run?.failed ?? 0}
          caption="Targets failed in this run"
          icon="xCircle"
          accent="rose"
          loading={initialLoading}
        />
        <StatCard
          label="Events / min"
          value={payload?.db?.events_rate_1m ?? 0}
          caption="Run events recorded in the last minute"
          icon="activity"
          accent="cyan"
          loading={initialLoading}
        />
      </section>

      {/* Flow board + conclusions/legend */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-label="Live flow diagram" className="min-w-0">
          <div className={cx(SURFACE, 'relative flex h-full flex-col overflow-hidden')}>
            <div
              aria-hidden
              className="pointer-events-none absolute -left-20 -top-28 h-64 w-64 rounded-full bg-accent/10 blur-3xl"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-line/[0.1] sm:px-5">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300">
                  <Icon name="zap" className="h-4 w-4" />
                </span>
                <div>
                  <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Live flow board</h2>
                  <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                    Drag nodes to rearrange · Reset layout restores computed positions
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  <Icon name={view === 'canvas' ? 'grid' : 'list'} className="h-3 w-3" />
                  {view === 'canvas' ? 'Canvas view' : 'Table view'}
                </span>
                {paused && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                    <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Paused
                  </span>
                )}
                {payload?.ts && (
                  <span
                    className={cx('inline-flex items-center gap-1.5 text-[11px]', TEXT_MUTED)}
                    title={payload.ts}
                  >
                    <Icon name="clock" className="h-3.5 w-3.5" />
                    Updated {formatWallClockDateTime(payload.ts)}
                  </span>
                )}
              </div>
            </div>
            <div className="relative flex flex-1 flex-col p-2 sm:p-4">
              {initialLoading ? (
                <BoardSkeleton />
              ) : (
                <ErrorBoundary fallback={<MetricsTable payload={payload} />}>
                  {view === 'canvas' && payload ? (
                    <Suspense
                      fallback={
                        <div className={cx('flex h-[420px] items-center justify-center gap-2 text-xs', TEXT_MUTED)}>
                          <Spinner />
                          Loading flow renderer…
                        </div>
                      }
                    >
                      <div className={DENSITIES[density].heightClass}>
                        <CanvasSection
                          payload={payload}
                          reducedMotion={reducedMotion}
                          paused={paused}
                          density={density}
                          resetSignal={layoutResetKey}
                        />
                      </div>
                    </Suspense>
                  ) : (
                    <MetricsTable payload={payload} />
                  )}
                </ErrorBoundary>
              )}
            </div>
          </div>
        </section>

        <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
          <ConclusionsPanel payload={payload} throughputHistory={throughputHistory} />
          <LegendPanel />
        </aside>
      </div>

      {/* Bottom snapshot: real DB fields and latest payload events */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className={cx(SURFACE, 'p-4 sm:p-5')} aria-label="Database footprint">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
              <Icon name="layers" className="h-4 w-4" />
            </span>
            <div>
              <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Database footprint</h2>
              <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                Snapshot from the latest /live/db payload.
              </p>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2.5">
            {[
              ['Database size', payload ? formatBytes(payload.db?.bytes) : '—'],
              ['Log rows', payload ? formatNumber(Number(payload.db?.log_rows ?? 0)) : '—'],
              ['Run rows', payload ? formatNumber(Number(payload.db?.run_rows ?? 0)) : '—'],
              ['Event rows', payload ? formatNumber(Number(payload.db?.event_rows ?? 0)) : '—'],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-line/[0.1] dark:bg-surface-2"
              >
                <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">{label}</dt>
                <dd className={cx('mt-1 text-lg font-bold tabular-nums tracking-tight', TEXT_PRIMARY)}>{value}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              <Icon name="clock" className="h-3 w-3" />
              Scheduler tick {payload ? `${payload.scheduler_tick_seconds}s` : '—'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              <Icon name="fileText" className="h-3 w-3" />
              Log rate {payload ? `${formatNumber(Number(payload.db?.logs_rate_1m ?? 0))} / min` : '—'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              <Icon name="activity" className="h-3 w-3" />
              Throughput {payload ? `${formatNumber(Number(payload.flows[0]?.sent_per_min ?? 0))} / min` : '—'}
            </span>
          </div>
        </section>

        <section className={cx(SURFACE, 'p-4 sm:p-5')} aria-label="Latest run events">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300">
                <Icon name="fileText" className="h-4 w-4" />
              </span>
              <div>
                <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Latest run events</h2>
                <p className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                  Most recent entries included in the payload, newest first.
                </p>
              </div>
            </div>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-ink-muted dark:border-line/[0.14] dark:bg-surface-2">
              {payload?.events?.length ?? 0} in payload
            </span>
          </div>

          {latestEvents.length === 0 ? (
            <div className={cx('mt-4 flex items-center gap-2.5 rounded-xl border border-dashed border-slate-300 px-3 py-4 text-xs dark:border-line/[0.2]', TEXT_MUTED)}>
              <Icon name="clock" className="h-4 w-4 shrink-0" />
              {initialLoading ? 'Loading run events…' : 'No run events in this payload.'}
            </div>
          ) : (
            <ul className="mt-3">
              {latestEvents.map((event, index) => (
                <li
                  key={event.id ?? `${event.created_at ?? 'event'}-${index}`}
                  className="flex flex-wrap items-start gap-x-2 gap-y-1 border-b border-slate-100 py-2.5 last:border-0 dark:border-line/[0.08]"
                >
                  <span
                    className="shrink-0 font-mono text-[10px] tabular-nums text-ink-muted"
                    title={event.created_at ?? undefined}
                  >
                    {event.created_at?.slice(11, 19) || '—'}
                  </span>
                  <span
                    className={cx(
                      'shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                      EVENT_LEVEL_META[(event.level || '').toLowerCase()] ??
                        'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
                    )}
                  >
                    {event.level}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] font-semibold text-purple-600 dark:text-accent-soft">
                    {event.event_type}
                  </span>
                  <span
                    className={cx('line-clamp-2 min-w-0 basis-full break-words text-xs leading-relaxed', TEXT_SECONDARY)}
                    title={event.message}
                  >
                    {event.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
