import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, getErrorMessage, type StoredScope } from '../api';
import ErrorBanner from '../components/ErrorBanner';
import PageHeader from '../components/PageHeader';
import {
  ACTION_BTN,
  ACTION_BTN_NEUTRAL,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD_PAD,
  INPUT,
  MUTED,
  NOTICE_SUCCESS,
  SUBPANEL,
  TABLE,
  TABLE_WRAP,
  TD,
  TH,
  THEAD_ROW,
  ROW,
} from '../ui';
import {
  PLATFORM_ORDER,
  platformBadgeClass,
  platformLabel,
  type AccountInfo,
  type ScopeInfo,
  type WorkspaceInfo,
  type WorkspaceTemplateInfo,
} from '../scope';

type Props = {
  scopeInfo: ScopeInfo | null;
  onScopeChange: (scope: StoredScope) => void | Promise<void>;
  onRefreshScope: () => void | Promise<void>;
  onOpenTargets?: () => void;
};

const AUTH_MODES = ['mock', 'oauth', 'qr'];

function DemoBadge({ isDemo }: { isDemo: boolean }) {
  return isDemo ? (
    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
      DEMO
    </span>
  ) : (
    <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
      Live
    </span>
  );
}

function PlatformBadge({ platform }: { platform: string }) {
  const badge = platform === 'whatsapp' ? 'WA' : platform === 'instagram' ? 'IG' : platform === 'facebook' ? 'FB' : platform === 'linkedin' ? 'IN' : 'X';
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${platformBadgeClass(platform)}`}>
      <span aria-hidden>{badge}</span>
      {platformLabel(platform)}
    </span>
  );
}

export default function AccountsPage({ scopeInfo, onScopeChange, onRefreshScope, onOpenTargets }: Props) {
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [accounts, setAccounts] = useState<AccountInfo[]>([]);
  const [templates, setTemplates] = useState<WorkspaceTemplateInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [workspaceName, setWorkspaceName] = useState('');
  const [accountWorkspaceId, setAccountWorkspaceId] = useState<number | null>(scopeInfo?.workspace_id ?? null);
  const [accountLabel, setAccountLabel] = useState('');
  const [accountPlatform, setAccountPlatform] = useState('whatsapp');
  const [accountAuth, setAccountAuth] = useState('mock');
  const [accountDemo, setAccountDemo] = useState(true);

  const [templateName, setTemplateName] = useState('');
  const [templateKind, setTemplateKind] = useState<'product' | 'campaign'>('product');

  const activeWorkspaceId = scopeInfo?.workspace_id ?? null;
  const activeAccountId = scopeInfo?.account_id ?? null;

  const load = useCallback(async () => {
    try {
      const [wsRes, tplRes] = await Promise.all([
        api.get<WorkspaceInfo[]>('/workspaces'),
        api.get<WorkspaceTemplateInfo[]>('/workspace-templates'),
      ]);
      setWorkspaces(Array.isArray(wsRes.data) ? wsRes.data : []);
      setTemplates(Array.isArray(tplRes.data) ? tplRes.data : []);
      if (activeWorkspaceId) {
        const acctRes = await api.get<AccountInfo[]>('/accounts', {
          params: { workspace_id: activeWorkspaceId },
        });
        setAccounts(Array.isArray(acctRes.data) ? acctRes.data : []);
      } else {
        setAccounts([]);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [activeWorkspaceId, activeAccountId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    setAccountWorkspaceId(activeWorkspaceId);
  }, [activeWorkspaceId]);

  const activeWorkspace = useMemo(
    () => workspaces.find((workspace) => workspace.id === activeWorkspaceId) ?? null,
    [workspaces, activeWorkspaceId],
  );
  const activeAccount = useMemo(
    () => accounts.find((account) => account.id === activeAccountId) ?? null,
    [accounts, activeAccountId],
  );

  const withBusy = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const createWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;
    withBusy(async () => {
      const res = await api.post<WorkspaceInfo>('/workspaces', { name: workspaceName.trim() });
      setWorkspaceName('');
      setNotice(`Workspace “${res.data.name}” created.`);
      await onRefreshScope();
    });
  };

  const switchWorkspace = async (workspace: WorkspaceInfo) => {
    setError(null);
    await onScopeChange({ workspaceId: workspace.id, accountId: null });
  };

  const deleteWorkspace = (workspace: WorkspaceInfo) => {
    if (!window.confirm(`Delete workspace “${workspace.name}”? It must have no accounts.`)) return;
    withBusy(async () => {
      await api.delete(`/workspaces/${workspace.id}`);
      if (workspace.id === activeWorkspaceId) {
        await onScopeChange({ workspaceId: null, accountId: null });
      }
    });
  };

  const createAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const targetWorkspaceId = accountWorkspaceId ?? activeWorkspaceId;
    if (!targetWorkspaceId || !accountLabel.trim()) return;
    withBusy(async () => {
      const res = await api.post<AccountInfo>(`/workspaces/${targetWorkspaceId}/accounts`, {
        platform: accountPlatform,
        label: accountLabel.trim(),
        auth_mode: accountAuth,
        is_demo: accountDemo,
      });
      setAccountLabel('');
      setNotice(`Account “${res.data.label}” created.`);
      await onRefreshScope();
      await onScopeChange({ workspaceId: targetWorkspaceId, accountId: res.data.id });
    });
  };

  const switchAccount = async (account: AccountInfo) => {
    setError(null);
    await onScopeChange({ workspaceId: account.workspace_id, accountId: account.id });
  };

  const updateAuthMode = (account: AccountInfo, authMode: string) => {
    withBusy(async () => {
      await api.patch(`/accounts/${account.id}`, { auth_mode: authMode });
      setNotice(`“${account.label}” now uses ${authMode.toUpperCase()}.`);
      await onRefreshScope();
    });
  };

  const deleteAccount = (account: AccountInfo) => {
    if (!window.confirm(`Delete account “${account.label}”? Its products and history stay in the database but are no longer shown.`)) return;
    withBusy(async () => {
      await api.delete(`/accounts/${account.id}`);
      if (account.id === activeAccountId) {
        await onScopeChange({ workspaceId: activeWorkspaceId, accountId: null });
      }
    });
  };

  const createTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAccountId || !templateName.trim()) return;
    withBusy(async () => {
      const res = await api.post<{ row_count: number }>('/workspace-templates', {
        kind: templateKind,
        name: templateName.trim(),
        source_account_id: activeAccountId,
      });
      setTemplateName('');
      setNotice(`Template saved with ${res.data.row_count} row${res.data.row_count === 1 ? '' : 's'}.`);
    });
  };

  const cloneTemplate = (template: WorkspaceTemplateInfo) => {
    if (!activeAccountId) return;
    withBusy(async () => {
      const res = await api.post<{ created: number }>(`/workspace-templates/${template.id}/clone`, {
        account_id: activeAccountId,
      });
      setNotice(`Cloned ${res.data.created} ${template.kind} row${res.data.created === 1 ? '' : 's'} into “${activeAccount?.label ?? 'this account'}”.`);
    });
  };

  const deleteTemplate = (template: WorkspaceTemplateInfo) => {
    if (!window.confirm(`Delete template “${template.name}”?`)) return;
    withBusy(async () => {
      await api.delete(`/workspace-templates/${template.id}`);
    });
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workspaces & Accounts"
        description="One dashboard, many isolated workspaces and platform accounts. Switch scope from the sidebar."
      />

      <ErrorBanner message={error} onDismiss={() => setError(null)} />
      {notice && (
        <div className={`flex items-start justify-between gap-3 ${NOTICE_SUCCESS}`}>
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="text-xs hover:underline">
            Dismiss
          </button>
        </div>
      )}

      <div className={`${CARD_PAD} flex flex-wrap items-center gap-3 text-sm`}>
        <span className={MUTED}>Active scope</span>
        <span className="font-semibold">{scopeInfo?.workspace_name ?? '…'}</span>
        <span className={MUTED}>/</span>
        <span className="font-semibold">{scopeInfo?.account_label ?? '…'}</span>
        {scopeInfo && <PlatformBadge platform={scopeInfo.platform} />}
        {scopeInfo && <DemoBadge isDemo={scopeInfo.is_demo} />}
        <span className={`text-xs ${MUTED}`}>account #{scopeInfo?.account_id ?? '—'} · workspace #{scopeInfo?.workspace_id ?? '—'}</span>
      </div>

      {/* Workspaces */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Workspaces</h2>
        <div className={CARD_PAD}>
          <form onSubmit={createWorkspace} className="flex flex-wrap items-end gap-2">
            <input
              className={`${INPUT} min-w-[220px] flex-1`}
              placeholder="New workspace name"
              value={workspaceName}
              onChange={(e) => setWorkspaceName(e.target.value)}
            />
            <button className={BTN_PRIMARY} disabled={busy || !workspaceName.trim()}>
              Create workspace
            </button>
          </form>
        </div>
        <div className={TABLE_WRAP}>
          <table className={TABLE}>
            <thead className={THEAD_ROW}>
              <tr>
                <th className={TH}>Workspace</th>
                <th className={TH}>Accounts</th>
                <th className={TH}>Status</th>
                <th className={TH}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {workspaces.length === 0 && (
                <tr>
                  <td className={TD} colSpan={4}>
                    <span className={MUTED}>No workspaces yet.</span>
                  </td>
                </tr>
              )}
              {workspaces.map((workspace) => {
                const active = workspace.id === activeWorkspaceId;
                return (
                  <tr key={workspace.id} className={active ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ROW}>
                    <td className={TD}>
                      <div className="font-medium">{workspace.name}</div>
                      {workspace.slug && <div className={`text-xs ${MUTED}`}>{workspace.slug}</div>}
                    </td>
                    <td className={TD}>{workspace.account_count}</td>
                    <td className={TD}>{active ? 'Active' : '—'}</td>
                    <td className={TD}>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className={ACTION_BTN}
                          onClick={() => switchWorkspace(workspace)}
                          disabled={active || busy || workspace.account_count === 0}
                          title={workspace.account_count === 0 ? 'Add an account to this workspace first' : undefined}
                        >
                          Switch to
                        </button>
                        <button
                          type="button"
                          className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
                          onClick={() => deleteWorkspace(workspace)}
                          disabled={busy || workspace.account_count > 0}
                          title={workspace.account_count > 0 ? 'Move or delete this workspace’s accounts first' : undefined}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Accounts in the active workspace */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">
          Accounts in {activeWorkspace?.name ?? 'this workspace'}
        </h2>
        {!activeWorkspaceId && <p className={MUTED}>Select or create a workspace first.</p>}
        {activeWorkspaceId && (
          <>
            <div className={CARD_PAD}>
              <form onSubmit={createAccount} className="grid grid-cols-1 gap-2 md:grid-cols-6">
                <select
                  className={`${INPUT} md:col-span-2`}
                  value={accountWorkspaceId ?? ''}
                  onChange={(e) => setAccountWorkspaceId(Number(e.target.value) || null)}
                  title="Workspace for the new account"
                >
                  {workspaces.map((workspace) => (
                    <option key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </option>
                  ))}
                </select>
                <input
                  className={`${INPUT} md:col-span-2`}
                  placeholder="Account label (e.g. Nairobi shop)"
                  value={accountLabel}
                  onChange={(e) => setAccountLabel(e.target.value)}
                />
                <select className={INPUT} value={accountPlatform} onChange={(e) => setAccountPlatform(e.target.value)}>
                  {PLATFORM_ORDER.map((platform) => (
                    <option key={platform} value={platform}>
                      {platformLabel(platform)}
                    </option>
                  ))}
                </select>
                <select className={INPUT} value={accountAuth} onChange={(e) => setAccountAuth(e.target.value)}>
                  {AUTH_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode.toUpperCase()}
                    </option>
                  ))}
                </select>
                <label className={`flex items-center gap-2 text-sm ${MUTED}`}>
                  <input type="checkbox" checked={accountDemo} onChange={(e) => setAccountDemo(e.target.checked)} />
                  Demo
                </label>
                <div className="flex flex-wrap items-center gap-2 md:col-span-5">
                  <button className={BTN_PRIMARY} disabled={busy || !accountLabel.trim()}>
                    Add account
                  </button>
                  <span className={`text-xs ${MUTED}`}>
                    DEMO accounts work offline with the mock adapter and need no credentials.
                  </span>
                </div>
              </form>
            </div>
            <div className={TABLE_WRAP}>
              <table className={TABLE}>
                <thead className={THEAD_ROW}>
                  <tr>
                    <th className={TH}>Account</th>
                    <th className={TH}>Platform</th>
                    <th className={TH}>Auth</th>
                    <th className={TH}>Mode</th>
                    <th className={TH}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.length === 0 && (
                    <tr>
                      <td className={TD} colSpan={5}>
                        <span className={MUTED}>No accounts in this workspace yet.</span>
                      </td>
                    </tr>
                  )}
                  {accounts.map((account) => {
                    const active = account.id === activeAccountId;
                    return (
                      <tr key={account.id} className={active ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ROW}>
                        <td className={TD}>
                          <div className="flex items-center gap-2 font-medium">
                            {account.label}
                            {active && <span className="text-xs font-normal text-indigo-600 dark:text-indigo-300">(active)</span>}
                          </div>
                          <div className={`text-xs ${MUTED}`}>#{account.id}</div>
                        </td>
                        <td className={TD}>
                          <PlatformBadge platform={account.platform} />
                        </td>
                        <td className={TD}>
                          <span className="uppercase text-xs">{account.auth_mode}</span>
                        </td>
                        <td className={TD}>
                          <DemoBadge isDemo={account.is_demo} />
                        </td>
                        <td className={TD}>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" className={ACTION_BTN} onClick={() => switchAccount(account)} disabled={active || busy}>
                              Switch to
                            </button>
                            {account.auth_mode !== 'mock' && (
                              <button type="button" className={ACTION_BTN} onClick={() => updateAuthMode(account, 'mock')} disabled={busy}>
                                Use DEMO
                              </button>
                            )}
                            {account.platform !== 'whatsapp' && account.auth_mode === 'mock' && (
                              <button type="button" className={ACTION_BTN} onClick={() => updateAuthMode(account, 'oauth')} disabled={busy}>
                                Use OAuth
                              </button>
                            )}
                            {account.platform === 'whatsapp' && account.auth_mode !== 'qr' && (
                              <button type="button" className={ACTION_BTN} onClick={() => updateAuthMode(account, 'qr')} disabled={busy}>
                                Use QR
                              </button>
                            )}
                            <button
                              type="button"
                              className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
                              onClick={() => deleteAccount(account)}
                              disabled={busy}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Targets live in one place for every account. */}
      <section className={`${CARD_PAD} space-y-2`}>
        <h2 className="text-lg font-semibold">Publishing targets</h2>
        <p className={`text-xs ${MUTED}`}>
          Pages, profiles, channels and WhatsApp groups are managed once on the <strong>Targets</strong> page in the
          sidebar. Targets belong to the active account and are never shared across workspaces.
        </p>
        {!activeAccountId && <p className={MUTED}>Switch to an account to see its targets.</p>}
        {onOpenTargets && (
          <button type="button" className={BTN_SECONDARY} onClick={onOpenTargets}>
            Open Targets
          </button>
        )}
      </section>

      {/* Workspace templates */}
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Workspace templates</h2>
        <p className={`text-xs ${MUTED}`}>
          Snapshot products or campaigns from one account and clone independent copies into another account in this workspace.
        </p>
        <div className={CARD_PAD}>
          <form onSubmit={createTemplate} className="grid grid-cols-1 gap-2 md:grid-cols-4">
            <input
              className={`${INPUT} md:col-span-2`}
              placeholder="Template name"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            />
            <select className={INPUT} value={templateKind} onChange={(e) => setTemplateKind(e.target.value as 'product' | 'campaign')}>
              <option value="product">Products</option>
              <option value="campaign">Campaigns</option>
            </select>
            <button className={BTN_SECONDARY} disabled={busy || !templateName.trim() || !activeAccountId}>
              Save snapshot
            </button>
          </form>
          {!activeAccountId && <p className={`mt-2 text-xs ${MUTED}`}>Switch to an account to snapshot its data.</p>}
        </div>
        <div className={`${SUBPANEL} divide-y divide-slate-200 dark:divide-[#1f1f1f]`}>
          {templates.length === 0 && <div className={`p-4 text-sm ${MUTED}`}>No templates yet.</div>}
          {templates.map((template) => (
            <div key={template.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div>
                <div className="font-medium">{template.name}</div>
                <div className={`text-xs ${MUTED}`}>
                  {template.kind === 'product' ? 'Products' : 'Campaigns'} · #{template.id}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={ACTION_BTN} onClick={() => cloneTemplate(template)} disabled={busy || !activeAccountId}>
                  Clone into active account
                </button>
                <button
                  type="button"
                  className={`${ACTION_BTN_NEUTRAL} border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50`}
                  onClick={() => deleteTemplate(template)}
                  disabled={busy}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
