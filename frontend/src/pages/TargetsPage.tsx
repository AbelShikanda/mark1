import { useEffect, useState } from 'react';
import { api, getErrorMessage } from '../api';
import ErrorBanner from '../components/ErrorBanner';
import DataTable, { TableToolbar, type DataTableColumn } from '../components/DataTable';
import { useTableFilters } from '../hooks/useTableFilters';
import { useBatches, type Batch } from '../hooks/useBatches';
import { ACTION_BTN_NEUTRAL, BTN_PRIMARY, BTN_SECONDARY, CARD_PAD, INPUT, MUTED, SUBTLE } from '../ui';
import { isValidUrl, normalizeUrl } from '../validation';

type Target = {
  id: number;
  platform: string;
  kind: string;
  name: string;
  external_id: string | null;
  category: string | null;
  location: string | null;
  n: number;
  isPostedProductToday: number;
  link: string | null;
  is_my_group: boolean;
  is_core: boolean;
  failures: number;
  is_active: boolean;
  total_misses: number;
  is_silenced: boolean;
  silenced_at: string | null;
  silence_reason: string | null;
  last_missed_at: string | null;
  last_success_at: string | null;
};

const PLATFORMS = ['whatsapp', 'instagram', 'facebook', 'linkedin', 'x', 'telegram', 'tiktok'];
const KINDS = ['group', 'page', 'profile', 'account', 'channel', 'board'];

const EMPTY = {
  platform: 'whatsapp',
  kind: 'group',
  name: '',
  externalId: '',
  category: '',
  location: '',
  n: '1',
  link: '',
  isMyTarget: false,
  isCore: false,
};

export default function TargetsPage({ platform: activePlatform = 'whatsapp' }: { platform?: string }) {
  const defaultKind = activePlatform === 'whatsapp' ? 'group' : 'page';
  const [targets, setTargets] = useState<Target[]>([]);
  const [platform, setPlatform] = useState(activePlatform);
  const [kind, setKind] = useState(defaultKind);
  const [name, setName] = useState('');
  const [externalId, setExternalId] = useState('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [n, setN] = useState('1');
  const [link, setLink] = useState('');
  const [isMyTarget, setIsMyTarget] = useState(false);
  const [isCore, setIsCore] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<'all' | 'mine' | 'core' | 'inactive' | 'whatsapp' | 'social'>('all');
  const [view, setView] = useState<'targets' | 'batches' | 'silenced'>('targets');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { batches, create: createBatch, update: updateBatch, remove: removeBatchApi } = useBatches('target');
  const [batchName, setBatchName] = useState('');
  const [batchDescription, setBatchDescription] = useState('');
  const [batchTargetIds, setBatchTargetIds] = useState<number[]>([]);
  const [batchSearch, setBatchSearch] = useState('');
  const [editingBatchId, setEditingBatchId] = useState<number | null>(null);
  const [batchSaving, setBatchSaving] = useState(false);
  const [batchBusyId, setBatchBusyId] = useState<number | null>(null);

  const load = async () => {
    try {
      const res = await api.get<Target[]>('/targets');
      setTargets(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const resetForm = () => {
    setPlatform(activePlatform);
    setKind(defaultKind);
    setName(EMPTY.name);
    setExternalId(EMPTY.externalId);
    setCategory(EMPTY.category);
    setLocation(EMPTY.location);
    setN(EMPTY.n);
    setLink(EMPTY.link);
    setIsMyTarget(EMPTY.isMyTarget);
    setIsCore(EMPTY.isCore);
    setEditingId(null);
  };

  const startEdit = (g: Target) => {
    setView('targets');
    setEditingId(g.id);
    setPlatform(g.platform || 'whatsapp');
    setKind(g.kind || 'group');
    setName(g.name);
    setExternalId(g.external_id ?? '');
    setCategory(g.category ?? '');
    setLocation(g.location ?? '');
    setN(String(g.n));
    setLink(g.link ?? '');
    setIsMyTarget(Boolean(g.is_my_group));
    setIsCore(Boolean(g.is_core));
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidUrl(link)) {
      setError('Enter a valid target link, for example https://chat.whatsapp.com/…');
      return;
    }
    setSaving(true);
    const payload = {
      platform: platform.trim().toLowerCase() || 'whatsapp',
      kind: kind.trim().toLowerCase() || 'group',
      name: name.trim(),
      external_id: externalId.trim() || null,
      category: category || null,
      location: location || null,
      n: parseInt(n, 10) || 1,
      link: normalizeUrl(link) || null,
      is_my_group: isMyTarget,
      is_core: isCore,
    };
    try {
      if (editingId) {
        await api.patch(`/targets/${editingId}`, payload);
      } else {
        await api.post('/targets', payload);
      }
      resetForm();
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (group: Target) => {
    if (!window.confirm(`Delete target “${group.name}”? This cannot be undone.`)) return;
    setError(null);
    setBusyId(group.id);
    try {
      await api.delete(`/targets/${group.id}`);
      if (editingId === group.id) resetForm();
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (group: Target) => {
    setError(null);
    setBusyId(group.id);
    try {
      await api.patch(`/targets/${group.id}/active`, { is_active: !group.is_active });
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const unsilence = async (group: Target) => {
    setError(null);
    setBusyId(group.id);
    try {
      await api.post(`/targets/${group.id}/unsilence`);
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const resetBatchForm = () => {
    setBatchName('');
    setBatchDescription('');
    setBatchTargetIds([]);
    setBatchSearch('');
    setEditingBatchId(null);
  };

  const startEditBatch = (batch: Batch) => {
    setView('batches');
    setEditingBatchId(batch.id);
    setBatchName(batch.name);
    setBatchDescription(batch.description ?? '');
    setBatchTargetIds(batch.ids);
    setBatchSearch('');
    setError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleBatchTarget = (id: number) => {
    setBatchTargetIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const saveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!batchName.trim()) {
      setError('Give the target collection a name.');
      return;
    }
    if (batchTargetIds.length === 0) {
      setError('Select at least one target for this collection.');
      return;
    }
    setBatchSaving(true);
    try {
      if (editingBatchId) {
        await updateBatch(editingBatchId, batchName.trim(), batchDescription.trim(), batchTargetIds);
      } else {
        await createBatch(batchName.trim(), batchDescription.trim(), batchTargetIds);
      }
      resetBatchForm();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBatchSaving(false);
    }
  };

  const removeBatch = async (batch: Batch) => {
    if (!window.confirm(`Delete target collection “${batch.name}”? This cannot be undone.`)) return;
    setError(null);
    setBatchBusyId(batch.id);
    try {
      await removeBatchApi(batch.id);
      if (editingBatchId === batch.id) resetBatchForm();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBatchBusyId(null);
    }
  };

  const batchSearchTerm = batchSearch.trim().toLowerCase();
  const batchTargetOptions = targets.filter((g) => {
    if (!batchSearchTerm) return true;
    return [g.name, g.platform, g.kind, g.external_id, g.category, g.location].some((value) =>
      (value ?? '').toLowerCase().includes(batchSearchTerm),
    );
  });

  const selectAllBatchTargets = () => {
    setBatchTargetIds((prev) => Array.from(new Set([...prev, ...batchTargetOptions.map((g) => g.id)])));
  };

  const clearBatchTargets = () => setBatchTargetIds([]);

  const baseTargets = targets.filter((g) => {
    if (filter === 'mine') return Boolean(g.is_my_group);
    if (filter === 'core') return Boolean(g.is_core);
    if (filter === 'inactive') return !g.is_active;
    if (filter === 'whatsapp') return g.platform === 'whatsapp';
    if (filter === 'social') return g.platform !== 'whatsapp';
    return true;
  });
  const silencedTargets = targets.filter((g) => Boolean(g.is_silenced));

  const targetsTable = useTableFilters<Target>(
    baseTargets,
    (g) => [g.name, g.platform, g.kind, g.external_id, g.category, g.location, g.link].filter(Boolean).join(' '),
    [
      { key: 'name', label: 'Name', getValue: (g) => g.name },
      { key: 'platform', label: 'Platform', getValue: (g) => g.platform },
      { key: 'kind', label: 'Kind', getValue: (g) => g.kind },
      { key: 'category', label: 'Category', getValue: (g) => g.category ?? '' },
      { key: 'location', label: 'Location', getValue: (g) => g.location ?? '' },
      {
        key: 'tags',
        label: 'Tags',
        type: 'select',
        options: [
          { value: 'mine', label: 'Mine' },
          { value: 'core', label: 'Core' },
          { value: 'active', label: 'Active' },
          { value: 'disabled', label: 'Disabled' },
          { value: 'silenced', label: 'Silenced' },
        ],
        getValue: (g) =>
          [
            g.is_my_group ? 'mine' : '',
            g.is_core ? 'core' : '',
            g.is_active ? 'active' : 'disabled',
            g.is_silenced ? 'silenced' : '',
          ].filter(Boolean).join(' '),
        match: 'contains',
      },
    ],
  );

  const silencedTable = useTableFilters<Target>(
    silencedTargets,
    (g) => [g.name, g.category, g.location, g.silence_reason].filter(Boolean).join(' '),
    [
      { key: 'name', label: 'Target', getValue: (g) => g.name },
      { key: 'category', label: 'Category', getValue: (g) => g.category ?? '' },
      { key: 'location', label: 'Location', getValue: (g) => g.location ?? '' },
    ],
  );

  const batchesTable = useTableFilters<Batch>(
    batches,
    (batch) => [batch.name, batch.description].filter(Boolean).join(' '),
    [{ key: 'collection', label: 'Collection', getValue: (batch) => batch.name }],
  );

  const targetsColumns: DataTableColumn<Target>[] = [
    {
      key: 'name',
      header: 'Name',
      filter: { type: 'text', placeholder: 'Filter name' },
      cell: (g) => (
        <div>
          <div className="font-medium">{g.name}</div>
          {g.link && <div className="max-w-xs truncate text-xs text-indigo-600 dark:text-indigo-400">{g.link}</div>}
          {g.failures > 0 && <div className="text-xs text-orange-600 dark:text-orange-400">{g.failures} consecutive miss(es)</div>}
          {g.is_silenced && <div className="text-xs text-red-600 dark:text-red-400">Silenced: {g.silence_reason ?? 'too many misses'}</div>}
        </div>
      ),
    },
    {
      key: 'platform',
      header: 'Platform',
      filter: {
        type: 'select',
        placeholder: 'All platforms',
        options: PLATFORMS.map((value) => ({ value, label: value })),
      },
      cellClassName: 'text-xs',
      cell: (g) => (
        <div>
          <div className="font-medium capitalize">{g.platform}</div>
          {g.external_id && <div className="truncate text-slate-400">{g.external_id}</div>}
        </div>
      ),
    },
    {
      key: 'kind',
      header: 'Kind',
      filter: {
        type: 'select',
        placeholder: 'All kinds',
        options: KINDS.map((value) => ({ value, label: value })),
      },
      cellClassName: 'text-xs capitalize text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.kind,
    },
    {
      key: 'category',
      header: 'Category',
      filter: { type: 'text', placeholder: 'Filter category' },
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.category ?? '-',
    },
    {
      key: 'location',
      header: 'Location',
      filter: { type: 'text', placeholder: 'Filter location' },
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.location ?? '-',
    },
    {
      key: 'posted',
      header: 'Posted today / limit',
      cellClassName: 'text-xs',
      cell: (g) => `${g.isPostedProductToday} / ${g.n}`,
    },
    {
      key: 'misses',
      header: 'Misses',
      cellClassName: 'text-xs',
      cell: (g) => (
        <>
          <div>{g.total_misses ?? 0} total</div>
          {g.last_missed_at && <div className={SUBTLE}>last {g.last_missed_at}</div>}
        </>
      ),
    },
    {
      key: 'tags',
      header: 'Tags',
      filter: {
        type: 'select',
        placeholder: 'All tags',
        options: [
          { value: 'mine', label: 'Mine' },
          { value: 'core', label: 'Core' },
          { value: 'active', label: 'Active' },
          { value: 'disabled', label: 'Disabled' },
          { value: 'silenced', label: 'Silenced' },
        ],
      },
      cell: (g) => (
        <div className="flex flex-wrap gap-1">
          {g.is_my_group && <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">Mine</span>}
          {g.is_core && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-950/60 dark:text-amber-200">Core</span>}
          {!g.is_active && <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-200">Disabled</span>}
          {g.is_silenced && <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-200">Silenced</span>}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (g) => (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => startEdit(g)} className={`${ACTION_BTN_NEUTRAL} border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50`}>
            Edit
          </button>
          {g.is_silenced && (
            <button
              onClick={() => unsilence(g)}
              disabled={busyId === g.id}
              className={`${ACTION_BTN_NEUTRAL} border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50`}
            >
              {busyId === g.id ? 'Clearing…' : 'Unsilence'}
            </button>
          )}
          <button
            onClick={() => toggleActive(g)}
            disabled={busyId === g.id}
            className={`${ACTION_BTN_NEUTRAL} border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-[#2a2a2a] dark:text-[#e5e5e5] dark:hover:bg-[#161616]`}
          >
            {g.is_active ? 'Disable' : 'Enable'}
          </button>
          <button
            onClick={() => remove(g)}
            disabled={busyId === g.id}
            className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
          >
            {busyId === g.id ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      ),
    },
  ];

  const silencedColumns: DataTableColumn<Target>[] = [
    {
      key: 'name',
      header: 'Target',
      filter: { type: 'text', placeholder: 'Filter target' },
      cell: (g) => (
        <div>
          <div className="font-medium">{g.name}</div>
          {g.link && <div className="max-w-xs truncate text-xs text-indigo-600 dark:text-indigo-400">{g.link}</div>}
          <div className="text-xs text-red-600 dark:text-red-400">{g.silence_reason ?? 'Too many consecutive misses'}</div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      filter: { type: 'text', placeholder: 'Filter category' },
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.category ?? '-',
    },
    {
      key: 'location',
      header: 'Location',
      filter: { type: 'text', placeholder: 'Filter location' },
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.location ?? '-',
    },
    {
      key: 'misses',
      header: 'Misses',
      cellClassName: 'text-xs',
      cell: (g) => (
        <>
          <div>{g.total_misses ?? 0} total</div>
          <div className="text-orange-600 dark:text-orange-400">{g.failures ?? 0} consecutive</div>
        </>
      ),
    },
    {
      key: 'silenced',
      header: 'Silenced',
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.silenced_at ?? '-',
    },
    {
      key: 'last_success',
      header: 'Last success',
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (g) => g.last_success_at ?? '-',
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (g) => (
        <div className="flex flex-wrap gap-2">
          <button onClick={() => startEdit(g)} className={`${ACTION_BTN_NEUTRAL} border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50`}>
            Edit
          </button>
          <button
            onClick={() => unsilence(g)}
            disabled={busyId === g.id}
            className={`${ACTION_BTN_NEUTRAL} border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50`}
          >
            {busyId === g.id ? 'Clearing…' : 'Unsilence'}
          </button>
          <button
            onClick={() => remove(g)}
            disabled={busyId === g.id}
            className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
          >
            Delete
          </button>
        </div>
      ),
    },
  ];

  const batchColumns: DataTableColumn<Batch>[] = [
    {
      key: 'batch',
      header: 'Collection',
      filter: { type: 'text', placeholder: 'Filter collection' },
      cell: (batch) => (
        <div>
          <div className="font-medium">{batch.name}</div>
          {batch.description && <div className="text-xs text-slate-500 dark:text-[#a3a3a3]">{batch.description}</div>}
        </div>
      ),
    },
    {
      key: 'targets',
      header: 'Targets',
      cellClassName: 'text-xs',
      cell: (batch) => batch.itemCount,
    },
    {
      key: 'campaigns',
      header: 'Used by campaigns',
      cellClassName: 'text-xs',
      cell: (batch) => batch.campaignCount,
    },
    {
      key: 'updated',
      header: 'Updated',
      cellClassName: 'text-xs text-slate-500 dark:text-[#a3a3a3]',
      cell: (batch) => batch.updated_at ?? batch.created_at ?? '—',
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (batch) => (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => startEditBatch(batch)}
            className={`${ACTION_BTN_NEUTRAL} border-indigo-300 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300 dark:hover:bg-indigo-950/50`}
          >
            Edit
          </button>
          <button
            onClick={() => removeBatch(batch)}
            disabled={batchBusyId === batch.id}
            className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
          >
            {batchBusyId === batch.id ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      ),
    },
  ];

  const tabClass = (active: boolean) =>
    `rounded-t border-b-2 px-4 py-2 text-sm font-medium ${
      active
        ? 'border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300'
        : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-[#a3a3a3] dark:hover:text-slate-100'
    }`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Targets</h1>
      <ErrorBanner message={error} onDismiss={() => setError(null)} />

      <div className="sticky top-0 z-20 -mx-4 flex w-[calc(100%+2rem)] gap-1 border-b border-slate-200 bg-gray-50/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 dark:border-[#222] dark:bg-black/90">
        <button type="button" onClick={() => setView('targets')} className={tabClass(view === 'targets')}>
          Targets <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs text-slate-600 dark:bg-[#111] dark:text-[#d4d4d4]">{targets.length}</span>
        </button>
        <button type="button" onClick={() => setView('silenced')} className={tabClass(view === 'silenced')}>
          Silenced <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-200">{silencedTargets.length}</span>
        </button>
        <button type="button" onClick={() => setView('batches')} className={tabClass(view === 'batches')}>
          Collections <span className="ml-1 rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">{batches.length}</span>
        </button>
      </div>

      {view === 'targets' && (
        <>
          <div className={CARD_PAD}>
            <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select className={INPUT} value={platform} onChange={(e) => setPlatform(e.target.value)} aria-label="Target platform">
                {PLATFORMS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <select className={INPUT} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Target kind">
                {KINDS.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <input className={INPUT} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
              <input className={INPUT} placeholder="External ID (optional)" value={externalId} onChange={(e) => setExternalId(e.target.value)} />
              <input className={INPUT} placeholder="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} />
              <input className={INPUT} placeholder="Location / region (optional)" value={location} onChange={(e) => setLocation(e.target.value)} />
              <input className={INPUT} type="number" min="1" placeholder="Posts per day (n)" value={n} onChange={(e) => setN(e.target.value)} />
              <input className={`${INPUT} md:col-span-2`} inputMode="url" placeholder="Target link (optional)" value={link} onChange={(e) => setLink(e.target.value)} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={isMyTarget} onChange={(e) => setIsMyTarget(e.target.checked)} /> My target
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={isCore} onChange={(e) => setIsCore(e.target.checked)} /> Core target
              </label>
              <div className="flex gap-2">
                <button className={BTN_PRIMARY} disabled={saving || !name}>
                  {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add target'}
                </button>
                {editingId && (
                  <button type="button" onClick={resetForm} className={BTN_SECONDARY}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
            <p className={`mt-2 text-xs ${MUTED}`}>
              Targets are publishing destinations for this account. “My targets” with a link are used as link-campaign sources;
              core targets are prioritised as sources and excluded as destinations.
            </p>
            <p className={`mt-2 text-xs ${MUTED}`}>
              The silence threshold and other automation parameters live on the Settings page.
            </p>
          </div>

          <section className="space-y-3">
            <TableToolbar
              search={targetsTable.search}
              onSearch={targetsTable.setSearch}
              placeholder="Search targets by name, category, location, or link…"
              count={targetsTable.count}
              total={targetsTable.total}
              onClear={targetsTable.clearFilters}
              isFiltered={targetsTable.isFiltered}
            >
              <select
                className={`${INPUT} py-2 text-xs`}
                value={filter}
                onChange={(e) => setFilter(e.target.value as typeof filter)}
                aria-label="Target visibility filter"
              >
                <option value="all">All targets</option>
                <option value="whatsapp">WhatsApp targets</option>
                <option value="social">Other platforms</option>
                <option value="mine">My targets</option>
                <option value="core">Core targets</option>
                <option value="inactive">Disabled targets</option>
              </select>
            </TableToolbar>
            <DataTable
              columns={targetsColumns}
              rows={targetsTable.filtered}
              rowKey={(g) => g.id}
              filters={targetsTable.values}
              onFilterChange={targetsTable.setFilter}
              emptyMessage="No targets match the current filters."
              minWidth="760px"
              rowClassName={(g) => (editingId === g.id ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : '')}
            />
          </section>
        </>
      )}

      {view === 'silenced' && (
        <section className="space-y-3">
          <div>
            <h2 className="text-xl font-bold">Silenced targets</h2>
            <p className={`mt-1 text-xs ${MUTED}`}>
              Targets are silenced after repeated consecutive misses and are skipped by campaigns until you clear them.
              Clearing a target resets its consecutive miss count so it becomes eligible again.
            </p>
          </div>

          <TableToolbar
            search={silencedTable.search}
            onSearch={silencedTable.setSearch}
            placeholder="Search silenced targets…"
            count={silencedTable.count}
            total={silencedTable.total}
            onClear={silencedTable.clearFilters}
            isFiltered={silencedTable.isFiltered}
          />
          <DataTable
            columns={silencedColumns}
            rows={silencedTable.filtered}
            rowKey={(g) => g.id}
            filters={silencedTable.values}
            onFilterChange={silencedTable.setFilter}
            emptyMessage="No targets are silenced."
            minWidth="760px"
          />
        </section>
      )}

      {view === 'batches' && (
        <div className="w-full space-y-4">
          <div>
            <h2 className="text-xl font-bold">Target collections</h2>
            <p className={`mt-1 text-xs ${MUTED}`}>
              Reusable, live-linked groups of targets. A campaign that uses a collection always resolves its targets at
              run time, so editing the collection changes every campaign that references it on its next run.
            </p>
          </div>

          <form onSubmit={saveBatch} className={`${CARD_PAD} space-y-3`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                className={INPUT}
                placeholder="Collection name"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
              />
              <input
                className={INPUT}
                placeholder="Description (optional)"
                value={batchDescription}
                onChange={(e) => setBatchDescription(e.target.value)}
              />
            </div>

            <div className={`flex flex-wrap items-center gap-2 text-xs ${MUTED}`}>
              <input
                className={`${INPUT} min-w-[220px] flex-1`}
                placeholder="Search targets by name, category or location"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
              />
              <button type="button" className="text-indigo-600 hover:underline dark:text-indigo-400" onClick={selectAllBatchTargets}>
                Select all
              </button>
              <button type="button" className="text-slate-500 hover:underline dark:text-[#a3a3a3]" onClick={clearBatchTargets}>
                Clear
              </button>
              <span className="font-medium text-slate-700 dark:text-[#e5e5e5]">{batchTargetIds.length} selected</span>
            </div>

            <div className="max-h-64 overflow-y-auto rounded border border-slate-200 p-2 dark:border-[#222]">
              {batchTargetOptions.length === 0 && (
                <div className="p-2 text-xs text-slate-400 dark:text-[#737373]">No targets match this search.</div>
              )}
              {batchTargetOptions.map((g) => (
                <label key={g.id} className="flex items-center justify-between gap-2 rounded px-1 py-1 text-sm hover:bg-slate-50 dark:hover:bg-[#161616]">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={batchTargetIds.includes(g.id)}
                      onChange={() => toggleBatchTarget(g.id)}
                    />
                    <span>{g.name}</span>
                  </span>
                  <span className="flex flex-wrap justify-end gap-1">
                    {g.is_core && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-950/60 dark:text-amber-200">Core</span>}
                    {g.is_active ? (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200">Active</span>
                    ) : (
                      <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700 dark:bg-red-950/60 dark:text-red-200">Disabled</span>
                    )}
                  </span>
                </label>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                className={BTN_PRIMARY}
                disabled={batchSaving || !batchName.trim() || batchTargetIds.length === 0}
              >
                {batchSaving ? 'Saving…' : editingBatchId ? 'Save collection changes' : 'Create collection'}
              </button>
              {editingBatchId && (
                <button type="button" onClick={resetBatchForm} className={BTN_SECONDARY}>
                  Cancel
                </button>
              )}
            </div>
          </form>

          <TableToolbar
            search={batchesTable.search}
            onSearch={batchesTable.setSearch}
            placeholder="Search collections…"
            count={batchesTable.count}
            total={batchesTable.total}
            onClear={batchesTable.clearFilters}
            isFiltered={batchesTable.isFiltered}
          />
          <DataTable
            columns={batchColumns}
            rows={batchesTable.filtered}
            rowKey={(batch) => batch.id}
            filters={batchesTable.values}
            onFilterChange={batchesTable.setFilter}
            emptyMessage="No target collections yet."
            minWidth="620px"
            maxHeight="max-h-[55vh]"
            rowClassName={(batch) => (editingBatchId === batch.id ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : '')}
          />
        </div>
      )}
    </div>
  );
}
