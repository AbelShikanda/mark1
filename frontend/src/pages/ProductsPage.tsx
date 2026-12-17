import { useEffect, useMemo, useRef, useState } from 'react';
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
  FormField,
  HeroPill,
  Pagination,
  SearchField,
  SkeletonCard,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import {
  PRODUCT_STATUSES,
  displayLink,
  externalHref,
  formatDateOnly,
  formatRelative,
  parseTimestamp,
  productStatusMeta,
  resolveMediaUrl,
  type Product,
} from './crm/crmShared';
import { isValidMediaUrl, isValidUrl, normalizeMediaUrl, normalizeUrl } from '../validation';
import { PLATFORM_ORDER, platformLabel } from '../scope';

const PAGE_SIZE = 12;

type ProductForm = {
  name: string;
  description: string;
  mediaUrl: string;
  link: string;
  category: string;
  platform: string;
};

const EMPTY_FORM: ProductForm = {
  name: '',
  description: '',
  mediaUrl: '',
  link: '',
  category: '',
  platform: '',
};

type SeedSummary = {
  inserted: number;
  updated: number;
  skipped: number;
  total: number;
  warnings: string[];
};

function ProductThumb({ product }: { product: Product }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [product.media_url]);
  if (!product.media_url || failed) {
    return (
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-400 dark:border-line/[0.14] dark:from-surface-3 dark:to-surface-2 dark:text-ink-muted">
        <Icon name="image" className="h-6 w-6" />
      </div>
    );
  }
  return (
    <img
      src={resolveMediaUrl(product.media_url)}
      alt={product.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover shadow-sm dark:border-line/[0.16]"
    />
  );
}

function ProductStatusPill({ status }: { status: string }) {
  const meta = productStatusMeta(status);
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        meta.chip,
      )}
    >
      <span className={cx('h-1.5 w-1.5 rounded-full', meta.dot)} aria-hidden />
      {meta.label}
    </span>
  );
}

function ProductsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading products">
      {Array.from({ length: 6 }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seedSummary, setSeedSummary] = useState<string | null>(null);
  const { notice, showNotice, dismissNotice } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'isNotPosted' | 'isPending' | 'isPosted'>('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [file, setFile] = useState<File | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [seedOpen, setSeedOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const load = async (mode: 'initial' | 'refresh' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await api.get<Product[]>('/products');
      setProducts(Array.isArray(res.data) ? res.data : []);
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
  }, [search, statusFilter, categoryFilter, platformFilter, sort]);

  const counts = useMemo(
    () => ({
      total: products.length,
      posted: products.filter((item) => item.status === 'isPosted').length,
      pending: products.filter((item) => item.status === 'isPending').length,
      notPosted: products.filter((item) => item.status === 'isNotPosted').length,
    }),
    [products],
  );

  const categories = useMemo(
    () =>
      Array.from(new Set(products.map((item) => item.category).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [products],
  );

  const platforms = useMemo(
    () =>
      Array.from(new Set(products.map((item) => item.platform).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [products],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((product) => {
      if (statusFilter !== 'all' && product.status !== statusFilter) return false;
      if (categoryFilter && product.category !== categoryFilter) return false;
      if (platformFilter && product.platform !== platformFilter) return false;
      if (q) {
        const haystack = [
          product.name,
          product.description,
          product.link,
          product.category,
          product.platform,
          productStatusMeta(product.status).label,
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
      if (sort === 'status') {
        const order = ['isPending', 'isNotPosted', 'isPosted'];
        return order.indexOf(a.status) - order.indexOf(b.status) || b.id - a.id;
      }
      if (sort === 'posted') {
        return (
          parseTimestamp(b.last_posted_at ?? b.posted_at) - parseTimestamp(a.last_posted_at ?? a.posted_at) ||
          b.id - a.id
        );
      }
      return b.id - a.id;
    });
    return sorted;
  }, [products, search, statusFilter, categoryFilter, platformFilter, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasFilters = Boolean(search.trim() || statusFilter !== 'all' || categoryFilter || platformFilter || sort !== 'newest');

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setCategoryFilter('');
    setPlatformFilter('');
    setSort('newest');
  };

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setFile(null);
    setEditingId(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    resetForm();
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const startEdit = (product: Product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      description: product.description ?? '',
      mediaUrl: product.media_url ?? '',
      link: product.link ?? '',
      category: product.category ?? '',
      platform: product.platform ?? '',
    });
    setFile(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setFormOpen(true);
  };

  const uploadImage = async (selected: File): Promise<string> => {
    const body = new FormData();
    body.append('file', selected);
    const res = await api.post<{ media_url: string }>('/upload', body);
    if (!res.data?.media_url) throw new Error('Upload failed: the server did not return a media URL.');
    return res.data.media_url;
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setError(null);
    if (!form.name.trim()) {
      setFormError('Product name is required.');
      return;
    }
    if (!isValidUrl(form.link)) {
      setFormError('Enter a valid link, for example https://example.com');
      return;
    }
    if (!isValidMediaUrl(form.mediaUrl)) {
      setFormError('Enter a valid image URL, for example https://example.com/image.jpg');
      return;
    }

    setSaving(true);
    try {
      let media = normalizeMediaUrl(form.mediaUrl) || null;
      if (file) {
        setUploading(true);
        media = await uploadImage(file);
        setUploading(false);
      }
      const payload = {
        name: form.name.trim(),
        description: form.description || null,
        media_url: media,
        link: normalizeUrl(form.link) || null,
        category: form.category || null,
        platform: form.platform || null,
        status: editingId
          ? products.find((item) => item.id === editingId)?.status ?? 'isNotPosted'
          : 'isNotPosted',
      };
      if (editingId) {
        await api.patch(`/products/${editingId}`, payload);
      } else {
        await api.post('/products', payload);
      }
      setFormOpen(false);
      resetForm();
      await load('silent');
      showNotice(editingId ? 'Product updated.' : 'Product added to the catalog.');
    } catch (err) {
      setUploading(false);
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (id: number, status: string) => {
    if (busyId !== null) return;
    setError(null);
    setBusyId(id);
    try {
      await api.patch(`/products/${id}/status`, { status });
      await load('silent');
      showNotice(`Status changed to ${productStatusMeta(status).label.toLowerCase()}.`);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setDeleting(true);
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      if (editingId === deleteTarget.id) {
        setFormOpen(false);
        resetForm();
      }
      setDeleteTarget(null);
      await load('silent');
      showNotice('Product deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
      setBusyId(null);
    }
  };

  const confirmResetAll = async () => {
    setError(null);
    setResetting(true);
    try {
      await api.post('/products/reset-all');
      setResetOpen(false);
      await load('silent');
      showNotice('All products reset to Not posted.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

  const confirmSeed = async () => {
    setError(null);
    setSeedSummary(null);
    setSeeding(true);
    try {
      const res = await api.post<SeedSummary>('/admin/seed-products');
      const summary = res.data;
      const warningText = summary.warnings?.length
        ? ` ${summary.warnings.length} warning${summary.warnings.length === 1 ? '' : 's'} — see Logs.`
        : '';
      setSeedSummary(
        `Seed complete: ${summary.inserted} inserted, ${summary.updated} updated, ${summary.skipped} skipped (${summary.total} candidates).${warningText}`,
      );
      setSeedOpen(false);
      await load('silent');
      showNotice('Product seed finished.');
    } catch (err) {
      setError(getErrorMessage(err));
      setSeedOpen(false);
    } finally {
      setSeeding(false);
    }
  };

  const setStatusFilterAndScroll = (value: typeof statusFilter) => {
    setStatusFilter(value);
    setPage(1);
  };

  const previewMedia = form.mediaUrl.trim() && isValidMediaUrl(form.mediaUrl) ? resolveMediaUrl(form.mediaUrl.trim()) : '';

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Catalog workspace"
        title="Products"
        description="Curate the product catalog, keep posting statuses accurate and control what campaigns can publish next."
        icon="package"
        accent="purple"
        badges={
          <>
            <HeroPill icon="tag" label="Categories" value={loading ? '—' : categories.length} accent="purple" />
            <HeroPill icon="layers" label="Platforms" value={loading ? '—' : platforms.length} accent="cyan" />
            <HeroPill
              icon="checkCircle"
              label="Posted"
              value={loading ? '—' : `${counts.posted}/${counts.total}`}
              accent="emerald"
            />
          </>
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => void load('refresh')}
              disabled={loading || refreshing}
              className={SECONDARY_BTN}
              aria-label="Refresh products"
            >
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Refresh
            </button>
            <ActionMenu
              label="Catalog actions"
              triggerClassName={SECONDARY_BTN}
              trigger={
                <>
                  <Icon name="layers" className="h-4 w-4" />
                  <span>Manage</span>
                  <Icon name="chevronDown" className="h-3.5 w-3.5" />
                </>
              }
              items={[
                {
                  label: 'Seed products',
                  icon: 'upload',
                  hint: 'Import missing products from backend/adopt/products',
                  onClick: () => {
                    setSeedSummary(null);
                    setSeedOpen(true);
                  },
                },
                {
                  label: 'Reset all statuses',
                  icon: 'refresh',
                  hint: 'Mark every product as Not posted',
                  danger: true,
                  onClick: () => setResetOpen(true),
                },
              ]}
            />
            <button type="button" onClick={openCreate} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              Add product
            </button>
          </>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {seedSummary && <InlineBanner tone="success" message={seedSummary} onDismiss={() => setSeedSummary(null)} />}

      <section aria-label="Product summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total products"
          value={counts.total}
          caption="All products in the active account catalog"
          icon="package"
          accent="purple"
          loading={loading}
          active={statusFilter === 'all'}
          onClick={() => setStatusFilterAndScroll('all')}
        />
        <StatCard
          label="Posted"
          value={counts.posted}
          caption="Products marked as posted"
          icon="checkCircle"
          accent="emerald"
          loading={loading}
          active={statusFilter === 'isPosted'}
          onClick={() => setStatusFilterAndScroll('isPosted')}
        />
        <StatCard
          label="Pending"
          value={counts.pending}
          caption="Queued or reserved for an active run"
          icon="send"
          accent="blue"
          loading={loading}
          active={statusFilter === 'isPending'}
          onClick={() => setStatusFilterAndScroll('isPending')}
        />
        <StatCard
          label="Not posted"
          value={counts.notPosted}
          caption="Available to be picked by campaigns"
          icon="clock"
          accent="slate"
          loading={loading}
          active={statusFilter === 'isNotPosted'}
          onClick={() => setStatusFilterAndScroll('isNotPosted')}
        />
      </section>

      <FilterToolbar>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search name, description, link or category"
          className="min-w-[220px] sm:min-w-[280px]"
        />
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
          className={FILTER_SELECT}
          aria-label="Filter by posting status"
        >
          <option value="all">All statuses</option>
          {PRODUCT_STATUSES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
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
          value={platformFilter}
          onChange={(event) => setPlatformFilter(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Filter by platform"
        >
          <option value="">All platforms</option>
          {platforms.map((value) => (
            <option key={value} value={value}>
              {platformLabel(value)}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className={FILTER_SELECT}
          aria-label="Sort products"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="name-asc">Name A–Z</option>
          <option value="name-desc">Name Z–A</option>
          <option value="status">Status priority</option>
          <option value="posted">Recently posted</option>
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
          {hasFilters ? `${filtered.length.toLocaleString()} match${filtered.length === 1 ? '' : 'es'}` : `${products.length.toLocaleString()} total`}
        </span>
      </FilterToolbar>

      {loading ? (
        <ProductsSkeleton />
      ) : error && products.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          <EmptyState
            icon="alert"
            title="Could not load products"
            description={error}
            action={
              <button type="button" className={SECONDARY_BTN} onClick={() => void load('initial')}>
                <Icon name="refresh" className="h-4 w-4" />
                Try again
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={cx(SURFACE, 'p-6')}>
          {products.length === 0 ? (
            <EmptyState
              icon="package"
              title="No products yet"
              description="Add your first product or seed the catalog from backend/adopt/products."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className={PRIMARY_BTN} onClick={openCreate}>
                    <Icon name="plus" className="h-4 w-4" />
                    Add product
                  </button>
                  <button type="button" className={SECONDARY_BTN} onClick={() => setSeedOpen(true)}>
                    <Icon name="upload" className="h-4 w-4" />
                    Seed products
                  </button>
                </div>
              }
            />
          ) : (
            <EmptyState
              icon="search"
              title="No products match these filters"
              description="Try a different search, status, category or platform combination."
              action={
                <button type="button" className={SECONDARY_BTN} onClick={clearFilters}>
                  <Icon name="close" className="h-4 w-4" />
                  Clear filters
                </button>
              }
            />
          )}
        </div>
      ) : (
        <>
          <section aria-label="Product catalog" className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((product) => {
              const status = productStatusMeta(product.status);
              const lastPosted = product.last_posted_at ?? product.posted_at;
              const busy = busyId === product.id;
              return (
                <article
                  key={product.id}
                  className={cx(
                    SURFACE,
                    'group relative flex flex-col overflow-hidden p-4 transition-colors',
                    editingId === product.id && 'border-purple-400 dark:border-accent/60',
                  )}
                >
                  <div
                    aria-hidden
                    className={cx(
                      'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r opacity-0 transition-opacity group-hover:opacity-100',
                      status.bar,
                    )}
                  />
                  <div className="flex items-start gap-3.5">
                    <ProductThumb product={product} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className={cx('line-clamp-2 text-sm font-semibold leading-snug', TEXT_PRIMARY)}>
                          {product.name}
                        </h3>
                        <ProductStatusPill status={product.status} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {product.category &&
                        product.category.toLowerCase() !== (product.platform ?? '').toLowerCase() ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                            <Icon name="tag" className="h-2.5 w-2.5" />
                            {product.category}
                          </span>
                        ) : !product.category ? (
                          <span className={cx('text-[10px]', TEXT_MUTED)}>Uncategorized</span>
                        ) : null}
                        {product.platform && <PlatformBadge platform={product.platform} />}
                      </div>
                    </div>
                  </div>

                  <p className={cx('mt-3 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed', product.description ? TEXT_SECONDARY : TEXT_MUTED)}>
                    {product.description || 'No description added for this product.'}
                  </p>

                  {product.link && (
                    <a
                      href={externalHref(product.link)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex max-w-full items-center gap-1.5 self-start rounded-lg text-xs font-medium text-purple-600 transition hover:text-purple-700 hover:underline dark:text-accent-soft dark:hover:text-accent-pale"
                    >
                      <Icon name="link" className="h-3 w-3 shrink-0" />
                      <span className="truncate">{displayLink(product.link)}</span>
                      <Icon name="externalLink" className="h-3 w-3 shrink-0" />
                    </a>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-[11px] dark:border-line/[0.08]">
                    <span className={TEXT_MUTED}>
                      {lastPosted ? (
                        <>
                          Last posted <span className={cx('font-medium', TEXT_SECONDARY)}>{formatRelative(lastPosted) || formatDateOnly(lastPosted)}</span>
                        </>
                      ) : (
                        'Never posted'
                      )}
                    </span>
                    {product.updated_at && (
                      <span className={TEXT_MUTED}>
                        Updated <span className={cx('font-medium', TEXT_SECONDARY)}>{formatDateOnly(product.updated_at)}</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label={`Set posting status for ${product.name}`}>
                      {PRODUCT_STATUSES.map((option) => {
                        const selected = product.status === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            disabled={busy || selected}
                            onClick={() => void setStatus(product.id, option.value)}
                            aria-label={
                              selected
                                ? `${product.name} is already ${option.label.toLowerCase()}`
                                : `Mark ${product.name} as ${option.label.toLowerCase()}`
                            }
                            title={selected ? `Already ${option.label.toLowerCase()}` : `Mark as ${option.label.toLowerCase()}`}
                            className={cx(
                              'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-default',
                              selected
                                ? option.chip
                                : 'border-slate-200 text-slate-500 hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50 dark:border-line/[0.14] dark:text-ink-secondary dark:hover:bg-surface-3',
                            )}
                          >
                            {busy && !selected ? (
                              <Icon name="loader" className="h-3 w-3 animate-spin" />
                            ) : (
                              <span className={cx('h-1.5 w-1.5 rounded-full', selected ? option.dot : 'bg-slate-300 dark:bg-slate-600')} />
                            )}
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(product)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
                      >
                        <Icon name="edit" className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        disabled={busy}
                        aria-label={`Delete ${product.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 disabled:opacity-40 dark:text-ink-muted dark:hover:bg-red-500/10 dark:hover:text-red-300"
                      >
                        <Icon name="trash" className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
          <Pagination page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
        </>
      )}

      {/* Product create / edit modal */}
      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editingId ? 'Edit product' : 'Add product'}
        description={
          editingId
            ? 'Update catalog details. Posting status stays unchanged here.'
            : 'New products start as Not posted and become available to campaigns.'
        }
        size="lg"
        busy={saving}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeForm} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="product-form" className={PRIMARY_BTN} disabled={saving || !form.name.trim()}>
              {saving ? <Spinner /> : <Icon name={editingId ? 'check' : 'plus'} className="h-4 w-4" />}
              {uploading ? 'Uploading image…' : saving ? 'Saving…' : editingId ? 'Save changes' : 'Add product'}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={save} className="space-y-4">
          {formError && <InlineBanner tone="error" message={formError} onDismiss={() => setFormError(null)} />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Product name" required className="sm:col-span-2">
              <input
                className={INPUT}
                data-autofocus
                placeholder="e.g. Embroidered Polo"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </FormField>
            <FormField label="Category" hint="Optional — used for grouping and auto-product selection.">
              <input
                className={INPUT}
                placeholder="e.g. apparel"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              />
            </FormField>
            <FormField label="Posting platform" hint="Leave on default to use the active account platform.">
              <select
                className={INPUT}
                value={form.platform}
                onChange={(event) => setForm({ ...form, platform: event.target.value })}
              >
                <option value="">Account&apos;s default platform</option>
                {PLATFORM_ORDER.map((value) => (
                  <option key={value} value={value}>
                    {platformLabel(value)}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Product link" hint="Optional — included in campaign posts when set." className="sm:col-span-2">
              <input
                className={INPUT}
                inputMode="url"
                placeholder="https://example.com/product"
                value={form.link}
                onChange={(event) => setForm({ ...form, link: event.target.value })}
              />
            </FormField>
            <FormField label="Description" hint="Optional caption context shown to customers." className="sm:col-span-2">
              <textarea
                className={cx(INPUT, 'min-h-[84px] resize-y')}
                placeholder="Short product description"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </FormField>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-line/[0.12] dark:bg-surface-2/60">
            <div className="mb-3 flex items-center gap-2">
              <Icon name="image" className="h-4 w-4 text-purple-500 dark:text-accent-soft" />
              <span className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Product media</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
              <FormField label="Image URL" hint="Enter a URL or upload an image file below.">
                <input
                  className={INPUT}
                  inputMode="url"
                  placeholder="https://example.com/image.jpg"
                  value={form.mediaUrl}
                  onChange={(event) => setForm({ ...form, mediaUrl: event.target.value })}
                />
              </FormField>
              <FormField label="Upload image">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    id="product-image-file"
                    type="file"
                    accept="image/*"
                    className="peer sr-only"
                    onChange={(event) => {
                      if (event.target.files?.length) setFile(event.target.files[0]);
                    }}
                  />
                  <label
                    htmlFor="product-image-file"
                    className={cx(
                      SECONDARY_BTN,
                      'cursor-pointer whitespace-nowrap peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50',
                    )}
                  >
                    <Icon name="upload" className="h-4 w-4" />
                    Choose file
                  </label>
                </div>
              </FormField>
            </div>
            {file && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-purple-200 bg-purple-50/70 px-3 py-2 text-xs dark:border-accent/30 dark:bg-accent/10">
                <span className="flex min-w-0 items-center gap-2">
                  <Icon name="image" className="h-4 w-4 shrink-0 text-purple-500 dark:text-accent-soft" />
                  <span className={cx('truncate font-medium', TEXT_PRIMARY)}>{file.name}</span>
                  <span className={TEXT_MUTED}>({Math.max(1, Math.round(file.size / 1024))} KB)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold text-purple-700 hover:bg-purple-100 dark:text-accent-pale dark:hover:bg-accent/20"
                >
                  <Icon name="close" className="h-3 w-3" />
                  Remove
                </button>
              </div>
            )}
            {previewMedia && !file && (
              <div className="mt-3 flex items-center gap-3">
                <img
                  src={previewMedia}
                  alt="Product preview"
                  className="h-16 w-16 rounded-xl border border-slate-200 object-cover dark:border-line/[0.16]"
                />
                <span className={cx('text-xs', TEXT_MUTED)}>Image preview from the URL above.</span>
              </div>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete product?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed permanently. Products referenced by historical posts may still appear in logs. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete product"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => !deleting && setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={resetOpen}
        title="Reset every product status?"
        description="All products in this account will be marked Not posted. Product details and links are not changed."
        confirmLabel="Reset all statuses"
        loading={resetting}
        onConfirm={() => void confirmResetAll()}
        onClose={() => !resetting && setResetOpen(false)}
      />

      <ConfirmDialog
        open={seedOpen}
        title="Seed products from folder?"
        description="Import products from backend/adopt/products. Existing products are not overwritten or deleted, and re-running only adds missing links."
        confirmLabel="Seed products"
        tone="primary"
        loading={seeding}
        onConfirm={() => void confirmSeed()}
        onClose={() => !seeding && setSeedOpen(false)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
