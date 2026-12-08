const CACHE_NAME = 'paintking-erp-v2';

// Core navigation & icon shell paths (never cache API / Supabase / Cloudinary / manifest responses)
const CORE_SHELL_URLS = [
  '/',
  '/?page=portal',
  '/icons/pwa-192x192.png',
  '/icons/pwa-512x512.png',
  '/icons/apple-touch-icon.png',
];

function shouldBypassRequest(request) {
  if (!request || request.method !== 'GET') return true;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return true;
  }

  // Never intercept non-HTTP(S) schemes (chrome-extension, blob, data, etc.)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never intercept Supabase live sync, Auth, Edge Functions, or Cloudinary media
  const host = url.hostname.toLowerCase();
  if (
    host.includes('supabase.co') ||
    host.includes('supabase.in') ||
    host.includes('cloudinary.com') ||
    url.origin !== self.location.origin
  ) {
    return true;
  }

  const path = url.pathname.toLowerCase();
  if (
    path === '/manifest.webmanifest' ||
    path.startsWith('/auth/') ||
    path.startsWith('/functions/') ||
    path.startsWith('/rest/') ||
    path.startsWith('/realtime/') ||
    path.startsWith('/storage/')
  ) {
    return true;
  }

  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (shouldBypassRequest(request)) return;

  const isNavigation =
    request.mode === 'navigate' ||
    (request.headers.get('accept') || '').includes('text/html');

  if (isNavigation) {
    // Network-First with cache-revalidation so new deployments load immediately
    event.respondWith(
      fetch(new Request(request, { cache: 'no-cache' }))
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match('/?page=portal')) ||
            (await caches.match('/'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Network-First for versioned JS/CSS/static assets (falls back to cache strictly when offline)
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        return cached || Response.error();
      })
  );
});
