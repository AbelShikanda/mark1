import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  EmptyState,
  Icon,
  InlineBanner,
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
import {
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  HeroPill,
  Pagination,
  SearchField,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import { formatNumber, formatWallClockDateTime } from './crm/crmShared';
import { useTableFilters } from '../hooks/useTableFilters';

type Log = { id: number; level: string; message: string; source: string; created_at: string };

const LIMITS = [50, 100, 250, 500];
const PAGE_SIZE = 25;

const TOOL_INPUT =
  'rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/25 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong';

type LevelMeta = { chip: string; dot: string; message: string; icon: IconName };

const NEUTRAL_LEVEL: LevelMeta = {
  chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
  dot: 'bg-slate-400',
  message: TEXT_PRIMARY,
  icon: 'info',
};

const LEVEL_META: Record<string, LevelMeta> = {
  error: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
    message: 'text-rose-700 dark:text-rose-200',
    icon: 'xCircle',
  },
  warning: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    message: 'text-amber-800 dark:text-amber-200',
    icon: 'alert',
  },
  warn: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
    message: 'text-amber-800 dark:text-amber-200',
    icon: 'alert',
  },
  info: {
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
    message: TEXT_SECONDARY,
    icon: 'info',
  },
  debug: {
    chip: 'border-purple-300 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300',
    dot: 'bg-purple-500',
    message: TEXT_SECONDARY,
    icon: 'activity',
  },
};

function levelMeta(level: string): LevelMeta {
  return LEVEL_META[(level || '').toLowerCase()] ?? NEUTRAL_LEVEL;
}

function LogsSkeleton() {
  return (
    <div className={cx(SURFACE, 'overflow-hidden')} role="status" aria-label="Loading logs">
      <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-line/[0.1] dark:bg-surface-2/60">
        <div className="flex gap-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-3 flex-1" />
        </div>
      </div>
      <div className="divide-y divide-slate-100 dark:divide-line/[0.08]">
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="flex items-center gap-4 px-4 py-4">
            <Skeleton className="h-3 w-32 shrink-0" />
            <Skeleton className="h-5 w-16 shrink-0 rounded-full" />
            <Skeleton className="h-5 w-16 shrink-0 rounded-lg" />
            <Skeleton className="h-3 flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LogsPage() {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [limit, setLimit] = useState(50);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const { notice, showNotice, dismissNotice } = useToast();

  const load = async (nextLimit = limit, mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await api.get<Log[]>('/logs', { params: { limit: nextLimit } });
      setLogs(Array.isArray(res.data) ? res.data : []);
      setError(null);
      if (mode === 'refresh') showNotice('Logs refreshed.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'refresh') setRefreshing(false);
    }
  };

  useEffect(() => {
    void load(limit, 'initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);

  const counts = useMemo(
    () => ({
      total: logs.length,
      errors: logs.filter((log) => (log.level ?? '').toLowerCase() === 'error').length,
      warnings: logs.filter((log) => ['warning', 'warn'].includes((log.level ?? '').toLowerCase())).length,
      sources: new Set(logs.map((log) => log.source).filter(Boolean)).size,
    }),
    [logs],
  );

  const inRange = (log: Log): boolean => {
    const day = (log.created_at ?? '').slice(0, 10);
    if (fromDate && day < fromDate) return false;
    if (toDate && day > toDate) return false;
    return true;
  };

  const dateFiltered = useMemo(
    () => logs.filter(inRange),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logs, fromDate, toDate],
  );

  const levelOptions = useMemo(
    () =>
      Array.from(new Set(logs.map((log) => log.level).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b))
        .map((value) => ({ value, label: value })),
    [logs],
  );

  const sourceOptions = useMemo(
    () =>
      Array.from(new Set(logs.map((log) => log.source).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b))
        .map((value) => ({ value, label: value })),
    [logs],
  );

  const table = useTableFilters<Log>(
    dateFiltered,
    (log) => `${log.message} ${log.source} ${log.level} ${log.created_at}`,
    [
      { key: 'level', label: 'Level', type: 'select', options: levelOptions, getValue: (log) => log.level },
      { key: 'source', label: 'Source', type: 'select', options: sourceOptions, getValue: (log) => log.source },
    ],
  );

  useEffect(() => {
    setPage(1);
  }, [table.search, table.values.level, table.values.source, fromDate, toDate, limit]);

  const isFiltered = table.isFiltered || Boolean(fromDate) || Boolean(toDate);

  const clearAll = () => {
    table.clearFilters();
    setFromDate('');
    setToDate('');
  };

  const pageCount = Math.max(1, Math.ceil(table.filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = table.filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Observability workspace"
        title="Logs"
        description="Inspect recent bot and API activity, filter by level, source or date, and load more history when you need it."
        icon="fileText"
        accent="cyan"
        badges={
          <>
            <HeroPill
              icon="fileText"
              label="Loaded"
              value={loading ? '—' : formatNumber(counts.total)}
              accent="cyan"
            />
            <HeroPill
              icon="xCircle"
              label="Errors"
              value={loading ? '—' : formatNumber(counts.errors)}
              accent="rose"
            />
            <HeroPill
              icon="alert"
              label="Warnings"
              value={loading ? '—' : formatNumber(counts.warnings)}
              accent="amber"
            />
          </>
        }
        actions={
          <button
            type="button"
            onClick={() => void load(limit, 'refresh')}
            disabled={loading || refreshing}
            className={SECONDARY_BTN}
          >
            {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <section aria-label="Log summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Loaded entries"
          value={counts.total}
          caption={`Returned by /logs with limit ${limit}`}
          icon="fileText"
          accent="cyan"
          loading={loading}
        />
        <StatCard
          label="Errors"
          value={counts.errors}
          caption="Error-level entries in the loaded set"
          icon="xCircle"
          accent="rose"
          loading={loading}
        />
        <StatCard
          label="Warnings"
          value={counts.warnings}
          caption="Warning-level entries in the loaded set"
          icon="alert"
          accent="amber"
          loading={loading}
        />
        <StatCard
          label="Sources"
          value={counts.sources}
          caption="Distinct sources in the loaded set"
          icon="layers"
          accent="purple"
          loading={loading}
        />
      </section>

      <FilterToolbar>
        <SearchField
          value={table.search}
          onChange={table.setSearch}
          placeholder="Search message, source or level"
          className="min-w-[220px] sm:min-w-[280px]"
        />
        <select
          value={table.values.level ?? ''}
          onChange={(event) => table.setFilter('level', event.target.value)}
          className={FILTER_SELECT}
          aria-label="Filter by log level"
        >
          <option value="">All levels</option>
          {levelOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={table.values.source ?? ''}
          onChange={(event) => table.setFilter('source', event.target.value)}
          className={FILTER_SELECT}
          aria-label="Filter by log source"
        >
          <option value="">All sources</option>
          {sourceOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <span className={TEXT_MUTED}>Limit</span>
          <select
            className={TOOL_INPUT}
            value={limit}
            onChange={(event) => setLimit(Number(event.target.value))}
            aria-label="Number of log entries to load"
          >
            {LIMITS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <span className={TEXT_MUTED}>From</span>
          <input
            type="date"
            className={TOOL_INPUT}
            value={fromDate}
            max={toDate || undefined}
            onChange={(event) => setFromDate(event.target.value)}
            aria-label="From date"
          />
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <span className={TEXT_MUTED}>To</span>
          <input
            type="date"
            className={TOOL_INPUT}
            value={toDate}
            min={fromDate || undefined}
            onChange={(event) => setToDate(event.target.value)}
            aria-label="To date"
          />
        </label>
        {isFiltered && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
        <span className={cx('ml-auto hidden items-center gap-1.5 text-xs sm:inline-flex', TEXT_MUTED)}>
          <Icon name="filter" className="h-3.5 w-3.5" />
          {isFiltered
            ? `${formatNumber(table.count)} of ${formatNumber(logs.length)} loaded`
            : `${formatNumber(logs.length)} loaded`}
        </span>
      </FilterToolbar>

      {loading ? (
        <LogsSkeleton />
      ) : error && logs.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="alert"
            title="Could not load logs"
            description={error}
            action={
              <button type="button" className={SECONDARY_BTN} onClick={() => void load(limit, 'initial')}>
                <Icon name="refresh" className="h-4 w-4" />
                Try again
              </button>
            }
          />
        </div>
      ) : logs.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="fileText"
            title="No logs yet"
            description="Bot and API activity will appear here as soon as it is recorded. Try increasing the limit or refreshing."
          />
        </div>
      ) : table.filtered.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="search"
            title="No logs match these filters"
            description="Try a different search, level, source or date range."
            action={
              <button type="button" className={SECONDARY_BTN} onClick={clearAll}>
                <Icon name="close" className="h-4 w-4" />
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <>
          <div className={cx(SURFACE, 'overflow-hidden')}>
            <div className="max-h-[62vh] overflow-auto">
              <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur dark:bg-surface-2/95">
                  <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                    <th className="w-[210px] px-4 py-3 font-bold">Time</th>
                    <th className="w-[120px] px-4 py-3 font-bold">Level</th>
                    <th className="w-[150px] px-4 py-3 font-bold">Source</th>
                    <th className="px-4 py-3 font-bold">Message</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((log) => {
                    const meta = levelMeta(log.level);
                    return (
                      <tr
                        key={log.id}
                        className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                      >
                        <td
                          className={cx('px-4 py-3 align-top text-xs', TEXT_MUTED)}
                          title={log.created_at}
                        >
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                            <Icon name="clock" className="h-3 w-3 shrink-0" />
                            {formatWallClockDateTime(log.created_at)}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span
                            className={cx(
                              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                              meta.chip,
                            )}
                          >
                            <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', meta.dot)} />
                            {log.level}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <span
                            className="inline-flex max-w-[130px] truncate rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary"
                            title={log.source}
                          >
                            {log.source}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-top">
                          <p
                            className={cx(
                              'max-w-[760px] whitespace-pre-wrap break-words text-[13px] leading-relaxed',
                              meta.message,
                            )}
                          >
                            {log.message}
                          </p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={table.filtered.length} onPageChange={setPage} />
        </>
      )}

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
