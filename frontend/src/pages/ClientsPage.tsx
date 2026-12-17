import { useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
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
  SegmentedTabs,
  SkeletonCard,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import {
  copyText,
  formatBirthday,
  formatDateOnly,
  formatNumber,
  formatPhone,
  formatRelative,
  initials,
  parseTimestamp,
  type BatchItem,
  type Client,
} from './crm/crmShared';
import { useBatches } from '../hooks/useBatches';
import { isValidPhone } from '../validation';

const CLIENT_PAGE_SIZE = 12;
const CLIENT_BATCH_PAGE_SIZE = 8;

const AVATAR_GRADIENTS = [
  'from-cyan-500 to-blue-600',
  'from-violet-500 to-purple-700',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
];

type ClientFormState = {
  name: string;
  number: string;
  category: string;
  location: string;
  birthdays: string;
};

const EMPTY_FORM: ClientFormState = {
  name: '',
  number: '',
  category: '',
  location: '',
  birthdays: '',
};

function isValidBirthday(value: string): boolean {
  if (!value.trim()) return true;
  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && value === parsed.toISOString().slice(0, 10);
}

function ClientsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading clients">
      {Array.from({ length: 6 }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

function ClientCard({
  client,
  busy,
  onEdit,
  onDelete,
  onCopy,
}: {
  client: Client;
  busy: boolean;
  onEdit: (client: Client) => void;
  onDelete: (client: Client) => void;
  onCopy: (client: Client) => void;
}) {
  const gradient = AVATAR_GRADIENTS[Math.abs(client.id) % AVATAR_GRADIENTS.length];
  return (
    <article className={cx(SURFACE, 'group relative flex flex-col overflow-hidden p-4')}>
      <div
        aria-hidden
        className={cx(
          'absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r opacity-0 transition-opacity group-hover:opacity-100',
          gradient,
        )}
      />
      <div className="flex items-start gap-3">
        <div
          className={cx(
            'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-sm font-bold text-white shadow-[0_12px_28px_-16px_rgba(15,23,42,0.8)]',
            gradient,
          )}
        >
          {initials(client.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>{client.name}</h3>
            {client.category ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                <Icon name="tag" className="h-2.5 w-2.5" />
                {client.category}
              </span>
            ) : (
              <span className={cx('shrink-0 text-[10px]', TEXT_MUTED)}>Uncategorized</span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <Icon name="phone" className="h-3.5 w-3.5 shrink-0 text-cyan-500 dark:text-cyan-300" />
            <span className={cx('truncate font-mono text-xs', TEXT_SECONDARY)} title={client.number}>
              {formatPhone(client.number)}
            </span>
            <button
              type="button"
              onClick={() => onCopy(client)}
              aria-label={`Copy number for ${client.name}`}
              title="Copy number"
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-slate-200"
            >
              <Icon name="copy" className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon name="mapPin" className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-ink-muted" />
          <div className="min-w-0">
            <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Location</dt>
            <dd className={cx('truncate font-medium', client.location ? TEXT_SECONDARY : TEXT_MUTED)}>
              {client.location || 'Not set'}
            </dd>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-2.5 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <Icon name="calendar" className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-ink-muted" />
          <div className="min-w-0">
            <dt className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Birthday</dt>
            <dd className={cx('truncate font-medium', client.birthdays ? TEXT_SECONDARY : TEXT_MUTED)}>
              {client.birthdays ? formatBirthday(client.birthdays) : 'Not set'}
            </dd>
          </div>
        </div>
      </dl>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
        <span className={cx('text-[11px]', TEXT_MUTED)}>Client ID #{client.id}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(client)}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-40 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
          >
            <Icon name="edit" className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(client)}
            disabled={busy}
            aria-label={`Delete ${client.name}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:opacity-40 dark:text-ink-muted dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
          >
            {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="trash" className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </article>
  );
}

function ClientBatchCard({
  batch,
  memberNames,
  onEdit,
  onDelete,
}: {
  batch: BatchItem;
  memberNames: string[];
  onEdit: (batch: BatchItem) => void;
  onDelete: (batch: BatchItem) => void;
}) {
  const preview = memberNames.slice(0, 3);
  return (
    <article className={cx(SURFACE, 'group relative overflow-hidden p-4')}>
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-[0_12px_28px_-14px_rgba(6,182,212,0.9)]">
          <Icon name="users" className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>{batch.name}</h3>
            <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
              #{batch.id}
            </span>
          </div>
          <p className={cx('mt-1 line-clamp-2 min-h-[2rem] text-xs leading-relaxed', batch.description ? TEXT_SECONDARY : TEXT_MUTED)}>
            {batch.description || 'No description for this client batch.'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <div className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Clients</div>
          <div className={cx('mt-0.5 text-lg font-bold tabular-nums', TEXT_PRIMARY)}>{formatNumber(batch.itemCount)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-line/[0.1] dark:bg-surface-2">
          <div className={cx('text-[10px] uppercase tracking-wide', TEXT_MUTED)}>Campaigns</div>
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

export default function ClientsPage() {
  const [clients, setClients] = useState<Client[]>([]);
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
  } = useBatches('client');

  const [tab, setTab] = useState<'clients' | 'batches'>('clients');

  // Client list filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  // Batch filters
  const [batchSearch, setBatchSearch] = useState('');
  const [batchSort, setBatchSort] = useState('newest');
  const [batchPage, setBatchPage] = useState(1);

  // Client modal
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Batch modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchItem | null>(null);
  const [batchName, setBatchName] = useState('');
  const [batchDescription, setBatchDescription] = useState('');
  const [batchMemberIds, setBatchMemberIds] = useState<number[]>([]);
  const [batchMemberSearch, setBatchMemberSearch] = useState('');
  const [batchFormError, setBatchFormError] = useState<string | null>(null);
  const [batchSaving, setBatchSaving] = useState(false);

  // Row / delete operations
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [deletingClient, setDeletingClient] = useState(false);
  const [deleteBatchTarget, setDeleteBatchTarget] = useState<BatchItem | null>(null);
  const [deletingBatch, setDeletingBatch] = useState(false);

  const load = async (mode: 'initial' | 'silent' = 'silent') => {
    if (mode === 'initial') setLoading(true);
    try {
      const res = await api.get<Client[]>('/clients');
      setClients(Array.isArray(res.data) ? res.data : []);
      if (mode === 'initial') setError(null);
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
      const [clientsRes, batchesRes] = await Promise.allSettled([api.get<Client[]>('/clients'), reloadBatches()]);
      if (clientsRes.status === 'fulfilled') {
        setClients(Array.isArray(clientsRes.value.data) ? clientsRes.value.data : []);
      } else {
        setError(getErrorMessage(clientsRes.reason));
      }
      if (batchesRes.status === 'rejected' && clientsRes.status === 'fulfilled') {
        setError(getErrorMessage(batchesRes.reason));
      }
      if (clientsRes.status === 'fulfilled' && batchesRes.status === 'fulfilled') {
        showNotice('Clients and batches refreshed.');
      }
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, locationFilter, sort]);

  useEffect(() => {
    setBatchPage(1);
  }, [batchSearch, batchSort]);

  const counts = useMemo(
    () => ({
      total: clients.length,
      withBirthday: clients.filter((client) => Boolean(client.birthdays)).length,
      categories: Array.from(new Set(clients.map((client) => client.category).filter(Boolean) as string[])).length,
      locations: Array.from(new Set(clients.map((client) => client.location).filter(Boolean) as string[])).length,
    }),
    [clients],
  );

  const categories = useMemo(
    () =>
      Array.from(new Set(clients.map((client) => client.category).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [clients],
  );

  const locations = useMemo(
    () =>
      Array.from(new Set(clients.map((client) => client.location).filter(Boolean) as string[])).sort((a, b) =>
        a.localeCompare(b),
      ),
    [clients],
  );

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = clients.filter((client) => {
      if (categoryFilter && (client.category ?? '') !== categoryFilter) return false;
      if (locationFilter && (client.location ?? '') !== locationFilter) return false;
      if (q) {
        return [client.name, client.number, client.category, client.location]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'oldest') return a.id - b.id;
      if (sort === 'name-asc') return a.name.localeCompare(b.name);
      if (sort === 'name-desc') return b.name.localeCompare(a.name);
      if (sort === 'category') {
        return (a.category ?? '').localeCompare(b.category ?? '') || a.name.localeCompare(b.name);
      }
      if (sort === 'birthday') {
        return (a.birthdays ?? '9999').localeCompare(b.birthdays ?? '9999') || a.name.localeCompare(b.name);
      }
      return b.id - a.id;
    });
  }, [clients, search, categoryFilter, locationFilter, sort]);

  const clientPageCount = Math.max(1, Math.ceil(filteredClients.length / CLIENT_PAGE_SIZE));
  const safeClientPage = Math.min(page, clientPageCount);
  const visibleClients = filteredClients.slice(
    (safeClientPage - 1) * CLIENT_PAGE_SIZE,
    safeClientPage * CLIENT_PAGE_SIZE,
  );

  const hasClientFilters = Boolean(
    search.trim() || categoryFilter || locationFilter || sort !== 'newest',
  );

  const clearClientFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setLocationFilter('');
    setSort('newest');
  };

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    const list = batches.filter((batch) => {
      if (!q) return true;
      return [batch.name, batch.description].filter(Boolean).join(' ').toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (batchSort === 'name') return a.name.localeCompare(b.name);
      if (batchSort === 'members') return b.itemCount - a.itemCount || a.name.localeCompare(b.name);
      if (batchSort === 'campaigns') return b.campaignCount - a.campaignCount || a.name.localeCompare(b.name);
      return parseTimestamp(b.updated_at ?? b.created_at) - parseTimestamp(a.updated_at ?? a.created_at) || b.id - a.id;
    });
  }, [batches, batchSearch, batchSort]);

  const batchPageCount = Math.max(1, Math.ceil(filteredBatches.length / CLIENT_BATCH_PAGE_SIZE));
  const safeBatchPage = Math.min(batchPage, batchPageCount);
  const visibleBatches = filteredBatches.slice(
    (safeBatchPage - 1) * CLIENT_BATCH_PAGE_SIZE,
    safeBatchPage * CLIENT_BATCH_PAGE_SIZE,
  );

  /* ── Client actions ─────────────────────────────────────────────────── */

  const resetClientForm = () => {
    setForm(EMPTY_FORM);
    setEditingClient(null);
    setFormError(null);
  };

  const closeClientModal = () => {
    if (saving) return;
    setClientModalOpen(false);
    resetClientForm();
  };

  const openCreateClient = () => {
    resetClientForm();
    setClientModalOpen(true);
  };

  const openEditClient = (client: Client) => {
    setEditingClient(client);
    setFormError(null);
    setForm({
      name: client.name,
      number: client.number,
      category: client.category ?? '',
      location: client.location ?? '',
      // Legacy free-text birthdays cannot populate a date input; start blank.
      birthdays: /^\d{4}-\d{2}-\d{2}$/.test(client.birthdays ?? '') ? client.birthdays! : '',
    });
    setClientModalOpen(true);
  };

  const saveClient = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setError(null);
    if (!form.name.trim()) {
      setFormError('Client name is required.');
      return;
    }
    if (!isValidPhone(form.number)) {
      setFormError('Enter a valid WhatsApp number (7-15 digits, optional + and spaces).');
      return;
    }
    if (!isValidBirthday(form.birthdays)) {
      setFormError('Birthday must be a valid date (YYYY-MM-DD).');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        number: form.number.trim(),
        category: form.category || null,
        location: form.location || null,
        birthdays: form.birthdays || null,
      };
      if (editingClient) {
        await api.patch(`/clients/${editingClient.id}`, payload);
      } else {
        await api.post('/clients', payload);
      }
      const wasEditing = Boolean(editingClient);
      setClientModalOpen(false);
      resetClientForm();
      await load('silent');
      try {
        await reloadBatches();
      } catch {
        // Client saved; batch member counts refresh on next load.
      }
      showNotice(wasEditing ? 'Client updated.' : 'Client added.');
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copyNumber = async (client: Client) => {
    try {
      await copyText(client.number);
      showNotice('Number copied to clipboard.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const confirmDeleteClient = async () => {
    if (!deleteTarget) return;
    setError(null);
    setDeletingClient(true);
    setBusyId(deleteTarget.id);
    try {
      await api.delete(`/clients/${deleteTarget.id}`);
      if (editingClient?.id === deleteTarget.id) {
        setClientModalOpen(false);
        resetClientForm();
      }
      setDeleteTarget(null);
      await load('silent');
      try {
        await reloadBatches();
      } catch {
        // Client deleted; batch member lists refresh on next load.
      }
      showNotice('Client deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeletingClient(false);
      setBusyId(null);
    }
  };

  /* ── Batch actions ──────────────────────────────────────────────────── */

  const resetBatchFields = () => {
    setBatchName('');
    setBatchDescription('');
    setBatchMemberIds([]);
    setBatchMemberSearch('');
    setEditingBatch(null);
    setBatchFormError(null);
  };

  const closeBatchModal = () => {
    if (batchSaving) return;
    setBatchModalOpen(false);
    resetBatchFields();
  };

  const openCreateBatch = () => {
    resetBatchFields();
    setBatchModalOpen(true);
  };

  const openEditBatch = (batch: BatchItem) => {
    setEditingBatch(batch);
    setBatchName(batch.name);
    setBatchDescription(batch.description ?? '');
    setBatchMemberIds(batch.ids);
    setBatchMemberSearch('');
    setBatchFormError(null);
    setBatchModalOpen(true);
  };

  const memberTerm = batchMemberSearch.trim().toLowerCase();
  const memberOptions = useMemo(() => {
    if (!memberTerm) return clients;
    return clients.filter((client) =>
      [client.name, client.number, client.category, client.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(memberTerm),
    );
  }, [clients, memberTerm]);

  const toggleMember = (id: number) => {
    setBatchMemberIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const selectAllMembers = () => {
    setBatchMemberIds((prev) => Array.from(new Set([...prev, ...memberOptions.map((client) => client.id)])));
  };

  const saveBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    setBatchFormError(null);
    if (!batchName.trim()) {
      setBatchFormError('Give the client batch a name.');
      return;
    }
    if (batchMemberIds.length === 0) {
      setBatchFormError('Select at least one client for this batch.');
      return;
    }
    setBatchSaving(true);
    try {
      if (editingBatch) {
        await updateBatch(editingBatch.id, batchName.trim(), batchDescription.trim(), batchMemberIds);
      } else {
        await createBatch(batchName.trim(), batchDescription.trim(), batchMemberIds);
      }
      const wasEditing = Boolean(editingBatch);
      setBatchModalOpen(false);
      resetBatchFields();
      showNotice(wasEditing ? 'Client batch updated.' : 'Client batch created.');
    } catch (err) {
      setBatchFormError(getErrorMessage(err));
    } finally {
      setBatchSaving(false);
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
        resetBatchFields();
      }
      setDeleteBatchTarget(null);
      showNotice('Client batch deleted.');
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteBatchTarget(null);
    } finally {
      setDeletingBatch(false);
    }
  };

  const tabs = [
    { id: 'clients', label: 'Clients', icon: 'users' as const, count: clients.length },
    { id: 'batches', label: 'Client batches', icon: 'folder' as const, count: batches.length },
  ];

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Relationships workspace"
        title="Clients & Individuals"
        description="Keep direct-contact details organised and group clients into reusable batches for client-targeted campaigns."
        icon="users"
        accent="cyan"
        badges={
          <>
            <HeroPill icon="mapPin" label="Locations" value={loading ? '—' : counts.locations} accent="cyan" />
            <HeroPill
              icon="calendar"
              label="With birthday"
              value={loading ? '—' : `${counts.withBirthday}/${counts.total}`}
              accent="amber"
            />
            <HeroPill icon="folder" label="Batches" value={batchesLoaded ? batches.length : '—'} accent="purple" />
          </>
        }
        actions={
          <>
            <button type="button" onClick={() => void refreshAll()} disabled={loading || refreshing} className={SECONDARY_BTN}>
              {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
              Refresh
            </button>
            <button type="button" onClick={openCreateClient} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              Add client
            </button>
          </>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <section aria-label="Client summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total contacts"
          value={counts.total}
          caption="Individual clients saved in this account"
          icon="users"
          accent="cyan"
          loading={loading}
          active={tab === 'clients' && !hasClientFilters}
          onClick={() => {
            setTab('clients');
            clearClientFilters();
          }}
        />
        <StatCard
          label="Client categories"
          value={counts.categories}
          caption="Distinct category labels in the client list"
          icon="tag"
          accent="emerald"
          loading={loading}
        />
        <StatCard
          label="Birthdays saved"
          value={counts.withBirthday}
          caption="Clients with a birthday on file"
          icon="calendar"
          accent="amber"
          loading={loading}
        />
        <StatCard
          label="Client batches"
          value={batches.length}
          caption="Reusable client groups for campaigns"
          icon="folder"
          accent="purple"
          loading={!batchesLoaded}
          active={tab === 'batches'}
          onClick={() => setTab('batches')}
        />
      </section>

      <SegmentedTabs
        tabs={tabs}
        active={tab}
        onChange={(id) => setTab(id as typeof tab)}
        label="Client sections"
      />

      {tab === 'clients' && (
        <div role="tabpanel" aria-label="Clients list" className="space-y-3">
          <FilterToolbar>
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search name, number, category or location"
              className="min-w-[220px] sm:min-w-[280px]"
            />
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
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Filter by location"
            >
              <option value="">All locations</option>
              {locations.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Sort clients"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
              <option value="category">Category</option>
              <option value="birthday">Birthday date</option>
            </select>
            {hasClientFilters && (
              <button
                type="button"
                onClick={clearClientFilters}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </FilterToolbar>

          {loading ? (
            <ClientsSkeleton />
          ) : error && clients.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              <EmptyState
                icon="alert"
                title="Could not load clients"
                description={error}
                action={
                  <button type="button" className={SECONDARY_BTN} onClick={() => void load('initial')}>
                    <Icon name="refresh" className="h-4 w-4" />
                    Try again
                  </button>
                }
              />
            </div>
          ) : filteredClients.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              {clients.length === 0 ? (
                <EmptyState
                  icon="users"
                  title="No clients yet"
                  description="Add a client to send product posts directly or include them in a client batch."
                  action={
                    <button type="button" className={PRIMARY_BTN} onClick={openCreateClient}>
                      <Icon name="plus" className="h-4 w-4" />
                      Add client
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  icon="search"
                  title="No clients match these filters"
                  description="Try a different search, category or location filter."
                  action={
                    <button type="button" className={SECONDARY_BTN} onClick={clearClientFilters}>
                      <Icon name="close" className="h-4 w-4" />
                      Clear filters
                    </button>
                  }
                />
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {visibleClients.map((client) => (
                  <ClientCard
                    key={client.id}
                    client={client}
                    busy={busyId === client.id}
                    onEdit={openEditClient}
                    onDelete={setDeleteTarget}
                    onCopy={(item) => void copyNumber(item)}
                  />
                ))}
              </div>
              <Pagination
                page={safeClientPage}
                pageSize={CLIENT_PAGE_SIZE}
                total={filteredClients.length}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      )}

      {tab === 'batches' && (
        <div role="tabpanel" aria-label="Client batches" className="space-y-3">
          <div className={cx(SURFACE, 'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between')}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Icon name="users" className="h-4 w-4 text-cyan-500 dark:text-cyan-300" />
                <h2 className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Reusable client batches</h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                  {batches.length}
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-xs leading-relaxed', TEXT_MUTED)}>
                Batch membership edits apply the next time a run resolves clients, so changes stay live for
                campaigns using the batch.
              </p>
            </div>
            <button type="button" onClick={openCreateBatch} className={PRIMARY_BTN}>
              <Icon name="plus" className="h-4 w-4" />
              New batch
            </button>
          </div>

          <FilterToolbar>
            <SearchField
              value={batchSearch}
              onChange={setBatchSearch}
              placeholder="Search client batches by name or description"
              className="min-w-[220px] sm:min-w-[280px]"
            />
            <select
              value={batchSort}
              onChange={(event) => setBatchSort(event.target.value)}
              className={FILTER_SELECT}
              aria-label="Sort client batches"
            >
              <option value="newest">Newest first</option>
              <option value="name">Name A–Z</option>
              <option value="members">Most clients</option>
              <option value="campaigns">Most campaigns</option>
            </select>
            {(batchSearch.trim() || batchSort !== 'newest') && (
              <button
                type="button"
                onClick={() => {
                  setBatchSearch('');
                  setBatchSort('newest');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-purple-600 transition hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
              >
                <Icon name="close" className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </FilterToolbar>

          {!batchesLoaded ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="status" aria-label="Loading client batches">
              {Array.from({ length: 4 }).map((_, index) => (
                <SkeletonCard key={index} />
              ))}
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className={cx(SURFACE, 'p-6')}>
              {batches.length === 0 ? (
                <EmptyState
                  icon="users"
                  title="No client batches yet"
                  description="Group clients you message together into a reusable batch."
                  action={
                    <button type="button" className={PRIMARY_BTN} onClick={openCreateBatch}>
                      <Icon name="plus" className="h-4 w-4" />
                      New batch
                    </button>
                  }
                />
              ) : (
                <EmptyState
                  icon="search"
                  title="No client batches match this search"
                  description="Try a different batch name or clear the search."
                  action={
                    <button
                      type="button"
                      className={SECONDARY_BTN}
                      onClick={() => {
                        setBatchSearch('');
                        setBatchSort('newest');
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
                  <ClientBatchCard
                    key={batch.id}
                    batch={batch}
                    memberNames={
                      batch.ids
                        .map((id) => clients.find((client) => client.id === id)?.name)
                        .filter(Boolean) as string[]
                    }
                    onEdit={openEditBatch}
                    onDelete={setDeleteBatchTarget}
                  />
                ))}
              </div>
              <Pagination
                page={safeBatchPage}
                pageSize={CLIENT_BATCH_PAGE_SIZE}
                total={filteredBatches.length}
                onPageChange={setBatchPage}
              />
            </>
          )}
        </div>
      )}

      {/* Client create / edit modal */}
      <Modal
        open={clientModalOpen}
        onClose={closeClientModal}
        title={editingClient ? 'Edit client' : 'Add client'}
        description={
          editingClient
            ? 'Update this client’s contact details. Client batch membership stays intact.'
            : 'Add an individual client for direct-product campaigns or client batches.'
        }
        size="lg"
        busy={saving}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeClientModal} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="client-form"
              className={PRIMARY_BTN}
              disabled={saving || !form.name.trim() || !form.number.trim()}
            >
              {saving ? <Spinner /> : <Icon name={editingClient ? 'check' : 'plus'} className="h-4 w-4" />}
              {saving ? 'Saving…' : editingClient ? 'Save changes' : 'Add client'}
            </button>
          </>
        }
      >
        <form id="client-form" onSubmit={saveClient} className="space-y-4">
          {formError && <InlineBanner tone="error" message={formError} onDismiss={() => setFormError(null)} />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Client name" required>
              <input
                className={INPUT}
                data-autofocus
                placeholder="e.g. Abel Shikanda"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
              />
            </FormField>
            <FormField label="WhatsApp number" required hint="7–15 digits, optional +, spaces or dashes.">
              <input
                className={INPUT}
                type="tel"
                inputMode="tel"
                placeholder="e.g. +254 712 345 678"
                value={form.number}
                onChange={(event) => setForm({ ...form, number: event.target.value })}
              />
            </FormField>
            <FormField label="Category" hint="Optional grouping label, e.g. Political, Retail.">
              <input
                className={INPUT}
                placeholder="Optional"
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
              />
            </FormField>
            <FormField label="Location" hint="Optional city, town or region.">
              <input
                className={INPUT}
                placeholder="Optional"
                value={form.location}
                onChange={(event) => setForm({ ...form, location: event.target.value })}
              />
            </FormField>
            <FormField
              label="Birthday"
              hint="Optional. Stored as a calendar date; free-text legacy values open blank here."
              className="sm:col-span-2"
            >
              <input
                className={INPUT}
                type="date"
                min="1900-01-01"
                max={todayIso}
                value={form.birthdays}
                onChange={(event) => setForm({ ...form, birthdays: event.target.value })}
              />
            </FormField>
          </div>
          <p className={cx('rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-[11px] leading-relaxed', TEXT_MUTED, 'dark:border-line/[0.1] dark:bg-surface-2/60')}>
            Client details are stored in the active account. Phone validation mirrors the backend so invalid WhatsApp
            numbers are rejected before saving.
          </p>
        </form>
      </Modal>

      {/* Client batch create / edit modal */}
      <Modal
        open={batchModalOpen}
        onClose={closeBatchModal}
        title={editingBatch ? 'Edit client batch' : 'New client batch'}
        description="Choose clients to bundle together. Campaigns resolve batch membership at run time."
        size="xl"
        busy={batchSaving}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={closeBatchModal} disabled={batchSaving}>
              Cancel
            </button>
            <button
              type="submit"
              form="client-batch-form"
              className={PRIMARY_BTN}
              disabled={batchSaving || !batchName.trim() || batchMemberIds.length === 0}
            >
              {batchSaving ? <Spinner /> : <Icon name="check" className="h-4 w-4" />}
              {batchSaving ? 'Saving…' : editingBatch ? 'Save batch changes' : 'Create batch'}
            </button>
          </>
        }
      >
        <form id="client-batch-form" onSubmit={saveBatch} className="space-y-4">
          {batchFormError && (
            <InlineBanner tone="error" message={batchFormError} onDismiss={() => setBatchFormError(null)} />
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Batch name" required>
              <input
                className={INPUT}
                data-autofocus
                placeholder="e.g. Testers"
                value={batchName}
                onChange={(event) => setBatchName(event.target.value)}
              />
            </FormField>
            <FormField label="Description" hint="Optional note about how this batch is used.">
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
                value={batchMemberSearch}
                onChange={setBatchMemberSearch}
                placeholder="Search clients by name, number, category or location"
              />
              <div className="flex shrink-0 items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAllMembers}
                  disabled={memberOptions.length === 0}
                  className="font-semibold text-purple-600 hover:underline disabled:opacity-40 dark:text-accent-soft"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setBatchMemberIds([])}
                  disabled={batchMemberIds.length === 0}
                  className="text-slate-500 hover:underline disabled:opacity-40 dark:text-ink-secondary"
                >
                  Clear
                </button>
                <span className={cx('font-semibold tabular-nums', TEXT_SECONDARY)}>{batchMemberIds.length} selected</span>
              </div>
            </div>
            <div className="max-h-[300px] overflow-y-auto p-2">
              {memberOptions.length === 0 ? (
                <div className={cx('px-2 py-6 text-center text-xs', TEXT_MUTED)}>
                  {clients.length === 0 ? 'No clients available yet. Add clients first.' : 'No clients match this search.'}
                </div>
              ) : (
                <div className="space-y-0.5">
                  {memberOptions.map((client) => {
                    const checked = batchMemberIds.includes(client.id);
                    return (
                      <label
                        key={client.id}
                        className={cx(
                          'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-sm transition',
                          checked ? 'bg-cyan-50 dark:bg-cyan-500/10' : 'hover:bg-slate-50 dark:hover:bg-surface-3',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMember(client.id)}
                            className="h-4 w-4 shrink-0 accent-accent"
                          />
                          <span className="min-w-0">
                            <span className={cx('block truncate font-medium', TEXT_PRIMARY)}>{client.name}</span>
                            <span className={cx('block truncate font-mono text-[11px]', TEXT_MUTED)}>
                              {formatPhone(client.number)}
                              {client.location ? ` · ${client.location}` : ''}
                            </span>
                          </span>
                        </span>
                        {client.category && (
                          <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-line/[0.12] dark:bg-surface-2 dark:text-ink-secondary">
                            {client.category}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          {clients.length > 0 && memberOptions.length > 0 && (
            <p className={cx('text-[11px]', TEXT_MUTED)}>
              Showing {memberOptions.length.toLocaleString()} of {clients.length.toLocaleString()} clients.
            </p>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete client?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” will be removed permanently and removed from any client batches. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete client"
        loading={deletingClient}
        onConfirm={() => void confirmDeleteClient()}
        onClose={() => !deletingClient && setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(deleteBatchTarget)}
        title="Delete client batch?"
        description={
          deleteBatchTarget
            ? `“${deleteBatchTarget.name}” will be removed permanently. Campaigns using this batch block deletion until they are updated.`
            : undefined
        }
        confirmLabel="Delete batch"
        loading={deletingBatch}
        onConfirm={() => void confirmDeleteBatch()}
        onClose={() => !deletingBatch && setDeleteBatchTarget(null)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
