/* Marketing Bot service worker.
 *
 * The app is a local, API-driven dashboard. This worker only caches the static
 * app shell, icons and hashed build assets so the installed window can open
 * offline. API responses are never cached, and navigations are network-first
 * so a fresh build appears on the next load without a manual cache clear.
 *
 * Updates stay manual: a new worker waits until the dashboard asks it to
 * activate (SKIP_WAITING), then the page reloads once.
 */
const BUILD_VERSION = '__BUILD_VERSION__';
const CACHE_PREFIX = 'marketing-bot-shell-';
const CACHE = `${CACHE_PREFIX}${BUILD_VERSION}`;
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))),
      )
      .then(() => {
        // First install can take control immediately; a replacement worker
        // must wait for the user's Reload action.
        if (!self.registration.active) return self.skipWaiting();
        return undefined;
      }),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isCacheableAsset(url) {
  return (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg'
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations: always try the network first so new builds load immediately.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const copy = response.clone();
            cache.put('/index.html', copy).catch(() => undefined);
          }
          return response;
        } catch {
          return (
            (await cache.match('/index.html')) ||
            (await cache.match('/')) ||
            new Response('Marketing Bot is offline.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }
      })(),
    );
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          cache.put(request, response.clone()).catch(() => undefined);
        }
        return response;
      })(),
    );
  }
  // Everything else (including all API GETs) goes straight to the network.
});
