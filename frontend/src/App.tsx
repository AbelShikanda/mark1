import { useCallback, useEffect, useRef, useState } from 'react';
import { api, API_BASE, getStoredScope, setStoredScope, type StoredScope } from './api';
import OverviewPage from './pages/OverviewPage';
import ProductsPage from './pages/ProductsPage';
import TargetsPage from './pages/TargetsPage';
import ClientsPage from './pages/ClientsPage';
import CampaignsPage from './pages/CampaignsPage';
import SchedulesPage from './pages/SchedulesPage';
import AnalyticsPage from './pages/AnalyticsPage';
import LogsPage from './pages/LogsPage';
import LivePage from './pages/LivePage';
import SettingsPage from './pages/SettingsPage';
import FeedbackPage from './pages/FeedbackPage';
import MarketPage from './pages/MarketPage';
import DataflowPage from './pages/DataflowPage';
import AccountsPage from './pages/AccountsPage';
import ThemeToggle from './components/ThemeToggle';
import UpdateBell from './components/UpdateBell';
import { InstallAppButton } from './components/InstallApp';
import PwaUpdateToast from './components/PwaUpdateToast';
import { ConfirmDialog, Icon, type IconName } from './pages/accounts/ui';
import { platformLabel, type ScopeInfo } from './scope';
import { APP_SHELL, MAIN, PAGE, SIDEBAR, SIDEBAR_NAV_ITEM, SIDEBAR_NAV_ITEM_ACTIVE } from './ui';

type Page =
  | 'overview'
  | 'accounts'
  | 'products'
  | 'targets'
  | 'clients'
  | 'campaigns'
  | 'live'
  | 'schedules'
  | 'analytics'
  | 'logs'
  | 'settings'
  | 'dataflow'
  | 'feedback'
  | 'market';

const PAGE_ICONS: Record<Page, IconName> = {
  overview: 'grid',
  accounts: 'building',
  market: 'pieChart',
  products: 'package',
  targets: 'target',
  clients: 'users',
  campaigns: 'megaphone',
  live: 'activity',
  schedules: 'calendar',
  analytics: 'barChart',
  logs: 'fileText',
  dataflow: 'zap',
  feedback: 'messageQuestion',
  settings: 'settings',
};

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ key: Page; label: string }>;
}> = [
  {
    label: 'Home',
    items: [{ key: 'overview', label: 'Overview' }],
  },
  {
    label: 'Workspace',
    items: [
      { key: 'accounts', label: 'Accounts' },
      { key: 'market', label: 'Market' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { key: 'products', label: 'Products' },
      { key: 'targets', label: 'Targets' },
      { key: 'clients', label: 'Clients' },
      { key: 'campaigns', label: 'Campaigns' },
    ],
  },
  {
    label: 'Monitoring',
    items: [
      { key: 'live', label: 'Live' },
      { key: 'schedules', label: 'Schedules' },
      { key: 'analytics', label: 'Analytics' },
      { key: 'logs', label: 'Logs' },
      { key: 'dataflow', label: 'Dataflow' },
    ],
  },
  {
    label: 'Support',
    items: [
      { key: 'feedback', label: 'Feedback' },
      { key: 'settings', label: 'Settings' },
    ],
  },
];
type Connection = { state: string; message: string | null };

const CONNECTION_DOT: Record<string, string> = {
  connected: 'bg-emerald-400',
  launching: 'bg-amber-400',
  loading: 'bg-amber-400',
  reconnecting: 'bg-amber-400',
  waiting_login: 'bg-blue-400',
  waiting_qr: 'bg-blue-400',
  disconnected: 'bg-red-400',
  error: 'bg-red-400',
  stopped: 'bg-slate-400',
  unknown: 'bg-slate-500',
};

const CONNECTION_LABEL: Record<string, string> = {
  connected: 'WhatsApp connected',
  launching: 'WhatsApp launching',
  loading: 'WhatsApp loading',
  reconnecting: 'WhatsApp reconnecting',
  waiting_login: 'WhatsApp login needed',
  waiting_qr: 'WhatsApp QR needed',
  disconnected: 'WhatsApp disconnected',
  error: 'WhatsApp error',
  stopped: 'WhatsApp stopped',
  unknown: 'WhatsApp unknown',
};

const COLLAPSE_KEY = 'sidebar_collapsed';
const DEFAULT_CONNECTION_POLL_MS = 5000;
const CONNECTION_POLL_SETTING = 'connection_poll_ms';

const PAGE_KEYS: Page[] = [
  'overview',
  'accounts',
  'market',
  'products',
  'targets',
  'clients',
  'campaigns',
  'live',
  'schedules',
  'analytics',
  'logs',
  'dataflow',
  'feedback',
  'settings',
];

function pageFromHash(): Page {
  try {
    const raw = window.location.hash.replace(/^#\/?/, '').split(/[?&]/)[0].trim().toLowerCase();
    return (PAGE_KEYS as string[]).includes(raw) ? (raw as Page) : 'overview';
  } catch {
    return 'overview';
  }
}

function writePageHash(target: Page): void {
  try {
    const base = `${window.location.pathname}${window.location.search}`;
    const next = target === 'overview' ? base : `${base}#${target}`;
    window.history.replaceState(null, '', next);
  } catch {
    // Hash routing is a convenience; navigation still works without it.
  }
}

export default function App() {
  const [page, setPage] = useState<Page>(() => pageFromHash());
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0 });
  }, [page]);

  useEffect(() => {
    const sync = () => setPage(pageFromHash());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);
  const [liveCampaignId, setLiveCampaignId] = useState<number | null>(null);
  const [connection, setConnection] = useState<Connection | null>(null);
  const [connectionOffline, setConnectionOffline] = useState(false);
  const [connectionPollMs, setConnectionPollMs] = useState(DEFAULT_CONNECTION_POLL_MS);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [serverKilled, setServerKilled] = useState(false);
  const [killConfirmOpen, setKillConfirmOpen] = useState(false);
  const [killing, setKilling] = useState(false);
  const [scope, setScope] = useState<StoredScope>(() => getStoredScope());
  const [scopeInfo, setScopeInfo] = useState<ScopeInfo | null>(null);

  const loadScope = useCallback(async () => {
    const read = async () => (await api.get<ScopeInfo>('/scope')).data;
    try {
      const data = await read();
      setScopeInfo(data);
      const resolved = { workspaceId: data.workspace_id, accountId: data.account_id };
      setStoredScope(resolved);
      setScope(resolved);
    } catch (err) {
      // A deleted account/workspace leaves stale ids in localStorage; clear
      // them and fall back to the server's default scope instead of trapping
      // every request behind a 404.
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 404) return;
      setStoredScope({ workspaceId: null, accountId: null });
      setScope({ workspaceId: null, accountId: null });
      try {
        const data = await read();
        setScopeInfo(data);
        const resolved = { workspaceId: data.workspace_id, accountId: data.account_id };
        setStoredScope(resolved);
        setScope(resolved);
      } catch {
        // Leave the last known scope; the connection banner shows the outage.
      }
    }
  }, []);

  useEffect(() => {
    loadScope();
  }, [loadScope]);

  const applyScope = useCallback(
    async (next: StoredScope) => {
      setStoredScope(next);
      setScope(next);
      await loadScope();
    },
    [loadScope],
  );

  const switchWorkspace = (workspaceId: number) => {
    applyScope({ workspaceId, accountId: null });
  };

  const switchAccount = (accountId: number) => {
    const account = scopeInfo?.accounts.find((item) => item.id === accountId);
    applyScope({ workspaceId: account?.workspace_id ?? scope.workspaceId, accountId });
  };

  const killServer = async () => {
    setKilling(true);
    try {
      await api.post('/admin/kill-server');
    } catch {
      // The server may drop the connection while exiting; that is expected.
    }
    setKilling(false);
    setKillConfirmOpen(false);
    setServerKilled(true);
  };

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Poll the effective poll interval once; fall back to the default when the
  // settings endpoint can't be reached.
  useEffect(() => {
    let stopped = false;
    api
      .get<{ values: Record<string, number | string | boolean> }>('/settings')
      .then((res) => {
        const raw = res.data?.values?.[CONNECTION_POLL_SETTING];
        const value = typeof raw === 'number' ? raw : Number(raw);
        if (!stopped && Number.isFinite(value)) setConnectionPollMs(Math.max(500, Math.min(60000, value)));
      })
      .catch(() => {
        // Keep the default cadence.
      });
    return () => {
      stopped = true;
    };
  }, []);

  useEffect(() => {
    let stopped = false;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const res = await api.get<Connection>('/live/connection');
        if (stopped) return;
        setConnection(res.data);
        setConnectionOffline(false);
      } catch {
        if (!stopped) setConnectionOffline(true);
      } finally {
        inFlight = false;
      }
    };
    tick();
    const timer = window.setInterval(tick, connectionPollMs);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [connectionPollMs]);

  // Persist the collapsed preference; the overlay is deliberately session-only.
  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // localStorage unavailable; state still works.
    }
  }, [collapsed]);

  const connectionState = connectionOffline ? 'unknown' : connection?.state ?? 'unknown';
  const platformName = scopeInfo ? platformLabel(scopeInfo.platform) : 'Bot';
  const connectionLabel = connectionOffline
    ? 'Bot API unreachable'
    : (CONNECTION_LABEL[connection?.state ?? 'unknown'] ?? CONNECTION_LABEL.unknown).replace('WhatsApp', platformName);

  const openLive = (campaignId?: number) => {
    setLiveCampaignId(campaignId ?? null);
    setPage('live');
    setMobileOpen(false);
    writePageHash('live');
  };

  const navigate = (target: Page) => {
    if (target === 'live') setLiveCampaignId(null);
    setPage(target);
    setMobileOpen(false);
    writePageHash(target);
  };

  const toggleCompact = () => setCollapsed((value) => !value);

  const sidebarBody = (compact: boolean, mobile = false) => (
    <>
      <div className={`flex items-center gap-2 px-4 py-4 ${compact ? 'flex-col px-2' : 'justify-between'}`}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_10px_24px_-12px_rgb(var(--accent-rgb)/0.9)]">
            <Icon name="megaphone" className="h-5 w-5" />
          </span>
          {!compact && (
            <div className="min-w-0">
              <div className="truncate text-base font-bold tracking-tight text-sidebar-text">Marketing</div>
              <div className="truncate text-[10px] font-semibold uppercase tracking-[0.16em] text-sidebar-muted">
                Command centre
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <UpdateBell />
          {mobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              title="Close navigation"
              className="inline-flex rounded-lg p-1.5 text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <Icon name="close" className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleCompact}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-pressed={collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 md:inline-flex"
          >
            <Icon name="chevronLeft" className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {!compact ? (
        <div className="mx-3 mb-3 space-y-2.5 rounded-xl border border-sidebar-border bg-sidebar-panel/70 p-3">
          <div>
            <label
              className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-muted"
              htmlFor="scope-workspace"
            >
              Workspace
            </label>
            <select
              id="scope-workspace"
              value={scope.workspaceId ?? scopeInfo?.workspace_id ?? ''}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (value) switchWorkspace(value);
                setMobileOpen(false);
              }}
              className="w-full rounded-lg border border-sidebar-border bg-sidebar-bg/70 px-2.5 py-2 text-xs text-sidebar-text outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
              style={{ colorScheme: 'dark' }}
            >
              {!scopeInfo && <option value="">Loading?</option>}
              {scopeInfo?.workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              className="mb-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-muted"
              htmlFor="scope-account"
            >
              Account
            </label>
            <select
              id="scope-account"
              value={scope.accountId ?? scopeInfo?.account_id ?? ''}
              onChange={(event) => {
                const value = Number(event.target.value);
                if (value) switchAccount(value);
                setMobileOpen(false);
              }}
              className="w-full rounded-lg border border-sidebar-border bg-sidebar-bg/70 px-2.5 py-2 text-xs text-sidebar-text outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/30"
              style={{ colorScheme: 'dark' }}
            >
              {scopeInfo?.accounts.length === 0 && <option value="">No accounts</option>}
              {scopeInfo?.accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.label} ? {platformLabel(account.platform)}
                  {account.is_demo ? ' (DEMO)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggleCompact}
          title={scopeInfo ? `${scopeInfo.workspace_name} / ${scopeInfo.account_label}` : 'Switch workspace'}
          className="mx-auto mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-sidebar-border bg-sidebar-panel/70 text-[10px] font-bold text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text"
        >
          {scopeInfo ? platformLabel(scopeInfo.platform).slice(0, 2).toUpperCase() : '--'}
        </button>
      )}

      <nav className="flex-1 space-y-4 px-2.5 pb-3 pt-1 sm:px-3" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            {!compact && (
              <div className="px-3 pb-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-sidebar-muted/75">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = page === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.key)}
                    aria-current={active ? 'page' : undefined}
                    title={compact ? item.label : undefined}
                    className={`${active ? SIDEBAR_NAV_ITEM_ACTIVE : SIDEBAR_NAV_ITEM} ${compact ? 'justify-center px-2' : ''}`}
                  >
                    <Icon name={PAGE_ICONS[item.key]} className="h-4 w-4 shrink-0" />
                    {!compact && <span className="truncate">{item.label}</span>}
                    {!compact && active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent-soft" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className={`mt-auto space-y-2.5 border-t border-sidebar-border p-3.5 text-xs text-sidebar-muted ${compact ? 'px-2' : ''}`}>
        <button
          type="button"
          onClick={() => openLive()}
          title={connection?.message ?? connectionLabel}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-sidebar-hover hover:text-sidebar-text ${
            compact ? 'justify-center px-0' : ''
          }`}
        >
          <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${CONNECTION_DOT[connectionState] ?? CONNECTION_DOT.unknown}`} />
          {!compact && <span className="min-w-0 flex-1 truncate">{connectionLabel}</span>}
        </button>
        {!compact && (
          <div
            className="truncate rounded-lg border border-sidebar-border bg-sidebar-panel/60 px-2.5 py-1.5 font-mono text-[10px] text-sidebar-muted"
            title={`Bot API: ${API_BASE || window.location.origin}`}
          >
            Bot API: {API_BASE || window.location.origin}
          </div>
        )}
        <InstallAppButton compact={compact} />
        <div className={`rounded-xl border border-sidebar-border bg-sidebar-panel/60 ${compact ? 'flex justify-center p-1.5' : 'p-2'}`}>
          {!compact && (
            <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-[0.14em] text-sidebar-muted">
              Theme
            </div>
          )}
          <ThemeToggle compact={compact} />
        </div>
        <button
          type="button"
          onClick={() => setKillConfirmOpen(true)}
          title="Kill the Marketing Bot server and close the WhatsApp browser"
          aria-label="Kill the Marketing Bot server"
          className={`flex w-full items-center gap-2 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-2 text-rose-300 transition-colors hover:bg-rose-500/20 hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
            compact ? 'justify-center px-0' : ''
          }`}
        >
          <Icon name="xCircle" className="h-3.5 w-3.5 shrink-0" />
          {!compact && <span className="truncate text-left">Kill Server</span>}
        </button>
      </div>
    </>
  );

  if (serverKilled) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-6 text-center text-ink-strong">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
          <Icon name="alert" className="h-7 w-7" />
        </span>
        <h1 className="text-xl font-semibold">Marketing Bot server stopped</h1>
        <p className="max-w-md text-sm text-ink-muted">
          The backend and the WhatsApp browser have been shut down. To start it again,
          double-click the Marketing Bot desktop shortcut, then reload this page.
        </p>
      </div>
    );
  }

  return (
    <div className={APP_SHELL}>
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation"
        aria-controls="mobile-sidebar"
        aria-expanded={mobileOpen}
        className="fixed left-2 top-2 z-30 inline-flex rounded-xl border border-line/20 bg-surface-1/90 p-2 text-ink-secondary shadow-sm backdrop-blur focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 md:hidden dark:border-line-strong dark:bg-surface-1/90 dark:text-ink-secondary"
      >
        <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor" aria-hidden="true">
          <path d="M3 5h14v2H3zM3 9h14v2H3zM3 13h14v2H3z" />
        </svg>
      </button>

      {/* Mobile overlay sidebar */}
      {mobileOpen && (
        <div id="mobile-sidebar" className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Site navigation">
          <button
            type="button"
            aria-label="Dismiss navigation"
            className="absolute inset-0 cursor-default bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className={`${SIDEBAR} absolute left-0 top-0 flex h-full w-64 max-w-[84vw] shadow-2xl`}>{sidebarBody(false, true)}</aside>
        </div>
      )}

      {/* Desktop inline sidebar (fixed at all widths unless collapsed) */}
      <aside
        className={`hidden h-screen shrink-0 md:flex motion-safe:transition-[width] motion-safe:duration-200 ${collapsed ? 'w-[72px]' : 'w-64'} ${SIDEBAR}`}
        aria-label="Desktop navigation"
      >
        {sidebarBody(collapsed)}
      </aside>

      <main ref={mainRef} className={MAIN}>
        <div className={PAGE} key={`${scope.workspaceId ?? 0}:${scope.accountId ?? scopeInfo?.account_id ?? 0}`}>
          {page === 'overview' && (
            <OverviewPage scopeInfo={scopeInfo} onNavigate={(target) => navigate(target)} />
          )}
          {page === 'accounts' && (
            <AccountsPage
              scopeInfo={scopeInfo}
              onScopeChange={applyScope}
              onRefreshScope={loadScope}
              onOpenTargets={() => navigate('targets')}
            />
          )}
          {page === 'products' && <ProductsPage />}
          {page === 'targets' && <TargetsPage platform={scopeInfo?.platform} />}
          {page === 'clients' && <ClientsPage />}
          {page === 'campaigns' && <CampaignsPage onOpenLive={openLive} platform={scopeInfo?.platform} />}
          {page === 'live' && <LivePage initialCampaignId={liveCampaignId} />}
          {page === 'schedules' && <SchedulesPage />}
          {page === 'analytics' && <AnalyticsPage />}
          {page === 'logs' && <LogsPage />}
          {page === 'dataflow' && <DataflowPage />}
          {page === 'feedback' && <FeedbackPage />}
          {page === 'market' && <MarketPage onOpenSettings={() => navigate('settings')} />}
          {page === 'settings' && <SettingsPage />}
        </div>
      </main>

      <PwaUpdateToast />

      <ConfirmDialog
        open={killConfirmOpen}
        title="Kill the server?"
        description="Kill the Marketing Bot server? The WhatsApp browser and backend will stop, and this dashboard will go offline until you start Marketing Bot again from the desktop shortcut."
        confirmLabel="Kill server"
        loading={killing}
        onConfirm={() => void killServer()}
        onClose={() => !killing && setKillConfirmOpen(false)}
      />
    </div>
  );
}
