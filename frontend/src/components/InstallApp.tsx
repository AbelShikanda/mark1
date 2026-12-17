import { useState } from 'react';
import {
  Icon,
  Modal,
  PRIMARY_BTN,
  SECONDARY_BTN,
  Spinner,
  TEXT_MUTED,
  TEXT_PRIMARY,
  cx,
  type IconName,
} from '../pages/accounts/ui';
import { promptInstall, usePwaState, type PwaState } from '../pwa';

type HelpStep = { icon: IconName; title: string; detail: string };

function setupSteps(pwa: PwaState): HelpStep[] {
  const steps: HelpStep[] = [];
  if (pwa.platform === 'ios') {
    steps.push({
      icon: 'share',
      title: 'Open the Share menu',
      detail: 'Tap Share in Safari (or your browser menu).',
    });
    steps.push({
      icon: 'install',
      title: 'Choose Add to Home Screen',
      detail: 'The Marketing Bot icon appears on your home screen and opens in its own window.',
    });
    return steps;
  }
  if (pwa.platform === 'android') {
    steps.push({
      icon: 'smartphone',
      title: 'Open the browser menu',
      detail: 'In Chrome tap the three-dot menu, then Install app or Add to Home screen.',
    });
    steps.push({
      icon: 'install',
      title: 'Confirm the install',
      detail: 'Marketing Bot gets its own app icon and launches without browser tabs.',
    });
    return steps;
  }
  if (pwa.platform === 'macos') {
    steps.push({
      icon: 'monitor',
      title: 'Install from the address bar',
      detail: 'In Chrome or Edge use the Install icon in the address bar. In Safari choose File → Add to Dock.',
    });
    steps.push({
      icon: 'install',
      title: 'Open it like any app',
      detail: 'Launch Marketing Bot from Applications or the Dock whenever you need the dashboard.',
    });
    return steps;
  }
  steps.push({
    icon: 'monitor',
    title: 'Install from your browser',
    detail:
      pwa.browser === 'firefox'
        ? 'Firefox desktop does not install PWAs. Use Chrome or Edge, or create a desktop shortcut from the project folder (see below).'
        : 'In Chrome or Edge, click the Install icon in the address bar, or open the menu and choose Apps → Install Marketing Bot.',
  });
  steps.push({
    icon: 'install',
    title: 'Use the desktop shortcut',
    detail:
      'The install creates a Marketing Bot shortcut on your Desktop and starts it in its own app window. From the project folder you can also run create-desktop-shortcut.bat once.',
  });
  steps.push({
    icon: 'refresh',
    title: 'Updates stay manual',
    detail:
      'The installed app never updates silently. Use the update bell in the sidebar to see a new release, then update when you choose.',
  });
  return steps;
}

function InstallHelpDialog({
  open,
  onClose,
  pwa,
}: {
  open: boolean;
  onClose: () => void;
  pwa: PwaState;
}) {
  const steps = setupSteps(pwa);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Install Marketing Bot as an app"
      description="Add a desktop or home-screen shortcut so the dashboard opens in its own window."
      size="md"
      footer={
        <button type="button" className={PRIMARY_BTN} onClick={onClose}>
          Got it
        </button>
      }
    >
      <ol className="space-y-2.5">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-line/[0.1] dark:bg-surface-2"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent/25 bg-accent/10 text-accent-soft">
              <Icon name={step.icon} className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className={cx('text-xs font-semibold', TEXT_PRIMARY)}>
                {index + 1}. {step.title}
              </div>
              <p className={cx('mt-0.5 text-xs leading-relaxed', TEXT_MUTED)}>{step.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className={cx('mt-3 text-[11px] leading-relaxed', TEXT_MUTED)}>
        This browser has not offered its own install prompt yet. It may appear after you reload the page once.
      </p>
    </Modal>
  );
}

function useInstallFlow() {
  const pwa = usePwaState();
  const [helpOpen, setHelpOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const install = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await promptInstall();
      if (outcome === 'unavailable') setHelpOpen(true);
    } finally {
      setBusy(false);
    }
  };

  return { pwa, helpOpen, setHelpOpen, busy, install };
}

/** Compact sidebar button. Hidden once the dashboard is running standalone. */
export function InstallAppButton({ compact = false }: { compact?: boolean }) {
  const { pwa, helpOpen, setHelpOpen, busy, install } = useInstallFlow();
  if (pwa.installed) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => void install()}
        title="Install Marketing Bot as an app and add a shortcut"
        aria-label="Install Marketing Bot as an app"
        className={cx(
          'flex w-full items-center gap-2 rounded-lg border border-sidebar-border bg-sidebar-panel/70 px-2.5 py-2 text-xs font-semibold text-sidebar-text transition hover:bg-sidebar-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          compact ? 'justify-center px-0' : '',
        )}
      >
        {busy ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="install" className="h-3.5 w-3.5 shrink-0" />}
        {!compact && <span className="truncate">Install app</span>}
      </button>
      <InstallHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} pwa={pwa} />
    </>
  );
}

/** Card for Overview and Settings that always asks until the app is installed. */
export function InstallAppCard({
  className,
  showWhenInstalled = false,
}: {
  className?: string;
  showWhenInstalled?: boolean;
}) {
  const { pwa, helpOpen, setHelpOpen, busy, install } = useInstallFlow();
  if (pwa.installed && !showWhenInstalled) return null;

  if (pwa.installed) {
    return (
      <section
        aria-label="App installation"
        className={cx(
          'rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 dark:border-emerald-500/20 dark:bg-emerald-500/5',
          className,
        )}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-300 bg-emerald-100/70 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
            <Icon name="checkCircle" className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className={cx('text-sm font-semibold', TEXT_PRIMARY)}>Installed as an app</div>
            <p className={cx('mt-0.5 text-xs', TEXT_MUTED)}>
              Marketing Bot is running in its own window. You can open it from your desktop or home screen.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <section
        aria-label="Install as an app"
        className={cx(
          'relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-line/[0.13] dark:bg-surface-1 sm:p-5',
          className,
        )}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-cyan-500/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-accent to-accent-strong text-white shadow-[0_14px_30px_-16px_rgb(var(--accent-rgb)/0.9)]">
              <Icon name="install" className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className={cx('text-base font-semibold', TEXT_PRIMARY)}>Install Marketing Bot as a desktop app</h2>
                <span className="rounded-full border border-cyan-300 bg-cyan-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-cyan-700 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-300">
                  PWA
                </span>
              </div>
              <p className={cx('mt-1 max-w-2xl text-xs leading-relaxed', TEXT_MUTED)}>
                Add a shortcut to this device and open the dashboard in its own window, with no browser tabs or
                address bar. Updates are always your choice.
              </p>
              <p className={cx('mt-1.5 text-[11px]', TEXT_MUTED)}>
                Windows clients can also run <span className="font-mono">create-desktop-shortcut.bat</span> once in the
                project folder.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void install()}
              disabled={busy}
              className={PRIMARY_BTN}
            >
              {busy ? <Spinner /> : <Icon name="install" className="h-4 w-4" />}
              {busy ? 'Opening installer.' : 'Install app'}
            </button>
            <button type="button" onClick={() => setHelpOpen(true)} className={SECONDARY_BTN}>
              <Icon name="helpCircle" className="h-4 w-4" />
              Setup steps
            </button>
          </div>
        </div>
      </section>
      <InstallHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} pwa={pwa} />
    </>
  );
}
