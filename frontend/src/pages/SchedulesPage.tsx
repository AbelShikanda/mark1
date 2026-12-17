import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
} from './accounts/ui';
import {
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  HeroPill,
  Pagination,
  SearchField,
  SkeletonCard,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import { formatWallClockRelative, parseWallClock } from './crm/crmShared';

type Schedule = {
  id: number;
  campaign_id: number;
  campaign_name: string | null;
  start_time: string;
  end_time: string;
  status: string;
  frequency: string | null;
  repeatPost: boolean;
};

type CadenceFilter = 'all' | 'One-off' | 'Daily' | 'Weekly' | 'Monthly' | 'Repeating';

const PAGE_SIZE = 12;
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CADENCE_OPTIONS: Array<{ value: CadenceFilter; label: string }> = [
  { value: 'all', label: 'All cadences' },
  { value: 'One-off', label: 'One-off' },
  { value: 'Daily', label: 'Daily' },
  { value: 'Weekly', label: 'Weekly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Repeating', label: 'Any repeating' },
];

function cadence(schedule: Schedule): string {
  if (!schedule.repeatPost) return 'One-off';
  if (schedule.frequency === 'weekly') return 'Weekly';
  if (schedule.frequency === 'monthly') return 'Monthly';
  return 'Daily';
}

function matchesCadence(schedule: Schedule, filter: CadenceFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'Repeating') return Boolean(schedule.repeatPost);
  return cadence(schedule) === filter;
}

type DateParts = { year: string; month: string; day: string; time: string; dateLabel: string };

function dateParts(value: string | null | undefined): DateParts | null {
  if (!value) return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!match) return null;
  const monthIndex = Number(match[2]) - 1;
  const month = MONTH_SHORT[monthIndex] ?? match[2];
  const dayNumber = Number(match[3]);
  const day = Number.isFinite(dayNumber) ? String(dayNumber) : match[3];
  return {
    year: match[1],
    month,
    day,
    time: match[4] && match[5] ? `${match[4]}:${match[5]}` : '',
    dateLabel: `${month} ${day}, ${match[1]}`,
  };
}

function formatScheduleStamp(value: string | null | undefined): string {
  if (!value) return '—';
  const parts = dateParts(value);
  if (!parts) return value;
  return parts.time ? `${parts.dateLabel} · ${parts.time}` : parts.dateLabel;
}

const STATUS_META: Record<string, { label: string; chip: string; dot: string }> = {
  active: {
    label: 'Active',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  scheduled: {
    label: 'Scheduled',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
  },
  pending: {
    label: 'Pending',
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  paused: {
    label: 'Paused',
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  completed: {
    label: 'Completed',
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
  missed: {
    label: 'Missed',
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  expired: {
    label: 'Expired',
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  cancelled: {
    label: 'Cancelled',
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  error: {
    label: 'Error',
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
};

function statusMeta(status: string) {
  const key = (status || '').toLowerCase();
  return (
    STATUS_META[key] ?? {
      label: status || 'Unknown',
      chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
      dot: 'bg-slate-400',
    }
  );
}

function SchedulesSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2" role="status" aria-label="Loading schedules">
      {Array.from({ length: 4 }).map((_, index) => (
        <SkeletonCard key={index} className="min-h-[210px]" />
      ))}
    </div>
  );
}

function ScheduleCard({
  schedule,
  busy,
  onClear,
}: {
  schedule: Schedule;
  busy: boolean;
  onClear: (schedule: Schedule) => void;
}) {
  const start = dateParts(schedule.start_time);
  const scheduleCadence = cadence(schedule);
  const repeating = Boolean(schedule.repeatPost);
  const meta = statusMeta(schedule.status);
  const relative = formatWallClockRelative(schedule.start_time);
  const campaignLabel = schedule.campaign_name ?? `Campaign #${schedule.campaign_id}`;

  return (
    <article className={cx(SURFACE, 'group relative flex flex-col overflow-hidden p-4 sm:p-5')}>
      <div
        aria-hidden
        className={cx(
          'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r opacity-70 transition-opacity group-hover:opacity-100',
          repeating ? 'from-accent via-accent-soft to-cyan-400' : 'from-blue-500 to-cyan-400',
        )}
      />
      <div className="flex items-start gap-4">
        <div
          className={cx(
            'flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl border',
            repeating
              ? 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-200'
              : 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-200',
          )}
          title={schedule.start_time}
        >
          {start ? (
            <>
              <span className="text-[9px] font-bold uppercase tracking-[0.16em] opacity-75">
                {start.month}
              </span>
              <span className="mt-0.5 text-2xl font-bold leading-none tabular-nums">{start.day}</span>
              <span className="mt-1 text-[9px] font-semibold tabular-nums opacity-70">{start.year}</span>
            </>
          ) : (
            <Icon name="calendar" className="h-6 w-6" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className={cx('min-w-0 break-words text-sm font-semibold sm:text-base', TEXT_PRIMARY)}>
              {campaignLabel}
            </h3>
            <span
              className={cx(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                meta.chip,
              )}
              title={schedule.status}
            >
              <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', meta.dot)} />
              {meta.label}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              Campaign #{schedule.campaign_id}
            </span>
            <span
              className={cx(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                repeating
                  ? 'border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300'
                  : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary',
              )}
            >
              <Icon name={repeating ? 'repeat' : 'clock'} className="h-2.5 w-2.5" />
              {scheduleCadence}
            </span>
            {relative && (
              <span className={cx('text-[10px]', TEXT_MUTED)} title={schedule.start_time}>
                {relative}
              </span>
            )}
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon name="play" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500 dark:text-blue-300" />
          <div className="min-w-0">
            <dt className={cx('text-[10px] font-semibold uppercase tracking-wide', TEXT_MUTED)}>
              Next run starts
            </dt>
            <dd className={cx('mt-1 font-semibold', TEXT_PRIMARY)} title={schedule.start_time}>
              {formatScheduleStamp(schedule.start_time)}
            </dd>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon name="stop" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-ink-muted" />
          <div className="min-w-0">
            <dt className={cx('text-[10px] font-semibold uppercase tracking-wide', TEXT_MUTED)}>
              Window ends
            </dt>
            <dd className={cx('mt-1 font-semibold', TEXT_SECONDARY)} title={schedule.end_time}>
              {formatScheduleStamp(schedule.end_time)}
            </dd>
          </div>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
        <span className={cx('text-[11px]', TEXT_MUTED)}>Schedule #{schedule.id}</span>
        <button
          type="button"
          onClick={() => onClear(schedule)}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20"
        >
          {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="xCircle" className="h-3.5 w-3.5" />}
          {busy ? 'Clearing…' : 'Clear schedule'}
        </button>
      </div>
    </article>
  );
}

export default function SchedulesPage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notice, showNotice, dismissNotice } = useToast();

  const [search, setSearch] = useState('');
  const [cadenceFilter, setCadenceFilter] = useState<CadenceFilter>('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('start-asc');
  const [page, setPage] = useState(1);

  const [deleteTarget, setDeleteTarget] = useState<Schedule | null>(null);
  const [clearing, setClearing] = useState(false);

  const load = async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await api.get<Schedule[]>('/schedules');
      setSchedules(Array.isArray(res.data) ? res.data : []);
      if (mode !== 'silent') setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'refresh') setRefreshing(false);
    }
  };

  useEffect(() => {
    void load('initial');
  }, []);

  useEffect(() => {
    setPage(1);
  }, [search, cadenceFilter, statusFilter, sort]);

  const statusOptions = useMemo(
    () =>
      Array.from(new Set(schedules.map((schedule) => schedule.status).filter(Boolean)))
        .sort((a, b) => a.localeCompare(b)),
    [schedules],
  );

  const counts = useMemo(
    () => ({
      total: schedules.length,
      oneOff: schedules.filter((schedule) => !schedule.repeatPost).length,
      repeating: schedules.filter((schedule) => Boolean(schedule.repeatPost)).length,
      campaigns: new Set(schedules.map((schedule) => schedule.campaign_id)).size,
      earliest: [...schedules].sort(
        (a, b) => parseWallClock(a.start_time) - parseWallClock(b.start_time),
      )[0],
    }),
    [schedules],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = schedules.filter((schedule) => {
      if (!matchesCadence(schedule, cadenceFilter)) return false;
      if (statusFilter && schedule.status !== statusFilter) return false;
      if (q) {
        const name = schedule.campaign_name ?? `Campaign #${schedule.campaign_id}`;
        return [name, schedule.start_time, schedule.end_time, cadence(schedule), schedule.status]
          .join(' ')
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'start-desc') {
        return parseWallClock(b.start_time) - parseWallClock(a.start_time) || b.id - a.id;
      }
      if (sort === 'name-asc') {
        return (a.campaign_name ?? `Campaign #${a.campaign_id}`).localeCompare(
          b.campaign_name ?? `Campaign #${b.campaign_id}`,
        );
      }
      if (sort === 'cadence') return cadence(a).localeCompare(cadence(b)) || a.id - b.id;
      if (sort === 'status') return a.status.localeCompare(b.status) || a.id - b.id;
      return parseWallClock(a.start_time) - parseWallClock(b.start_time) || a.id - b.id;
    });
  }, [schedules, search, cadenceFilter, statusFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasFilters = Boolean(search.trim() || cadenceFilter !== 'all' || statusFilter || sort !== 'start-asc');

  const clearFilters = () => {
    setSearch('');
    setCadenceFilter('all');
    setStatusFilter('');
    setSort('start-asc');
  };

  const confirmClear = async () => {
    if (!deleteTarget) return;
    setError(null);
    setClearing(true);
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/schedules/${deleteTarget.id}`);
      setDeleteTarget(null);
      await load('silent');
      showNotice('Schedule cleared. The campaign is now manual-only.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setClearing(false);
      setBusyId(null);
    }
  };

  const earliestLabel = counts.earliest
    ? formatWallClockRelative(counts.earliest.start_time) || formatScheduleStamp(counts.earliest.start_time)
    : 'None';

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Planning workspace"
        title="Schedules"
        description="Inspect generated campaign slots, review their run windows and cadence, and clear a schedule when a campaign should become manual-only."
        icon="calendar"
        accent="blue"
        badges={
          <>
            <HeroPill icon="play" label="Earliest start" value={loading ? '—' : earliestLabel} accent="blue" />
            <HeroPill icon="repeat" label="Repeating" value={loading ? '—' : counts.repeating} accent="purple" />
            <HeroPill icon="megaphone" label="Campaigns" value={loading ? '—' : counts.campaigns} accent="emerald" />
          </>
        }
        actions={
          <button
            type="button"
            onClick={() => void load('refresh')}
            disabled={loading || refreshing}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
          >
            {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <section className={cx(SURFACE, 'flex items-start gap-3 p-4')} aria-label="How schedules work">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300">
          <Icon name="info" className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Schedules are generated by campaigns</h2>
          <p className={cx('mt-0.5 text-xs leading-relaxed', TEXT_MUTED)}>
            Set the start time, repeat frequency and run window on the Campaigns page; overlapping slots are
            pushed to the next free time automatically. Clearing a schedule here stops the next run and makes
            that campaign manual-only.
          </p>
        </div>
      </section>

      <section aria-label="Schedule summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total schedules"
          value={counts.total}
          caption="Schedule rows generated for this account"
          icon="calendar"
          accent="blue"
          loading={loading}
          active={cadenceFilter === 'all' && !statusFilter}
          onClick={() => {
            setCadenceFilter('all');
            setStatusFilter('');
            setPage(1);
          }}
        />
        <StatCard
          label="One-off"
          value={counts.oneOff}
          caption="Schedules that run once without repeating"
          icon="clock"
          accent="slate"
          loading={loading}
          active={cadenceFilter === 'One-off'}
          onClick={() => {
            setCadenceFilter('One-off');
            setPage(1);
          }}
        />
        <StatCard
          label="Repeating"
          value={counts.repeating}
          caption="Daily, weekly or monthly schedules"
          icon="repeat"
          accent="purple"
          loading={loading}
          active={cadenceFilter === 'Repeating'}
          onClick={() => {
            setCadenceFilter('Repeating');
            setPage(1);
          }}
        />
        <StatCard
          label="Campaigns scheduled"
          value={counts.campaigns}
          caption="Distinct campaigns with a schedule row"
          icon="megaphone"
          accent="emerald"
          loading={loading}
        />
      </section>

      <FilterToolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search campaign, cadence, status or time"
          className="min-w-[220px] sm:min-w-[280px]"
        />
        <select
          value={cadenceFilter}
          onChange={(event) => setCadenceFilter(event.target.value as CadenceFilter)}
          className={FILTER_SELECT}
          aria-label="Filter by cadence"
        >
          {CADENCE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          {statusOptions.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Sort schedules"
        >
          <option value="start-asc">Earliest start</option>
          <option value="start-desc">Latest start</option>
          <option value="name-asc">Campaign A–Z</option>
          <option value="cadence">Cadence</option>
          <option value="status">Status</option>
        </select>
        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
          >
            <Icon name="close" className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
        <span className={cx('ml-auto hidden items-center gap-1.5 text-xs sm:inline-flex', TEXT_MUTED)}>
          <Icon name="filter" className="h-3.5 w-3.5" />
          {hasFilters
            ? `${filtered.length.toLocaleString()} match${filtered.length === 1 ? '' : 'es'}`
            : `${schedules.length.toLocaleString()} total`}
        </span>
      </FilterToolbar>

      {loading ? (
        <SchedulesSkeleton />
      ) : error && schedules.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="alert"
            title="Could not load schedules"
            description={error}
            action={
              <button
                type="button"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
                onClick={() => void load('initial')}
              >
                <Icon name="refresh" className="h-4 w-4" />
                Try again
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          {schedules.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="No scheduled campaigns yet"
              description="Schedules appear here when a campaign has a start time or repeat. Create or edit one on the Campaigns page."
            />
          ) : (
            <EmptyState
              icon="search"
              title="No schedules match these filters"
              description="Try a different campaign search, cadence or status filter."
              action={
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
                >
                  <Icon name="close" className="h-4 w-4" />
                  Clear filters
                </button>
              }
            />
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {visible.map((schedule) => (
              <ScheduleCard
                key={schedule.id}
                schedule={schedule}
                busy={busyId === schedule.id}
                onClear={setDeleteTarget}
              />
            ))}
          </div>
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Clear schedule?"
        description={
          deleteTarget
            ? `The schedule for “${deleteTarget.campaign_name ?? `Campaign #${deleteTarget.campaign_id}`}” will be removed and the campaign will become manual-only. This cannot be undone from this page.`
            : undefined
        }
        confirmLabel="Clear schedule"
        loading={clearing}
        onConfirm={() => void confirmClear()}
        onClose={() => !clearing && setDeleteTarget(null)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
