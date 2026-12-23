/* Service worker: keeps a copy of the app files so it works without internet.
   TO RELEASE AN UPDATE: change the number in VERSION below, then upload the files.
   Your tasks are in localStorage, which this file never touches. */
const VERSION = 'daily-planner-v1';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.json',
  'js/logic.js', 'js/storage.js', 'js/icons.js', 'js/app.js',
  'fonts/Tajawal-Regular.ttf', 'fonts/Tajawal-Bold.ttf',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k.startsWith('daily-planner-') && k !== VERSION)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const saved = await cache.match(event.request, { ignoreSearch: true });
      if (saved) return saved;
      try {
        return await fetch(event.request);
      } catch (error) {
        if (event.request.mode === 'navigate') return cache.match('index.html');
        throw error;
      }
    })
  );
});
