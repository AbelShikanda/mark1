import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
  PlatformBadge,
  PRIMARY_BTN,
  SECONDARY_BTN,
  Skeleton,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  type MenuAction,
} from './accounts/ui';
import {
  CheckboxRow,
  CrmHero,
  FILTER_SELECT,
  FilterToolbar,
  FormField,
  HeroPill,
  Pagination,
  SearchField,
  SegmentedTabs,
  SkeletonCard,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import {
  TARGET_KINDS,
  TARGET_PLATFORMS,
  displayLink,
  externalHref,
  formatDateOnly,
  formatNumber,
  formatRelative,
  initials,
  parseTimestamp,
  type Target,
} from './crm/crmShared';
import { useBatches, type Batch } from '../hooks/useBatches';
import { isValidUrl, normalizeUrl } from '../validation';

const TARGET_PAGE_SIZE = 20;
const SILENCED_PAGE_SIZE = 12;
const COLLECTION_PAGE_SIZE = 8;

function platformTitle(platform: string): string {
  if (!platform) return 'Unknown';
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

function kindTitle(kind: string): string {
  if (!kind) return 'Target';
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

type TargetFormState = {
  platform: string;
  kind: string;
  name: string;
  externalId: string;
  category: string;
  location: string;
  n: string;
  link: string;
  isMyTarget: boolean;
  isCore: boolean;
};

function emptyTargetForm(platform: string): TargetFormState {
  return {
    platform,
    kind: platform === 'whatsapp' ? 'group' : 'page',
    name: '',
    externalId: '',
    category: '',
    location: '',
    n: '1',
    link: '',
    isMyTarget: false,
    isCore: false,
  };
}

function TargetTag({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone: 'emerald' | 'amber' | 'rose' | 'slate' | 'cyan';
}) {
  const styles: Record<string, string> = {
    emerald:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    amber:
      'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    rose: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    cyan: 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    slate:
      'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
  };
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
        styles[tone],
      )}
    >
      {children}
    </span>
  );
}

function TargetTags({ target }: { target: Target }) {
  return (
    <>
      {target.is_my_group && (
        <TargetTag tone="emerald">
          <Icon name="user" className="h-2.5 w-2.5" />
          Mine
        </TargetTag>
      )}
      {target.is_core && (
        <TargetTag tone="amber">
          <Icon name="target" className="h-2.5 w-2.5" />
          Core
        </TargetTag>
      )}
      {!target.is_active && <TargetTag tone="rose">Disabled</TargetTag>}
      {target.is_silenced && (
        <TargetTag tone="rose">
          <Icon name="shieldAlert" className="h-2.5 w-2.5" />
          Silenced
        </TargetTag>
      )}
      {target.failures > 0 && !target.is_silenced && (
        <TargetTag tone="amber">{target.failures} missed in a row</TargetTag>
      )}
    </>
  );
}

function TargetsSkeleton() {
  return (
    <div className={cx(SURFACE, 'overflow-hidden')} role="status" aria-label="Loading targets">
      {Array.from({ length: 6 }).map((_, index) => (
        <div
          key={index}
          className="flex flex-col gap-3 border-b border-slate-100 px-4 py-4 last:border-0 sm:flex-row sm:items-center dark:border-line/[0.08]"
        >
          <div className="flex flex-1 items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
            </div>
          </div>
          <Skeleton className="h-2 w-28 rounded-full" />
          <Skeleton className="h-8 w-24 rounded-xl" />
        </div>
      ))}
    </div>
  );
}

function SilencedCard({
  target,
  busy,
  onUnsilence,
  onEdit,
  onDelete,
}: {
  target: Target;
  busy: boolean;
  onUnsilence: (target: Target) => void;
  onEdit: (target: Target) => void;
  onDelete: (target: Target) => void;
}) {
  return (
    <article
      className={cx(
        SURFACE,
        'relative flex flex-col overflow-hidden border-rose-200/80 p-4 dark:border-rose-500/20',
      )}
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-rose-500 to-orange-400" />
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
            <Icon name="shieldAlert" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>{target.name}</h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <PlatformBadge platform={target.platform} label={platformTitle(target.platform)} />
              <span className={cx('text-[11px]', TEXT_MUTED)}>
                {kindTitle(target.kind)}
                {target.category ? ` · ${target.category}` : ''}
                {target.location ? ` · ${target.location}` : ''}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-rose-200/70 bg-rose-50/70 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
        <div className="flex items-start gap-2">
          <Icon name="alert" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">{target.silence_reason ?? 'Too many consecutive misses'}</p>
            <p className="mt-0.5 text-[11px] opacity-80">
              Silenced {formatRelative(target.silenced_at) || formatDateOnly(target.silenced_at)}
            </p>
          </div>
        </div>
      </div>

      {target.link && (
        <a
          href={externalHref(target.link)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2.5 inline-flex max-w-full items-center gap-1.5 self-start text-xs font-medium text-purple-600 hover:underline dark:text-accent-soft"
        >
          <Icon name="link" className="h-3 w-3 shrink-0" />
          <span className="truncate">{displayLink(target.link)}</span>
          <Icon name="externalLink" className="h-3 w-3 shrink-0" />
        </a>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Total misses</dt>
          <dd className={cx('mt-0.5 text-base font-bold tabular-nums', TEXT_PRIMARY)}>
            {formatNumber(target.total_misses ?? 0)}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Consecutive</dt>
          <dd className="mt-0.5 text-base font-bold tabular-nums text-rose-600 dark:text-rose-300">
            {formatNumber(target.failures ?? 0)}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Last success</dt>
          <dd className={cx('mt-0.5 font-medium', TEXT_SECONDARY)}>
            {target.last_success_at ? formatRelative(target.last_success_at) || formatDateOnly(target.last_success_at) : 'Never'}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-line/[0.1] dark:bg-surface-2">
          <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Last missed</dt>
          <dd className={cx('mt-0.5 font-medium', TEXT_SECONDARY)}>
            {target.last_missed_at ? formatRelative(target.last_missed_at) || formatDateOnly(target.last_missed_at) : '—'}
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
        <button
          type="button"
          onClick={() => onUnsilence(target)}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
        >
          {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="shield" className="h-3.5 w-3.5" />}
          {busy ? 'Clearing…' : 'Unsilence'}
        </button>
        <button type="button" onClick={() => onEdit(target)} disabled={busy} className={cx(SECONDARY_BTN, 'px-3 py-1.5 text-xs')}>
          <Icon name="edit" className="h-3.5 w-3.5" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(target)}
          disabled={busy}
          aria-label={`Delete ${target.name}`}
          className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:opacity-40 dark:text-ink-muted dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
        >
          <Icon name="trash" className="h-3.5 w-3.5" />
        </button>
      </div>
    </article>
  );
}

function CollectionCard({
  batch,
  targetNames,
  onEdit,
  onDelete,
}: {
  batch: Batch;
  targetNames: string[];
  onEdit: (batch: Batch) => void;
  onDelete: (batch: Batch) => void;
}) {
  const preview = targetNames.slice(0, 3);
  return (
    <article className={cx(SURFACE, 'group relative overflow-hidden p-4')}>
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_12px_28px_-14px_rgb(var(--accent-rgb)/0.9)]">
          <Icon name="folder" className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>{batch.name}</h3>
            <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              #{batch.id}
            </span>
          </div>
          <p className={cx('mt-1 line-clamp-2 min-h-[2rem] text-xs leading-relaxed', batch.description ? TEXT_SECONDARY : TEXT_MUTED)}>
            {batch.description || 'No description for this collection.'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <div className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Targets</div>
          <div className={cx('mt-0.5 text-lg font-bold tabular-nums', TEXT_PRIMARY)}>{formatNumber(batch.itemCount)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <div className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Campaigns using</div>
          <div className={cx('mt-0.5 text-lg font-bold tabular-nums', TEXT_PRIMARY)}>{formatNumber(batch.campaignCount)}</div>
        </div>
      </div>

      {preview.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {preview.map((name) => (
            <span
              key={name}
              className="max-w-[150px] truncate rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] text-slate-600 dark:border-line/[0.12] dark:bg-surface-2 dark:text-ink-secondary"
            >
              {name}
            </span>
          ))}
          {batch.itemCount > preview.length && (
            <span className={cx('text-[10px]', TEXT_MUTED)}>+{batch.itemCount - preview.length} more</span>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
        <span className={cx('text-[11px]', TEXT_MUTED)}>
          Updated {batch.updated_at ? formatRelative(batch.updated_at) || formatDateOnly(batch.updated_at) : formatDateOnly(batch.created_at)}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(batch)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
          >
            <Icon name="edit" className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(batch)}
            aria-label={`Delete ${batch.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 dark:text-ink-muted dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
          >
            <Icon name="trash" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default function TargetsPage({ platform: activePlatform = 'whatsapp' }: { platform?: string }) {
  const [targets, setTargets] = useState<Target[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { notice, showNotice, dismissNotice } = useToast();

  const {
    batches,
    loaded: batchesLoaded,
    reload: reloadBatches,
    create: createBatch,
    update: updateBatch,
    remove: removeBatchApi,
  } = useBatches('target');

  const [view, setView] = useState<'targets' | 'silenced' | 'collections'>('targets');

  // Targets list filters
  const [search, setSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<
    'all' | 'active' | 'mine' | 'core' | 'inactive' | 'silenced' | 'whatsapp' | 'social'
  >('all');
  const [platformFilter, setPlatformFilter] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  // Silenced filters
  const [silencedSearch, setSilencedSearch] = useState('');
  const [silencedSort, setSilencedSort] = useState('recent');
  const [silencedPage, setSilencedPage] = useState(1);

  // Collections filters
  const [collectionSearch, setCollectionSearch] = useState('');
  const [collectionSort, setCollectionSort] = useState('newest');
  const [collectionPage, setCollectionPage] = useState(1);

  // Target form
  const [targetModalOpen, setTargetModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<Target | null>(null);
  const [targetForm, setTargetForm] = useState<TargetFormState>(() => emptyTargetForm(activePlatform));
  const [targetFormError, setTargetFormError] = useState<string | null>(null);
  const [savingTarget, setSavingTarget] = useState(false);

  // Collection form
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<Batch | null>(null);
  const [batchName, setBatchName] = useState('');
  const [batchDescription, setBatchDescription] = useState('');
  const [batchIds, setBatchIds] = useState<number[]>([]);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchFormError, setBatchFormError] = useState<string | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);

  // Row operations
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Target | null>(null);
  const [deletingTarget, setDeletingTarget] = useState(false);
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<Batch | null>(null);
  const [deletingBatch, setDeletingBatch] = useState(false);

  const load = async (mode: 'initial' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    try {
      const res = await api.get<Target[]>('/targets');
      setTargets(Array.isArray(res.data) ? res.data : []);
      if (mode !== 'silent') setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
    }
  };

  useEffect(() => {
    void load('initial');
  }, []);

  const refreshAll = async () => {
    setRefreshing(true);
    setError(null);
    try {
      const [targetsRes, batchesRes] = await Promise.allSettled([
        api.get<Target[]>('/targets'),
        reloadBatches(),
      ]);
      if (targetsRes.status === 'fulfilled') {
        setTargets(Array.isArray(targetsRes.value.data) ? targetsRes.value.data : []);
      } else {
        setError(getErrorMessage(targetsRes.reason));
      }
      if (batchesRes.status === 'rejected' && targetsRes.status === 'fulfilled') {
        setError(getErrorMessage(batchesRes.reason));
      }
      if (targetsRes.status === 'fulfilled' && batchesRes.status === 'fulfilled') {
        showNotice('Targets and collections refreshed.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [search, scopeFilter, platformFilter, kindFilter, categoryFilter, sort]);

  useEffect(() => {
    setSilencedPage(1);
  }, [silencedSearch, silencedSort]);

  useEffect(() => {
    setCollectionPage(1);
  }, [collectionSearch, collectionSort]);

  const counts = useMemo(
    () => ({
      total: targets.length,
      mine: targets.filter((item) => Boolean(item.is_my_group)).length,
      core: targets.filter((item) => Boolean(item.is_core)).length,
      silenced: targets.filter((item) => Boolean(item.is_silenced)).length,
      active: targets.filter((item) => Boolean(item.is_active)).length,
    }),
    [targets],
  );

  const categories = useMemo(
    () =>
      Array.from(new Set(targets.map((item) => item.category).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [targets],
  );

  const platforms = useMemo(
    () =>
      Array.from(new Set(targets.map((item) => item.platform).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [targets],
  );

  const kinds = useMemo(
    () =>
      Array.from(new Set(targets.map((item) => item.kind).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [targets],
  );

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = targets.filter((target) => {
      if (scopeFilter === 'mine' && !target.is_my_group) return false;
      if (scopeFilter === 'core' && !target.is_core) return false;
      if (scopeFilter === 'inactive' && target.is_active) return false;
      if (scopeFilter === 'active' && !target.is_active) return false;
      if (scopeFilter === 'silenced' && !target.is_silenced) return false;
      if (scopeFilter === 'whatsapp' && target.platform !== 'whatsapp') return false;
      if (scopeFilter === 'social' && target.platform === 'whatsapp') return false;
      if (platformFilter && target.platform !== platformFilter) return false;
      if (kindFilter && target.kind !== kindFilter) return false;
      if (categoryFilter && (target.category ?? '') !== categoryFilter) return false;
      if (q) {
        const haystack = [
          target.name,
          target.platform,
          target.kind,
          target.external_id,
          target.category,
          target.location,
          target.link,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sort === 'oldest') return a.id - b.id;
      if (sort === 'name-asc') return a.name.localeCompare(b.name);
      if (sort === 'name-desc') return b.name.localeCompare(a.name);
      if (sort === 'misses') {
        return (b.total_misses ?? 0) - (a.total_misses ?? 0) || (b.failures ?? 0) - (a.failures ?? 0) || a.id - b.id;
      }
      if (sort === 'limit') return b.n - a.n || b.id - a.id;
      if (sort === 'active') {
        return parseTimestamp(b.last_success_at) - parseTimestamp(a.last_success_at) || a.id - b.id;
      }
      return b.id - a.id;
    });
    return sorted;
  }, [targets, search, scopeFilter, platformFilter, kindFilter, categoryFilter, sort]);

  const targetPageCount = Math.max(1, Math.ceil(filteredTargets.length / TARGET_PAGE_SIZE));
  const safeTargetPage = Math.min(page, targetPageCount);
  const visibleTargets = filteredTargets.slice(
    (safeTargetPage - 1) * TARGET_PAGE_SIZE,
    safeTargetPage * TARGET_PAGE_SIZE,
  );
  const hasTargetFilters = Boolean(
    search.trim() ||
      scopeFilter !== 'all' ||
      platformFilter ||
      kindFilter ||
      categoryFilter ||
      sort !== 'newest',
  );

  const clearTargetFilters = () => {
    setSearch('');
    setScopeFilter('all');
    setPlatformFilter('');
    setKindFilter('');
    setCategoryFilter('');
    setSort('newest');
  };

  const silencedTargets = useMemo(() => targets.filter((item) => Boolean(item.is_silenced)), [targets]);

  const filteredSilenced = useMemo(() => {
    const q = silencedSearch.trim().toLowerCase();
    const list = silencedTargets.filter((target) => {
      if (!q) return true;
      return [target.name, target.category, target.location, target.silence_reason, target.link]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (silencedSort === 'misses') {
        return (b.total_misses ?? 0) - (a.total_misses ?? 0) || a.id - b.id;
      }
      if (silencedSort === 'name') return a.name.localeCompare(b.name);
      return parseTimestamp(b.silenced_at) - parseTimestamp(a.silenced_at) || a.id - b.id;
    });
  }, [silencedTargets, silencedSearch, silencedSort]);

  const silencedPageCount = Math.max(1, Math.ceil(filteredSilenced.length / SILENCED_PAGE_SIZE));
  const safeSilencedPage = Math.min(silencedPage, silencedPageCount);
  const visibleSilenced = filteredSilenced.slice(
    (safeSilencedPage - 1) * SILENCED_PAGE_SIZE,
    safeSilencedPage * SILENCED_PAGE_SIZE,
  );

  const filteredBatches = useMemo(() => {
    const q = collectionSearch.trim().toLowerCase();
    const list = batches.filter((batch) => {
      if (!q) return true;
      return [batch.name, batch.description].filter(Boolean).join(' ').toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (collectionSort === 'name') return a.name.localeCompare(b.name);
      if (collectionSort === 'members') return b.itemCount - a.itemCount || a.name.localeCompare(b.name);
      if (collectionSort === 'campaigns') return b.campaignCount - a.campaignCount || a.name.localeCompare(b.name);
      return parseTimestamp(b.updated_at ?? b.created_at) - parseTimestamp(a.updated_at ?? a.created_at) || b.id - a.id;
    });
  }, [batches, collectionSearch, collectionSort]);

  const collectionPageCount = Math.max(1, Math.ceil(filteredBatches.length / COLLECTION_PAGE_SIZE));
  const safeCollectionPage = Math.min(collectionPage, collectionPageCount);
  const visibleBatches = filteredBatches.slice(
    (safeCollectionPage - 1) * COLLECTION_PAGE_SIZE,
    safeCollectionPage * COLLECTION_PAGE_SIZE,
  );

  /* ── Target actions ─────────────────────────────────────────────────── */

  const resetTargetForm = () => {
    setTargetForm(emptyTargetForm(activePlatform));
    setEditingTarget(null);
    setTargetFormError(null);
  };

  const closeTargetModal = () => {
    if (savingTarget) return;
    setTargetModalOpen(false);
    resetTargetForm();
  };

  const openCreateTarget = () => {
    resetTargetForm();
    setTargetModalOpen(true);
  };

  const openEditTarget = (target: Target) => {
    setEditingTarget(target);
    setTargetFormError(null);
    setTargetForm({
      platform: target.platform || 'whatsapp',
      kind: target.kind || 'group',
      name: target.name,
      externalId: target.external_id ?? '',
      category: target.category ?? '',
      location: target.location ?? '',
      n: String(target.n ?? 1),
      link: target.link ?? '',
      isMyTarget: Boolean(target.is_my_group),
      isCore: Boolean(target.is_core),
    });
    setTargetModalOpen(true);
  };

  const saveTarget = async (event: React.FormEvent) => {
    event.preventDefault();
    setTargetFormError(null);
    setError(null);
    if (!targetForm.name.trim()) {
      setTargetFormError('Target name is required.');
      return;
    }
    if (targetForm.link.trim() && !isValidUrl(targetForm.link)) {
      setTargetFormError('Enter a valid target link, for example https://chat.whatsapp.com/…');
      return;
    }
    setSavingTarget(true);
    const payload = {
      platform: targetForm.platform.trim().toLowerCase() || 'whatsapp',
      kind: targetForm.kind.trim().toLowerCase() || 'group',
      name: targetForm.name.trim(),
      external_id: targetForm.externalId.trim() || null,
      category: targetForm.category || null,
      location: targetForm.location || null,
      n: Math.max(1, parseInt(targetForm.n, 10) || 1),
      link: normalizeUrl(targetForm.link) || null,
      is_my_group: targetForm.isMyTarget,
      is_core: targetForm.isCore,
      is_active: editingTarget ? Boolean(editingTarget.is_active) : true,
    };
    try {
      if (editingTarget) {
        await api.patch(`/targets/${editingTarget.id}`, payload);
      } else {
        await api.post('/targets', payload);
      }
      setTargetModalOpen(false);
      resetTargetForm();
      await load('silent');
      showNotice(editingTarget ? 'Target updated.' : 'Target added.');
    } catch (err) {
      setTargetFormError(getErrorMessage(err));
    } finally {
      setSavingTarget(false);
    }
  };

  const toggleActive = async (target: Target) => {
    if (busyId !== null) return;
    setError(null);
    setBusyId(target.id);
    try {
      await api.patch(`/targets/${target.id}/active`, { is_active: !target.is_active });
      await load('silent');
      showNotice(target.is_active ? 'Target disabled.' : 'Target enabled.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const unsilence = async (target: Target) => {
    if (busyId !== null) return;
    setError(null);
    setBusyId(target.id);
    try {
      await api.post(`/targets/${target.id}/unsilence`);
      await load('silent');
      showNotice('Target unsilenced and eligible again.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDeleteTarget = async () => {
    if (!deleteTarget) return;
    setError(null);
    setDeletingTarget(true);
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/targets/${deleteTarget.id}`);
      if (editingTarget?.id === deleteTarget.id) {
        setTargetModalOpen(false);
        resetTargetForm();
      }
      setDeleteTarget(null);
      await load('silent');
      try {
        await reloadBatches();
      } catch {
        // The target is deleted; collection counts refresh on the next reload.
      }
      showNotice('Target deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeletingTarget(false);
      setBusyId(null);
    }
  };

  /* ── Collection actions ─────────────────────────────────────────────── */

  const resetBatchFormFields = () => {
    setBatchName('');
    setBatchDescription('');
    setBatchIds([]);
    setBatchSearch('');
    setEditingBatch(null);
    setBatchFormError(null);
  };

  const closeBatchModal = () => {
    if (savingBatch) return;
    setBatchModalOpen(false);
    resetBatchFormFields();
  };

  const openCreateBatch = () => {
    resetBatchFormFields();
    setBatchModalOpen(true);
  };

  const openEditBatch = (batch: Batch) => {
    setEditingBatch(batch);
    setBatchName(batch.name);
    setBatchDescription(batch.description ?? '');
    setBatchIds(batch.ids);
    setBatchSearch('');
    setBatchFormError(null);
    setBatchModalOpen(true);
  };

  const batchTargetTerm = batchSearch.trim().toLowerCase();
  const batchTargetOptions = useMemo(() => {
    if (!batchTargetTerm) return targets;
    return targets.filter((target) =>
      [target.name, target.platform, target.kind, target.external_id, target.category, target.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(batchTargetTerm),
    );
  }, [targets, batchTargetTerm]);

  const toggleBatchTarget = (id: number) => {
    setBatchIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const selectAllBatchTargets = () => {
    setBatchIds((prev) => Array.from(new Set([...prev, ...batchTargetOptions.map((item) => item.id)])));
  };

  const saveBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    setBatchFormError(null);
    if (!batchName.trim()) {
      setBatchFormError('Give the target collection a name.');
      return;
    }
    if (batchIds.length === 0) {
      setBatchFormError('Select at least one target for this collection.');
      return;
    }
    setSavingBatch(true);
    try {
      if (editingBatch) {
        await updateBatch(editingBatch.id, batchName.trim(), batchDescription.trim(), batchIds);
      } else {
        await createBatch(batchName.trim(), batchDescription.trim(), batchIds);
      }
      setBatchModalOpen(false);
      const wasEditing = Boolean(editingBatch);
      resetBatchFormFields();
      showNotice(wasEditing ? 'Target collection updated.' : 'Target collection created.');
    } catch (err) {
      setBatchFormError(getErrorMessage(err));
    } finally {
      setSavingBatch(false);
    }
  };

  const confirmDeleteBatch = async () => {
    if (!deleteBatchTarget) return;
    setError(null);
    setDeletingBatch(true);
    try {
      await removeBatchApi(deleteBatchTarget.id);
      if (editingBatch?.id === deleteBatchTarget.id) {
        setBatchModalOpen(false);
        resetBatchFormFields();
      }
      setDeleteBatchTarget(null);
      showNotice('Target collection deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteBatchTarget(null);
    } finally {
      setDeletingBatch(false);
    }
  };

  const selectSummary = (next: 'all' | 'mine' | 'core' | 'silenced') => {
    if (next === 'silenced') {
      setView('silenced');
      setSilencedPage(1);
      return;
    }
    setView('targets');
    setScopeFilter(next);
    setPage(1);
  };

  const tabs = [
    { id: 'targets', label: 'Targets', icon: 'target' as const, count: counts.total },
    { id: 'silenced', label: 'Silenced', icon: 'shieldAlert' as const, count: counts.silenced },
    { id: 'collections', label: 'Collections', icon: 'folder' as const, count: batches.length },
  ];

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Distribution workspace"
        title="Targets"
        description="Manage publishing destinations, monitor delivery health and group reusable target collections for campaigns."
        icon="target"
        accent="blue"
        badges={
          <>
            <HeroPill icon="checkCircle" label="Active" value={loading ? '—' : `${counts.active}/${counts.total}`} accent="emerald" />
            <HeroPill icon="folder" label="Collections" value={batchesLoaded ? batches.length : '—'} accent="purple" />
            <HeroPill icon="shieldAlert" label="Silenced" value={loading ? '—' : counts.silenced} accent="rose" />
          </>
        }
        actions={
          <>
            <button type="button" onClick={() => void refreshAll()} disabled={loading || refreshing} className={SECONDARY_BTN}>
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Refresh
            </button>
            <button type="button" onClick={openCreateTarget} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              Add target
            </button>
          </>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <section aria-label="Target summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total targets"
          value={counts.total}
          caption="Publishing destinations in this account"
          icon="target"
          accent="blue"
          loading={loading}
          active={view === 'targets' && scopeFilter === 'all'}
          onClick={() => selectSummary('all')}
        />
        <StatCard
          label="My targets"
          value={counts.mine}
          caption="Used as sources for link campaigns"
          icon="user"
          accent="emerald"
          loading={loading}
          active={view === 'targets' && scopeFilter === 'mine'}
          onClick={() => selectSummary('mine')}
        />
        <StatCard
          label="Core targets"
          value={counts.core}
          caption="Prioritised as sources, skipped as destinations"
          icon="shield"
          accent="amber"
          loading={loading}
          active={view === 'targets' && scopeFilter === 'core'}
          onClick={() => selectSummary('core')}
        />
        <StatCard
          label="Silenced"
          value={counts.silenced}
          caption="Skipped by campaigns until cleared"
          icon="shieldAlert"
          accent="rose"
          loading={loading}
          active={view === 'silenced'}
          onClick={() => selectSummary('silenced')}
        />
      </section>

      <SegmentedTabs
        tabs={tabs}
        active={view}
        onChange={(id) => setView(id as typeof view)}
        label="Target sections"
      />

      {view === 'targets' && (
        <div role="tabpanel" aria-label="Targets list" className="space-y-3">
          <FilterToolbar>
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search targets by name, category or link"
              className="min-w-[220px] sm:min-w-[280px]"
            />
            <select
              value={scopeFilter}
              onChange={(event) => setScopeFilter(event.target.value as typeof scopeFilter)}
              className={FILTER_SELECT}
              aria-label="Filter targets by group"
            >
              <option value="all">All targets</option>
              <option value="active">Active only</option>
              <option value="mine">My targets</option>
              <option value="core">Core targets</option>
              <option value="inactive">Disabled</option>
              <option value="silenced">Silenced</option>
              <option value="whatsapp">WhatsApp platform</option>
              <option value="social">Other platforms</option>
            </select>
            <select
              value={platformFilter}
              onChange={(event) => setPlatformFilter(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Filter by platform"
            >
              <option value="">All platforms</option>
              {platforms.map((value) => (
                <option key={value} value={value}>
                  {platformTitle(value)}
                </option>
              ))}
            </select>
            <select
              value={kindFilter}
              onChange={(event) => setKindFilter(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Filter by kind"
            >
              <option value="">All kinds</option>
              {kinds.map((value) => (
                <option key={value} value={value}>
                  {kindTitle(value)}
                </option>
              ))}
            </select>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Filter by category"
            >
              <option value="">All categories</option>
              {categories.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Sort targets"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="misses">Most misses</option>
              <option value="limit">Highest daily limit</option>
              <option value="active">Recently successful</option>
            </select>
            {hasTargetFilters && (
              <button
                type="button"
                onClick={clearTargetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </FilterToolbar>

          {loading ? (
            <TargetsSkeleton />
          ) : error && targets.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              <EmptyState
                icon="alert"
                title="Could not load targets"
                description={error}
                action={
                  <button type="button" className={SECONDARY_BTN} onClick={() => void load('initial')}>
                    <Icon name="refresh" className="h-4 w-4" />
                    Try again
                  </button>
                }
              />
            </div>
          ) : filteredTargets.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              {targets.length === 0 ? (
                <EmptyState
                  icon="target"
                  title="No targets yet"
                  description="Add your first publishing destination or create a collection once targets exist."
                  action={
                    <button type="button" className={PRIMARY_BTN} onClick={openCreateTarget}>
                      <Icon name="plus" className="h-4 w-4" />
                      Add target
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  icon="search"
                  title="No targets match these filters"
                  description="Try a different search term or clear the platform, kind and category filters."
                  action={
                    <button type="button" className={SECONDARY_BTN} onClick={clearTargetFilters}>
                      <Icon name="close" className="h-4 w-4" />
                      Clear filters
                    </button>
                  }
                />
              )}
            </div>
          ) : (
            <>
              <div className={cx(SURFACE, 'overflow-hidden')}>
                <div className="hidden grid-cols-[minmax(0,2.3fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] gap-4 border-b border-slate-200 bg-slate-50/70 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-line/[0.1] dark:bg-surface-2/60 dark:text-ink-muted md:grid">
                  <span>Target</span>
                  <span>Daily reach</span>
                  <span>Delivery health</span>
                  <span className="text-right">Actions</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-line/[0.08]">
                  {visibleTargets.map((target) => {
                    const busy = busyId === target.id;
                    const reachPct = target.n > 0 ? Math.min(100, (target.isPostedProductToday / target.n) * 100) : 0;
                    const menuItems: MenuAction[] = [
                      ...(target.is_silenced
                        ? [
                            {
                              label: 'Unsilence target',
                              icon: 'shield' as const,
                              hint: 'Reset consecutive misses and make eligible again',
                              onClick: () => void unsilence(target),
                              disabled: busy,
                              loading: busy,
                            },
                          ]
                        : []),
                      ...(target.link
                        ? [
                            {
                              label: 'Open link',
                              icon: 'externalLink' as const,
                              onClick: () => window.open(externalHref(target.link as string), '_blank', 'noopener,noreferrer'),
                            },
                          ]
                        : []),
                      {
                        label: 'Delete target',
                        icon: 'trash',
                        danger: true,
                        onClick: () => setDeleteTarget(target),
                        disabled: busy,
                      },
                    ];
                    return (
                      <div
                        key={target.id}
                        className={cx(
                          'grid grid-cols-1 gap-3 px-4 py-4 transition-colors md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_auto] md:items-center md:gap-4',
                          editingTarget?.id === target.id && 'bg-purple-50/50 dark:bg-accent/5',
                          !target.is_active && 'opacity-70',
                        )}
                      >
                        {/* Identity */}
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-600 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary sm:flex">
                            {initials(target.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>{target.name}</h3>
                              <TargetTags target={target} />
                            </div>
                            {target.link && (
                              <a
                                href={externalHref(target.link)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-purple-600 hover:underline dark:text-accent-soft"
                              >
                                <Icon name="link" className="h-3 w-3 shrink-0" />
                                <span className="truncate">{displayLink(target.link)}</span>
                              </a>
                            )}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <PlatformBadge platform={target.platform} label={platformTitle(target.platform)} />
                              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.12] dark:bg-surface-2 dark:text-ink-secondary">
                                {kindTitle(target.kind)}
                              </span>
                              {target.category && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.12] dark:bg-surface-2 dark:text-ink-secondary">
                                  <Icon name="tag" className="h-2.5 w-2.5" />
                                  {target.category}
                                </span>
                              )}
                              {target.location && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.12] dark:bg-surface-2 dark:text-ink-secondary">
                                  <Icon name="mapPin" className="h-2.5 w-2.5" />
                                  {target.location}
                                </span>
                              )}
                              {target.external_id && (
                                <span className={cx('max-w-[140px] truncate rounded bg-slate-100 px-1.5 py-0.5 text-[10px]', TEXT_MUTED)} title={target.external_id}>
                                  ID {target.external_id}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Daily reach */}
                        <div>
                          <div className="flex items-baseline justify-between gap-2 md:block">
                            <span className={cx('text-[10px] uppercase tracking-wide md:hidden', TEXT_MUTED)}>Posted today / limit</span>
                            <div className={cx('text-sm font-semibold tabular-nums', TEXT_PRIMARY)}>
                              {target.isPostedProductToday}
                              <span className={cx('font-normal', TEXT_MUTED)}> / {target.n}</span>
                            </div>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full max-w-[130px] overflow-hidden rounded-full bg-slate-100 dark:bg-surface-3">
                            <div
                              className={cx('h-full rounded-full bg-gradient-to-r', reachPct >= 100 ? 'from-emerald-500 to-teal-400' : 'from-accent to-accent-soft')}
                              style={{ width: `${Math.max(reachPct, target.isPostedProductToday > 0 ? 4 : 0)}%` }}
                            />
                          </div>
                          <div className={cx('mt-1 hidden text-[10px] md:block', TEXT_MUTED)}>
                            {reachPct >= 100 ? 'Daily limit reached' : `${target.n - target.isPostedProductToday} remaining today`}
                          </div>
                        </div>

                        {/* Health */}
                        <div className="text-xs">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className={cx('font-semibold tabular-nums', target.failures > 0 ? 'text-amber-600 dark:text-amber-300' : TEXT_SECONDARY)}>
                              {target.failures > 0 ? `${target.failures} consecutive misses` : 'No failure streak'}
                            </span>
                          </div>
                          <div className={cx('mt-1 text-[11px]', TEXT_MUTED)}>
                            {formatNumber(target.total_misses ?? 0)} total misses
                            {target.last_missed_at ? ` · last ${formatRelative(target.last_missed_at) || formatDateOnly(target.last_missed_at)}` : ''}
                          </div>
                          <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                            {target.last_success_at
                              ? `Last success ${formatRelative(target.last_success_at) || formatDateOnly(target.last_success_at)}`
                              : 'No recorded success yet'}
                          </div>
                          {target.is_silenced && (
                            <div className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-300">
                              {target.silence_reason ?? 'Silenced due to misses'}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                          <button
                            type="button"
                            onClick={() => openEditTarget(target)}
                            disabled={busy}
                            className={cx(SECONDARY_BTN, 'px-2.5 py-1.5 text-xs')}
                          >
                            <Icon name="edit" className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(target)}
                            disabled={busy}
                            className={cx(
                              'inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-50',
                              target.is_active
                                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-secondary dark:hover:bg-surface-3'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20',
                            )}
                          >
                            {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name={target.is_active ? 'stop' : 'play'} className="h-3.5 w-3.5" />}
                            {target.is_active ? 'Disable' : 'Enable'}
                          </button>
                          <ActionMenu
                            label={`More actions for ${target.name}`}
                            items={menuItems}
                            triggerClassName={cx(
                              'inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
                              busy && 'pointer-events-none opacity-40',
                            )}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <Pagination
                page={safeTargetPage}
                pageSize={TARGET_PAGE_SIZE}
                total={filteredTargets.length}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      )}

      {view === 'silenced' && (
        <div role="tabpanel" aria-label="Silenced targets" className="space-y-3">
          <div className={cx(SURFACE, 'flex items-start gap-3 p-4')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
              <Icon name="info" className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Silence protection</h2>
              <p className={cx('mt-0.5 text-xs leading-relaxed', TEXT_MUTED)}>
                Targets are silenced after repeated consecutive misses and skipped by campaigns until you clear them.
                Clearing a target resets its consecutive miss count so it becomes eligible again. The silence
                threshold lives on the Settings page.
              </p>
            </div>
          </div>

          <FilterToolbar>
            <SearchField
              value={silencedSearch}
              onChange={setSilencedSearch}
              placeholder="Search silenced targets or silence reasons"
              className="min-w-[220px] sm:min-w-[280px]"
            />
            <select
              value={silencedSort}
              onChange={(event) => setSilencedSort(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Sort silenced targets"
            >
              <option value="recent">Recently silenced</option>
              <option value="misses">Most misses</option>
              <option value="name">Name A–Z</option>
            </select>
            {(silencedSearch.trim() || silencedSort !== 'recent') && (
              <button
                type="button"
                onClick={() => {
                  setSilencedSearch('');
                  setSilencedSort('recent');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </FilterToolbar>

          {loading ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="status" aria-label="Loading silenced targets">
              {Array.from({ length: 4 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : filteredSilenced.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              {silencedTargets.length === 0 ? (
                <EmptyState
                  icon="checkCircle"
                  title="No targets are silenced"
                  description="Every target is currently eligible. Repeated delivery misses will silence a target automatically."
                />
              ) : (
                <EmptyState
                  icon="search"
                  title="No silenced targets match this search"
                  description="Clear the search to see every silenced target."
                  action={
                    <button type="button" className={SECONDARY_BTN} onClick={() => setSilencedSearch('')}>
                      <Icon name="close" className="h-4 w-4" />
                      Clear search
                    </button>
                  }
                />
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visibleSilenced.map((target) => (
                  <SilencedCard
                    key={target.id}
                    target={target}
                    busy={busyId === target.id}
                    onUnsilence={(item) => void unsilence(item)}
                    onEdit={openEditTarget}
                    onDelete={setDeleteTarget}
                  />
                ))}
              </div>
              <Pagination
                page={safeSilencedPage}
                pageSize={SILENCED_PAGE_SIZE}
                total={filteredSilenced.length}
                onPageChange={setSilencedPage}
              />
            </>
          )}
        </div>
      )}

      {view === 'collections' && (
        <div role="tabpanel" aria-label="Target collections" className="space-y-3">
          <div className={cx(SURFACE, 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between')}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Icon name="folder" className="h-4 w-4 text-purple-500 dark:text-accent-soft" />
                <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Reusable target collections</h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  {batches.length}
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-xs leading-relaxed', TEXT_MUTED)}>
                Live-linked groups of targets. A campaign using a collection resolves its targets at run time, so
                edits apply automatically on the next run.
              </p>
            </div>
            <button type="button" onClick={openCreateBatch} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              New collection
            </button>
          </div>

          <FilterToolbar>
            <SearchField
              value={collectionSearch}
              onChange={setCollectionSearch}
              placeholder="Search collections by name or description"
              className="min-w-[220px] sm:min-w-[280px]"
            />
            <select
              value={collectionSort}
              onChange={(event) => setCollectionSort(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Sort collections"
            >
              <option value="newest">Newest first</option>
              <option value="name">Name A–Z</option>
              <option value="members">Most targets</option>
              <option value="campaigns">Most campaigns</option>
            </select>
            {(collectionSearch.trim() || collectionSort !== 'newest') && (
              <button
                type="button"
                onClick={() => {
                  setCollectionSearch('');
                  setCollectionSort('newest');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </FilterToolbar>

          {!batchesLoaded ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="status" aria-label="Loading target collections">
              {Array.from({ length: 4 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              {batches.length === 0 ? (
                <EmptyState
                  icon="folder"
                  title="No target collections yet"
                  description="Bundle frequently used targets into a reusable collection for campaigns."
                  action={
                    <button type="button" className={PRIMARY_BTN} onClick={openCreateBatch}>
                      <Icon name="plus" className="h-4 w-4" />
                      New collection
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  icon="search"
                  title="No collections match this search"
                  description="Try a different collection name or clear the search."
                  action={
                    <button
                      type="button"
                      className={SECONDARY_BTN}
                      onClick={() => {
                        setCollectionSearch('');
                        setCollectionSort('newest');
                      }}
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
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {visibleBatches.map((batch) => (
                  <CollectionCard
                    key={batch.id}
                    batch={batch}
                    targetNames={batch.ids
                      .map((id) => targets.find((target) => target.id === id)?.name)
                      .filter(Boolean) as string[]}
                    onEdit={openEditBatch}
                    onDelete={setDeleteBatchTarget}
                  />
                ))}
              </div>
              <Pagination
                page={safeCollectionPage}
                pageSize={COLLECTION_PAGE_SIZE}
                total={filteredBatches.length}
                onPageChange={setCollectionPage}
              />
            </>
          )}
        </div>
      )}

      {/* Target create / edit modal */}
      <Modal
        open={targetModalOpen}
        onClose={closeTargetModal}
        title={editingTarget ? 'Edit target' : 'Add target'}
        description={
          editingTarget
            ? 'Update destination details. Delivery health and silence state are managed separately.'
            : 'Register a publishing destination for this account and platform.'
        }
        size="lg"
        busy={savingTarget}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeTargetModal} disabled={savingTarget}>
              Cancel
            </button>
            <button
              type="submit"
              form="target-form"
              className={PRIMARY_BTN}
              disabled={savingTarget || !targetForm.name.trim()}
            >
              {savingTarget ? <Spinner /> : <Icon name={editingTarget ? 'check' : 'plus'} className="h-4 w-4" />}
              {savingTarget ? 'Saving…' : editingTarget ? 'Save changes' : 'Add target'}
            </button>
          </>
        }
      >
        <form id="target-form" onSubmit={saveTarget} className="space-y-4">
          {targetFormError && <InlineBanner tone="error" message={targetFormError} onDismiss={() => setTargetFormError(null)} />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Platform" required>
              <select
                className={INPUT}
                value={targetForm.platform}
                onChange={(event) => {
                  const nextPlatform = event.target.value;
                  setTargetForm((prev) => ({
                    ...prev,
                    platform: nextPlatform,
                    kind:
                      prev.kind === 'group' && nextPlatform !== 'whatsapp'
                        ? 'page'
                        : prev.kind === 'page' && nextPlatform === 'whatsapp'
                          ? 'group'
                          : prev.kind,
                  }));
                }}
              >
                {TARGET_PLATFORMS.map((value) => (
                  <option key={value} value={value}>
                    {platformTitle(value)}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Kind" required>
              <select
                className={INPUT}
                value={targetForm.kind}
                onChange={(event) => setTargetForm({ ...targetForm, kind: event.target.value })}
              >
                {TARGET_KINDS.map((value) => (
                  <option key={value} value={value}>
                    {kindTitle(value)}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Name" required className="sm:col-span-2">
              <input
                className={INPUT}
                data-autofocus
                placeholder="e.g. Eldoret customers"
                value={targetForm.name}
                onChange={(event) => setTargetForm({ ...targetForm, name: event.target.value })}
              />
            </FormField>
            <FormField label="External ID" hint="Optional platform identifier for this destination.">
              <input
                className={INPUT}
                placeholder="Optional"
                value={targetForm.externalId}
                onChange={(event) => setTargetForm({ ...targetForm, externalId: event.target.value })}
              />
            </FormField>
            <FormField label="Category" hint="Optional topic or segment.">
              <input
                className={INPUT}
                placeholder="e.g. property"
                value={targetForm.category}
                onChange={(event) => setTargetForm({ ...targetForm, category: event.target.value })}
              />
            </FormField>
            <FormField label="Location / region" hint="Optional geography.">
              <input
                className={INPUT}
                placeholder="e.g. Nairobi"
                value={targetForm.location}
                onChange={(event) => setTargetForm({ ...targetForm, location: event.target.value })}
              />
            </FormField>
            <FormField label="Posts per day (n)" required hint="Campaigns use this as the daily target limit.">
              <input
                className={INPUT}
                type="number"
                min="1"
                value={targetForm.n}
                onChange={(event) => setTargetForm({ ...targetForm, n: event.target.value })}
              />
            </FormField>
            <FormField label="Target link" hint="Optional. Required when this target is used as a link-campaign source." className="sm:col-span-2">
              <input
                className={INPUT}
                inputMode="url"
                placeholder="https://chat.whatsapp.com/…"
                value={targetForm.link}
                onChange={(event) => setTargetForm({ ...targetForm, link: event.target.value })}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <CheckboxRow
              checked={targetForm.isMyTarget}
              onChange={(checked) => setTargetForm({ ...targetForm, isMyTarget: checked })}
              title="My target"
              description="With a link, used as a source for link campaigns."
            />
            <CheckboxRow
              checked={targetForm.isCore}
              onChange={(checked) => setTargetForm({ ...targetForm, isCore: checked })}
              title="Core target"
              description="Prioritised as a source and excluded as a destination."
            />
          </div>
          <p className={cx('rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px] leading-relaxed', TEXT_MUTED, 'dark:border-line/[0.1] dark:bg-surface-2/60')}>
            Targets are publishing destinations for this account. The silence threshold and other automation
            parameters live on the Settings page.
          </p>
        </form>
      </Modal>

      {/* Collection create / edit modal */}
      <Modal
        open={batchModalOpen}
        onClose={closeBatchModal}
        title={editingBatch ? 'Edit target collection' : 'New target collection'}
        description="Choose targets to bundle together. Campaigns resolve collection membership at run time."
        size="xl"
        busy={savingBatch}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeBatchModal} disabled={savingBatch}>
              Cancel
            </button>
            <button
              type="submit"
              form="collection-form"
              className={PRIMARY_BTN}
              disabled={savingBatch || !batchName.trim() || batchIds.length === 0}
            >
              {savingBatch ? <Spinner /> : <Icon name="check" className="h-4 w-4" />}
              {savingBatch ? 'Saving…' : editingBatch ? 'Save collection changes' : 'Create collection'}
            </button>
          </>
        }
      >
        <form id="collection-form" onSubmit={saveBatch} className="space-y-4">
          {batchFormError && <InlineBanner tone="error" message={batchFormError} onDismiss={() => setBatchFormError(null)} />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Collection name" required>
              <input
                className={INPUT}
                data-autofocus
                placeholder="e.g. Eldoret groups"
                value={batchName}
                onChange={(event) => setBatchName(event.target.value)}
              />
            </FormField>
            <FormField label="Description" hint="Optional note about where this collection is used.">
              <input
                className={INPUT}
                placeholder="Optional"
                value={batchDescription}
                onChange={(event) => setBatchDescription(event.target.value)}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-line/[0.12]">
            <div className="flex flex-col gap-2 border-b border-slate-200 p-3 dark:border-line/[0.1] sm:flex-row sm:items-center">
              <SearchField
                value={batchSearch}
                onChange={setBatchSearch}
                placeholder="Search targets by name, category or location"
              />
              <div className="flex shrink-0 items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAllBatchTargets}
                  disabled={batchTargetOptions.length === 0}
                  className="font-semibold text-purple-600 hover:underline disabled:opacity-40 dark:text-accent-soft"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setBatchIds([])}
                  disabled={batchIds.length === 0}
                  className="text-slate-500 hover:underline disabled:opacity-40 dark:text-ink-secondary"
                >
                  Clear
                </button>
                <span className={cx('font-semibold tabular-nums', TEXT_SECONDARY)}>{batchIds.length} selected</span>
              </div>
            </div>
            <div className="max-h-[300px] overflow-y-auto p-2">
              {batchTargetOptions.length === 0 ? (
                <div className={cx('px-2 py-6 text-center text-xs', TEXT_MUTED)}>
                  {targets.length === 0 ? 'No targets available yet. Add targets first.' : 'No targets match this search.'}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {batchTargetOptions.map((target) => {
                    const checked = batchIds.includes(target.id);
                    return (
                      <label
                        key={target.id}
                        className={cx(
                          'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm transition',
                          checked
                            ? 'bg-purple-50 dark:bg-accent/10'
                            : 'hover:bg-slate-50 dark:hover:bg-surface-3',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBatchTarget(target.id)}
                            className="h-4 w-4 shrink-0 accent-accent"
                          />
                          <span className="min-w-0">
                            <span className={cx('block truncate font-medium', TEXT_PRIMARY)}>{target.name}</span>
                            <span className={cx('block truncate text-[11px]', TEXT_MUTED)}>
                              {platformTitle(target.platform)} · {kindTitle(target.kind)}
                              {target.category ? ` · ${target.category}` : ''}
                              {target.location ? ` · ${target.location}` : ''}
                            </span>
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-wrap justify-end gap-1">
                          {target.is_core && <TargetTag tone="amber">Core</TargetTag>}
                          {target.is_my_group && <TargetTag tone="emerald">Mine</TargetTag>}
                          {target.is_silenced ? (
                            <TargetTag tone="rose">Silenced</TargetTag>
                          ) : target.is_active ? (
                            <TargetTag tone="cyan">Active</TargetTag>
                          ) : (
                            <TargetTag tone="rose">Disabled</TargetTag>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          {targets.length > 0 && batchTargetOptions.length > 0 && (
            <p className={cx('text-[11px]', TEXT_MUTED)}>
              Showing {batchTargetOptions.length.toLocaleString()} of {targets.length.toLocaleString()} targets.
            </p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete target?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed from target collections and campaigns referencing it. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete target"
        loading={deletingTarget}
        onConfirm={() => void confirmDeleteTarget()}
        onClose={() => !deletingTarget && setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteBatchTarget)}
        title="Delete target collection?"
        description={
          deleteBatchTarget
            ? `“${deleteBatchTarget.name}” will be removed permanently. Campaigns using this collection block deletion until they are updated.`
            : undefined
        }
        confirmLabel="Delete collection"
        loading={deletingBatch}
        onConfirm={() => void confirmDeleteBatch()}
        onClose={() => !deletingBatch && setDeleteBatchTarget(null)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
