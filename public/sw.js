const CACHE_NAME = 'muscle-lab-pwa-__CACHE_NAME__';
const PRECACHE_ASSETS = [/* __PRECACHE_ASSETS__ */];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('muscle-lab-pwa-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const currentCache = caches.open(CACHE_NAME);
  function cacheResponse(key, response) {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(currentCache.then((cache) => cache.put(key, copy)).catch(() => {}));
    }
    return response;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => cacheResponse('/index.html', response))
        .catch(() =>
          currentCache.then(async (cache) =>
            (await cache.match('/index.html')) || cache.match('/')
          )
        )
    );
    return;
  }

  event.respondWith(
    currentCache.then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;
      return cacheResponse(request, await fetch(request));
    })
  );
});
