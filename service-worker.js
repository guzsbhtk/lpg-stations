// Basic Service Worker for offline support and runtime caching
const CACHE_NAME = 'lpg-stations-v22';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './style.css',
  './manifest.json',
  './accessibility.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maps.svg',
  './icons/waze.svg',
  './js/geolocation.js',
  './js/utils.js',
  './js/data-processing.js',
  './js/opening-hours.js',
  './js/station-report.js',
  './js/device-detection.js',
  './js/main.js',
  './js/pwa-install.js',
  './js/ui-rendering.js',
  './js/debug.js',
  './js/constants.js',
  './js/state-manager.js'
];

// כל קובץ מובא מהשרת עצמו, עם כתובת ייחודית לגרסה ובלי מטמון הדפדפן.
// עם cache.addAll רגיל, מי שנכנס בדקות שאחרי עדכון קיבל חלק מהקבצים מהמטמון הישן
// (של הדפדפן או של ה-CDN) ונתקע עם תערובת של ישן וחדש עד הגרסה הבאה.
function fetchFresh(asset) {
  const key = new URL(asset, self.location.href);
  const fresh = new URL(key.href);
  fresh.searchParams.set('v', CACHE_NAME);
  return fetch(fresh.href, { cache: 'no-store' }).then((response) => {
    if (!response.ok) throw new Error(`Failed to fetch ${asset}: ${response.status}`);
    return { key: key.href, response };
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    // קודם מביאים הכול, ורק אם הכול הצליח שומרים: או גרסה שלמה או כלום
    Promise.all(ASSETS_TO_CACHE.map(fetchFresh))
      .then((items) => caches.open(CACHE_NAME)
        .then((cache) => Promise.all(items.map((item) => cache.put(item.key, item.response)))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);



  // Cache-first strategy for same-origin assets
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request)
          .then((response) => {
            const respClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, respClone));
            return response;
          })
          .catch(() => cached);
      })
    );
  }
});


