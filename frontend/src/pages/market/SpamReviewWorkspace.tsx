import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
  SECONDARY_BTN,
  Skeleton,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
} from '../accounts/ui';
import {
  formatDateTime,
  normalizedGroup,
  parseTimestamp,
  type ReviewAction,
  type ReviewRow,
} from './marketShared';

type Props = {
  rows: ReviewRow[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onClearError: () => void;
  onAction: (id: number, action: ReviewAction) => Promise<boolean>;
  onRefresh: () => Promise<boolean>;
  onNotify: (message: string) => void;
};

const FILTER_SELECT = `${INPUT} w-auto min-w-[140px] py-2 text-xs`;

function ReviewCard({
  row,
  selected,
  selectionDisabled,
  pendingAction,
  bulkRunning,
  onToggle,
  onAction,
}: {
  row: ReviewRow;
  selected: boolean;
  selectionDisabled: boolean;
  pendingAction: ReviewAction | undefined;
  bulkRunning: boolean;
  onToggle: (id: number) => void;
  onAction: (id: number, action: ReviewAction) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const text = row.text ?? '';
  const long = text.length > 360;
  const shown = expanded || !long ? text : `${text.slice(0, 360).trimEnd()}…`;
  const disabled = Boolean(pendingAction) || bulkRunning;

  const actionBtn = (
    action: ReviewAction,
    label: string,
    icon: 'shieldAlert' | 'checkCircle' | 'clock',
    tone: 'red' | 'green' | 'cyan',
  ) => {
    const active = pendingAction === action;
    const toneCls =
      tone === 'red'
        ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20'
        : tone === 'green'
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20'
          : 'border-cyan-300 bg-cyan-50 text-cyan-700 hover:bg-cyan-100 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300 dark:hover:bg-cyan-500/20';
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onAction(row.id, action)}
        className={cx(
          'inline-flex items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50',
          toneCls,
        )}
      >
        {active ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={icon} className="h-3.5 w-3.5" />}
        {label}
      </button>
    );
  };

  return (
    <article
      className={cx(
        'rounded-2xl border bg-white p-4 shadow-sm transition-colors dark:bg-surface-1',
        selected
          ? 'border-red-300 dark:border-red-500/40'
          : 'border-slate-200 hover:border-red-200 dark:border-line/[0.13] dark:hover:border-red-500/25',
      )}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          disabled={selectionDisabled}
          onChange={() => onToggle(row.id)}
          aria-label={`Select message ${row.id}`}
          className="mt-1 h-4 w-4 shrink-0 accent-accent disabled:cursor-not-allowed disabled:opacity-50"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2.5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                <Icon name="shieldAlert" className="h-3.5 w-3.5" />
                Flagged
              </span>
              <span className={cx('text-xs font-semibold tabular-nums', TEXT_SECONDARY)}>#{row.id}</span>
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                <Icon name="messageCircle" className="h-3 w-3 shrink-0" />
                <span className="truncate">{normalizedGroup(row)}</span>
              </span>
              {row.group_name && row.group_id !== null && row.group_id !== undefined && (
                <span className={cx('text-[11px]', TEXT_MUTED)}>Group #{row.group_id}</span>
              )}
            </div>
            <div className={cx('flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px]', TEXT_MUTED)}>
              <span className="inline-flex items-center gap-1">
                <Icon name="clock" className="h-3 w-3" />
                {formatDateTime(row.captured_at)}
              </span>
              <span aria-hidden>·</span>
              <span className="inline-flex items-center gap-1">
                <Icon name="send" className="h-3 w-3" />
                {row.sender || 'Unknown sender'}
              </span>
            </div>
          </div>

          <p
            className={cx(
              'mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed',
              TEXT_PRIMARY,
            )}
          >
            {shown}
          </p>
          {long && (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="mt-2 inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
            >
              <Icon name={expanded ? 'chevronUp' : 'chevronDown'} className="h-3.5 w-3.5" />
              {expanded ? 'Show less' : 'Show full message'}
            </button>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {actionBtn('spam', 'Spam', 'shieldAlert', 'red')}
            {actionBtn('clean', 'Clean', 'checkCircle', 'green')}
            {actionBtn('keep', 'Keep', 'clock', 'cyan')}
          </div>
        </div>
      </div>
    </article>
  );
}

function ReviewSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading spam review queue">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-line/[0.13] dark:bg-surface-1"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-6 w-20 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
          <div className="mt-4 flex gap-2">
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
            <Skeleton className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function SpamReviewWorkspace({
  rows,
  loading,
  refreshing,
  error,
  onClearError,
  onAction,
  onRefresh,
  onNotify,
}: Props) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [senderFilter, setSenderFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<Record<number, ReviewAction>>({});
  const [bulk, setBulk] = useState<{
    running: boolean;
    action: ReviewAction | null;
    total: number;
    processed: number;
    succeeded: number;
    failed: number;
  } | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const groups = useMemo(
    () => Array.from(new Set(rows.map((row) => normalizedGroup(row)))).sort(),
    [rows],
  );
  const senders = useMemo(
    () => Array.from(new Set(rows.map((row) => row.sender).filter(Boolean))).sort(),
    [rows],
  );

  useEffect(() => {
    setSelectedIds((prev) => {
      if (!prev.size) return prev;
      const valid = new Set(rows.map((row) => row.id));
      const next = new Set<number>();
      for (const id of prev) if (valid.has(id)) next.add(id);
      return next.size === prev.size ? prev : next;
    });
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (q) {
        const haystack = `${row.id} ${row.text ?? ''} ${row.sender ?? ''} ${normalizedGroup(row)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (groupFilter && normalizedGroup(row) !== groupFilter) return false;
      if (senderFilter && row.sender !== senderFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      const diff = parseTimestamp(b.captured_at) - parseTimestamp(a.captured_at);
      return sort === 'oldest' ? -diff : diff;
    });
  }, [rows, search, groupFilter, senderFilter, sort]);

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((row) => selectedIds.has(row.id));
  const someVisibleSelected = filtered.some((row) => selectedIds.has(row.id));
  const hasFilters = Boolean(search.trim() || groupFilter || senderFilter || sort !== 'newest');

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected && !allVisibleSelected;
    }
  }, [someVisibleSelected, allVisibleSelected]);

  const toggleSelected = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const row of filtered) next.delete(row.id);
      } else {
        for (const row of filtered) next.add(row.id);
      }
      return next;
    });
  };

  const clearFilters = () => {
    setSearch('');
    setGroupFilter('');
    setSenderFilter('');
    setSort('newest');
  };

  const runAction = async (id: number, action: ReviewAction) => {
    if (pending[id] || bulk?.running) return;
    setPending((prev) => ({ ...prev, [id]: action }));
    const ok = await onAction(id, action);
    setPending((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (ok) {
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const runBulk = async (action: ReviewAction) => {
    if (bulk?.running || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const total = ids.length;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const succeededIds: number[] = [];
    setBulk({ running: true, action, total, processed: 0, succeeded: 0, failed: 0 });

    for (const id of ids) {
      const ok = await onAction(id, action);
      processed += 1;
      if (ok) {
        succeeded += 1;
        succeededIds.push(id);
      } else {
        failed += 1;
      }
      setBulk({ running: true, action, total, processed, succeeded, failed });
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of succeededIds) next.delete(id);
      return next;
    });
    setBulk(null);
    onNotify(
      `Bulk review complete: ${succeeded} ${succeeded === 1 ? 'message' : 'messages'} succeeded, ${failed} failed.`,
    );
  };

  const bulkButton = (
    action: ReviewAction,
    label: string,
    cls: string,
  ) => (
    <button
      type="button"
      disabled={Boolean(bulk?.running)}
      onClick={() => void runBulk(action)}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        cls,
      )}
    >
      {label}
    </button>
  );

  return (
    <section className="space-y-4" aria-labelledby="spam-review-heading">
      <div className={cx(SURFACE, 'p-4 sm:p-5')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
              <Icon name="shieldAlert" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="spam-review-heading" className={cx('text-lg font-bold tracking-tight sm:text-xl', TEXT_PRIMARY)}>
                  Spam Review
                </h2>
                <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                  {rows.length} pending
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-sm', TEXT_MUTED)}>
                Review flagged messages and determine which conversations require moderation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={refreshing}
            className={cx(SECONDARY_BTN, 'py-1.5 text-xs')}
          >
            {refreshing ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" className="h-3.5 w-3.5" />}
            Refresh queue
          </button>
        </div>

        {error && (
          <div className="mt-4">
            <InlineBanner tone="error" message={error} onDismiss={onClearError} />
          </div>
        )}

        {!loading && rows.length > 0 && (
          <div className="mt-4 space-y-2.5">
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
              />
              <input
                className={cx(INPUT, 'pl-9')}
                placeholder="Search message content, sender, group or ID…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search flagged messages"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                className={FILTER_SELECT}
                value={groupFilter}
                onChange={(event) => setGroupFilter(event.target.value)}
                aria-label="Filter by group"
              >
                <option value="">All groups</option>
                {groups.map((group) => (
                  <option key={group} value={group}>
                    {group}
                  </option>
                ))}
              </select>
              <select
                className={FILTER_SELECT}
                value={senderFilter}
                onChange={(event) => setSenderFilter(event.target.value)}
                aria-label="Filter by sender"
              >
                <option value="">All senders</option>
                {senders.map((sender) => (
                  <option key={sender} value={sender}>
                    {sender}
                  </option>
                ))}
              </select>
              <select
                className={FILTER_SELECT}
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort by capture date"
              >
                <option value="newest">Newest captured first</option>
                <option value="oldest">Oldest captured first</option>
              </select>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
                >
                  <Icon name="close" className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-ink-muted">
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allVisibleSelected}
                  disabled={Boolean(bulk?.running)}
                  onChange={toggleAllVisible}
                  className="h-4 w-4 accent-accent"
                />
                Select all visible ({filtered.length})
              </label>
              <span>
                Showing {filtered.length} of {rows.length} loaded
              </span>
            </div>
            {rows.length >= 100 && (
              <p className={cx('flex items-start gap-1.5 text-[11px]', TEXT_MUTED)}>
                <Icon name="info" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                The API returns at most 100 messages per request. Older flagged messages are not included
                in this queue view.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Bulk action bar */}
      {!loading && (selectedIds.size > 0 || bulk?.running) && (
        <div className={cx(SURFACE, 'p-3.5')}>
          {bulk?.running ? (
            <div className="space-y-2" role="status" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={cx('font-semibold', TEXT_PRIMARY)}>
                  Processing {bulk.processed} of {bulk.total} selected…
                </span>
                <span className={cx('text-xs', TEXT_MUTED)}>
                  {bulk.succeeded} succeeded · {bulk.failed} failed
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-surface-3">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-accent to-accent-soft transition-all duration-300"
                  style={{ width: `${bulk.total ? (bulk.processed / bulk.total) * 100 : 0}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className={cx('text-sm font-semibold', TEXT_PRIMARY)}>
                {selectedIds.size} selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedIds(new Set())}
                  className={cx(SECONDARY_BTN, 'py-1.5 text-xs')}
                >
                  Clear selection
                </button>
                {bulkButton(
                  'spam',
                  'Mark selected as Spam',
                  'border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20',
                )}
                {bulkButton(
                  'clean',
                  'Mark selected as Clean',
                  'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20',
                )}
                {bulkButton(
                  'keep',
                  'Keep selected',
                  'border-cyan-300 bg-cyan-50 text-cyan-700 hover:bg-cyan-100 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300 dark:hover:bg-cyan-500/20',
                )}
              </div>
            </div>
          )}
          <p className={cx('mt-2 text-[11px]', TEXT_MUTED)}>
            Bulk actions call the existing individual review endpoint sequentially for each selected message.
          </p>
        </div>
      )}

      {loading ? (
        <ReviewSkeleton />
      ) : rows.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="shieldAlert"
            title="Nothing flagged"
            description="Nothing flagged. New spam or suspicious messages will appear here."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="search"
            title="No messages match your filters"
            description="Try a different search term, group, sender or sort order."
            action={
              <button type="button" className={SECONDARY_BTN} onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => (
            <ReviewCard
              key={row.id}
              row={row}
              selected={selectedIds.has(row.id)}
              selectionDisabled={Boolean(bulk?.running)}
              pendingAction={pending[row.id]}
              bulkRunning={Boolean(bulk?.running)}
              onToggle={toggleSelected}
              onAction={(id, action) => void runAction(id, action)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
