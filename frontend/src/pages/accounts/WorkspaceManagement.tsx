import { useMemo, useState, type FormEvent } from 'react';
import type { AccountInfo, WorkspaceInfo } from '../../scope';
import {
  ActionMenu,
  ConfirmDialog,
  EmptyState,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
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
  PlatformAvatar,
} from './ui';

type Props = {
  workspaces: WorkspaceInfo[];
  activeWorkspaceId: number | null;
  activeWorkspaceAccounts: AccountInfo[];
  loading: boolean;
  isPending: (key: string) => boolean;
  error: string | null;
  onClearError: () => void;
  onCreate: (name: string, slug: string) => Promise<boolean>;
  onSwitch: (workspace: WorkspaceInfo) => Promise<boolean>;
  onRename: (workspace: WorkspaceInfo, name: string) => Promise<boolean>;
  onDelete: (workspace: WorkspaceInfo) => Promise<boolean>;
};

const TABLE_HEAD =
  'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted';

export default function WorkspaceManagement({
  workspaces,
  activeWorkspaceId,
  activeWorkspaceAccounts,
  loading,
  isPending,
  error,
  onClearError,
  onCreate,
  onSwitch,
  onRename,
  onDelete,
}: Props) {
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [renameTarget, setRenameTarget] = useState<WorkspaceInfo | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<WorkspaceInfo | null>(null);

  const totalAccounts = useMemo(
    () => workspaces.reduce((sum, workspace) => sum + (workspace.account_count || 0), 0),
    [workspaces],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workspaces;
    return workspaces.filter(
      (workspace) =>
        workspace.name.toLowerCase().includes(q) ||
        (workspace.slug ?? '').toLowerCase().includes(q),
    );
  }, [workspaces, search]);

  const creating = isPending('ws:create');

  const openCreate = () => {
    onClearError();
    setNewName('');
    setNewSlug('');
    setCreateOpen(true);
  };

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!newName.trim() || creating) return;
    const ok = await onCreate(newName.trim(), newSlug.trim());
    if (ok) {
      setCreateOpen(false);
      setNewName('');
      setNewSlug('');
    }
  };

  const openRename = (workspace: WorkspaceInfo) => {
    onClearError();
    setRenameTarget(workspace);
    setRenameValue(workspace.name);
  };

  const submitRename = async (event: FormEvent) => {
    event.preventDefault();
    if (!renameTarget || !renameValue.trim()) return;
    const ok = await onRename(renameTarget, renameValue.trim());
    if (ok) setRenameTarget(null);
  };

  const openDelete = (workspace: WorkspaceInfo) => {
    onClearError();
    setDeleteTarget(workspace);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const ok = await onDelete(deleteTarget);
    if (ok) setDeleteTarget(null);
  };

  return (
    <section className="space-y-4" aria-labelledby="workspaces-heading">
      <SectionHeader
        id="workspaces-heading"
        title="Workspaces"
        description="Organize your bot accounts and platform operations into separate workspaces."
        count={workspaces.length}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 sm:inline-flex dark:border-line/[0.16] dark:bg-surface-2 dark:text-ink-secondary">
            {totalAccounts} account{totalAccounts === 1 ? '' : 's'} total
          </span>
          <button type="button" className={PRIMARY_BTN} onClick={openCreate}>
            <Icon name="plus" className="h-4 w-4" />
            Create Workspace
          </button>
        </div>
      </SectionHeader>

      {!loading && workspaces.length > 0 && (
        <div className="relative max-w-sm">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted" />
          <input
            className={cx(INPUT, 'pl-9')}
            placeholder="Search workspaces…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search workspaces"
          />
        </div>
      )}

      {loading ? (
        <div className={cx(SURFACE, 'overflow-hidden')} role="status" aria-label="Loading workspaces">
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex items-center gap-4 border-b border-slate-100 px-4 py-4 last:border-0 dark:border-line/[0.06]"
            >
              <div className="h-10 w-10 animate-pulse rounded-xl bg-slate-200/80 dark:bg-surface-3" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
                <div className="h-3 w-24 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3" />
              </div>
              <div className="hidden h-3 w-20 animate-pulse rounded bg-slate-200/80 dark:bg-surface-3 sm:block" />
              <div className="h-8 w-24 animate-pulse rounded-lg bg-slate-200/80 dark:bg-surface-3" />
            </div>
          ))}
        </div>
      ) : workspaces.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="building"
            title="No workspaces yet"
            description="Create your first workspace to organize your accounts."
            action={
              <button type="button" className={PRIMARY_BTN} onClick={openCreate}>
                <Icon name="plus" className="h-4 w-4" />
                Create Workspace
              </button>
            }
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className={SURFACE}>
          <EmptyState
            icon="search"
            title="No workspaces match your search"
            description="Try a different workspace name or slug."
          />
        </div>
      ) : (
        <>
          {/* Desktop / wide tablet table */}
          <div className={cx(SURFACE, 'hidden overflow-hidden lg:block')}>
            <table className="w-full border-collapse text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/70 dark:border-line/[0.1] dark:bg-surface-2/70">
                <tr>
                  <th className={TABLE_HEAD} scope="col">Workspace</th>
                  <th className={TABLE_HEAD} scope="col">Accounts</th>
                  <th className={TABLE_HEAD} scope="col">Status</th>
                  <th className={TABLE_HEAD} scope="col">Updated</th>
                  <th className={cx(TABLE_HEAD, 'text-right')} scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((workspace) => {
                  const active = workspace.id === activeWorkspaceId;
                  const switching = isPending(`ws:switch:${workspace.id}`);
                  return (
                    <tr
                      key={workspace.id}
                      className={cx(
                        'border-b border-slate-100 transition-colors last:border-0 dark:border-line/[0.06]',
                        active
                          ? 'bg-purple-50/70 dark:bg-accent/[0.09]'
                          : 'hover:bg-slate-50/70 dark:hover:bg-surface-2/60',
                      )}
                    >
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-3">
                          <span
                            className={cx(
                              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm',
                              active
                                ? 'from-accent to-accent-strong shadow-[0_8px_24px_-10px_rgb(var(--accent-rgb)/0.9)]'
                                : 'from-slate-500 to-slate-700 dark:from-surface-3 dark:to-surface-2 dark:text-ink-secondary',
                            )}
                          >
                            <Icon name="building" className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={cx('truncate font-semibold', TEXT_PRIMARY)}>
                                {workspace.name}
                              </span>
                              {active && (
                                <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                                  Active
                                </span>
                              )}
                            </div>
                            {workspace.slug && (
                              <div className={cx('truncate text-xs', TEXT_MUTED)}>{workspace.slug}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className={cx('font-medium', TEXT_PRIMARY)}>
                          {workspace.account_count} account{workspace.account_count === 1 ? '' : 's'}
                        </div>
                        {active && activeWorkspaceAccounts.length > 0 && (
                          <div className="mt-1.5 flex items-center gap-1">
                            {activeWorkspaceAccounts.slice(0, 4).map((account) => (
                              <PlatformAvatar key={account.id} platform={account.platform} size="sm" />
                            ))}
                            {activeWorkspaceAccounts.length > 4 && (
                              <span className={cx('ml-1 text-xs', TEXT_MUTED)}>
                                +{activeWorkspaceAccounts.length - 4}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={cx(
                            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                            active
                              ? 'border-purple-300 bg-purple-50 text-purple-700 dark:border-accent/35 dark:bg-accent/10 dark:text-accent-pale'
                              : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-line/[0.14] dark:bg-surface-2 dark:text-ink-secondary',
                          )}
                        >
                          <span
                            className={cx(
                              'h-1.5 w-1.5 rounded-full',
                              active ? 'bg-accent dark:bg-accent-soft' : 'bg-slate-400',
                            )}
                            aria-hidden
                          />
                          {active ? 'Active workspace' : 'Inactive'}
                        </span>
                      </td>
                      <td className={cx('px-4 py-4 text-sm', TEXT_SECONDARY)}>
                        <div className="flex items-center gap-1.5">
                          <Icon name="clock" className="h-3.5 w-3.5 opacity-60" />
                          {formatDate(workspace.updated_at || workspace.created_at)}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className={cx(
                              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-45',
                              active
                                ? 'border-slate-200 text-slate-400 dark:border-line/[0.12] dark:text-ink-muted'
                                : 'border-purple-300 bg-purple-50 text-purple-700 hover:bg-purple-100 dark:border-accent/35 dark:bg-accent/10 dark:text-accent-pale dark:hover:bg-accent/20',
                            )}
                            disabled={active || switching || workspace.account_count === 0}
                            title={
                              workspace.account_count === 0
                                ? 'Add an account to this workspace before switching to it'
                                : active
                                  ? 'This workspace is already active'
                                  : undefined
                            }
                            onClick={() => void onSwitch(workspace)}
                          >
                            {switching ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="swap" className="h-3.5 w-3.5" />}
                            Switch
                          </button>
                          <ActionMenu
                            label={`Actions for ${workspace.name}`}
                            items={[
                              {
                                label: 'Rename workspace',
                                icon: 'edit',
                                onClick: () => openRename(workspace),
                              },
                              {
                                label: 'Delete workspace',
                                icon: 'trash',
                                danger: true,
                                disabled: workspace.account_count > 0,
                                hint:
                                  workspace.account_count > 0
                                    ? "Move or delete this workspace's accounts first"
                                    : undefined,
                                onClick: () => openDelete(workspace),
                              },
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet cards */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((workspace) => {
              const active = workspace.id === activeWorkspaceId;
              const switching = isPending(`ws:switch:${workspace.id}`);
              return (
                <article
                  key={workspace.id}
                  className={cx(
                    SURFACE,
                    'p-4 transition-colors',
                    active && 'border-purple-300 bg-purple-50/60 dark:border-accent/40 dark:bg-accent/[0.08]',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cx(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white',
                          active
                            ? 'from-accent to-accent-strong'
                            : 'from-slate-500 to-slate-700 dark:from-surface-3 dark:to-surface-2 dark:text-ink-secondary',
                        )}
                      >
                        <Icon name="building" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className={cx('truncate font-semibold', TEXT_PRIMARY)}>{workspace.name}</h3>
                          {active && (
                            <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                              Active
                            </span>
                          )}
                        </div>
                        {workspace.slug && <p className={cx('truncate text-xs', TEXT_MUTED)}>{workspace.slug}</p>}
                      </div>
                    </div>
                    <ActionMenu
                      label={`Actions for ${workspace.name}`}
                      items={[
                        { label: 'Rename workspace', icon: 'edit', onClick: () => openRename(workspace) },
                        {
                          label: 'Delete workspace',
                          icon: 'trash',
                          danger: true,
                          disabled: workspace.account_count > 0,
                          hint:
                            workspace.account_count > 0
                              ? "Move or delete this workspace's accounts first"
                              : undefined,
                          onClick: () => openDelete(workspace),
                        },
                      ]}
                    />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <span className={TEXT_SECONDARY}>
                      <strong className={TEXT_PRIMARY}>{workspace.account_count}</strong> account
                      {workspace.account_count === 1 ? '' : 's'}
                    </span>
                    <span className={cx('inline-flex items-center gap-1.5', TEXT_MUTED)}>
                      <Icon name="clock" className="h-3.5 w-3.5" />
                      {formatDate(workspace.updated_at || workspace.created_at)}
                    </span>
                    <span className={cx('rounded-full border px-2 py-0.5 text-[11px] font-medium', active
                      ? 'border-purple-300 text-purple-700 dark:border-accent/35 dark:text-accent-pale'
                      : 'border-slate-200 text-slate-500 dark:border-line/[0.14] dark:text-ink-secondary')}>
                      {active ? 'Active workspace' : 'Inactive'}
                    </span>
                  </div>
                  {active && activeWorkspaceAccounts.length > 0 && (
                    <div className="mt-3 flex items-center gap-1">
                      {activeWorkspaceAccounts.slice(0, 5).map((account) => (
                        <PlatformAvatar key={account.id} platform={account.platform} size="sm" />
                      ))}
                      {activeWorkspaceAccounts.length > 5 && (
                        <span className={cx('ml-1 text-xs', TEXT_MUTED)}>
                          +{activeWorkspaceAccounts.length - 5}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      className={cx(SECONDARY_BTN, 'w-full')}
                      disabled={active || switching || workspace.account_count === 0}
                      title={
                        workspace.account_count === 0
                          ? 'Add an account to this workspace before switching to it'
                          : undefined
                      }
                      onClick={() => void onSwitch(workspace)}
                    >
                      {switching ? <Spinner className="h-4 w-4" /> : <Icon name="swap" className="h-4 w-4" />}
                      {active ? 'Active workspace' : 'Switch workspace'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Create workspace modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Create workspace"
        description="Workspaces keep accounts, products, targets and templates isolated from each other."
        busy={creating}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </button>
            <button type="submit" form="create-workspace-form" className={PRIMARY_BTN} disabled={creating || !newName.trim()}>
              {creating && <Spinner />}
              Create Workspace
            </button>
          </>
        }
      >
        <form id="create-workspace-form" onSubmit={submitCreate} className="space-y-4">
          {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
          <label className="block space-y-1.5">
            <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Workspace name</span>
            <input
              data-autofocus
              className={INPUT}
              placeholder="e.g. Nairobi Retail"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              required
            />
          </label>
          <label className="block space-y-1.5">
            <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>
              Slug <span className={TEXT_MUTED}>(optional)</span>
            </span>
            <input
              className={INPUT}
              placeholder="nairobi-retail"
              value={newSlug}
              onChange={(event) => setNewSlug(event.target.value)}
            />
            <span className={cx('block text-xs', TEXT_MUTED)}>
              Used as a short identifier. Generated from the name when left blank.
            </span>
          </label>
        </form>
      </Modal>

      {/* Rename workspace modal */}
      <Modal
        open={renameTarget !== null}
        onClose={() => !isPending(`ws:rename:${renameTarget?.id ?? 0}`) && setRenameTarget(null)}
        title="Rename workspace"
        description="Changing the name keeps all accounts and data attached to this workspace."
        size="sm"
        busy={isPending(`ws:rename:${renameTarget?.id ?? 0}`)}
        footer={
          <>
            <button
              type="button"
              className={SECONDARY_BTN}
              onClick={() => setRenameTarget(null)}
              disabled={isPending(`ws:rename:${renameTarget?.id ?? 0}`)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="rename-workspace-form"
              className={PRIMARY_BTN}
              disabled={isPending(`ws:rename:${renameTarget?.id ?? 0}`) || !renameValue.trim()}
            >
              {isPending(`ws:rename:${renameTarget?.id ?? 0}`) && <Spinner />}
              Save name
            </button>
          </>
        }
      >
        <form id="rename-workspace-form" onSubmit={submitRename} className="space-y-4">
          {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
          <label className="block space-y-1.5">
            <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Workspace name</span>
            <input
              data-autofocus
              className={INPUT}
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              required
            />
          </label>
        </form>
      </Modal>

      {/* Delete workspace confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !isPending(`ws:delete:${deleteTarget?.id ?? 0}`) && setDeleteTarget(null)}
        title="Delete workspace?"
        confirmLabel="Delete workspace"
        loading={isPending(`ws:delete:${deleteTarget?.id ?? 0}`)}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget && (
          <div className="space-y-3">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <p className={cx('text-sm', TEXT_SECONDARY)}>
              You are about to permanently delete{' '}
              <strong className={TEXT_PRIMARY}>{deleteTarget.name}</strong>.
            </p>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200">
              Templates stored in this workspace will be deleted. This action cannot be undone.
            </div>
            {deleteTarget.account_count > 0 && (
              <p className={cx('text-sm', TEXT_SECONDARY)}>
                This workspace still has {deleteTarget.account_count} account
                {deleteTarget.account_count === 1 ? '' : 's'} and cannot be deleted until they are removed.
              </p>
            )}
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}
