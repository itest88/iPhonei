// عامل الخدمة: يجعل التطبيق يعمل بدون إنترنت. غيّر VERSION عند كل تحديث.
const VERSION = 'masrofati-v1.4.0';
const ASSETS = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css',
  'js/app.js', 'js/db.js', 'js/seed.js', 'js/util.js', 'js/ledger.js', 'js/parser.js', 'js/ai.js', 'js/charts.js',
  'js/export.js', 'js/state.js', 'js/ui.js',
  'js/brands.js', 'js/inbox.js', 'js/inbox-rules.js', 'js/theme.js',
  'js/views/home.js', 'js/views/tx.js', 'js/views/add.js', 'js/views/accounts.js', 'js/views/categories.js',
  'js/views/budgets.js', 'js/views/reports.js', 'js/views/settings.js',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// الشبكة أولاً لملفات التطبيق (لتصلك التحديثات)، ثم النسخة المخزنة عند انقطاع الإنترنت
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        if (res.ok) caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./#/budgets'))));
});
