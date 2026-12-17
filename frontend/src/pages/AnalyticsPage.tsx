import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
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
import {
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  HeroPill,
  SearchField,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import { formatNumber } from './crm/crmShared';

type Recent = { date: string; posts_sent: number; groups_reached: number };

type Summary = {
  total_posts: number;
  total_groups_reached: number;
  campaigns_run: number;
  recent: Recent[];
};

const emptySummary: Summary = { total_posts: 0, total_groups_reached: 0, campaigns_run: 0, recent: [] };

function AnalyticSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]" role="status" aria-label="Loading analytics">
      {Array.from({ length: 2 }).map((_, index) => (
        <div key={index} className={cx(SURFACE, 'p-5')}>
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-64 max-w-full" />
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {Array.from({ length: 5 }).map((__, row) => (
              <div key={row} className="flex items-center gap-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-2.5 flex-1 rounded-full" />
                <Skeleton className="h-3 w-10" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<Summary>(emptySummary);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notice, showNotice, dismissNotice } = useToast();

  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');

  const load = async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await api.get<Summary>('/analytics');
      const data = res.data ?? emptySummary;
      setSummary({
        total_posts: typeof data.total_posts === 'number' ? data.total_posts : 0,
        total_groups_reached: typeof data.total_groups_reached === 'number' ? data.total_groups_reached : 0,
        campaigns_run: typeof data.campaigns_run === 'number' ? data.campaigns_run : 0,
        recent: Array.isArray(data.recent) ? data.recent : [],
      });
      if (mode !== 'silent') setError(null);
      if (mode === 'refresh') showNotice('Analytics refreshed.');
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

  const recent = summary.recent;
  const recentPosts = useMemo(
    () => recent.reduce((total, day) => total + (Number(day.posts_sent) || 0), 0),
    [recent],
  );
  const maxDailyValue = useMemo(
    () =>
      Math.max(
        1,
        ...recent.flatMap((day) => [
          Math.max(0, Number(day.posts_sent) || 0),
          Math.max(0, Number(day.groups_reached) || 0),
        ]),
      ),
    [recent],
  );

  const filteredRecent = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = recent.filter((day) => {
      if (!q) return true;
      return `${day.date} ${day.posts_sent} ${day.groups_reached}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sort === 'oldest') return a.date.localeCompare(b.date);
      if (sort === 'posts') {
        return (Number(b.posts_sent) || 0) - (Number(a.posts_sent) || 0) || b.date.localeCompare(a.date);
      }
      if (sort === 'groups') {
        return (Number(b.groups_reached) || 0) - (Number(a.groups_reached) || 0) || b.date.localeCompare(a.date);
      }
      return b.date.localeCompare(a.date);
    });
  }, [recent, search, sort]);

  const hasData =
    recent.length > 0 ||
    summary.total_posts > 0 ||
    summary.total_groups_reached > 0 ||
    summary.campaigns_run > 0;
  const hasTableFilters = Boolean(search.trim() || sort !== 'newest');

  const clearTableFilters = () => {
    setSearch('');
    setSort('newest');
  };

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Performance workspace"
        title="Analytics"
        description="Review recorded account totals and the latest daily analytics rows returned by the API. Nothing here is estimated or filled in."
        icon="barChart"
        accent="purple"
        badges={
          <>
            <HeroPill
              icon="send"
              label="Total posts"
              value={loading ? '—' : formatNumber(summary.total_posts)}
              accent="purple"
            />
            <HeroPill
              icon="users"
              label="Groups reached"
              value={loading ? '—' : formatNumber(summary.total_groups_reached)}
              accent="emerald"
            />
            <HeroPill
              icon="calendar"
              label="Daily rows"
              value={loading ? '—' : recent.length}
              accent="cyan"
            />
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

      <section aria-label="Analytics summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total posts"
          value={summary.total_posts}
          caption="Posts recorded in analytics for this account"
          icon="send"
          accent="purple"
          loading={loading}
        />
        <StatCard
          label="Campaigns run"
          value={summary.campaigns_run}
          caption="Distinct campaigns with at least one sent post"
          icon="megaphone"
          accent="blue"
          loading={loading}
        />
        <StatCard
          label="Groups reached"
          value={summary.total_groups_reached}
          caption="Total groups reached recorded in analytics"
          icon="users"
          accent="emerald"
          loading={loading}
        />
        <StatCard
          label="Recent posts"
          value={recentPosts}
          caption={
            loading
              ? 'Posts across the recent daily rows'
              : recent.length
                ? `Posts across the ${recent.length} recent daily row${recent.length === 1 ? '' : 's'}`
                : 'No recent daily rows returned'
          }
          icon="barChart"
          accent="amber"
          loading={loading}
        />
      </section>

      {loading ? (
        <AnalyticSkeleton />
      ) : error && !hasData ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="alert"
            title="Could not load analytics"
            description={error}
            action={
              <button
                type="button"
                onClick={() => void load('initial')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-strong dark:hover:bg-surface-3"
              >
                <Icon name="refresh" className="h-4 w-4" />
                Try again
              </button>
            }
          />
        </div>
      ) : recent.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="barChart"
            title="No daily analytics rows yet"
            description="Daily rows appear after campaign activity is recorded. The summary cards above show the totals returned by the analytics API for this account."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <section className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')} aria-label="Recent daily activity">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-accent/10 blur-3xl"
            />
            <div className="relative flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300">
                  <Icon name="barChart" className="h-4 w-4" />
                </span>
                <div>
                  <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Recent daily activity</h2>
                  <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>
                    Daily rows only as returned by the API; no missing days are inferred.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-gradient-to-r from-accent to-accent-soft" />
                  Posts sent
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  <span aria-hidden className="h-2 w-2 rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300" />
                  Groups reached
                </span>
              </div>
            </div>

            <div className="relative mt-5 space-y-4">
              {recent.map((day) => {
                const posts = Math.max(0, Number(day.posts_sent) || 0);
                const groups = Math.max(0, Number(day.groups_reached) || 0);
                const postsPct = Math.round((posts / maxDailyValue) * 100);
                const groupsPct = Math.round((groups / maxDailyValue) * 100);
                return (
                  <div
                    key={day.date}
                    className="grid grid-cols-1 gap-2 md:grid-cols-[112px_minmax(0,1fr)] md:items-center"
                    title={`${day.date}: ${formatNumber(posts)} posts sent, ${formatNumber(groups)} groups reached`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                        <Icon name="calendar" className="h-3.5 w-3.5" />
                      </span>
                      <span className={cx('text-xs font-semibold tabular-nums', TEXT_PRIMARY)}>{day.date}</span>
                    </div>
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className={cx('w-[92px] shrink-0', TEXT_MUTED)}>Posts sent</span>
                        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-surface-3">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-accent to-accent-soft transition-[width] duration-500"
                            style={{ width: `${postsPct}%` }}
                          />
                        </div>
                        <span className={cx('w-12 shrink-0 text-right text-xs font-semibold tabular-nums', TEXT_PRIMARY)}>
                          {formatNumber(posts)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className={cx('w-[92px] shrink-0', TEXT_MUTED)}>Groups reached</span>
                        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-surface-3">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300 transition-[width] duration-500"
                            style={{ width: `${groupsPct}%` }}
                          />
                        </div>
                        <span className={cx('w-12 shrink-0 text-right text-xs font-semibold tabular-nums', TEXT_PRIMARY)}>
                          {formatNumber(groups)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className={cx('relative mt-4 border-t border-slate-100 pt-3 text-[11px] dark:border-line/[0.08]', TEXT_MUTED)}>
              Both bars share one scale against the largest value in these rows.
            </p>
          </section>

          <section className="space-y-3" aria-label="Recent daily analytics table">
            <div>
              <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Recent daily analytics</h2>
              <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>
                Latest daily rows from the API (up to 7). Filters apply only to this table.
              </p>
            </div>

            <FilterToolbar>
              <SearchField
                value={search}
                onChange={setSearch}
                placeholder="Search date or counts"
                className="min-w-[160px]"
              />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                className={FILTER_SELECT}
                aria-label="Sort recent analytics rows"
              >
                <option value="newest">Newest date first</option>
                <option value="oldest">Oldest date first</option>
                <option value="posts">Most posts sent</option>
                <option value="groups">Most groups reached</option>
              </select>
              {hasTableFilters && (
                <button
                  type="button"
                  onClick={clearTableFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
                >
                  <Icon name="close" className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
            </FilterToolbar>

            <div className={cx(SURFACE, 'overflow-hidden')}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[460px] border-collapse text-left text-sm">
                  <thead className="bg-slate-50/95 dark:bg-surface-2/95">
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                      <th className="px-4 py-3 font-bold">Date</th>
                      <th className="px-4 py-3 text-right font-bold">Posts sent</th>
                      <th className="px-4 py-3 text-right font-bold">Groups reached</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecent.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-10">
                          <div className="flex flex-col items-center text-center">
                            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-muted">
                              <Icon name="search" className="h-4 w-4" />
                            </div>
                            <div className={cx('mt-3 text-sm font-semibold', TEXT_PRIMARY)}>
                              No analytics rows match this search
                            </div>
                            <div className={cx('mt-1 text-xs', TEXT_MUTED)}>
                              Try a date fragment or a number from the table.
                            </div>
                            <button
                              type="button"
                              onClick={clearTableFilters}
                              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-line/[0.16] dark:text-ink-secondary dark:hover:bg-surface-3"
                            >
                              <Icon name="close" className="h-3.5 w-3.5" />
                              Clear filters
                            </button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredRecent.map((day, index) => (
                        <tr
                          key={`${day.date}-${index}`}
                          className="border-t border-slate-100 transition-colors hover:bg-slate-50/70 dark:border-line/[0.08] dark:hover:bg-surface-2/60"
                        >
                          <td className="px-4 py-3">
                            <span className={cx('inline-flex items-center gap-2 font-medium tabular-nums', TEXT_PRIMARY)}>
                              <Icon name="calendar" className="h-3.5 w-3.5 text-slate-400 dark:text-ink-muted" />
                              {day.date}
                            </span>
                          </td>
                          <td className={cx('px-4 py-3 text-right font-semibold tabular-nums', TEXT_PRIMARY)}>
                            {formatNumber(Number(day.posts_sent) || 0)}
                          </td>
                          <td className={cx('px-4 py-3 text-right font-semibold tabular-nums', TEXT_SECONDARY)}>
                            {formatNumber(Number(day.groups_reached) || 0)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
