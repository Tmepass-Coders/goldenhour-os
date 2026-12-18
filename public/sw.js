const CACHE_NAME = 'goldenhour-os-shell-v5';
const APP_SHELL = ['/', '/report', '/demo', '/manifest.json', '/icon.svg', '/images/corridor-hero.jpg'];
const CACHEABLE_NAV_PATHS = new Set(['/', '/report', '/demo']);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);

    // Cache the bundles referenced by each public page so the reporter and guided demo can start offline.
    const assets = new Set();
    for (const path of CACHEABLE_NAV_PATHS) {
      const response = await cache.match(path);
      const html = await response.text();
      for (const [, asset] of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
        assets.add(asset);
      }
    }
    await cache.addAll([...assets]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('goldenhour-os-shell-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && CACHEABLE_NAV_PATHS.has(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(url.pathname, response.clone());
        return response;
      } catch {
        return (await cache.match(url.pathname)) ?? Response.error();
      }
    })());
    return;
  }

  const isStaticAsset = url.pathname.startsWith('/_next/static/') ||
    (APP_SHELL.includes(url.pathname) && !CACHEABLE_NAV_PATHS.has(url.pathname));
  if (isStaticAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});
