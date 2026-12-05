/* Offline support. Bump CACHE when you deploy changed files. */
const CACHE = 'dealer-app-v95';
const SHELL = [
  './', './index.html', './css/app.css', './css/dashboard-polish.css', './css/rep-compact.css', './css/order-quick.css', './css/orders-ui.css', './css/settlement.css', './css/dispatch.css', './css/stock.css', './css/hr.css', './css/journal.css', './css/theme-dark-auto.css', './css/theme-dash.css', './css/purchase-ui.css', './css/ux-fixes.css', './css/more-menu.css', './css/dashboard-compact.css', './css/reports-ui.css', './css/accounts-ui.css', './css/sales-ui.css', './css/dashboard-ui.css', './css/lists-ui.css', './css/stock-sup-ui.css', './css/orders-simple.css',
  './js/journal.js', './js/store.js', './js/i18n.js', './js/pwa.js', './js/app.js',
  './templates/products-template.xlsx', './templates/customers-template.xlsx', './templates/suppliers-template.xlsx',
  './vendor/jquery.min.js', './vendor/select2.min.js', './vendor/select2.min.css',
  './vendor/flatpickr.min.js', './vendor/flatpickr.min.css', './vendor/flatpickr-bn.js', './vendor/alpine.min.js',
  './fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  './fonts/hind-siliguri-bengali-400-normal.woff2', './fonts/hind-siliguri-bengali-500-normal.woff2',
  './fonts/hind-siliguri-bengali-600-normal.woff2', './fonts/hind-siliguri-bengali-700-normal.woff2',
  './fonts/hind-siliguri-latin-400-normal.woff2', './fonts/hind-siliguri-latin-500-normal.woff2',
  './fonts/hind-siliguri-latin-600-normal.woff2', './fonts/hind-siliguri-latin-700-normal.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('dealer-app-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === self.location.origin) {
    // Network first, so new deployments show up; cache when offline.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      } catch (e) {
        const hit = await cache.match(request, { ignoreSearch: true });
        if (hit) return hit;
        if (request.mode === 'navigate') return cache.match('./index.html');
        return Response.error();
      }
    })());
  }
});
