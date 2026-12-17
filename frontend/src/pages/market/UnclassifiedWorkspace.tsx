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
  cx,
} from '../accounts/ui';
import {
  formatDateTime,
  INTENTS,
  INTENT_META,
  normalizedGroup,
  parseTimestamp,
  type ReviewRow,
} from './marketShared';

type Props = {
  rows: ReviewRow[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onClearError: () => void;
  onClassify: (id: number, intent: string) => Promise<boolean>;
  onRefresh: () => Promise<boolean>;
  onNotify: (message: string) => void;
};

const FILTER_SELECT = `${INPUT} w-auto min-w-[140px] py-2 text-xs`;

function MessageCard({
  row,
  selected,
  selectionDisabled,
  pendingIntent,
  bulkRunning,
  onToggle,
  onClassify,
}: {
  row: ReviewRow;
  selected: boolean;
  selectionDisabled: boolean;
  pendingIntent: string | undefined;
  bulkRunning: boolean;
  onToggle: (id: number) => void;
  onClassify: (id: number, intent: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [mobileIntent, setMobileIntent] = useState<string>(INTENTS[0]);
  const text = row.text ?? '';
  const long = text.length > 360;
  const shown = expanded || !long ? text : `${text.slice(0, 360).trimEnd()}…`;
  const busy = Boolean(pendingIntent);
  const disabled = busy || bulkRunning;

  return (
    <article
      className={cx(
        'rounded-2xl border bg-white p-4 shadow-sm transition-colors dark:bg-surface-1',
        selected
          ? 'border-amber-300 dark:border-amber-500/40'
          : 'border-slate-200 hover:border-amber-200 dark:border-line/[0.13] dark:hover:border-amber-500/25',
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
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                <Icon name="messageQuestion" className="h-3.5 w-3.5" />
                Unclassified
              </span>
              <span className={cx('text-xs font-semibold tabular-nums', TEXT_MUTED)}>#{row.id}</span>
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

          <p className={cx('mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed', TEXT_PRIMARY)}>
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

          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
                Assign intent
              </span>
              {busy && (
                <span className={cx('inline-flex items-center gap-1.5 text-[11px] font-medium', TEXT_MUTED)}>
                  <Spinner className="h-3 w-3" />
                  Classifying as {pendingIntent}…
                </span>
              )}
            </div>

            {/* Desktop chips */}
            <div className="mt-2.5 hidden flex-wrap gap-1.5 sm:flex">
              {INTENTS.map((intent) => {
                const meta = INTENT_META[intent];
                const active = pendingIntent === intent;
                return (
                  <button
                    key={intent}
                    type="button"
                    disabled={disabled}
                    onClick={() => onClassify(row.id, intent)}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50',
                      meta.chip,
                      active && 'ring-2 ring-accent/40',
                    )}
                  >
                    {active ? (
                      <Spinner className="h-3 w-3" />
                    ) : (
                      <span className={cx('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden />
                    )}
                    {meta.label}
                  </button>
                );
              })}
            </div>

            {/* Mobile dropdown */}
            <div className="mt-2.5 flex gap-2 sm:hidden">
              <select
                className={cx(INPUT, 'min-w-0 flex-1 text-xs')}
                value={mobileIntent}
                disabled={disabled}
                onChange={(event) => setMobileIntent(event.target.value)}
                aria-label={`Intent for message ${row.id}`}
              >
                {INTENTS.map((intent) => (
                  <option key={intent} value={intent}>
                    {INTENT_META[intent].label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onClassify(row.id, mobileIntent)}
                className={cx(SECONDARY_BTN, 'shrink-0 py-2 text-xs')}
              >
                {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="check" className="h-3.5 w-3.5" />}
                Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function QueueSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading unclassified queue">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-line/[0.13] dark:bg-surface-1"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-4" />
            <Skeleton className="h-6 w-28 rounded-full" />
            <Skeleton className="h-4 w-1/3" />
          </div>
          <div className="mt-4 space-y-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <Skeleton className="mt-4 h-16 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export default function UnclassifiedWorkspace({
  rows,
  loading,
  refreshing,
  error,
  onClearError,
  onClassify,
  onRefresh,
  onNotify,
}: Props) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [senderFilter, setSenderFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<Record<number, string>>({});
  const [bulkIntent, setBulkIntent] = useState<string>(INTENTS[0]);
  const [bulk, setBulk] = useState<{
    running: boolean;
    intent: string;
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

  const allVisibleSelected = filtered.length > 0 && filtered.every((row) => selectedIds.has(row.id));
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

  const classifyOne = async (id: number, intent: string) => {
    if (pending[id] || bulk?.running) return;
    setPending((prev) => ({ ...prev, [id]: intent }));
    const ok = await onClassify(id, intent);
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

  const runBulk = async () => {
    if (bulk?.running || selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    const total = ids.length;
    let processed = 0;
    let succeeded = 0;
    let failed = 0;
    const succeededIds: number[] = [];
    setBulk({ running: true, intent: bulkIntent, total, processed: 0, succeeded: 0, failed: 0 });

    for (const id of ids) {
      const ok = await onClassify(id, bulkIntent);
      processed += 1;
      if (ok) {
        succeeded += 1;
        succeededIds.push(id);
      } else {
        failed += 1;
      }
      setBulk({ running: true, intent: bulkIntent, total, processed, succeeded, failed });
    }

    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of succeededIds) next.delete(id);
      return next;
    });
    setBulk(null);
    onNotify(
      `Bulk classification complete: ${succeeded} ${succeeded === 1 ? 'message' : 'messages'} succeeded, ${failed} failed.`,
    );
  };

  return (
    <section className="space-y-4" aria-labelledby="unclassified-heading">
      <div className={cx(SURFACE, 'p-4 sm:p-5')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
              <Icon name="messageQuestion" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="unclassified-heading" className={cx('text-lg font-bold tracking-tight sm:text-xl', TEXT_PRIMARY)}>
                  Unclassified Messages
                </h2>
                <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                  {rows.length} pending
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-sm', TEXT_MUTED)}>
                Assign an intent to messages the classifier could not categorize.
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
                aria-label="Search unclassified messages"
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
                The API returns at most 100 messages per request. Additional unclassified messages are
                not included in this queue view.
              </p>
            )}
          </div>
        )}
      </div>

      {!loading && (selectedIds.size > 0 || bulk?.running) && (
        <div className={cx(SURFACE, 'p-3.5')}>
          {bulk?.running ? (
            <div className="space-y-2" role="status" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className={cx('font-semibold', TEXT_PRIMARY)}>
                  Classifying {bulk.processed} of {bulk.total} selected as {bulk.intent}…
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
                <select
                  className={cx(INPUT, 'w-auto py-2 text-xs')}
                  value={bulkIntent}
                  onChange={(event) => setBulkIntent(event.target.value)}
                  aria-label="Intent for selected messages"
                >
                  {INTENTS.map((intent) => (
                    <option key={intent} value={intent}>
                      {INTENT_META[intent].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void runBulk()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 dark:border-accent/30 dark:bg-accent/15 dark:text-accent-pale dark:hover:bg-accent/25"
                >
                  <Icon name="check" className="h-3.5 w-3.5" />
                  Classify selected
                </button>
              </div>
            </div>
          )}
          <p className={cx('mt-2 text-[11px]', TEXT_MUTED)}>
            Bulk classification calls the existing individual classify endpoint sequentially for each
            selected message.
          </p>
        </div>
      )}

      {loading ? (
        <QueueSkeleton />
      ) : rows.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="messageQuestion"
            title="No unclassified messages"
            description="Every captured message has an assigned intent. New low-confidence messages will appear here."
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
            <MessageCard
              key={row.id}
              row={row}
              selected={selectedIds.has(row.id)}
              selectionDisabled={Boolean(bulk?.running)}
              pendingIntent={pending[row.id]}
              bulkRunning={Boolean(bulk?.running)}
              onToggle={toggleSelected}
              onClassify={(id, intent) => void classifyOne(id, intent)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
