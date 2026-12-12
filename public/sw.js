const CACHE_NAME = 'goldenhour-os-shell-v3';
const APP_SHELL = ['/', '/report', '/manifest.json', '/icon.svg'];
const CACHEABLE_NAV_PATHS = new Set(['/', '/report']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache API mutations, auth cookies, Supabase Realtime, or authenticated /ops routes
  if (
    request.method !== 'GET' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ops') ||
    request.url.includes('supabase.co')
  ) {
    return;
  }

  // Network-first for public HTML navigations ('/' and '/report' only)
  if (request.mode === 'navigate') {
    const canCacheNav = CACHEABLE_NAV_PATHS.has(url.pathname);
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (canCacheNav && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() =>
          caches
            .match(request)
            .then((m) => m || caches.match('/report') || caches.match('/'))
        )
    );
    return;
  }

  // Cache-first for static assets
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
