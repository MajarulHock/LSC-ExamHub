/**
 * LSC ExamHub - Service Worker for Offline Static Assets & Safe PWA Support
 * Strictly bypasses private authenticated routes, exams, and live API calls.
 */

const CACHE_NAME = 'lsc-examhub-static-v2';

const PRECACHE_URLS = [
  '/manifest.json',
  '/logo/logo-192.png',
  '/logo/logo-192.webp',
  '/logo/logo-512.png',
  '/critical.css',
  '/lazy-loading.js',
  '/search-tracking.js',
];

const BYPASS_PREFIXES = [
  '/api/',
  '/admin',
  '/branch-admin',
  '/super-admin',
  '/student',
  '/exam',
  '/uploads/',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept authenticated portals, exams, uploads, or backend API calls
  if (BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    return;
  }

  // Static images, CSS, JS, and fonts -> Cache-First with background refresh
  if (/\.(png|jpg|jpeg|webp|svg|ico|css|js|woff2?)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Public HTML routes -> Network-First with cache fallback when offline
  if (request.headers.get('accept') && request.headers.get('accept').includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
  }
});
