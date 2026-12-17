import { useSyncExternalStore } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export type PwaPlatform = 'windows' | 'macos' | 'linux' | 'ios' | 'android' | 'other';
export type PwaBrowser = 'chrome' | 'edge' | 'firefox' | 'safari' | 'other';

export type PwaState = {
  canInstall: boolean;
  installed: boolean;
  updateReady: boolean;
  platform: PwaPlatform;
  browser: PwaBrowser;
};

let initialized = false;
let deferredPrompt: InstallPromptEvent | null = null;
let updateReady = false;
let registration: ServiceWorkerRegistration | null = null;
let applyRequested = false;
let cachedState: PwaState | null = null;
const listeners = new Set<() => void>();

function detectPlatform(): PwaPlatform {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macos';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return 'other';
}

function detectBrowser(): PwaBrowser {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'edge';
  if (/Firefox\//i.test(ua)) return 'firefox';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'chrome';
  if (/Safari\//i.test(ua)) return 'safari';
  return 'other';
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const media = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return media || iosStandalone;
}

function computeState(): PwaState {
  const installed = isStandalone();
  return {
    canInstall: Boolean(deferredPrompt) && !installed,
    installed,
    updateReady,
    platform: detectPlatform(),
    browser: detectBrowser(),
  };
}

function snapshot(): PwaState {
  if (!cachedState) cachedState = computeState();
  return cachedState;
}

function emit(): void {
  cachedState = computeState();
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPwaState(): PwaState {
  return snapshot();
}

export function usePwaState(): PwaState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

function wireServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !import.meta.env.PROD) {
    return;
  }
  const wire = (reg: ServiceWorkerRegistration) => {
    registration = reg;
    const markWaiting = () => {
      // A waiting worker on a controlled page is an update. On the very first
      // visit there is no controller, so nothing needs prompting.
      if (reg.waiting && navigator.serviceWorker.controller) {
        updateReady = true;
        emit();
      }
    };
    markWaiting();
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed') markWaiting();
      });
    });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (applyRequested) {
        applyRequested = false;
        window.location.reload();
      }
    });
    const refresh = () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', refresh);
    window.setInterval(refresh, 30 * 60 * 1000);
  };

  navigator.serviceWorker
    .register('/sw.js', { scope: '/', updateViaCache: 'none' })
    .then((reg) => {
      wire(reg);
      // Check once on startup; registration.update() is a no-op if unchanged.
      reg.update().catch(() => undefined);
    })
    .catch(() => {
      // The dashboard still works normally without a service worker.
    });
}

export function initPwa(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  cachedState = computeState();

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    emit();
  });
  try {
    const media = window.matchMedia('(display-mode: standalone)');
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', emit);
    }
  } catch {
    // Older browsers may not expose the media query.
  }

  wireServiceWorker();
}

export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/** Open the browser's native install prompt. Never installs silently. */
export async function promptInstall(): Promise<InstallOutcome> {
  if (!deferredPrompt) return 'unavailable';
  const event = deferredPrompt;
  deferredPrompt = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    emit();
    return choice.outcome;
  } catch {
    emit();
    return 'unavailable';
  }
}

/** Ask the waiting service worker to activate; the page reloads once. */
export function applyPwaUpdate(): void {
  if (!registration?.waiting) return;
  applyRequested = true;
  registration.waiting.postMessage({ type: 'SKIP_WAITING' });
}

export function dismissPwaUpdate(): void {
  updateReady = false;
  emit();
}
