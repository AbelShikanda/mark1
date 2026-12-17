import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon, Spinner, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY, cx } from '../pages/accounts/ui';
import { useUpdateStatus } from '../hooks/useUpdateStatus';
import {
  RELEASES_URL,
  checkedAtLabel,
  releaseDateLabel,
  versionLabel,
} from '../updates';

const PANEL_WIDTH = 344;

export default function UpdateBell() {
  const { data, loading, error, refresh } = useUpdateStatus();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (panelRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onDismiss = () => setOpen(false);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('resize', onDismiss);
    document.addEventListener('scroll', onDismiss, true);
    const focusTimer = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>('[data-autofocus="true"]')?.focus();
    }, 20);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('resize', onDismiss);
      document.removeEventListener('scroll', onDismiss, true);
    };
  }, [open]);

  const toggleOpen = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const estimatedHeight = 380;
    const height = Math.min(estimatedHeight, window.innerHeight - 16);
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    const anchorLeft = rect.right - PANEL_WIDTH;
    const left = Math.max(8, Math.min(window.innerWidth - PANEL_WIDTH - 8, anchorLeft));
    setPosition({ top, left });
    setOpen(true);
  };

  const available = Boolean(data?.update_available);
  const label = available
    ? `New version ${versionLabel(data?.latest_version)} available — check for updates`
    : 'Application updates';

  const isUnavailable = data?.status === 'unavailable' || Boolean(error && !data);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleOpen}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={label}
        className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sidebar-muted transition hover:bg-sidebar-hover hover:text-sidebar-text focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <Icon name="bell" className="h-4 w-4" />
        {available && (
          <>
            <span
              aria-hidden
              className="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-400 ring-2 ring-sidebar-bg"
            />
            <span className="sr-only">New version available</span>
          </>
        )}
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Application updates"
            className="acct-menu-in fixed z-[90] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_24px_60px_-24px_rgba(15,23,42,0.45)] dark:border-line/[0.16] dark:bg-surface-2 dark:shadow-[0_28px_70px_-28px_rgba(0,0,0,0.95)]"
            style={{
              top: position.top,
              left: position.left,
              width: PANEL_WIDTH,
              maxWidth: 'calc(100vw - 16px)',
              maxHeight: 'calc(100vh - 16px)',
              overflowY: 'auto',
            }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-line/[0.1]">
              <div className="min-w-0">
                <div className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Application updates</div>
                <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                  {data ? `Running ${versionLabel(data.current_version)}` : 'Checking this installation'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  buttonRef.current?.focus();
                }}
                aria-label="Close updates panel"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-ink-strong"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4">
              {loading && !data && (
                <div role="status" className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-line/[0.1] dark:bg-surface-3/60 dark:text-ink-secondary">
                  <Spinner className="h-4 w-4 text-accent-soft" />
                  Checking GitHub Releases for the latest version.
                </div>
              )}

              {error && !data && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/25 dark:bg-amber-500/10">
                  <div className="flex items-start gap-2.5">
                    <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                        Update check unavailable
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-amber-700/90 dark:text-amber-200/80">
                        {error}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {data && available && (
                <>
                  <div className="relative overflow-hidden rounded-xl border border-accent/30 bg-gradient-to-br from-accent/12 via-surface-1 to-surface-1 p-3.5">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-accent/20 blur-2xl"
                    />
                    <div className="relative flex items-start gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-accent-strong text-white">
                        <Icon name="download" className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-accent-soft">
                          New version available
                        </div>
                        <div className={cx('mt-1 text-base font-bold tracking-tight', TEXT_PRIMARY)}>
                          {versionLabel(data.latest_version)}
                        </div>
                        <div className={cx('mt-0.5 text-[11px]', TEXT_MUTED)}>
                          {data.release_name && data.release_name !== data.latest_version
                            ? data.release_name
                            : 'Published release'}
                          {data.published_at ? ` · ${releaseDateLabel(data.published_at)}` : ''}
                        </div>
                      </div>
                    </div>
                  </div>

                  {data.notes && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-line/[0.1] dark:bg-surface-3/60">
                      <div className={cx('px-3 pt-2.5 text-[10px] font-bold uppercase tracking-[0.14em]', TEXT_MUTED)}>
                        Release notes
                      </div>
                      <p className={cx('max-h-32 overflow-y-auto whitespace-pre-line px-3 pb-2.5 pt-1.5 text-[11px] leading-relaxed', TEXT_SECONDARY)}>
                        {data.notes}
                      </p>
                    </div>
                  )}

                  <p className={cx('text-[11px] leading-relaxed', TEXT_MUTED)}>
                    Updates are never downloaded or installed automatically. Open the release when you are ready to
                    update manually, then relaunch Marketing Bot.
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={data.release_url || RELEASES_URL}
                      target="_blank"
                      rel="noreferrer noopener"
                      data-autofocus="true"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-accent to-accent-strong px-3.5 py-2 text-xs font-semibold text-white shadow-[0_10px_24px_-14px_rgb(var(--accent-rgb)/0.9)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft"
                    >
                      <Icon name="externalLink" className="h-3.5 w-3.5" />
                      View release
                    </a>
                    <button
                      type="button"
                      onClick={() => void refresh(true)}
                      disabled={loading}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50 dark:border-line/[0.16] dark:text-ink-secondary dark:hover:bg-surface-3"
                    >
                      {loading ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" className="h-3.5 w-3.5" />}
                      Check again
                    </button>
                  </div>
                </>
              )}

              {data && !available && data.status === 'ok' && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-3.5 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-100/70 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <Icon name="checkCircle" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                        You&apos;re up to date
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-emerald-700/90 dark:text-emerald-200/80">
                        You are running {versionLabel(data.current_version)}. The latest published release is{' '}
                        {versionLabel(data.latest_version)}.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {data && !available && data.status === 'no_releases' && (
                <div className="rounded-xl border border-blue-300 bg-blue-50/80 p-3.5 dark:border-blue-500/25 dark:bg-blue-500/10">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-300 bg-blue-100/70 text-blue-700 dark:border-blue-500/25 dark:bg-blue-500/15 dark:text-blue-300">
                      <Icon name="info" className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-blue-800 dark:text-blue-200">
                        No releases published yet
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-blue-700/90 dark:text-blue-200/80">
                        When a new version is released on GitHub, a notification dot appears on this bell. Nothing
                        installs without your say-so.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {data && isUnavailable && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-500/25 dark:bg-amber-500/10">
                  <div className="flex items-start gap-2.5">
                    <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                        Update check unavailable
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-amber-700/90 dark:text-amber-200/80">
                        {data.message ?? 'GitHub Releases could not be reached right now.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {data && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3 text-[11px] dark:border-line/[0.1]">
                  <span className={TEXT_MUTED}>
                    {data.checked_at ? `Checked ${checkedAtLabel(data.checked_at)}` : 'Manual-only updates'}
                  </span>
                  <div className="flex items-center gap-2.5">
                    {!available && (
                      <button
                        type="button"
                        onClick={() => void refresh(true)}
                        disabled={loading}
                        data-autofocus="true"
                        className="inline-flex items-center gap-1 font-semibold text-accent-soft transition hover:text-accent-pale focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
                      >
                        {loading ? <Spinner className="h-3 w-3" /> : <Icon name="refresh" className="h-3 w-3" />}
                        Check now
                      </button>
                    )}
                    <a
                      href={RELEASES_URL}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={cx('inline-flex items-center gap-1 font-medium transition hover:text-accent-soft', TEXT_SECONDARY)}
                    >
                      Releases
                      <Icon name="externalLink" className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
