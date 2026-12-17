import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, getErrorMessage, type StoredScope } from '../api';
import {
  platformLabel,
  type AccountInfo,
  type ScopeInfo,
  type WorkspaceInfo,
  type WorkspaceTemplateInfo,
} from '../scope';
import AccountManagement, { type CreateAccountPayload } from './accounts/AccountManagement';
import { ActiveScopePanel, PublishingTargetsPanel } from './accounts/ActiveScopePanel';
import TemplatesPanel from './accounts/TemplatesPanel';
import WorkspaceManagement from './accounts/WorkspaceManagement';
import {
  AuthModeBadge,
  EnvironmentBadge,
  Icon,
  InlineBanner,
  Modal,
  PlatformAvatar,
  SECONDARY_BTN,
  Spinner,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  cx,
} from './accounts/ui';

type Props = {
  scopeInfo: ScopeInfo | null;
  onScopeChange: (scope: StoredScope) => void | Promise<void>;
  onRefreshScope: () => void | Promise<void>;
  onOpenTargets?: () => void;
};

type DetailsRequest = { accountId: number; nonce: number };

export default function AccountsPage({ scopeInfo, onScopeChange, onRefreshScope, onOpenTargets }: Props) {
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [templates, setTemplates] = useState<WorkspaceTemplateInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const pendingRef = useRef<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [switchOpen, setSwitchOpen] = useState(false);
  const [detailsRequest, setDetailsRequest] = useState<DetailsRequest | null>(null);

  const activeWorkspaceId = scopeInfo?.workspace_id ?? null;
  const activeAccountId = scopeInfo?.account_id ?? null;

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );
  const activeAccount = useMemo(() => {
    if (!activeAccountId) return null;
    return (
      accounts.find((account) => account.id === activeAccountId) ??
      scopeInfo?.accounts.find((account) => account.id === activeAccountId) ??
      null
    );
  }, [accounts, scopeInfo, activeAccountId]);

  const fetchAll = useCallback(async () => {
    const [wsRes, tplRes] = await Promise.all([
      api.get<WorkspaceInfo[]>('/workspaces'),
      api.get<WorkspaceTemplateInfo[]>('/workspace-templates'),
    ]);
    let acctData: AccountInfo[] = [];
    if (activeWorkspaceId) {
      const acctRes = await api.get<AccountInfo[]>('/accounts', {
        params: { workspace_id: activeWorkspaceId },
      });
      acctData = Array.isArray(acctRes.data) ? acctRes.data : [];
    }
    return {
      workspaces: Array.isArray(wsRes.data) ? wsRes.data : [],
      templates: Array.isArray(tplRes.data) ? tplRes.data : [],
      accounts: acctData,
    };
  }, [activeWorkspaceId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAll()
      .then((data) => {
        if (cancelled) return;
        setWorkspaces(data.workspaces);
        setTemplates(data.templates);
        setAccounts(data.accounts);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll]);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchAll();
      setWorkspaces(data.workspaces);
      setTemplates(data.templates);
      setAccounts(data.accounts);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [fetchAll]);

  const isPending = useCallback((key: string) => Boolean(pending[key]), [pending]);

  const runOp = useCallback(async (key: string, fn: () => Promise<void>): Promise<boolean> => {
    if (pendingRef.current.has(key)) return false;
    pendingRef.current.add(key);
    setPending((prev) => ({ ...prev, [key]: true }));
    setError(null);
    try {
      await fn();
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    } finally {
      pendingRef.current.delete(key);
      setPending((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }, []);

  /* ── Workspaces ─────────────────────────────────────────────────────── */

  const createWorkspace = (name: string, slug: string) =>
    runOp('ws:create', async () => {
      const res = await api.post<WorkspaceInfo>('/workspaces', slug ? { name, slug } : { name });
      setNotice(`Workspace “${res.data.name}” created.`);
      await refresh();
      await onRefreshScope();
    });

  const switchWorkspace = (workspace: WorkspaceInfo) =>
    runOp(`ws:switch:${workspace.id}`, async () => {
      await onScopeChange({ workspaceId: workspace.id, accountId: null });
    });

  const renameWorkspace = (workspace: WorkspaceInfo, name: string) =>
    runOp(`ws:rename:${workspace.id}`, async () => {
      const res = await api.patch<WorkspaceInfo>(`/workspaces/${workspace.id}`, { name });
      setNotice(`Workspace renamed to “${res.data.name}”.`);
      await refresh();
      await onRefreshScope();
    });

  const deleteWorkspace = (workspace: WorkspaceInfo) =>
    runOp(`ws:delete:${workspace.id}`, async () => {
      await api.delete(`/workspaces/${workspace.id}`);
      setNotice(`Workspace “${workspace.name}” deleted.`);
      if (workspace.id === activeWorkspaceId) {
        await onScopeChange({ workspaceId: null, accountId: null });
      } else {
        await refresh();
        await onRefreshScope();
      }
    });

  /* ── Accounts ───────────────────────────────────────────────────────── */

  const createAccount = (workspaceId: number, payload: CreateAccountPayload) =>
    runOp('acct:create', async () => {
      const res = await api.post<AccountInfo>(`/workspaces/${workspaceId}/accounts`, payload);
      const target = workspaces.find((workspace) => workspace.id === workspaceId);
      setNotice(
        `Account “${res.data.label}” created in “${target?.name ?? 'workspace'}”. Your active scope was not changed.`,
      );
      await refresh();
      await onRefreshScope();
    });

  const switchAccount = (account: AccountInfo) =>
    runOp(`acct:switch:${account.id}`, async () => {
      await onScopeChange({ workspaceId: account.workspace_id, accountId: account.id });
    });

  const updateAuthMode = (account: AccountInfo, authMode: string) =>
    runOp(`acct:auth:${account.id}`, async () => {
      await api.patch(`/accounts/${account.id}`, { auth_mode: authMode });
      setNotice(`“${account.label}” now uses ${authMode.toUpperCase()}.`);
      await refresh();
      await onRefreshScope();
    });

  const renameAccount = (account: AccountInfo, label: string) =>
    runOp(`acct:rename:${account.id}`, async () => {
      const res = await api.patch<AccountInfo>(`/accounts/${account.id}`, { label });
      setNotice(`Account renamed to “${res.data.label}”.`);
      await refresh();
      await onRefreshScope();
    });

  const deleteAccount = (account: AccountInfo) =>
    runOp(`acct:delete:${account.id}`, async () => {
      await api.delete(`/accounts/${account.id}`);
      setNotice(`Account “${account.label}” deleted.`);
      if (account.id === activeAccountId) {
        await onScopeChange({ workspaceId: activeWorkspaceId, accountId: null });
        await onRefreshScope();
      } else {
        await refresh();
        await onRefreshScope();
      }
    });

  /* ── Templates ──────────────────────────────────────────────────────── */

  const createTemplate = (name: string, kind: 'product' | 'campaign') =>
    runOp('tpl:create', async () => {
      if (!activeAccountId) throw new Error('Switch to an account to snapshot its data.');
      const res = await api.post<{ row_count: number }>('/workspace-templates', {
        kind,
        name,
        source_account_id: activeAccountId,
      });
      setNotice(
        `Template “${name}” saved with ${res.data.row_count} row${res.data.row_count === 1 ? '' : 's'}.`,
      );
      await refresh();
    });

  const cloneTemplate = (template: WorkspaceTemplateInfo, accountId: number) =>
    runOp(`tpl:clone:${template.id}`, async () => {
      const res = await api.post<{ created: number }>(`/workspace-templates/${template.id}/clone`, {
        account_id: accountId,
      });
      const dest = accounts.find((account) => account.id === accountId);
      setNotice(
        `Cloned ${res.data.created} ${template.kind === 'product' ? 'product' : 'campaign'} row${
          res.data.created === 1 ? '' : 's'
        } into “${dest?.label ?? activeAccount?.label ?? 'active account'}”.`,
      );
      await refresh();
    });

  const deleteTemplate = (template: WorkspaceTemplateInfo) =>
    runOp(`tpl:delete:${template.id}`, async () => {
      await api.delete(`/workspace-templates/${template.id}`);
      setNotice(`Template “${template.name}” deleted.`);
      await refresh();
    });

  /* ── Derived presentation values ────────────────────────────────────── */

  const totalWorkspaces = workspaces.length;
  const totalAccounts = useMemo(
    () => workspaces.reduce((sum, workspace) => sum + (workspace.account_count || 0), 0),
    [workspaces],
  );

  const openActiveDetails = () => {
    if (!activeAccountId) return;
    setError(null);
    setDetailsRequest({ accountId: activeAccountId, nonce: Date.now() });
  };

  const handleSwitchFromModal = async (account: AccountInfo) => {
    const ok = await switchAccount(account);
    if (ok) setSwitchOpen(false);
  };

  const activePlatform = activeAccount?.platform ?? scopeInfo?.platform ?? 'whatsapp';

  return (
    <div className="space-y-6 pb-8">
      {/* Hero header */}
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 dark:border-line/[0.13] dark:bg-gradient-to-br dark:from-surface-2 dark:via-surface-1 dark:to-surface-0">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-accent/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-32 left-1/3 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="relative shrink-0">
              <div
                aria-hidden
                className="absolute inset-0 rounded-2xl bg-accent/50 blur-xl"
              />
              <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_16px_40px_-14px_rgb(var(--accent-rgb)/0.95)] ring-1 ring-white/15">
                <Icon name="whatsapp" className="h-7 w-7" strokeWidth={1.7} />
              </div>
            </div>
            <div className="min-w-0">
              <p className={cx('text-[11px] font-bold uppercase tracking-[0.18em]', TEXT_MUTED)}>
                Account command centre
              </p>
              <h1 className={cx('mt-1 text-2xl font-bold tracking-tight sm:text-3xl', TEXT_PRIMARY)}>
                Workspaces &amp; Accounts
              </h1>
              <p className={cx('mt-2 max-w-2xl text-sm leading-relaxed', TEXT_SECONDARY)}>
                Manage your connected platforms, workspaces, bot accounts and reusable templates from one
                place.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
              <Icon name="building" className="h-4 w-4 text-accent dark:text-accent-soft" />
              <span className={TEXT_MUTED}>Workspaces</span>
              <span className={cx('font-semibold', TEXT_PRIMARY)}>
                {loading ? '—' : totalWorkspaces}
              </span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
              <Icon name="layers" className="h-4 w-4 text-cyan-500 dark:text-cyan-300" />
              <span className={TEXT_MUTED}>Accounts</span>
              <span className={cx('font-semibold', TEXT_PRIMARY)}>
                {loading ? '—' : totalAccounts}
              </span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs dark:border-line/[0.14] dark:bg-surface-2/80">
              <PlatformAvatar platform={activePlatform} size="sm" />
              <span className={cx('font-medium', TEXT_SECONDARY)}>
                {platformLabel(activePlatform)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {error && <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />}
      {notice && <InlineBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />}

      <ActiveScopePanel
        scopeInfo={scopeInfo}
        activeAccount={activeAccount}
        onOpenDetails={openActiveDetails}
        onSwitchAccount={() => setSwitchOpen(true)}
      />

      <WorkspaceManagement
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        activeWorkspaceAccounts={accounts}
        loading={loading}
        isPending={isPending}
        error={error}
        onClearError={() => setError(null)}
        onCreate={createWorkspace}
        onSwitch={switchWorkspace}
        onRename={renameWorkspace}
        onDelete={deleteWorkspace}
      />

      <AccountManagement
        workspaces={workspaces}
        accounts={accounts}
        activeWorkspaceId={activeWorkspaceId}
        activeWorkspaceName={activeWorkspace?.name ?? scopeInfo?.workspace_name ?? null}
        activeAccountId={activeAccountId}
        loading={loading}
        isPending={isPending}
        error={error}
        onClearError={() => setError(null)}
        onCreate={createAccount}
        onSwitch={switchAccount}
        onUpdateAuth={updateAuthMode}
        onRename={renameAccount}
        onDelete={deleteAccount}
        detailsRequest={detailsRequest}
      />

      <PublishingTargetsPanel activeAccount={activeAccount} onOpenTargets={onOpenTargets} />

      <TemplatesPanel
        templates={templates}
        activeWorkspaceName={activeWorkspace?.name ?? scopeInfo?.workspace_name ?? null}
        activeAccount={activeAccount}
        loading={loading}
        isPending={isPending}
        error={error}
        onClearError={() => setError(null)}
        onCreate={createTemplate}
        onClone={cloneTemplate}
        onDelete={deleteTemplate}
      />

      {/* Account switcher modal (active workspace accounts) */}
      <Modal
        open={switchOpen}
        onClose={() => setSwitchOpen(false)}
        title="Switch account"
        description="Choose the active account for this workspace. You can also change workspaces from the sidebar."
        size="md"
      >
        <div className="space-y-2">
          {scopeInfo?.accounts.length === 0 && (
            <p className={cx('text-sm', TEXT_MUTED)}>No accounts in this workspace yet.</p>
          )}
          {scopeInfo?.accounts.map((account) => {
            const active = account.id === activeAccountId;
            const switching = isPending(`acct:switch:${account.id}`);
            return (
              <button
                key={account.id}
                type="button"
                disabled={active || switching}
                onClick={() => void handleSwitchFromModal(account)}
                className={cx(
                  'flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed',
                  active
                    ? 'border-purple-300 bg-purple-50/70 dark:border-accent/40 dark:bg-accent/10'
                    : 'border-slate-200 hover:border-purple-300 hover:bg-slate-50 dark:border-line/[0.14] dark:hover:border-accent/35 dark:hover:bg-surface-2',
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <PlatformAvatar platform={account.platform} />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cx('truncate text-sm font-semibold', TEXT_PRIMARY)}>
                        {account.label}
                      </span>
                      {active && (
                        <span className="rounded-full border border-purple-300 bg-purple-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-700 dark:border-accent/40 dark:bg-accent/20 dark:text-accent-pale">
                          Active
                        </span>
                      )}
                    </span>
                    <span className={cx('mt-0.5 block text-xs', TEXT_MUTED)}>
                      {platformLabel(account.platform)} · Account #{account.id}
                    </span>
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <AuthModeBadge mode={account.auth_mode} />
                  <EnvironmentBadge isDemo={account.is_demo} />
                  {switching ? (
                    <Spinner className="h-4 w-4 text-purple-500" />
                  ) : !active ? (
                    <Icon name="swap" className="h-4 w-4 text-slate-400 dark:text-ink-muted" />
                  ) : null}
                </span>
              </button>
            );
          })}
          <div className="flex justify-end pt-2">
            <button type="button" className={SECONDARY_BTN} onClick={() => setSwitchOpen(false)}>
              Close
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
