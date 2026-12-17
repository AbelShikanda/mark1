import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  PLATFORM_ORDER,
  platformLabel,
  type AccountInfo,
  type WorkspaceInfo,
} from '../../scope';
import {
  ActionMenu,
  AuthModeBadge,
  ConfirmDialog,
  ConnectionStatusBadge,
  EmptyState,
  EnvironmentBadge,
  Icon,
  InlineBanner,
  INPUT,
  Modal,
  NESTED,
  PlatformAvatar,
  PlatformBadge,
  PRIMARY_BTN,
  SECONDARY_BTN,
  SectionHeader,
  Spinner,
  SURFACE,
  TableSkeleton,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  connectionInfo,
  cx,
  formatDate,
} from './ui';

export type CreateAccountPayload = {
  platform: string;
  label: string;
  auth_mode: string;
  is_demo: boolean;
};

type Props = {
  workspaces: WorkspaceInfo[];
  accounts: AccountInfo[];
  activeWorkspaceId: number | null;
  activeWorkspaceName: string | null;
  activeAccountId: number | null;
  loading: boolean;
  isPending: (key: string) => boolean;
  error: string | null;
  onClearError: () => void;
  onCreate: (workspaceId: number, payload: CreateAccountPayload) => Promise<boolean>;
  onSwitch: (account: AccountInfo) => Promise<boolean>;
  onUpdateAuth: (account: AccountInfo, authMode: string) => Promise<boolean>;
  onRename: (account: AccountInfo, label: string) => Promise<boolean>;
  onDelete: (account: AccountInfo) => Promise<boolean>;
  detailsRequest?: { accountId: number; nonce: number } | null;
};

const AUTH_OPTIONS: Record<string, string[]> = {
  whatsapp: ['mock', 'qr'],
  instagram: ['mock', 'oauth'],
  facebook: ['mock', 'oauth'],
  linkedin: ['mock', 'oauth'],
  x: ['mock', 'oauth'],
};

const FILTER_SELECT = `${INPUT} w-auto min-w-[130px] py-2 text-xs`;

const TABLE_HEAD =
  'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-ink-muted';

function parseTime(value?: string | null): number {
  if (!value) return 0;
  const normalized = value.includes('T') ? value : `${value.replace(' ', 'T')}Z`;
  const t = new Date(normalized).getTime();
  return Number.isNaN(t) ? 0 : t;
}

export default function AccountManagement({
  workspaces,
  accounts,
  activeWorkspaceId,
  activeWorkspaceName,
  activeAccountId,
  loading,
  isPending,
  error,
  onClearError,
  onCreate,
  onSwitch,
  onUpdateAuth,
  onRename,
  onDelete,
  detailsRequest = null,
}: Props) {
  const [search, setSearch] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [authFilter, setAuthFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [connectionFilter, setConnectionFilter] = useState('');
  const [sort, setSort] = useState('name-asc');

  const [createOpen, setCreateOpen] = useState(false);
  const [createWorkspaceId, setCreateWorkspaceId] = useState<number | null>(activeWorkspaceId);
  const [newLabel, setNewLabel] = useState('');
  const [newPlatform, setNewPlatform] = useState('whatsapp');
  const [newAuth, setNewAuth] = useState('mock');
  const [newDemo, setNewDemo] = useState(true);

  const [editTarget, setEditTarget] = useState<AccountInfo | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [detailsTarget, setDetailsTarget] = useState<AccountInfo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountInfo | null>(null);

  // Open the details modal when the Active Scope panel asks for it.
  useEffect(() => {
    if (!detailsRequest) return;
    const found = accounts.find((account) => account.id === detailsRequest.accountId);
    if (found) {
      onClearError();
      setDetailsTarget(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailsRequest, accounts]);

  const hasFilters = Boolean(search.trim() || platformFilter || authFilter || envFilter || connectionFilter);

  const clearFilters = () => {
    setSearch('');
    setPlatformFilter('');
    setAuthFilter('');
    setEnvFilter('');
    setConnectionFilter('');
  };

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = accounts.filter((account) => {
      if (q) {
        const haystack = `${account.label} ${platformLabel(account.platform)} ${account.auth_mode} ${account.platform}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (platformFilter && account.platform !== platformFilter) return false;
      if (authFilter && account.auth_mode !== authFilter) return false;
      if (envFilter === 'demo' && !account.is_demo) return false;
      if (envFilter === 'live' && account.is_demo) return false;
      if (connectionFilter) {
        const kind = connectionInfo(account.connection_state, account.is_demo).kind;
        if (kind !== connectionFilter) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'name-desc') return b.label.localeCompare(a.label);
      if (sort === 'newest') return parseTime(b.created_at) - parseTime(a.created_at);
      if (sort === 'oldest') return parseTime(a.created_at) - parseTime(b.created_at);
      return a.label.localeCompare(b.label);
    });
  }, [accounts, search, platformFilter, authFilter, envFilter, connectionFilter, sort]);

  const authForPlatform = AUTH_OPTIONS[newPlatform] ?? ['mock'];

  const openCreate = () => {
    onClearError();
    setCreateWorkspaceId(activeWorkspaceId);
    setNewLabel('');
    setNewPlatform('whatsapp');
    setNewAuth('mock');
    setNewDemo(true);
    setCreateOpen(true);
  };

  const handlePlatformChange = (platform: string) => {
    setNewPlatform(platform);
    const allowed = AUTH_OPTIONS[platform] ?? ['mock'];
    if (!allowed.includes(newAuth)) {
      setNewAuth('mock');
      setNewDemo(true);
    }
  };

  const handleAuthChange = (authMode: string) => {
    setNewAuth(authMode);
    if (authMode === 'mock') setNewDemo(true);
    else if (newAuth === 'mock') setNewDemo(false);
  };

  const creating = isPending('acct:create');
  const targetWorkspace = workspaces.find((workspace) => workspace.id === createWorkspaceId) ?? null;
  const targetIsActive = createWorkspaceId === activeWorkspaceId;

  const submitCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (!createWorkspaceId || !newLabel.trim() || creating) return;
    const ok = await onCreate(createWorkspaceId, {
      platform: newPlatform,
      label: newLabel.trim(),
      auth_mode: newAuth,
      is_demo: newAuth === 'mock' ? true : newDemo,
    });
    if (ok) setCreateOpen(false);
  };

  const openEdit = (account: AccountInfo) => {
    onClearError();
    setEditTarget(account);
    setEditLabel(account.label);
  };

  const submitEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editTarget || !editLabel.trim()) return;
    const ok = await onRename(editTarget, editLabel.trim());
    if (ok) setEditTarget(null);
  };

  const openDelete = (account: AccountInfo) => {
    onClearError();
    setDeleteTarget(account);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const ok = await onDelete(deleteTarget);
    if (ok) setDeleteTarget(null);
  };

  const authBusy = (account: AccountInfo) => isPending(`acct:auth:${account.id}`);

  const renderConnection = (account: AccountInfo, size: 'sm' | 'md' = 'sm') => (
    <ConnectionStatusBadge state={account.connection_state} isDemo={account.is_demo} size={size} />
  );

  return (
    <section className="space-y-4" aria-labelledby="accounts-heading">
      <SectionHeader
        id="accounts-heading"
        title={`Accounts in ${activeWorkspaceName ?? 'this workspace'}`}
        description="Manage platform connections, authentication methods and account environments."
        count={accounts.length}
      >
        <button type="button" className={PRIMARY_BTN} onClick={openCreate} disabled={!activeWorkspaceId}>
          <Icon name="plus" className="h-4 w-4" />
          Add Account
        </button>
      </SectionHeader>

      {!activeWorkspaceId && (
        <div className={SURFACE}>
          <EmptyState
            icon="building"
            title="Select or create a workspace first"
            description="Accounts always belong to a workspace. Choose a workspace to see its accounts."
          />
        </div>
      )}

      {activeWorkspaceId && loading && <TableSkeleton rows={4} columns={6} />}

      {activeWorkspaceId && !loading && accounts.length === 0 && (
        <div className={SURFACE}>
          <EmptyState
            icon="whatsapp"
            title="No accounts in this workspace yet"
            description="Add an account to get started."
            action={
              <button type="button" className={PRIMARY_BTN} onClick={openCreate}>
                <Icon name="plus" className="h-4 w-4" />
                Add Account
              </button>
            }
          />
        </div>
      )}

      {activeWorkspaceId && !loading && accounts.length > 0 && (
        <>
          {/* Filters */}
          <div className={cx(SURFACE, 'p-3 sm:p-4')}>
            <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
              <div className="relative min-w-0 flex-1">
                <Icon
                  name="search"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-ink-muted"
                />
                <input
                  className={cx(INPUT, 'pl-9')}
                  placeholder="Search accounts by label, platform or auth…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  aria-label="Search accounts"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  className={FILTER_SELECT}
                  value={platformFilter}
                  onChange={(event) => setPlatformFilter(event.target.value)}
                  aria-label="Filter by platform"
                >
                  <option value="">All platforms</option>
                  {PLATFORM_ORDER.map((platform) => (
                    <option key={platform} value={platform}>
                      {platformLabel(platform)}
                    </option>
                  ))}
                </select>
                <select
                  className={FILTER_SELECT}
                  value={authFilter}
                  onChange={(event) => setAuthFilter(event.target.value)}
                  aria-label="Filter by authentication"
                >
                  <option value="">All auth</option>
                  <option value="mock">MOCK</option>
                  <option value="qr">QR</option>
                  <option value="oauth">OAUTH</option>
                </select>
                <select
                  className={FILTER_SELECT}
                  value={envFilter}
                  onChange={(event) => setEnvFilter(event.target.value)}
                  aria-label="Filter by environment"
                >
                  <option value="">All environments</option>
                  <option value="demo">DEMO</option>
                  <option value="live">LIVE</option>
                </select>
                <select
                  className={FILTER_SELECT}
                  value={connectionFilter}
                  onChange={(event) => setConnectionFilter(event.target.value)}
                  aria-label="Filter by connection status"
                >
                  <option value="">All connections</option>
                  <option value="connected">Connected</option>
                  <option value="disconnected">Disconnected</option>
                  <option value="pending">Pending</option>
                  <option value="error">Error</option>
                  <option value="unknown">Unknown / not configured</option>
                </select>
                <select
                  className={FILTER_SELECT}
                  value={sort}
                  onChange={(event) => setSort(event.target.value)}
                  aria-label="Sort accounts"
                >
                  <option value="name-asc">Name A–Z</option>
                  <option value="name-desc">Name Z–A</option>
                  <option value="newest">Newest created</option>
                  <option value="oldest">Oldest created</option>
                </select>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={TEXT_MUTED}>
                Showing {filteredAccounts.length} of {accounts.length} account{accounts.length === 1 ? '' : 's'}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-medium text-purple-600 hover:bg-purple-50 dark:text-accent-soft dark:hover:bg-accent/10"
                >
                  <Icon name="close" className="h-3.5 w-3.5" />
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {filteredAccounts.length === 0 ? (
            <div className={SURFACE}>
              <EmptyState
                icon="search"
                title="No accounts match your search"
                description="Try adjusting your search or clearing the active filters."
                action={
                  <button type="button" className={SECONDARY_BTN} onClick={clearFilters}>
                    Clear filters
                  </button>
                }
              />
            </div>
          ) : (
            <>
              {/* Desktop / wide tablet table */}
              <div className={cx(SURFACE, 'hidden overflow-hidden lg:block')}>
                <table className="w-full border-collapse text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50/70 dark:border-line/[0.1] dark:bg-surface-2/70">
                    <tr>
                      <th className={TABLE_HEAD} scope="col">Account</th>
                      <th className={TABLE_HEAD} scope="col">Platform</th>
                      <th className={TABLE_HEAD} scope="col">Authentication</th>
                      <th className={TABLE_HEAD} scope="col">Environment</th>
                      <th className={TABLE_HEAD} scope="col">Connection</th>
                      <th className={cx(TABLE_HEAD, 'text-right')} scope="col">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAccounts.map((account) => {
                      const active = account.id === activeAccountId;
                      const switching = isPending(`acct:switch:${account.id}`);
                      const busyAuth = authBusy(account);
                      return (
                        <tr
                          key={account.id}
                          className={cx(
                            'border-b border-slate-100 transition-colors last:border-0 dark:border-line/[0.06]',
                            active
                              ? 'bg-purple-50/70 dark:bg-accent/[0.09]'
                              : 'hover:bg-slate-50/70 dark:hover:bg-surface-2/60',
                          )}
                        >
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-3">
                              <PlatformAvatar platform={account.platform} size="md" />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={cx('truncate font-semibold', TEXT_PRIMARY)}>
                                    {account.label}
                                  </span>
                                  {active && (
                                    <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <div className={cx('text-xs', TEXT_MUTED)}>Account #{account.id}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <PlatformBadge platform={account.platform} label={account.platform_label} />
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-1.5">
                              <AuthModeBadge mode={account.auth_mode} />
                              {busyAuth && <Spinner className="h-3.5 w-3.5 text-purple-500" />}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <EnvironmentBadge isDemo={account.is_demo} />
                          </td>
                          <td className="px-4 py-4">{renderConnection(account)}</td>
                          <td className="px-4 py-4">
                            <div className="flex items-center justify-end gap-1.5">
                              {!active && (
                                <button
                                  type="button"
                                  onClick={() => void onSwitch(account)}
                                  disabled={switching}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-accent/35 dark:bg-accent/10 dark:text-accent-pale dark:hover:bg-accent/20"
                                >
                                  {switching ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="swap" className="h-3.5 w-3.5" />}
                                  Switch
                                </button>
                              )}
                              <ActionMenu
                                label={`Actions for ${account.label}`}
                                items={[
                                  {
                                    label: 'Switch to account',
                                    icon: 'swap',
                                    disabled: active,
                                    hint: active ? 'Already the active account' : undefined,
                                    loading: switching,
                                    onClick: () => void onSwitch(account),
                                  },
                                  {
                                    label: 'View details',
                                    icon: 'eye',
                                    onClick: () => {
                                      onClearError();
                                      setDetailsTarget(account);
                                    },
                                  },
                                  {
                                    label: 'Edit account label',
                                    icon: 'edit',
                                    onClick: () => openEdit(account),
                                  },
                                  ...(account.auth_mode !== 'mock'
                                    ? [
                                        {
                                          label: 'Use DEMO',
                                          icon: 'shield' as const,
                                          loading: busyAuth,
                                          onClick: () => void onUpdateAuth(account, 'mock'),
                                        },
                                      ]
                                    : []),
                                  ...(account.platform !== 'whatsapp' && account.auth_mode === 'mock'
                                    ? [
                                        {
                                          label: 'Use OAuth',
                                          icon: 'shield' as const,
                                          loading: busyAuth,
                                          onClick: () => void onUpdateAuth(account, 'oauth'),
                                        },
                                      ]
                                    : []),
                                  ...(account.platform === 'whatsapp' && account.auth_mode !== 'qr'
                                    ? [
                                        {
                                          label: 'Use QR',
                                          icon: 'shield' as const,
                                          loading: busyAuth,
                                          onClick: () => void onUpdateAuth(account, 'qr'),
                                        },
                                      ]
                                    : []),
                                  {
                                    label: 'Delete account',
                                    icon: 'trash',
                                    danger: true,
                                    onClick: () => openDelete(account),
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
                {filteredAccounts.map((account) => {
                  const active = account.id === activeAccountId;
                  const switching = isPending(`acct:switch:${account.id}`);
                  const busyAuth = authBusy(account);
                  return (
                    <article
                      key={account.id}
                      className={cx(
                        SURFACE,
                        'p-4 transition-colors',
                        active && 'border-purple-300 bg-purple-50/60 dark:border-accent/40 dark:bg-accent/[0.08]',
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <PlatformAvatar platform={account.platform} size="lg" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className={cx('truncate font-semibold', TEXT_PRIMARY)}>{account.label}</h3>
                              {active && (
                                <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <PlatformBadge platform={account.platform} label={account.platform_label} />
                              <span className={cx('text-xs', TEXT_MUTED)}>Account #{account.id}</span>
                            </div>
                          </div>
                        </div>
                        <ActionMenu
                          label={`Actions for ${account.label}`}
                          items={[
                            {
                              label: 'Switch to account',
                              icon: 'swap',
                              disabled: active,
                              loading: switching,
                              onClick: () => void onSwitch(account),
                            },
                            {
                              label: 'View details',
                              icon: 'eye',
                              onClick: () => {
                                onClearError();
                                setDetailsTarget(account);
                              },
                            },
                            { label: 'Edit account label', icon: 'edit', onClick: () => openEdit(account) },
                            ...(account.auth_mode !== 'mock'
                              ? [{ label: 'Use DEMO', icon: 'shield' as const, loading: busyAuth, onClick: () => void onUpdateAuth(account, 'mock') }]
                              : []),
                            ...(account.platform !== 'whatsapp' && account.auth_mode === 'mock'
                              ? [{ label: 'Use OAuth', icon: 'shield' as const, loading: busyAuth, onClick: () => void onUpdateAuth(account, 'oauth') }]
                              : []),
                            ...(account.platform === 'whatsapp' && account.auth_mode !== 'qr'
                              ? [{ label: 'Use QR', icon: 'shield' as const, loading: busyAuth, onClick: () => void onUpdateAuth(account, 'qr') }]
                              : []),
                            { label: 'Delete account', icon: 'trash', danger: true, onClick: () => openDelete(account) },
                          ]}
                        />
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div>
                          <div className={cx('mb-1 text-[10px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
                            Authentication
                          </div>
                          <div className="flex items-center gap-1.5">
                            <AuthModeBadge mode={account.auth_mode} />
                            {busyAuth && <Spinner className="h-3.5 w-3.5 text-purple-500" />}
                          </div>
                        </div>
                        <div>
                          <div className={cx('mb-1 text-[10px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
                            Environment
                          </div>
                          <EnvironmentBadge isDemo={account.is_demo} />
                        </div>
                        <div>
                          <div className={cx('mb-1 text-[10px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
                            Connection
                          </div>
                          {renderConnection(account)}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {!active && (
                          <button
                            type="button"
                            className={cx(PRIMARY_BTN, 'flex-1 py-1.5 text-xs')}
                            onClick={() => void onSwitch(account)}
                            disabled={switching}
                          >
                            {switching ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="swap" className="h-3.5 w-3.5" />}
                            Switch to account
                          </button>
                        )}
                        <button
                          type="button"
                          className={cx(SECONDARY_BTN, 'flex-1 py-1.5 text-xs')}
                          onClick={() => {
                            onClearError();
                            setDetailsTarget(account);
                          }}
                        >
                          <Icon name="eye" className="h-3.5 w-3.5" />
                          Details
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Create account modal */}
      <Modal
        open={createOpen}
        onClose={() => !creating && setCreateOpen(false)}
        title="Add account"
        description="Create a platform account inside a workspace. You will not be switched away from your current scope."
        size="lg"
        busy={creating}
        footer={
          <>
            <button type="button" className={SECONDARY_BTN} onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </button>
            <button type="submit" form="create-account-form" className={PRIMARY_BTN} disabled={creating || !newLabel.trim() || !createWorkspaceId}>
              {creating && <Spinner />}
              Add account
            </button>
          </>
        }
      >
        <form id="create-account-form" onSubmit={submitCreate} className="space-y-4">
          {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 sm:col-span-2">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Workspace</span>
              <select
                data-autofocus
                className={INPUT}
                value={createWorkspaceId ?? ''}
                onChange={(event) => setCreateWorkspaceId(Number(event.target.value) || null)}
              >
                {workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5 sm:col-span-2">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Account label</span>
              <input
                className={INPUT}
                placeholder="e.g. Nairobi shop"
                value={newLabel}
                onChange={(event) => setNewLabel(event.target.value)}
                required
              />
            </label>
            <label className="block space-y-1.5">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Platform</span>
              <select
                className={INPUT}
                value={newPlatform}
                onChange={(event) => handlePlatformChange(event.target.value)}
              >
                {PLATFORM_ORDER.map((platform) => (
                  <option key={platform} value={platform}>
                    {platformLabel(platform)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Authentication method</span>
              <select
                className={INPUT}
                value={newAuth}
                onChange={(event) => handleAuthChange(event.target.value)}
              >
                {authForPlatform.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode.toUpperCase()}
                  </option>
                ))}
              </select>
              <span className={cx('block text-xs', TEXT_MUTED)}>
                {newPlatform === 'whatsapp'
                  ? 'WhatsApp supports MOCK (offline demo) and QR (WhatsApp Web session).'
                  : `${platformLabel(newPlatform)} supports MOCK (offline demo) and OAUTH.`}
              </span>
            </label>
          </div>

          <div className={cx(NESTED, 'flex flex-wrap items-center justify-between gap-3 p-3.5')}>
            <div>
              <div className="flex items-center gap-2">
                <EnvironmentBadge isDemo={newAuth === 'mock' ? true : newDemo} />
                <span className={cx('text-sm font-medium', TEXT_PRIMARY)}>
                  {newAuth === 'mock' ? 'DEMO environment' : newDemo ? 'DEMO environment' : 'LIVE environment'}
                </span>
              </div>
              <p className={cx('mt-1 text-xs', TEXT_MUTED)}>
                DEMO accounts run offline through the mock adapter and need no credentials.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-accent"
                checked={newAuth === 'mock' ? true : newDemo}
                disabled={newAuth === 'mock'}
                onChange={(event) => setNewDemo(event.target.checked)}
              />
              <span className={TEXT_SECONDARY}>Demo account</span>
            </label>
          </div>

          {createWorkspaceId && !targetIsActive && targetWorkspace && (
            <InlineBanner
              tone="info"
              message={`This account will be created in “${targetWorkspace.name}”. Your active workspace and account will stay unchanged.`}
            />
          )}
        </form>
      </Modal>

      {/* Edit account label modal */}
      <Modal
        open={editTarget !== null}
        onClose={() => !isPending(`acct:rename:${editTarget?.id ?? 0}`) && setEditTarget(null)}
        title="Edit account label"
        description="The label is how this account appears across the dashboard. Platform, workspace and data stay unchanged."
        size="sm"
        busy={isPending(`acct:rename:${editTarget?.id ?? 0}`)}
        footer={
          <>
            <button
              type="button"
              className={SECONDARY_BTN}
              onClick={() => setEditTarget(null)}
              disabled={isPending(`acct:rename:${editTarget?.id ?? 0}`)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="edit-account-form"
              className={PRIMARY_BTN}
              disabled={isPending(`acct:rename:${editTarget?.id ?? 0}`) || !editLabel.trim()}
            >
              {isPending(`acct:rename:${editTarget?.id ?? 0}`) && <Spinner />}
              Save label
            </button>
          </>
        }
      >
        <form id="edit-account-form" onSubmit={submitEdit} className="space-y-4">
          {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
          <label className="block space-y-1.5">
            <span className={cx('text-sm font-medium', TEXT_SECONDARY)}>Account label</span>
            <input
              data-autofocus
              className={INPUT}
              value={editLabel}
              onChange={(event) => setEditLabel(event.target.value)}
              required
            />
          </label>
        </form>
      </Modal>

      {/* Account details modal */}
      <Modal
        open={detailsTarget !== null}
        onClose={() => setDetailsTarget(null)}
        title={detailsTarget ? detailsTarget.label : 'Account details'}
        description="Account configuration and backend connection metadata."
        size="lg"
        footer={
          detailsTarget ? (
            <>
              <button
                type="button"
                className={cx(
                  'mr-auto inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 dark:border-red-500/25 dark:text-red-300 dark:hover:bg-red-500/10',
                )}
                onClick={() => {
                  const account = detailsTarget;
                  setDetailsTarget(null);
                  openDelete(account);
                }}
              >
                <Icon name="trash" className="h-4 w-4" />
                Delete
              </button>
              <button
                type="button"
                className={SECONDARY_BTN}
                onClick={() => {
                  const account = detailsTarget;
                  setDetailsTarget(null);
                  openEdit(account);
                }}
              >
                <Icon name="edit" className="h-4 w-4" />
                Edit label
              </button>
              <button
                type="button"
                className={cx(PRIMARY_BTN, 'py-2')}
                disabled={
                  detailsTarget.id === activeAccountId ||
                  isPending(`acct:switch:${detailsTarget.id}`)
                }
                onClick={() => void onSwitch(detailsTarget)}
              >
                {isPending(`acct:switch:${detailsTarget.id}`) ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <Icon name="swap" className="h-4 w-4" />
                )}
                {detailsTarget.id === activeAccountId ? 'Active account' : 'Switch to account'}
              </button>
            </>
          ) : undefined
        }
      >
        {detailsTarget && (
          <div className="space-y-4">
            {(() => {
              const account = detailsTarget;
              const workspace = workspaces.find((item) => item.id === account.workspace_id);
              const conn = connectionInfo(account.connection_state, account.is_demo);
              return (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <PlatformAvatar platform={account.platform} size="lg" />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={cx('text-base font-semibold', TEXT_PRIMARY)}>{account.label}</span>
                        {account.id === activeAccountId && (
                          <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <PlatformBadge platform={account.platform} label={account.platform_label} />
                        <AuthModeBadge mode={account.auth_mode} />
                        <EnvironmentBadge isDemo={account.is_demo} />
                        <ConnectionStatusBadge state={account.connection_state} isDemo={account.is_demo} />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm dark:border-line/[0.12] dark:bg-surface-2">
                    <div className="flex items-start gap-2">
                      <Icon
                        name={conn.kind === 'connected' ? 'wifi' : conn.kind === 'disconnected' || conn.kind === 'error' ? 'wifiOff' : 'info'}
                        className={cx('mt-0.5 h-4 w-4 shrink-0', conn.text)}
                      />
                      <div>
                        <div className={cx('font-medium', conn.text)}>{conn.label}</div>
                        <div className={cx('mt-0.5 text-xs', TEXT_MUTED)}>{conn.description}</div>
                        {account.connection_message && (
                          <div className={cx('mt-1 text-xs', TEXT_SECONDARY)}>
                            Backend message: {account.connection_message}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <DetailItem label="Account name" value={account.label} />
                    <DetailItem label="Platform" value={account.platform_label ?? platformLabel(account.platform)} />
                    <DetailItem
                      label="Workspace"
                      value={workspace ? `${workspace.name} (#${workspace.id})` : `#${account.workspace_id}`}
                    />
                    <DetailItem label="Authentication" value={account.auth_mode.toUpperCase()} />
                    <DetailItem label="Environment" value={account.is_demo ? 'DEMO' : 'LIVE'} />
                    <DetailItem label="Connection status" value={conn.label} />
                    <DetailItem label="Account ID" value={`#${account.id}`} mono />
                    <DetailItem label="Workspace ID" value={`#${account.workspace_id}`} mono />
                    <DetailItem label="Created" value={formatDate(account.created_at)} />
                    <DetailItem label="Updated" value={formatDate(account.updated_at)} />
                    <DetailItem label="Connection updated" value={formatDate(account.connection_updated_at)} />
                  </dl>
                  <p className={cx('text-xs', TEXT_MUTED)}>
                    Credentials, tokens and session secrets are never shown here.
                  </p>
                </>
              );
            })()}
          </div>
        )}
      </Modal>

      {/* Delete account confirmation */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => !isPending(`acct:delete:${deleteTarget?.id ?? 0}`) && setDeleteTarget(null)}
        title="Delete account?"
        confirmLabel="Delete account"
        loading={isPending(`acct:delete:${deleteTarget?.id ?? 0}`)}
        onConfirm={() => void confirmDelete()}
      >
        {deleteTarget && (
          <div className="space-y-3">
            {error && <InlineBanner tone="error" message={error} onDismiss={onClearError} />}
            <p className={cx('text-sm', TEXT_SECONDARY)}>
              You are about to permanently delete{' '}
              <strong className={TEXT_PRIMARY}>{deleteTarget.label}</strong> from{' '}
              <strong className={TEXT_PRIMARY}>
                {workspaces.find((item) => item.id === deleteTarget.workspace_id)?.name ?? 'its workspace'}
              </strong>
              .
            </p>
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-200">
              Its products and history stay in the database but are no longer shown. Targets and
              connection state for this account are removed. The last remaining account cannot be deleted.
            </div>
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}

function DetailItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className={cx(NESTED, 'px-3.5 py-3')}>
      <dt className={cx('text-[10px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>{label}</dt>
      <dd className={cx('mt-1 break-words text-sm font-medium', TEXT_PRIMARY, mono && 'font-mono text-xs')}>
        {value}
      </dd>
    </div>
  );
}
