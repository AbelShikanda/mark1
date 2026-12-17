import { platformLabel, type AccountInfo, type ScopeInfo } from '../../scope';
import {
  AuthModeBadge,
  ConnectionStatusBadge,
  EnvironmentBadge,
  Icon,
  PlatformAvatar,
  PRIMARY_BTN,
  SECONDARY_BTN,
  Skeleton,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
  connectionInfo,
  cx,
} from './ui';

export function ActiveScopePanel({
  scopeInfo,
  activeAccount,
  onOpenDetails,
  onSwitchAccount,
}: {
  scopeInfo: ScopeInfo | null;
  activeAccount: AccountInfo | null;
  onOpenDetails: () => void;
  onSwitchAccount: () => void;
}) {
  if (!scopeInfo) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-line/[0.13] dark:bg-surface-1">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-36" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-11 w-11 rounded-xl" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-5 w-40 rounded-full" />
            </div>
          </div>
          <Skeleton className="h-9 w-40 rounded-xl" />
        </div>
      </div>
    );
  }

  const platform = activeAccount?.platform ?? scopeInfo.platform;
  const platformName = activeAccount?.platform_label ?? platformLabel(platform);
  const authMode = activeAccount?.auth_mode ?? scopeInfo.auth_mode;
  const isDemo = activeAccount ? activeAccount.is_demo : scopeInfo.is_demo;
  const connectionState = activeAccount?.connection_state ?? 'unknown';
  const conn = connectionInfo(connectionState, isDemo);

  const tone = (() => {
    if (conn.kind === 'connected') {
      return {
        shell: 'border-emerald-300/70 bg-gradient-to-br from-emerald-50 via-white to-white dark:border-emerald-500/30 dark:from-emerald-500/[0.10] dark:via-surface-1 dark:to-surface-1 dark:shadow-[0_24px_70px_-40px_rgba(34,197,94,0.55)]',
        glow: 'bg-emerald-400/20',
      };
    }
    if (isDemo) {
      return {
        shell: 'border-amber-300/70 bg-gradient-to-br from-amber-50 via-white to-white dark:border-amber-500/25 dark:from-amber-500/[0.09] dark:via-surface-1 dark:to-surface-1 dark:shadow-[0_24px_70px_-42px_rgba(245,158,11,0.45)]',
        glow: 'bg-amber-400/15',
      };
    }
    if (conn.kind === 'error') {
      return {
        shell: 'border-red-300/70 bg-gradient-to-br from-red-50 via-white to-white dark:border-red-500/30 dark:from-red-500/[0.09] dark:via-surface-1 dark:to-surface-1',
        glow: 'bg-red-400/15',
      };
    }
    if (conn.kind === 'disconnected' || conn.kind === 'pending') {
      return {
        shell: 'border-amber-300/60 bg-gradient-to-br from-amber-50/70 via-white to-white dark:border-amber-500/20 dark:from-amber-500/[0.05] dark:via-surface-1 dark:to-surface-1',
        glow: 'bg-amber-400/10',
      };
    }
    return {
      shell: 'border-slate-200 bg-gradient-to-br from-slate-50 via-white to-white dark:border-line/[0.16] dark:from-surface-2 dark:via-surface-1 dark:to-surface-1',
      glow: 'bg-accent/15',
    };
  })();

  return (
    <section
      aria-label="Active scope"
      className={cx('relative overflow-hidden rounded-2xl border p-5 transition-colors sm:p-6', tone.shell)}
    >
      <div
        aria-hidden
        className={cx(
          'pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full blur-3xl',
          tone.glow,
        )}
      />
      <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: scope identity */}
        <div className="min-w-0 lg:max-w-xs">
          <div className="flex items-center gap-2">
            <span className={cx('text-[11px] font-bold uppercase tracking-[0.16em]', TEXT_MUTED)}>
              Active Scope
            </span>
            <button
              type="button"
              onClick={onSwitchAccount}
              title="Switch account"
              aria-label="Switch account"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-secondary dark:hover:bg-surface-3 dark:hover:text-ink-strong"
            >
              <Icon name="swap" className="h-3.5 w-3.5" />
            </button>
          </div>
          <h2 className={cx('mt-1.5 truncate text-xl font-bold tracking-tight sm:text-2xl', TEXT_PRIMARY)}>
            {scopeInfo.workspace_name}
          </h2>
          <p className={cx('mt-1 truncate text-sm', TEXT_SECONDARY)}>{scopeInfo.account_label}</p>
        </div>

        <div
          aria-hidden
          className="hidden h-14 w-px shrink-0 bg-slate-200 lg:block dark:bg-line/[0.13]"
        />

        {/* Centre: platform, auth, environment */}
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <PlatformAvatar platform={platform} size="lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cx('text-base font-semibold', TEXT_PRIMARY)}>{platformName}</span>
              <AuthModeBadge mode={authMode} />
              <EnvironmentBadge isDemo={isDemo} />
            </div>
            <div className={cx('mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs', TEXT_MUTED)}>
              <span>{scopeInfo.account_label}</span>
              <span aria-hidden>·</span>
              <span>
                {authMode === 'mock'
                  ? 'Offline mock adapter'
                  : authMode === 'qr'
                    ? 'WhatsApp Web QR session'
                    : 'OAuth connection'}
              </span>
            </div>
          </div>
        </div>

        <div
          aria-hidden
          className="hidden h-14 w-px shrink-0 bg-slate-200 xl:block dark:bg-line/[0.13]"
        />

        {/* Right: connection + actions */}
        <div className="flex shrink-0 flex-col items-start gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-end xl:flex-row">
          <div className="flex flex-col items-start gap-1 sm:items-end lg:items-start xl:items-end">
            <span className={cx('text-[10px] font-semibold uppercase tracking-wider', TEXT_MUTED)}>
              Connection
            </span>
            <ConnectionStatusBadge state={connectionState} isDemo={isDemo} size="md" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={cx(SECONDARY_BTN, 'py-2')} onClick={onOpenDetails}>
              <Icon name="eye" className="h-4 w-4" />
              View details
            </button>
            <button type="button" className={cx(PRIMARY_BTN, 'py-2')} onClick={onSwitchAccount}>
              <Icon name="swap" className="h-4 w-4" />
              Switch account
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PublishingTargetsPanel({
  activeAccount,
  onOpenTargets,
}: {
  activeAccount: AccountInfo | null;
  onOpenTargets?: () => void;
}) {
  return (
    <section
      aria-labelledby="publishing-targets-heading"
      className="relative flex flex-col gap-4 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-purple-200 sm:flex-row sm:items-center sm:justify-between dark:border-line/[0.13] dark:bg-gradient-to-r dark:from-surface-1 dark:via-surface-2 dark:to-surface-1 dark:hover:border-accent/35"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-10 -top-20 h-48 w-48 rounded-full bg-accent/10 blur-3xl"
      />
      <div className="relative flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-purple-200 bg-purple-50 text-purple-600 dark:border-accent/30 dark:bg-accent/15 dark:text-accent-soft">
          <Icon name="target" className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 id="publishing-targets-heading" className={cx('text-lg font-semibold tracking-tight', TEXT_PRIMARY)}>
            Publishing Targets
          </h2>
          <p className={cx('mt-1 max-w-2xl text-sm', TEXT_SECONDARY)}>
            Manage the destinations where your connected accounts publish and distribute content.
          </p>
          <p className={cx('mt-1.5 text-xs', TEXT_MUTED)}>
            {activeAccount ? (
              <>
                Active account: <span className={TEXT_SECONDARY}>{activeAccount.label}</span> — manage its
                groups, pages, profiles and channels on the Targets page.
              </>
            ) : (
              'Switch to an account to view and manage its publishing targets.'
            )}
          </p>
        </div>
      </div>
      {onOpenTargets && (
        <button type="button" className={cx(SECONDARY_BTN, 'relative shrink-0')} onClick={onOpenTargets}>
          Open Targets
          <Icon name="arrowRight" className="h-4 w-4" />
        </button>
      )}
    </section>
  );
}
