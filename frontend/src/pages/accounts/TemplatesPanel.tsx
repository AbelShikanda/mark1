import { useMemo, useState, type FormEvent } from 'react';
import type { AccountInfo, WorkspaceTemplateInfo } from '../../scope';
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  EnvironmentBadge,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
  NESTED,
  PlatformAvatar,
  PRIMARY_BTN,
  SECONDARY_BTN,
  SectionHeader,
  Spinner,
  SURFACE,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
  formatDate,
} from './ui';

type Props = {
  templates: WorkspaceTemplateInfo[];
  activeWorkspaceName: string | null;
  activeAccount: AccountInfo | null;
  loading: boolean;
  isPending: (key: string) => boolean;
  error: string | null;
  onClearError: () => void;
  onCreate: (name: string, kind: 'product' | 'campaign') => Promise<boolean>;
  onClone: (template: WorkspaceTemplateInfo, accountId: number) => Promise<boolean>;
  onDelete: (template: WorkspaceTemplateInfo) => Promise<boolean>;
};

function TemplateIcon({ kind }: { kind: 'product' | 'campaign' }) {
  const product = kind === 'product';
  return (
    <span
      className={cx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border',
        product
          ? 'border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/30 dark:bg-accent/15 dark:text-accent-soft'
          : 'border-cyan-200 bg-cyan-50 text-cyan-600 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
      )}
    >
      <Icon name={product ? 'package' : 'megaphone'} className="h-5 w-5" />
    </span>
  );
}

function TemplateKindBadge({ kind }: { kind: string }) {
  const product = kind === 'product';
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide',
        product
          ? 'border-purple-300 bg-purple-50 text-purple-700 dark:border-accent/35 dark:bg-accent/10 dark:text-accent-pale'
          : 'border-cyan-300 bg-cyan-50 text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300',
      )}
    >
      <Icon name={product ? 'package' : 'megaphone'} className="h-3.5 w-3.5" />
      {product ? 'Products' : 'Campaigns'}
    </span>
  );
}

function parseTime(value?: string | null): number {
  if (!value) return 0;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const t = new Date(normalized).getTime();
  return Number.isNaN(t) ? 0 : t;
}

const FILTER_SELECT = `${INPUT} w-auto min-w-[130px] py-2 text-xs`;

export default function TemplatesPanel({
  templates,
  activeWorkspaceName,
  activeAccount,
  loading,
  isPending,
  error,
  onClearError,
  onCreate,
  onClone,
  onDelete,
}: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateKind, setTemplateKind] = useState<'product' | 'campaign'>('product');

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState('');
  const [sort, setSort] = useState('newest');

  const [cloneTarget, setCloneTarget] = useState<WorkspaceTemplateInfo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceTemplateInfo | null>(null);

  const creating = isPending('tpl:create');
  const hasFilters = Boolean(search.trim() || kindFilter);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = templates.filter((template) => {
      if (q && !template.name.toLowerCase().includes(q)) return false;
      if (kindFilter && template.kind !== kindFilter) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'name-asc') return a.name.localeCompare(b.name);
      if (sort === 'name-desc') return b.name.localeCompare(a.name);
      if (sort === 'oldest') {
        return parseTime(a.created_at) - parseTime(b.created_at) || a.id - b.id;
      }
      return (
        parseTime(b.updated_at || b.created_at) - parseTime(a.updated_at || a.created_at) ||
        b.id - a.id
      );
    });
  }, [templates, search, kindFilter, sort]);

  const openForm = () => {
    onClearError();
    setTemplateName('');
    setTemplateKind('product');
    setFormOpen(true);
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!templateName.trim() || creating) return;
    const ok = await onCreate(templateName.trim(), templateKind);
    if (ok) {
      setTemplateName('');
      setFormOpen(false);
    }
  };

  const openClone = (template: WorkspaceTemplateInfo) => {
    onClearError();
    setCloneTarget(template);
  };

  const confirmClone = async () => {
    if (!cloneTarget || !activeAccount) return;
    const ok = await onClone(cloneTarget, activeAccount.id);
    if (ok) setCloneTarget(null);
  };

  const openDelete = (template: WorkspaceTemplateInfo) => {
    onClearError();
    setDeleteTarget(template);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const ok = await onDelete(deleteTarget);
    if (ok) setDeleteTarget(null);
  };

  return (
    <section className="space-y-4" aria-labelledby="templates-heading">
      <SectionHeader
        id="templates-heading"
        title="Workspace Templates"
        description="Save reusable snapshots of products and campaigns, then clone them into other accounts."
        count={templates.length}
      >
        <button type="button" className={SECONDARY_BTN} onClick={formOpen ? () => setFormOpen(false) : openForm}>
          <Icon name={formOpen ? 'close' : 'plus'} className="h-4 w-4" />
          {formOpen ? 'Close snapshot form' : 'New Snapshot'}
        </button>
      </SectionHeader>

      {formOpen && (
        <div className={cx(SURFACE, 'acct-fade-in p-4')}>
          <form onSubmit={submitCreate} className="grid grid-cols-1 gap-3 md:grid-cols-6 md:items-end">
            <label className="block space-y-1.5 md:col-span-2">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Template name</span>
              <input
                data-autofocus
                className={INPUT}
                placeholder="e.g. Q4 product catalog"
                value={templateName}
                onChange={(event) => setTemplateName(event.target.value)}
                required
              />
            </label>
            <label className="block space-y-1.5 md:col-span-2">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Template type</span>
              <select
                className={INPUT}
                value={templateKind}
                onChange={(event) => setTemplateKind(event.target.value as 'product' | 'campaign')}
              >
                <option value="product">Products</option>
                <option value="campaign">Campaigns</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2 md:col-span-2">
              <button
                type="submit"
                className={PRIMARY_BTN}
                disabled={creating || !templateName.trim() || !activeAccount}
              >
                {creating ? <Spinner /> : <Icon name="layers" className="h-4 w-4" />}
                Save Snapshot
              </button>
              <button type="button" className={SECONDARY_BTN} onClick={() => setFormOpen(false)} disabled={creating}>
                Cancel
              </button>
            </div>
          </form>
          <div className={cx('mt-2 text-xs', TEXT_MUTED)}>
            {activeAccount
              ? `Snapshots the current ${templateKind === 'product' ? 'products' : 'campaigns'} from “${activeAccount.label}” into this workspace.`
              : 'Switch to an account to snapshot its data.'}
          </div>
          {error && (
            <div className="mt-3">
              <InlineBanner tone="error" message={error} onDismiss={onClearError} />
            </div>
          )}
        </div>
      )}

      {!loading && templates.length > 0 && (
        <div className={cx(SURFACE, 'p-3 sm:p-4')}>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Icon
                name="search"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
              />
              <input
                className={cx(INPUT, 'pl-9')}
                placeholder="Search templates…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search templates"
              />
            </div>
            <select
              className={FILTER_SELECT}
              value={kindFilter}
              onChange={(event) => setKindFilter(event.target.value)}
              aria-label="Filter by template type"
            >
              <option value="">All types</option>
              <option value="product">Products</option>
              <option value="campaign">Campaigns</option>
            </select>
            <select
              className={FILTER_SELECT}
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              aria-label="Sort templates"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name-asc">Name A–Z</option>
              <option value="name-desc">Name Z–A</option>
            </select>
            {hasFilters && (
              <button
                type="button"
                className={SECONDARY_BTN}
                onClick={() => {
                  setSearch('');
                  setKindFilter('');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className={cx(SURFACE, 'p-4')}>
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 animate-pulse rounded-xl bg-slate-200/80 dark:bg-surface-3" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <div className="h-3 w-full animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
              </div>
            </div>
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="layers"
            title="No templates saved yet"
            description="Create a snapshot of your products or campaigns."
            action={
              <button type="button" className={PRIMARY_BTN} onClick={openForm} disabled={!activeAccount}>
                <Icon name="plus" className="h-4 w-4" />
                New Snapshot
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="search"
            title="No templates match your filters"
            description="Try a different template name or type."
            action={
              <button
                type="button"
                className={SECONDARY_BTN}
                onClick={() => {
                  setSearch('');
                  setKindFilter('');
                }}
              >
                Clear filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((template) => {
            const kind = template.kind === 'campaign' ? 'campaign' : 'product';
            const cloning = isPending(`tpl:clone:${template.id}`);
            return (
              <article
                key={template.id}
                className={cx(
                  SURFACE,
                  'group flex flex-col p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-200 hover:shadow-lg dark:hover:border-accent/35 dark:hover:shadow-[0_20px_50px_-28px_rgb(var(--accent-rgb)/0.7)]',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <TemplateIcon kind={kind} />
                    <div className="min-w-0">
                      <h3 className={cx('truncate font-semibold', TEXT_PRIMARY)} title={template.name}>
                        {template.name}
                      </h3>
                      <div className="mt-1">
                        <TemplateKindBadge kind={kind} />
                      </div>
                    </div>
                  </div>
                  <ActionMenu
                    label={`Actions for template ${template.name}`}
                    items={[
                      {
                        label: 'Clone into active account',
                        icon: 'layers',
                        disabled: !activeAccount || cloning,
                        hint: !activeAccount ? 'Switch to an account first' : undefined,
                        loading: cloning,
                        onClick: () => openClone(template),
                      },
                      {
                        label: 'Delete template',
                        icon: 'trash',
                        danger: true,
                        onClick: () => openDelete(template),
                      },
                    ]}
                  />
                </div>

                <div className={cx(NESTED, 'mt-4 space-y-1.5 p-3 text-xs')}>
                  {activeWorkspaceName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className={TEXT_MUTED}>Workspace</span>
                      <span className={cx('truncate font-medium', TEXT_SECONDARY)}>{activeWorkspaceName}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className={TEXT_MUTED}>Created</span>
                    <span className={cx('font-medium', TEXT_SECONDARY)}>{formatDate(template.created_at)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={TEXT_MUTED}>Updated</span>
                    <span className={cx('font-medium', TEXT_SECONDARY)}>{formatDate(template.updated_at)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={TEXT_MUTED}>Template ID</span>
                    <span className={cx('font-mono font-medium', TEXT_SECONDARY)}>#{template.id}</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    className={cx(SECONDARY_BTN, 'flex-1 py-1.5 text-xs')}
                    disabled={!activeAccount || cloning}
                    title={!activeAccount ? 'Switch to an account to clone templates' : undefined}
                    onClick={() => openClone(template)}
                  >
                    {cloning ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="layers" className="h-3.5 w-3.5" />}
                    Clone into active account
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Clone template modal */}
      <Modal
        open={cloneTarget !== null}
        onClose={() => !isPending(`tpl:clone:${cloneTarget?.id ?? 0}`) && setCloneTarget(null)}
        title="Clone template"
        description="Create independent copies of this snapshot inside the active account."
        size="md"
        busy={isPending(`tpl:clone:${cloneTarget?.id ?? 0}`)}
        footer={
          <>
            <button
              type="button"
              className={SECONDARY_BTN}
              onClick={() => setCloneTarget(null)}
              disabled={isPending(`tpl:clone:${cloneTarget?.id ?? 0}`)}
            >
              Cancel
            </button>
            <button
              type="button"
              className={PRIMARY_BTN}
              onClick={() => void confirmClone()}
              disabled={isPending(`tpl:clone:${cloneTarget?.id ?? 0}`) || !activeAccount}
            >
              {isPending(`tpl:clone:${cloneTarget?.id ?? 0}`) ? <Spinner /> : <Icon name="layers" className="h-4 w-4" />}
              Clone template
            </button>
          </>
        }
      >
        {cloneTarget && (
          <div className="space-y-4">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <div className={cx(NESTED, 'flex items-start gap-3 p-3.5')}>
              <TemplateIcon kind={cloneTarget.kind === 'campaign' ? 'campaign' : 'product'} />
              <div className="min-w-0">
                <div className={cx('font-semibold', TEXT_PRIMARY)}>{cloneTarget.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <TemplateKindBadge kind={cloneTarget.kind} />
                  <span className={cx('text-xs', TEXT_MUTED)}>Template #{cloneTarget.id}</span>
                </div>
              </div>
            </div>

            <div>
              <div className={cx('mb-2 text-xs font-semibold uppercase tracking-wider', TEXT_MUTED)}>
                Destination account
              </div>
              {activeAccount ? (
                <div className={cx(NESTED, 'flex flex-wrap items-center justify-between gap-3 p-3.5')}>
                  <div className="flex min-w-0 items-center gap-3">
                    <PlatformAvatar platform={activeAccount.platform} />
                    <div className="min-w-0">
                      <div className={cx('truncate font-medium', TEXT_PRIMARY)}>{activeAccount.label}</div>
                      <div className={cx('text-xs', TEXT_MUTED)}>
                        {activeAccount.platform_label ?? activeAccount.platform} · Account #{activeAccount.id}
                      </div>
                    </div>
                  </div>
                  <EnvironmentBadge isDemo={activeAccount.is_demo} />
                </div>
              ) : (
                <p className={cx('text-sm', TEXT_SECONDARY)}>
                  Switch to an account in this workspace before cloning.
                </p>
              )}
            </div>

            <p className={cx('text-sm', TEXT_SECONDARY)}>
              Copies are created as new rows in the destination account. The template and source account
              are not modified.
            </p>
          </div>
        )}
      </Modal>

      {/* Delete template confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !isPending(`tpl:delete:${deleteTarget?.id ?? 0}`) && setDeleteTarget(null)}
        title="Delete template?"
        confirmLabel="Delete template"
        loading={isPending(`tpl:delete:${deleteTarget?.id ?? 0}`)}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget && (
          <div className="space-y-3">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <p className={cx('text-sm', TEXT_SECONDARY)}>
              You are about to permanently delete the{' '}
              <strong className={TEXT_PRIMARY}>{deleteTarget.name}</strong> template. Rows already
              cloned into accounts are not affected.
            </p>
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}
