import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ActionMenu,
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
} from '../accounts/ui';
import ReportViewer from './ReportViewer';
import {
  formatDateOnly,
  formatDateTime,
  parseTimestamp,
  triggerChip,
  triggerLabel,
  type CampaignOption,
  type ReportDetail,
  type ReportRow,
} from './marketShared';

type ExportKind = 'markdown' | 'csv' | 'pdf';

type Props = {
  reports: ReportRow[];
  selected: ReportDetail | null;
  campaigns: CampaignOption[];
  loading: boolean;
  detailLoading: boolean;
  generating: boolean;
  refreshing: boolean;
  exportingKey: string | null;
  error: string | null;
  viewerError: string | null;
  onClearError: () => void;
  onGenerate: (days: number, campaignId: string) => Promise<boolean>;
  onOpenReport: (id: number) => void;
  onDeleteReport: (id: number) => Promise<boolean>;
  onRefreshReports: () => Promise<boolean>;
  onExport: (id: number, kind: ExportKind) => void;
  onOpenSettings?: () => void;
  mobileReportOpen: boolean;
  onBackToLibrary: () => void;
};

const FILTER_SELECT = `${INPUT} w-auto min-w-[138px] py-2 text-xs`;

function LibrarySkeleton() {
  return (
    <div className={cx(SURFACE, 'space-y-4 p-4 sm:p-5')} role="status" aria-label="Loading reports">
      <div className="space-y-2">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-3 w-3/4" />
      </div>
      <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 dark:border-line/[0.1] sm:grid-cols-[1fr_1fr_auto]">
        <Skeleton className="h-9 rounded-xl" />
        <Skeleton className="h-9 rounded-xl" />
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <Skeleton className="h-9 w-full rounded-xl" />
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="flex gap-3 rounded-xl border border-slate-200 p-3 dark:border-line/[0.1]"
        >
          <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ReportsWorkspace({
  reports,
  selected,
  campaigns,
  loading,
  detailLoading,
  generating,
  refreshing,
  exportingKey,
  error,
  viewerError,
  onClearError,
  onGenerate,
  onOpenReport,
  onDeleteReport,
  onRefreshReports,
  onExport,
  onOpenSettings,
  mobileReportOpen,
  onBackToLibrary,
}: Props) {
  const [days, setDays] = useState('7');
  const [scope, setScope] = useState('all');
  const [search, setSearch] = useState('');
  const [triggerFilter, setTriggerFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [deleteTarget, setDeleteTarget] = useState<ReportRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const previousMobileOpen = useRef(mobileReportOpen);

  useEffect(() => {
    if (error && !deleteTarget) {
      errorRef.current?.scrollIntoView({
        block: 'nearest',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }
  }, [error, deleteTarget]);

  useEffect(() => {
    const changed = previousMobileOpen.current !== mobileReportOpen;
    previousMobileOpen.current = mobileReportOpen;
    if (!changed || !window.matchMedia('(max-width: 1279px)').matches) return;
    workspaceRef.current?.scrollIntoView({
      block: 'start',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [mobileReportOpen]);

  const triggerOptions = useMemo(
    () => Array.from(new Set(reports.map((report) => (report.trigger || 'manual').toLowerCase()))).sort(),
    [reports],
  );

  const hasLibraryFilters = Boolean(search.trim() || triggerFilter || sort !== 'newest');

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = reports.filter((report) => {
      if (q) {
        const haystack = `${report.title} ${report.trigger} ${report.period_start} ${report.period_end} ${report.generated_at}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (triggerFilter && (report.trigger || 'manual').toLowerCase() !== triggerFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'oldest') {
        return parseTimestamp(a.generated_at) - parseTimestamp(b.generated_at) || a.id - b.id;
      }
      if (sort === 'title') return a.title.localeCompare(b.title);
      return parseTimestamp(b.generated_at) - parseTimestamp(a.generated_at) || b.id - a.id;
    });
  }, [reports, search, triggerFilter, sort]);

  const submitGenerate = async (event: FormEvent) => {
    event.preventDefault();
    if (generating) return;
    await onGenerate(parseInt(days, 10) || 7, scope);
  };

  const openDelete = (report: ReportRow) => {
    onClearError();
    setDeleteTarget(report);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const ok = await onDeleteReport(deleteTarget.id);
    setDeleting(false);
    if (ok) setDeleteTarget(null);
  };

  return (
    <div
      ref={workspaceRef}
      className="grid scroll-mt-16 grid-cols-1 gap-4 md:scroll-mt-3 xl:grid-cols-[minmax(0,430px)_minmax(0,1fr)] xl:items-start"
    >
      {/* Library */}
      <div className={cx(mobileReportOpen ? 'hidden xl:block' : 'block', 'min-w-0')}>
        {loading ? (
          <LibrarySkeleton />
        ) : (
          <div className={cx(SURFACE, 'space-y-4 p-4 sm:p-5')}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className={cx('text-lg font-semibold tracking-tight', TEXT_PRIMARY)}>Reports</h2>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-line/[0.16] dark:bg-surface-3 dark:text-ink-secondary">
                    {reports.length}
                  </span>
                </div>
                <p className={cx('mt-1 text-sm', TEXT_MUTED)}>
                  Generate, explore and manage market intelligence reports.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onRefreshReports()}
                disabled={refreshing}
                title="Refresh reports"
                aria-label="Refresh reports"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
              >
                {refreshing ? <Spinner className="h-4 w-4" /> : <Icon name="refresh" className="h-4 w-4" />}
              </button>
            </div>

            {/* Generate report compact form */}
            {error && (
              <div ref={errorRef}>
                <InlineBanner tone="error" message={error} onDismiss={onClearError} />
              </div>
            )}
            <form
              onSubmit={submitGenerate}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted">
                <Icon name="fileText" className="h-3.5 w-3.5 text-accent dark:text-accent-soft" />
                Generate new report
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className={cx('text-[11px] font-medium', TEXT_MUTED)}>Campaign scope</span>
                  <select
                    className={INPUT}
                    value={scope}
                    onChange={(event) => setScope(event.target.value)}
                    aria-label="Campaign scope"
                  >
                    <option value="all">All campaigns</option>
                    {campaigns.map((campaign) => (
                      <option key={campaign.id} value={String(campaign.id)}>
                        {campaign.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className={cx('text-[11px] font-medium', TEXT_MUTED)}>Reporting period</span>
                  <select
                    className={INPUT}
                    value={days}
                    onChange={(event) => setDays(event.target.value)}
                    aria-label="Reporting period"
                  >
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                    <option value="90">Last 90 days</option>
                  </select>
                </label>
              </div>
              <button type="submit" className={cx(PRIMARY_BTN, 'w-full')} disabled={generating}>
                {generating ? <Spinner /> : <Icon name="barChart" className="h-4 w-4" />}
                {generating ? 'Generating report…' : 'Generate Report'}
              </button>
            </form>

            {/* Library filters */}
            <div className="space-y-2">
              <div className="relative">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
                />
                <input
                  className={cx(INPUT, 'pl-9')}
                  placeholder="Search reports, triggers, dates…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search reports"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className={FILTER_SELECT}
                  value={triggerFilter}
                  onChange={(event) => setTriggerFilter(event.target.value)}
                  aria-label="Filter by trigger"
                >
                  <option value="">All triggers</option>
                  {triggerOptions.map((trigger) => (
                    <option key={trigger} value={trigger}>
                      {triggerLabel(trigger)}
                    </option>
                  ))}
                </select>
                <select
                  className={FILTER_SELECT}
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  aria-label="Sort reports"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="title">Title A–Z</option>
                </select>
                {hasLibraryFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setTriggerFilter('');
                      setSort('newest');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
                  >
                    <Icon name="close" className="h-3.5 w-3.5" />
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-ink-muted">
              <span>
                Showing {filteredReports.length} of {reports.length} report{reports.length === 1 ? '' : 's'}
              </span>
            </div>

            {reports.length === 0 ? (
              <EmptyState
                icon="fileText"
                title="No reports yet"
                description="Generate a report above, or enable automatic weekly reports in Settings."
              />
            ) : filteredReports.length === 0 ? (
              <EmptyState
                icon="search"
                title="No reports match your filters"
                description="Try a different search term, trigger or sort."
                action={
                  <button
                    type="button"
                    className={SECONDARY_BTN}
                    onClick={() => {
                      setSearch('');
                      setTriggerFilter('');
                      setSort('newest');
                    }}
                  >
                    Reset filters
                  </button>
                }
              />
            ) : (
              <div className="space-y-2 xl:max-h-[560px] xl:overflow-y-auto xl:pr-1">
                {filteredReports.map((report) => {
                  const active = selected?.id === report.id;
                  return (
                    <div
                      key={report.id}
                      className={cx(
                        'group flex items-start gap-1 rounded-xl border transition-all',
                        active
                          ? 'border-purple-300 bg-purple-50/70 shadow-[0_10px_30px_-22px_rgb(var(--accent-rgb)/0.8)] dark:border-accent/45 dark:bg-accent/[0.10]'
                          : 'border-slate-200 bg-white hover:border-purple-200 hover:bg-slate-50/70 dark:border-line/[0.12] dark:bg-surface-2 dark:hover:border-accent/30 dark:hover:bg-surface-3',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenReport(report.id)}
                        className="flex min-w-0 flex-1 items-start gap-3 rounded-xl p-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60"
                        aria-label={`Open report ${report.title}`}
                      >
                        <span
                          className={cx(
                            'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                            active
                              ? 'border-transparent bg-gradient-to-br from-accent to-accent-strong text-white'
                              : 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
                          )}
                        >
                          <Icon name="fileText" className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-start justify-between gap-2">
                            <span className={cx('line-clamp-2 min-w-0 break-words text-sm font-semibold', TEXT_PRIMARY)}>
                              {report.title}
                            </span>
                          </span>
                          <span className={cx('mt-1 flex items-center gap-1.5 text-xs', TEXT_MUTED)}>
                            <Icon name="clock" className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">
                              {formatDateOnly(report.period_start)} → {formatDateOnly(report.period_end)}
                            </span>
                          </span>
                          <span className="mt-2 flex flex-wrap items-center gap-2">
                            <span
                              className={cx(
                                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                                triggerChip(report.trigger),
                              )}
                            >
                              {triggerLabel(report.trigger)}
                            </span>
                            <span className={cx('text-[10px]', TEXT_MUTED)}>
                              {formatDateTime(report.generated_at)}
                            </span>
                          </span>
                        </span>
                      </button>
                      <div className="shrink-0 p-1.5">
                        <ActionMenu
                          label={`Actions for report ${report.title}`}
                          items={[
                            {
                              label: 'Open report',
                              icon: 'eye',
                              onClick: () => onOpenReport(report.id),
                            },
                            {
                              label: 'Delete report',
                              icon: 'trash',
                              danger: true,
                              onClick: () => openDelete(report),
                            },
                          ]}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Viewer */}
      <div className={cx(mobileReportOpen ? 'block' : 'hidden xl:block', 'min-w-0')}>
        <div className="xl:sticky xl:top-0">
          <ReportViewer
            selected={selected}
            loading={loading || detailLoading}
            exportingKey={exportingKey}
            error={viewerError}
            onClearError={onClearError}
            campaigns={campaigns}
            onExport={onExport}
            onRequestDelete={openDelete}
            onBack={mobileReportOpen ? onBackToLibrary : undefined}
            onOpenSettings={onOpenSettings}
          />
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete report?"
        confirmLabel="Delete report"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget && (
          <div className="space-y-3">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <p className={cx('text-sm', TEXT_SECONDARY)}>
              You are about to permanently delete{' '}
              <strong className={TEXT_PRIMARY}>{deleteTarget.title}</strong>.
            </p>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200">
              This removes the report and its stored summary. It cannot be undone. The underlying
              captured messages and campaigns are not affected.
            </div>
            <p className={cx('text-xs', TEXT_MUTED)}>
              Period: {formatDateOnly(deleteTarget.period_start)} →{' '}
              {formatDateOnly(deleteTarget.period_end)} · Generated {formatDateTime(deleteTarget.generated_at)}
            </p>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
