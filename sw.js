/* Service worker — membuat aplikasi bisa dipakai offline setelah dibuka satu kali.
   Strategi: jaringan dulu (supaya update selalu terambil), cache sebagai cadangan offline.
   Naikkan CACHE_VERSION jika ingin membuang cache lama. */
const CACHE_VERSION = 'rekap-pajak-v4.2.3';

const CORE = [
  './',
  'index.html',
  'manifest.json',
  'assets/css/base.css',
  'assets/css/dashboard.css',
  'assets/css/enterprise.css',
  'assets/css/form.css',
  'assets/css/branding.css',
  'assets/css/tax-dashboard.css',
  'assets/js/config.js',
  'assets/js/utils.js',
  'assets/js/tax.js',
  'assets/js/state.js',
  'assets/js/form.js',
  'assets/js/render.js',
  'assets/js/report.js',
  'assets/js/export.js',
  'assets/js/main.js',
  'assets/img/logo.webp',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/vendor/xlsx-populate/xlsx-populate.min.js'
];

// File besar: di-cache terpisah supaya kegagalan unduh tidak membatalkan instalasi.
const HEAVY = [
  'assets/templates/template-reguler.xlsx',
  'assets/templates/template-inaproc.xlsx'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await cache.addAll(CORE);
    await Promise.allSettled(HEAVY.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const shell = await caches.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
