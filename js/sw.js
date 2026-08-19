// ═══════════════════════════════════════════════════
//   QuickBite – Service Worker v2.0
//   PWA Offline Support + Cache Strategy
// ═══════════════════════════════════════════════════
const CACHE_NAME = 'quickbite-v6';

// Files whose content changes at runtime (app data/logic) — never cache-first these.
const NETWORK_FIRST_PATTERNS = [
  '/js/db.js',
  '/js/auth.js',
  '/js/data.js',
  '/js/app.js',
  '/js/payments.js',
];

const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/css/styles.css',
  '/css/improvements.css',
  '/css/payments.css',
  '/js/maps.js',
  'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700;800;900&display=swap',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Cache static assets, ignore failures for external URLs
      return Promise.allSettled(
        STATIC_ASSETS.map(url => cache.add(url).catch(() => null))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Don't cache Nominatim geocoding (always fresh)
  if (url.hostname === 'nominatim.openstreetmap.org') {
    event.respondWith(fetch(request).catch(() => new Response('{}', {
      headers: { 'Content-Type': 'application/json' }
    })));
    return;
  }

  // Network-first for HTML (get fresh app)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Network-first for app JS that carries live data/logic, so deletes/edits
  // show up immediately without needing to clear the cache manually.
  if (NETWORK_FIRST_PATTERNS.some(p => url.pathname.endsWith(p))) {
    event.respondWith(
      fetch(request)
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Cache-first for everything else (truly static assets)
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(res => {
        if (!res || res.status !== 200 || res.type === 'opaque') return res;
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(request, copy));
        return res;
      }).catch(() => new Response('Offline', { status: 503 }));
    })
  );
});

// Push notifications (future use)
self.addEventListener('push', event => {
  const data = event.data?.json() || { title: 'QuickBite', body: '¡Tienes una actualización!' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'QuickBite ⚡', {
      body: data.body,
      icon: '/assets/icon-192.png',
      badge: '/assets/badge-72.png',
      vibrate: [100, 50, 100],
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then(list => {
      if (list.length > 0) { list[0].focus(); return; }
      clients.openWindow(event.notification.data?.url || '/');
    })
  );
});
