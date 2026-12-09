const CACHE_NAME = 'paintking-erp-v9';

// Core navigation & icon shell paths (never cache API / Supabase / Cloudinary / manifest responses)
const CORE_SHELL_URLS = [
  '/',
  '/?page=portal',
  '/icons/pwa-192x192.png',
  '/icons/pwa-512x512.png',
  '/icons/apple-touch-icon.png',
  '/icons/badge-96x96.png',
  '/icons/notif-spacer-192x192.png',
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

// WhatsApp-style Background Web Push Notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data = {
    title: 'PaintKing Operations ERP',
    body: 'New update recorded on the shop floor.',
    tag: 'paintking-erp-update',
    url: '/?page=portal',
  };

  try {
    const parsed = event.data.json();
    data = { ...data, ...parsed };
  } catch {
    const text = event.data.text();
    if (text) data.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || '/icons/notif-spacer-192x192.png',
      badge: data.badge || '/icons/badge-96x96.png',
      tag: data.tag,
      renotify: true,
      vibrate: [180, 90, 180],
      actions: [{ action: 'open', title: 'Open Module' }],
      data: { url: data.url || '/?page=portal' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?page=portal';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          if ('navigate' in client && typeof client.navigate === 'function') {
            return client.navigate(targetUrl).then((navigated) => (navigated || client).focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
