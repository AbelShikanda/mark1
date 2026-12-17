import { useEffect, useMemo, useRef, useState } from 'react';
import { api, getErrorMessage } from '../api';
import {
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
  type IconName,
} from './accounts/ui';
import {
  CrmHero,
  FILTER_SELECT,
  FormField,
  HeroPill,
  StatCard,
  Toast,
  useToast,
} from './crm/crmUi';
import { copyText, formatNumber, formatWallClockDateTime, resolveMediaUrl } from './crm/crmShared';

type FeedbackType = 'bug' | 'improvement' | 'other';
type FeedbackSeverity = 'low' | 'medium' | 'high' | 'critical';
type FeedbackStatus = 'new' | 'triaged' | 'done';

type FeedbackEntry = {
  id: number;
  type: FeedbackType;
  severity: FeedbackSeverity;
  title: string;
  description: string;
  steps: string | null;
  expected: string | null;
  actual: string | null;
  recommended: string | null;
  triage: string | null;
  screenshots: string[];
  status: FeedbackStatus;
  created_at: string | null;
};

const TRIAGE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'accepted', label: 'Triaged — Accepted (queued)' },
  { value: 'needs-info', label: 'Needs information' },
  { value: 'duplicate', label: 'Duplicate' },
  { value: 'wontfix', label: "Won't fix" },
  { value: 'not-a-bug', label: 'Not a bug' },
];

const TRIAGE_LABELS: Record<string, string> = Object.fromEntries(
  TRIAGE_OPTIONS.map((option) => [option.value, option.label]),
);

const TYPE_LABEL: Record<FeedbackType, string> = {
  bug: 'Bug',
  improvement: 'Improvement',
  other: 'Other',
};

const TYPE_META: Record<FeedbackType, { chip: string; icon: IconName }> = {
  bug: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    icon: 'shieldAlert',
  },
  improvement: {
    chip: 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
    icon: 'zap',
  },
  other: {
    chip: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    icon: 'messageQuestion',
  },
};

const SEVERITY_META: Record<FeedbackSeverity, { chip: string; dot: string }> = {
  critical: {
    chip: 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
  high: {
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  medium: {
    chip: 'border-sky-300 bg-sky-50 text-sky-700 dark:border-sky-500/25 dark:bg-sky-500/10 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  low: {
    chip: 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-500/25 dark:bg-slate-500/10 dark:text-slate-300',
    dot: 'bg-slate-400',
  },
};

const STATUS_META: Record<FeedbackStatus, { label: string; chip: string; dot: string }> = {
  new: {
    label: 'New',
    chip: 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/10 dark:text-blue-300',
    dot: 'bg-blue-500',
  },
  triaged: {
    label: 'Triaged',
    chip: 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  done: {
    label: 'Done',
    chip: 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
};

const SEVERITY_RANK: Record<FeedbackSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const STATUS_RANK: Record<FeedbackStatus, number> = { new: 0, triaged: 1, done: 2 };
const TYPE_RANK: Record<FeedbackType, number> = { bug: 0, improvement: 1, other: 2 };
const TRIAGE_RANK: Record<string, number> = Object.fromEntries(
  TRIAGE_OPTIONS.map((option, index) => [option.value, index]),
);

const TRIAGE_SELECT =
  'rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-700 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/30 disabled:cursor-not-allowed disabled:opacity-50 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300';

/** Build a markdown issue from a feedback entry, ready to paste anywhere. */
function buildMarkdown(entry: FeedbackEntry): string {
  const kind = TYPE_LABEL[entry.type].toUpperCase();
  const shots = entry.screenshots ?? [];
  const screenshots = shots.length
    ? shots.map((src, index) => `- ![screenshot-${index + 1}](${src})`).join('\n')
    : '_none_';
  return [
    `## [${kind}] ${entry.title}`,
    '',
    `**Feedback ID:** #${entry.id}`,
    `**Severity:** ${entry.severity}`,
    `**Status:** ${entry.status}`,
    ...(entry.triage?.trim() ? [`**Triage:** ${TRIAGE_LABELS[entry.triage] ?? entry.triage}`] : []),
    `**Environment:** Marketing Bot v0.3.0 · Windows · submitted ${entry.created_at ?? 'unknown'}`,
    '',
    '### Description',
    entry.description,
    '',
    '### Steps to reproduce',
    entry.steps?.trim() ? entry.steps : '_not provided_',
    '',
    '### Expected',
    entry.expected?.trim() ? entry.expected : '_not provided_',
    '',
    '### Actual',
    entry.actual?.trim() ? entry.actual : '_not provided_',
    '',
    '### Recommended',
    entry.recommended?.trim() ? entry.recommended : '_not provided_',
    '',
    '### Evidence',
    screenshots,
  ].join('\n');
}

export default function FeedbackPage() {
  const [entries, setEntries] = useState<FeedbackEntry[]>([]);
  const [filter, setFilter] = useState<'all' | FeedbackStatus>('all');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'severity' | 'status' | 'triage' | 'type'>('newest');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [type, setType] = useState<FeedbackType>('bug');
  const [severity, setSeverity] = useState<FeedbackSeverity>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [steps, setSteps] = useState('');
  const [expected, setExpected] = useState('');
  const [actual, setActual] = useState('');
  const [recommended, setRecommended] = useState('');
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<FeedbackEntry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { notice, showNotice, dismissNotice } = useToast();

  const formRef = useRef<HTMLDivElement | null>(null);
  const copiedTimer = useRef<number | null>(null);
  const collapsedInitRef = useRef(false);

  // Done items collapse by default; user can still expand them.
  useEffect(() => {
    if (collapsedInitRef.current) return;
    if (entries.length === 0) return;
    setCollapsed(new Set(entries.filter((entry) => entry.status === 'done').map((entry) => entry.id)));
    collapsedInitRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  const load = async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    if (mode === 'initial') setLoading(true);
    if (mode === 'refresh') setRefreshing(true);
    try {
      const res = await api.get<FeedbackEntry[]>('/feedback');
      setEntries(
        (Array.isArray(res.data) ? res.data : []).map((entry) => ({
          ...entry,
          screenshots: Array.isArray(entry.screenshots) ? entry.screenshots : [],
        })),
      );
      setError(null);
      if (mode === 'refresh') showNotice('Feedback refreshed.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      if (mode === 'initial') setLoading(false);
      if (mode === 'refresh') setRefreshing(false);
    }
  };

  useEffect(() => {
    void load('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(
    () => ({
      total: entries.length,
      new: entries.filter((entry) => entry.status === 'new').length,
      triaged: entries.filter((entry) => entry.status === 'triaged').length,
      done: entries.filter((entry) => entry.status === 'done').length,
    }),
    [entries],
  );

  const filtered = useMemo(() => {
    const base = filter === 'all' ? [...entries] : entries.filter((entry) => entry.status === filter);
    const sorted = [...base];
    switch (sort) {
      case 'oldest':
        sorted.sort((a, b) => a.id - b.id);
        break;
      case 'severity':
        sorted.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.id - a.id);
        break;
      case 'status':
        sorted.sort((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.id - a.id);
        break;
      case 'triage':
        sorted.sort(
          (a, b) => (TRIAGE_RANK[a.triage ?? ''] ?? 99) - (TRIAGE_RANK[b.triage ?? ''] ?? 99) || b.id - a.id,
        );
        break;
      case 'type':
        sorted.sort((a, b) => TYPE_RANK[a.type] - TYPE_RANK[b.type] || b.id - a.id);
        break;
      default:
        sorted.sort((a, b) => b.id - a.id);
    }
    // Done items always sink to the bottom unless the user is filtering to them.
    if (filter !== 'done') {
      sorted.sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0));
    }
    return sorted;
  }, [entries, filter, sort]);

  const resetForm = () => {
    setEditingId(null);
    setType('bug');
    setSeverity('medium');
    setTitle('');
    setDescription('');
    setSteps('');
    setExpected('');
    setActual('');
    setRecommended('');
    setScreenshots([]);
    setFormError(null);
  };

  const startEdit = (entry: FeedbackEntry) => {
    setEditingId(entry.id);
    setType(entry.type);
    setSeverity(entry.severity);
    setTitle(entry.title);
    setDescription(entry.description);
    setSteps(entry.steps ?? '');
    setExpected(entry.expected ?? '');
    setActual(entry.actual ?? '');
    setRecommended(entry.recommended ?? '');
    setScreenshots([...(entry.screenshots ?? [])]);
    setError(null);
    setFormError(null);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const uploadScreenshots = async (files: File[]) => {
    if (files.length === 0) return;
    setUploading(true);
    setFormError(null);
    try {
      for (const file of files) {
        const body = new FormData();
        body.append('file', file);
        const res = await api.post<{ media_url: string }>('/feedback/screenshot', body);
        const url = res.data?.media_url;
        if (!url) throw new Error('Upload failed: the server did not return a URL.');
        setScreenshots((prev) => [...prev, url]);
      }
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setError(null);
    if (!title.trim() || !description.trim()) {
      setFormError('Title and description are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        type,
        severity,
        title: title.trim(),
        description: description.trim(),
        steps: steps.trim() || null,
        expected: expected.trim() || null,
        actual: actual.trim() || null,
        recommended: recommended.trim() || null,
        screenshots,
      };
      if (editingId !== null) {
        await api.put(`/feedback/${editingId}`, payload);
        showNotice(`Feedback #${editingId} updated.`);
      } else {
        await api.post('/feedback', payload);
        showNotice('Feedback submitted. Thank you — it will be attached to the next fix round.');
      }
      resetForm();
      await load('silent');
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (entry: FeedbackEntry, status: FeedbackStatus, triage?: string) => {
    setBusyId(entry.id);
    setError(null);
    try {
      const payload: Record<string, unknown> = { status };
      if (triage !== undefined) payload.triage = triage;
      await api.patch(`/feedback/${entry.id}`, payload);
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? { ...item, status, triage: status === 'new' ? null : triage ?? item.triage }
            : item,
        ),
      );
      setCollapsed((prev) => {
        const next = new Set(prev);
        if (status === 'done') next.add(entry.id);
        else next.delete(entry.id);
        return next;
      });
      if (status === 'done') showNotice('Feedback marked done.');
      else if (status === 'triaged') showNotice('Feedback marked triaged.');
      else showNotice('Feedback reopened.');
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
      const deletedId = deleteTarget.id;
      await api.delete(`/feedback/${deletedId}`);
      setEntries((prev) => prev.filter((item) => item.id !== deletedId));
      if (editingId === deletedId) resetForm();
      setDeleteTarget(null);
      showNotice(`Feedback #${deletedId} deleted.`);
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
      setBusyId(null);
    }
  };

  const copyMarkdown = async (entry: FeedbackEntry) => {
    const markdown = buildMarkdown(entry);
    try {
      await copyText(markdown);
    } catch {
      setError('Could not copy automatically. Try again or copy from the expanded item.');
      return;
    }
    if (copiedTimer.current !== null) window.clearTimeout(copiedTimer.current);
    setCopiedId(entry.id);
    showNotice('Markdown issue copied to the clipboard.');
    copiedTimer.current = window.setTimeout(() => {
      setCopiedId((current) => (current === entry.id ? null : current));
    }, 2000);
  };

  const toggleCollapsed = (id: number) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filters: Array<{ key: 'all' | FeedbackStatus; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.total },
    { key: 'new', label: 'New', count: counts.new },
    { key: 'triaged', label: 'Triaged', count: counts.triaged },
    { key: 'done', label: 'Done', count: counts.done },
  ];

  return (
    <div className="space-y-5 pb-10">
      <CrmHero
        eyebrow="Quality workspace"
        title="Feedback"
        description="Report bugs or suggest improvements, triage submitted items and copy any entry as ready-to-paste Markdown."
        icon="messageQuestion"
        accent="amber"
        badges={
          <>
            <HeroPill icon="messageCircle" label="New" value={loading ? '—' : counts.new} accent="blue" />
            <HeroPill icon="alert" label="Triaged" value={loading ? '—' : counts.triaged} accent="amber" />
            <HeroPill icon="checkCircle" label="Done" value={loading ? '—' : counts.done} accent="emerald" />
          </>
        }
        actions={
          <button
            type="button"
            onClick={() => void load('refresh')}
            disabled={loading || refreshing}
            className={SECONDARY_BTN}
          >
            {refreshing ? <Spinner /> : <Icon name="refresh" className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}

      <section aria-label="Feedback summary" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total feedback"
          value={counts.total}
          caption="Items submitted in this account"
          icon="messageQuestion"
          accent="purple"
          loading={loading}
          active={filter === 'all'}
          onClick={() => setFilter('all')}
        />
        <StatCard
          label="New"
          value={counts.new}
          caption="Waiting for triage or action"
          icon="messageCircle"
          accent="blue"
          loading={loading}
          active={filter === 'new'}
          onClick={() => setFilter('new')}
        />
        <StatCard
          label="Triaged"
          value={counts.triaged}
          caption="Reviewed with a triage outcome"
          icon="alert"
          accent="amber"
          loading={loading}
          active={filter === 'triaged'}
          onClick={() => setFilter('triaged')}
        />
        <StatCard
          label="Done"
          value={counts.done}
          caption="Closed items, collapsed by default"
          icon="checkCircle"
          accent="emerald"
          loading={loading}
          active={filter === 'done'}
          onClick={() => setFilter('done')}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Submission / edit form */}
        <div ref={formRef}>
          <div className={cx(SURFACE, 'relative overflow-hidden p-4 sm:p-5')}>
            <div
              aria-hidden
              className="pointer-events-none absolute -right-14 -top-20 h-44 w-44 rounded-full bg-amber-500/10 blur-3xl"
            />
            <div className="relative flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-600 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                  <Icon name={editingId !== null ? 'edit' : 'messageQuestion'} className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>
                      {editingId !== null ? `Edit feedback #${editingId}` : 'New feedback'}
                    </h2>
                    {editingId !== null && (
                      <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                        Editing
                      </span>
                    )}
                  </div>
                  <p className={cx('mt-1 text-xs leading-relaxed', TEXT_MUTED)}>
                    {editingId !== null
                      ? 'Update the details below, then save your changes.'
                      : 'Describe the bug or improvement. Steps, expected and actual results help future triage.'}
                  </p>
                </div>
              </div>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 dark:text-ink-secondary dark:hover:bg-surface-3"
                >
                  <Icon name="close" className="h-3.5 w-3.5" />
                  Cancel edit
                </button>
              )}
            </div>

            <form onSubmit={save} className="relative mt-4 space-y-3.5">
              {formError && <InlineBanner tone="error" message={formError} onDismiss={() => setFormError(null)} />}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Type" required>
                  <select
                    className={cx(INPUT, 'w-full')}
                    value={type}
                    onChange={(event) => setType(event.target.value as FeedbackType)}
                  >
                    <option value="bug">Bug</option>
                    <option value="improvement">Improvement</option>
                    <option value="other">Other</option>
                  </select>
                </FormField>
                <FormField label="Severity" required>
                  <select
                    className={cx(INPUT, 'w-full')}
                    value={severity}
                    onChange={(event) => setSeverity(event.target.value as FeedbackSeverity)}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </FormField>
              </div>

              <FormField label="Title" required>
                <input
                  className={cx(INPUT, 'w-full')}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Short summary of the problem or idea"
                />
              </FormField>

              <FormField label="Description" required>
                <textarea
                  className={cx(INPUT, 'min-h-[110px] w-full resize-y')}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What is happening, and what do you see?"
                />
              </FormField>

              <FormField label="Steps to reproduce" hint="Optional, but helps reproduce the issue.">
                <textarea
                  className={cx(INPUT, 'min-h-[84px] w-full resize-y font-mono text-[13px]')}
                  value={steps}
                  onChange={(event) => setSteps(event.target.value)}
                  placeholder={'1. Open the Groups page\n2. Click Unsilence\n3. ...'}
                />
              </FormField>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Expected">
                  <textarea
                    className={cx(INPUT, 'min-h-[72px] w-full resize-y')}
                    value={expected}
                    onChange={(event) => setExpected(event.target.value)}
                    placeholder="What should happen"
                  />
                </FormField>
                <FormField label="Actual">
                  <textarea
                    className={cx(INPUT, 'min-h-[72px] w-full resize-y')}
                    value={actual}
                    onChange={(event) => setActual(event.target.value)}
                    placeholder="What actually happened"
                  />
                </FormField>
              </div>

              <FormField label="Recommended solution">
                <textarea
                  className={cx(INPUT, 'min-h-[72px] w-full resize-y')}
                  value={recommended}
                  onChange={(event) => setRecommended(event.target.value)}
                  placeholder="What do you think should be done instead?"
                />
              </FormField>

              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-line/[0.12] dark:bg-surface-2/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className={cx('text-xs font-semibold', TEXT_SECONDARY)}>Screenshots</div>
                    <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                      Optional. PNG, JPG, GIF, WEBP or BMP, up to 8 MB each.
                    </div>
                  </div>
                  <input
                    id="feedback-screenshot-input"
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    className="peer sr-only"
                    onChange={(event) => {
                      const files = Array.from(event.target.files ?? []);
                      event.target.value = '';
                      void uploadScreenshots(files);
                    }}
                  />
                  <label
                    htmlFor="feedback-screenshot-input"
                    className={cx(
                      SECONDARY_BTN,
                      'cursor-pointer px-3 py-1.5 text-xs peer-focus-visible:ring-2 peer-focus-visible:ring-accent/50',
                      uploading && 'pointer-events-none opacity-50',
                    )}
                  >
                    {uploading ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="upload" className="h-3.5 w-3.5" />}
                    {uploading ? 'Uploading…' : 'Add screenshots'}
                  </label>
                </div>
                {screenshots.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {screenshots.map((src) => (
                      <span key={src} className="relative inline-block">
                        <a href={resolveMediaUrl(src)} target="_blank" rel="noreferrer">
                          <img
                            src={resolveMediaUrl(src)}
                            alt="feedback screenshot"
                            className="h-16 w-16 rounded-lg border border-slate-200 object-cover dark:border-line/[0.16]"
                          />
                        </a>
                        <button
                          type="button"
                          onClick={() => setScreenshots((prev) => prev.filter((item) => item !== src))}
                          title="Remove screenshot"
                          aria-label="Remove screenshot"
                          className="absolute -right-2 -top-2 inline-flex h-5 w-5 items-center justify-center rounded-full border border-white bg-slate-800 text-white shadow-sm transition hover:bg-rose-600 dark:border-surface-2"
                        >
                          <Icon name="close" className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving || uploading}
                className={cx(PRIMARY_BTN, 'w-full justify-center py-2.5 text-sm')}
              >
                {saving ? (
                  <Spinner />
                ) : (
                  <Icon name={editingId !== null ? 'check' : 'send'} className="h-4 w-4" />
                )}
                {saving
                  ? editingId !== null
                    ? 'Saving…'
                    : 'Submitting…'
                  : uploading
                    ? 'Uploading screenshots…'
                    : editingId !== null
                      ? 'Save changes'
                      : 'Submit feedback'}
              </button>
            </form>
          </div>
        </div>

        {/* Submitted items */}
        <section className={cx(SURFACE, 'flex min-w-0 flex-col p-4 sm:p-5')} aria-label="Submitted feedback">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-purple-500/25 dark:bg-purple-500/10 dark:text-purple-300">
                <Icon name="fileText" className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Submitted feedback</h2>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary">
                    {formatNumber(filtered.length)} of {formatNumber(entries.length)}
                  </span>
                </div>
                <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                  Done items collapse by default; expand any card to see full details and actions.
                </p>
              </div>
            </div>
            <select
              className={FILTER_SELECT}
              value={sort}
              onChange={(event) => setSort(event.target.value as typeof sort)}
              aria-label="Sort feedback"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="severity">Severity (critical → low)</option>
              <option value="status">Status (new → done)</option>
              <option value="triage">Triage (accepted → not-a-bug)</option>
              <option value="type">Type (bug → improvement → other)</option>
            </select>
          </div>

          <div
            className="mt-3 inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-1 dark:border-line/[0.12] dark:bg-surface-2/60"
            role="group"
            aria-label="Filter by status"
          >
            {filters.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFilter(item.key)}
                  aria-pressed={active}
                  className={cx(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50',
                    active
                      ? 'bg-gradient-to-r from-accent to-accent-strong text-white shadow-[0_8px_20px_-12px_rgb(var(--accent-rgb)/0.9)]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong',
                  )}
                >
                  {item.label}
                  <span
                    className={cx(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/70 text-slate-600 dark:bg-surface-3 dark:text-ink-secondary',
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 space-y-2.5 xl:max-h-[72vh] xl:overflow-y-auto xl:pr-1">
            {loading ? (
              Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-line/[0.12] dark:bg-surface-2"
                >
                  <div className="flex gap-2">
                    <Skeleton className="h-5 w-10 rounded-full" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <Skeleton className="mt-3 h-4 w-3/4" />
                  <Skeleton className="mt-2 h-3 w-1/3" />
                </div>
              ))
            ) : filtered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 dark:border-line/[0.2]">
                <EmptyState
                  icon={entries.length === 0 ? 'messageQuestion' : 'search'}
                  title={entries.length === 0 ? 'No feedback submitted yet' : 'Nothing in this status view'}
                  description={
                    entries.length === 0
                      ? 'Use the form to report a bug or suggest an improvement.'
                      : 'Try another status filter, or submit a new item using the form.'
                  }
                  action={
                    entries.length > 0 ? (
                      <button type="button" className={SECONDARY_BTN} onClick={() => setFilter('all')}>
                        <Icon name="close" className="h-4 w-4" />
                        Show all feedback
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              filtered.map((entry) => {
                const isCollapsed = collapsed.has(entry.id);
                const busy = busyId === entry.id;
                const typeMeta = TYPE_META[entry.type] ?? TYPE_META.other;
                const severityMeta = SEVERITY_META[entry.severity] ?? SEVERITY_META.medium;
                const statusMeta = STATUS_META[entry.status] ?? STATUS_META.new;
                return (
                  <article
                    key={entry.id}
                    className={cx(
                      'rounded-2xl border bg-white p-3.5 shadow-sm transition-colors dark:bg-surface-2',
                      editingId === entry.id
                        ? 'border-amber-400/70 dark:border-amber-500/40'
                        : 'border-slate-200 hover:border-slate-300 dark:border-line/[0.12] dark:hover:border-line/[0.22]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCollapsed(entry.id)}
                      className="flex w-full items-start justify-between gap-3 rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                      aria-expanded={!isCollapsed}
                    >
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary">
                            #{entry.id}
                          </span>
                          <span
                            className={cx(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                              typeMeta.chip,
                            )}
                          >
                            <Icon name={typeMeta.icon} className="h-2.5 w-2.5" />
                            {TYPE_LABEL[entry.type] ?? entry.type}
                          </span>
                          <span
                            className={cx(
                              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                              severityMeta.chip,
                            )}
                          >
                            <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', severityMeta.dot)} />
                            {entry.severity}
                          </span>
                          <span
                            className={cx(
                              'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                              statusMeta.chip,
                            )}
                          >
                            <span aria-hidden className={cx('h-1.5 w-1.5 rounded-full', statusMeta.dot)} />
                            {statusMeta.label}
                          </span>
                          {entry.triage && (
                            <span className="rounded-full border border-amber-200 bg-amber-50/70 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
                              {TRIAGE_LABELS[entry.triage] ?? entry.triage}
                            </span>
                          )}
                        </span>
                        <span className={cx('mt-2 block text-sm font-semibold leading-snug', TEXT_PRIMARY)}>
                          {entry.title}
                        </span>
                        <span className={cx('mt-1 block text-[11px]', TEXT_MUTED)} title={entry.created_at ?? undefined}>
                          {entry.created_at ? formatWallClockDateTime(entry.created_at) : 'Unknown time'}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {busy && <Spinner className="h-3.5 w-3.5 text-accent dark:text-accent-soft" />}
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 dark:border-line/[0.14] dark:bg-surface-3 dark:text-ink-secondary">
                          <Icon name={isCollapsed ? 'chevronDown' : 'chevronUp'} className="h-4 w-4" />
                        </span>
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
                        <p className={cx('whitespace-pre-wrap break-words text-xs leading-relaxed', TEXT_SECONDARY)}>
                          {entry.description}
                        </p>

                        {(entry.steps?.trim() ||
                          entry.expected?.trim() ||
                          entry.actual?.trim() ||
                          entry.recommended?.trim()) && (
                          <div className="mt-3 space-y-2">
                            {entry.steps?.trim() && (
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-1/60">
                                <div className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                                  Steps to reproduce
                                </div>
                                <p
                                  className={cx(
                                    'mt-1 whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed',
                                    TEXT_SECONDARY,
                                  )}
                                >
                                  {entry.steps}
                                </p>
                              </div>
                            )}
                            {(entry.expected?.trim() || entry.actual?.trim()) && (
                              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {entry.expected?.trim() && (
                                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-1/60">
                                    <div className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                                      Expected
                                    </div>
                                    <p className={cx('mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed', TEXT_SECONDARY)}>
                                      {entry.expected}
                                    </p>
                                  </div>
                                )}
                                {entry.actual?.trim() && (
                                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-1/60">
                                    <div className={cx('text-[10px] font-bold uppercase tracking-wider', TEXT_MUTED)}>
                                      Actual
                                    </div>
                                    <p className={cx('mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed', TEXT_SECONDARY)}>
                                      {entry.actual}
                                    </p>
                                  </div>
                                )}
                              </div>
                            )}
                            {entry.recommended?.trim() && (
                              <div className="rounded-xl border border-purple-200/70 bg-purple-50/50 p-3 dark:border-purple-500/20 dark:bg-purple-500/10">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-300">
                                  Recommended
                                </div>
                                <p className={cx('mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed', TEXT_SECONDARY)}>
                                  {entry.recommended}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        {(entry.screenshots?.length ?? 0) > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {entry.screenshots.map((src) => (
                              <a key={src} href={resolveMediaUrl(src)} target="_blank" rel="noreferrer">
                                <img
                                  src={resolveMediaUrl(src)}
                                  alt={`Attachment for feedback #${entry.id}`}
                                  className="h-16 w-16 rounded-lg border border-slate-200 object-cover transition hover:opacity-90 dark:border-line/[0.16]"
                                />
                              </a>
                            ))}
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 dark:border-line/[0.08]">
                          <button
                            type="button"
                            onClick={() => void copyMarkdown(entry)}
                            className={cx(
                              SECONDARY_BTN,
                              'px-2.5 py-1.5 text-xs',
                              copiedId === entry.id &&
                                'border-emerald-300 text-emerald-700 dark:border-emerald-500/30 dark:text-emerald-300',
                            )}
                          >
                            <Icon name={copiedId === entry.id ? 'check' : 'copy'} className="h-3.5 w-3.5" />
                            {copiedId === entry.id ? 'Copied' : 'Copy as Markdown'}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(entry)}
                            disabled={busy}
                            className={cx(SECONDARY_BTN, 'px-2.5 py-1.5 text-xs')}
                          >
                            <Icon name="edit" className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          {entry.status !== 'triaged' && (
                            <select
                              value=""
                              disabled={busy}
                              onChange={(event) => {
                                const value = event.target.value;
                                if (value) void setStatus(entry, 'triaged', value);
                              }}
                              aria-label="Set triage outcome"
                              className={TRIAGE_SELECT}
                            >
                              <option value="">Mark triaged…</option>
                              {TRIAGE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          )}
                          {entry.status !== 'done' && (
                            <button
                              type="button"
                              onClick={() => void setStatus(entry, 'done')}
                              disabled={busy}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:cursor-not-allowed disabled:opacity-50 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                            >
                              <Icon name="checkCircle" className="h-3.5 w-3.5" />
                              Mark done
                            </button>
                          )}
                          {entry.status !== 'new' && (
                            <button
                              type="button"
                              onClick={() => void setStatus(entry, 'new')}
                              disabled={busy}
                              className={cx(SECONDARY_BTN, 'px-2.5 py-1.5 text-xs')}
                            >
                              <Icon name="refresh" className="h-3.5 w-3.5" />
                              Reopen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(entry)}
                            disabled={busy}
                            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/60 disabled:opacity-40 dark:text-rose-300 dark:hover:bg-rose-500/10"
                          >
                            <Icon name="trash" className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete feedback?"
        description={
          deleteTarget
            ? `Feedback #${deleteTarget.id} “${deleteTarget.title}” will be removed permanently. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete feedback"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => !deleting && setDeleteTarget(null)}
      />

      <Toast notice={notice} onClose={dismissNotice} />
    </div>
  );
}
