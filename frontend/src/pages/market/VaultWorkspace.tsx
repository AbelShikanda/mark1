import { useMemo, useState } from 'react';
import {
  ConfirmDialog,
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
  formatDateOnly,
  formatDateTime,
  normalizedGroup,
  parseTimestamp,
  type VaultRow,
} from './marketShared';

type Props = {
  rows: VaultRow[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onClearError: () => void;
  onDelete: (id: number) => Promise<boolean>;
  onRefresh: () => Promise<boolean>;
  onNotify: (message: string) => void;
};

const FILTER_SELECT = `${INPUT} w-auto min-w-[150px] py-2 text-xs`;

function linkHref(link: string): string {
  return /^https?:\/\//i.test(link) ? link : `https://${link}`;
}

function displayLink(link: string): string {
  return (link || '').replace(/^https?:\/\//i, '');
}

async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    const ok = document.execCommand('copy');
    if (!ok) throw new Error('Copy command failed');
  } finally {
    area.remove();
  }
}

function VaultSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading link vault">
      <div className={cx(SURFACE, 'space-y-4 p-4 sm:p-5')}>
        <div className="flex items-center gap-3">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-20 rounded-xl" />
          ))}
        </div>
      </div>
      <div className={cx(SURFACE, 'space-y-3 p-4 sm:p-5')}>
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex items-center gap-4">
            <Skeleton className="h-4 w-4 rounded" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="hidden h-4 w-32 sm:block" />
            <Skeleton className="h-8 w-20 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VaultWorkspace({
  rows,
  loading,
  refreshing,
  error,
  onClearError,
  onDelete,
  onRefresh,
  onNotify,
}: Props) {
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [sort, setSort] = useState('recent');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VaultRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const groups = useMemo(
    () => Array.from(new Set(rows.map((row) => normalizedGroup(row)))).sort(),
    [rows],
  );

  const summary = useMemo(() => {
    if (!rows.length) {
      return { total: 0, topLink: null as VaultRow | null, latestFirstSeen: null as string | null };
    }
    const topLink = rows.reduce((best, row) =>
      row.seen_count > best.seen_count ||
      (row.seen_count === best.seen_count && parseTimestamp(row.last_seen) > parseTimestamp(best.last_seen))
        ? row
        : best,
    );
    const latestFirstSeen = rows.reduce<string | null>((latest, row) => {
      if (!latest) return row.first_seen;
      return parseTimestamp(row.first_seen) > parseTimestamp(latest) ? row.first_seen : latest;
    }, null);
    return { total: rows.length, topLink, latestFirstSeen };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (q) {
        const haystack = `${row.normalized_link} ${row.source ?? ''} ${normalizedGroup(row)}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (groupFilter && normalizedGroup(row) !== groupFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'seen') {
        return b.seen_count - a.seen_count || parseTimestamp(b.last_seen) - parseTimestamp(a.last_seen);
      }
      if (sort === 'discovered') {
        return parseTimestamp(b.first_seen) - parseTimestamp(a.first_seen) || b.id - a.id;
      }
      if (sort === 'oldest') {
        return parseTimestamp(a.first_seen) - parseTimestamp(b.first_seen) || a.id - b.id;
      }
      return parseTimestamp(b.last_seen) - parseTimestamp(a.last_seen) || b.id - a.id;
    });
  }, [rows, search, groupFilter, sort]);

  const hasFilters = Boolean(search.trim() || groupFilter || sort !== 'recent');

  const clearFilters = () => {
    setSearch('');
    setGroupFilter('');
    setSort('recent');
  };

  const handleCopy = async (row: VaultRow) => {
    setCopyError(null);
    try {
      await copyToClipboard(row.normalized_link);
      setCopiedId(row.id);
      onNotify('Link copied to clipboard.');
      window.setTimeout(() => {
        setCopiedId((current) => (current === row.id ? null : current));
      }, 2000);
    } catch {
      setCopyError('Could not copy this link. Your browser blocked clipboard access.');
    }
  };

  const openDelete = (row: VaultRow) => {
    onClearError();
    setDeleteTarget(row);
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    const ok = await onDelete(deleteTarget.id);
    setDeleting(false);
    if (ok) setDeleteTarget(null);
  };

  if (loading) {
    return <VaultSkeleton />;
  }

  const renderActions = (row: VaultRow, compact = false) => (
    <div className={cx('flex items-center gap-1.5', compact && 'w-full justify-end')}>
      <button
        type="button"
        onClick={() => void handleCopy(row)}
        title="Copy link"
        aria-label={`Copy link for ${displayLink(row.normalized_link)}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-purple-300 hover:text-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary dark:hover:border-accent/40 dark:hover:text-accent-pale"
      >
        <Icon name={copiedId === row.id ? 'check' : 'copy'} className="h-3.5 w-3.5" />
        <span>{copiedId === row.id ? 'Copied' : 'Copy'}</span>
      </button>
      <a
        href={linkHref(row.normalized_link)}
        target="_blank"
        rel="noopener noreferrer"
        title="Open link in new tab"
        aria-label={`Open link for ${displayLink(row.normalized_link)} in new tab`}
        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-cyan-300 hover:text-cyan-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary dark:hover:border-cyan-500/40 dark:hover:text-cyan-300"
      >
        <Icon name="externalLink" className="h-3.5 w-3.5" />
      </a>
      <button
        type="button"
        onClick={() => openDelete(row)}
        title="Remove saved link"
        aria-label={`Remove saved link for ${displayLink(row.normalized_link)}`}
        className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white p-1.5 text-red-600 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/50 dark:border-red-500/25 dark:bg-surface-2 dark:text-red-300 dark:hover:bg-red-500/10"
      >
        <Icon name="trash" className="h-3.5 w-3.5" />
      </button>
    </div>
  );

  return (
    <section className="space-y-4" aria-labelledby="vault-heading">
      <div className={cx(SURFACE, 'space-y-4 p-4 sm:p-5')}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
              <Icon name="link" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="vault-heading" className={cx('text-lg font-bold tracking-tight sm:text-xl', TEXT_PRIMARY)}>
                  Group-Link Vault
                </h2>
                <span className="inline-flex items-center rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                  {rows.length} saved {rows.length === 1 ? 'link' : 'links'}
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-sm', TEXT_MUTED)}>
                Group invite links discovered in captured conversations. Copy links and review helper
                accounts before sharing.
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
            Refresh vault
          </button>
        </div>

        {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
        {copyError && <InlineBanner tone="error" message={copyError} onDismiss={() => setCopyError(null)} />}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-line/[0.1] dark:bg-surface-2">
            <div className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
              Total links
            </div>
            <div className={cx('mt-1 text-2xl font-bold tabular-nums', TEXT_PRIMARY)}>
              {summary.total.toLocaleString()}
            </div>
            <div className={cx('mt-1 text-[11px]', TEXT_MUTED)}>Unique normalized invite links</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-line/[0.1] dark:bg-surface-2">
            <div className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
              Most frequently seen
            </div>
            {summary.topLink ? (
              <>
                <div
                  className={cx('mt-1 truncate text-sm font-semibold', TEXT_PRIMARY)}
                  title={summary.topLink.normalized_link}
                >
                  {displayLink(summary.topLink.normalized_link)}
                </div>
                <div className={cx('mt-1 text-[11px]', TEXT_MUTED)}>
                  Seen {summary.topLink.seen_count.toLocaleString()}{' '}
                  {summary.topLink.seen_count === 1 ? 'time' : 'times'}
                </div>
              </>
            ) : (
              <div className={cx('mt-1 text-sm', TEXT_MUTED)}>No links saved yet</div>
            )}
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-line/[0.1] dark:bg-surface-2">
            <div className={cx('text-[11px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
              Latest discovery
            </div>
            <div className={cx('mt-1 text-lg font-semibold', TEXT_PRIMARY)}>
              {summary.latestFirstSeen ? formatDateOnly(summary.latestFirstSeen) : '—'}
            </div>
            <div className={cx('mt-1 text-[11px]', TEXT_MUTED)}>
              First-seen date of the newest saved link
            </div>
          </div>
        </div>

        {rows.length > 0 && (
          <div className="space-y-2.5">
            <div className="relative">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
              />
              <input
                className={cx(INPUT, 'pl-9')}
                placeholder="Search link URL, source or group…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search vault links"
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
                value={sort}
                onChange={(event) => setSort(event.target.value)}
                aria-label="Sort vault links"
              >
                <option value="recent">Most recently seen</option>
                <option value="seen">Most frequently seen</option>
                <option value="discovered">Newest discovered</option>
                <option value="oldest">Oldest discovered</option>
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
            <p className={cx('text-[11px]', TEXT_MUTED)}>
              Showing {filtered.length} of {rows.length} saved link{rows.length === 1 ? '' : 's'}.
            </p>
          </div>
        )}
      </div>

      {rows.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="link"
            title="No group links saved yet"
            description="Links discovered in captured group conversations will appear here automatically."
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="search"
            title="No saved links match your filters"
            description="Try a different URL, source, group or sort order."
            action={
              <button type="button" className={SECONDARY_BTN} onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className={SURFACE}>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-line/[0.1] dark:bg-surface-2/70">
                <tr>
                  {['Saved link', 'Source group', 'Seen', 'First seen', 'Last seen', 'Actions'].map(
                    (heading, index) => (
                      <th
                        key={heading}
                        className={cx(
                          'px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted',
                          index === 2 ? 'text-right' : 'text-left',
                          index === 5 && 'text-right',
                        )}
                      >
                        {heading}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, index) => (
                  <tr
                    key={row.id}
                    className={cx(
                      'border-b border-slate-100 transition-colors last:border-0 hover:bg-cyan-50/40 dark:border-line/[0.06] dark:hover:bg-surface-3',
                      index % 2 === 1 && 'bg-slate-50/50 dark:bg-surface-2/40',
                    )}
                  >
                    <td className="max-w-[340px] px-4 py-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                          <Icon name="link" className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0">
                          <a
                            href={linkHref(row.normalized_link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={row.normalized_link}
                            className={cx(
                              'block truncate font-medium text-slate-800 underline-offset-2 hover:text-purple-700 hover:underline dark:text-ink-strong dark:hover:text-accent-pale',
                            )}
                          >
                            {displayLink(row.normalized_link)}
                          </a>
                          {row.source && (
                            <div className={cx('mt-0.5 truncate text-[11px]', TEXT_MUTED)}>
                              Source: {row.source}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className={cx('max-w-[180px] px-4 py-3', TEXT_SECONDARY)}>
                      <span className="block truncate" title={normalizedGroup(row)}>
                        {normalizedGroup(row)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="inline-flex min-w-[2rem] items-center justify-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-700 dark:border-line/[0.14] dark:bg-surface-2 dark:text-slate-300">
                        {Number(row.seen_count).toLocaleString()}
                      </span>
                    </td>
                    <td className={cx('whitespace-nowrap px-4 py-3 text-xs', TEXT_SECONDARY)}>
                      {formatDateOnly(row.first_seen)}
                    </td>
                    <td className={cx('whitespace-nowrap px-4 py-3 text-xs', TEXT_MUTED)}>
                      {formatDateTime(row.last_seen)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">{renderActions(row)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 dark:divide-line/[0.08] md:hidden">
            {filtered.map((row) => (
              <article key={row.id} className="space-y-3 p-4">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                    <Icon name="link" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <a
                      href={linkHref(row.normalized_link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="break-all text-sm font-semibold text-slate-800 underline-offset-2 hover:text-purple-700 hover:underline dark:text-ink-strong dark:hover:text-accent-pale"
                    >
                      {displayLink(row.normalized_link)}
                    </a>
                    {row.source && (
                      <div className={cx('mt-1 text-[11px]', TEXT_MUTED)}>Source: {row.source}</div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pl-0.5 text-xs">
                  <div>
                    <span className={TEXT_MUTED}>Group</span>
                    <div className={cx('mt-0.5 break-words font-medium', TEXT_PRIMARY)}>
                      {normalizedGroup(row)}
                    </div>
                  </div>
                  <div>
                    <span className={TEXT_MUTED}>Seen</span>
                    <div className={cx('mt-0.5 font-medium', TEXT_PRIMARY)}>
                      {Number(row.seen_count).toLocaleString()}{' '}
                      {Number(row.seen_count) === 1 ? 'time' : 'times'}
                    </div>
                  </div>
                  <div>
                    <span className={TEXT_MUTED}>First seen</span>
                    <div className={cx('mt-0.5 font-medium', TEXT_PRIMARY)}>
                      {formatDateOnly(row.first_seen)}
                    </div>
                  </div>
                  <div>
                    <span className={TEXT_MUTED}>Last seen</span>
                    <div className={cx('mt-0.5 font-medium', TEXT_PRIMARY)}>
                      {formatDateTime(row.last_seen)}
                    </div>
                  </div>
                </div>
                <div className="flex justify-end border-t border-slate-100 pt-3 dark:border-line/[0.08]">
                  {renderActions(row, true)}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Remove saved link?"
        confirmLabel="Remove link"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget && (
          <div className="space-y-3">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <p className={cx('text-sm', TEXT_SECONDARY)}>
              Remove this saved invite link from the vault? The link may still exist in captured
              messages, and future messages can re-save it.
            </p>
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.12] dark:bg-surface-2">
              <div className={cx('break-all text-sm font-semibold', TEXT_PRIMARY)}>
                {displayLink(deleteTarget.normalized_link)}
              </div>
              <div className={cx('flex flex-wrap gap-x-3 gap-y-1 text-xs', TEXT_MUTED)}>
                <span>Group: {normalizedGroup(deleteTarget)}</span>
                <span>·</span>
                <span>Seen {deleteTarget.seen_count.toLocaleString()} times</span>
              </div>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}
