import { Icon, PRIMARY_BTN, Spinner } from '../pages/accounts/ui';
import { applyPwaUpdate, dismissPwaUpdate, usePwaState } from '../pwa';
import { useState } from 'react';

/**
 * Shown when a new service worker is waiting. The page only reloads after the
 * user chooses "Reload to update"; "Later" keeps the current session as-is.
 */
export default function PwaUpdateToast() {
  const { updateReady } = usePwaState();
  const [applying, setApplying] = useState(false);
  if (!updateReady) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[75] flex justify-center sm:inset-x-auto sm:bottom-5 sm:left-5 sm:justify-start">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-accent/30 bg-white p-3.5 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.5)] dark:border-accent/30 dark:bg-surface-2 dark:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.95)]"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-strong text-white">
          <Icon name="download" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-ink-strong">A new interface is ready</div>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-ink-muted">
            Reload to apply it. Nothing changes until you choose to update.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setApplying(true);
                applyPwaUpdate();
              }}
              disabled={applying}
              className={`${PRIMARY_BTN} px-3 py-1.5 text-xs`}
            >
              {applying ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" className="h-3.5 w-3.5" />}
              {applying ? 'Reloading.' : 'Reload to update'}
            </button>
            <button
              type="button"
              onClick={dismissPwaUpdate}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-ink-strong"
            >
              Later
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismissPwaUpdate}
          aria-label="Dismiss update notice"
          className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-ink-muted dark:hover:bg-surface-3 dark:hover:text-ink-strong"
        >
          <Icon name="close" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
