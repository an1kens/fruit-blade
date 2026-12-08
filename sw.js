const CACHE = 'fruit-blade-v15';
// Hand-tracking library + model: large, versioned files that never change,
// so keep them in their own cache that survives game updates
const MODEL_CACHE = 'fruit-blade-models-v1';
// Paths are relative to the worker's scope, so this works both at the site
// root (localhost) and under a sub-path like /fruit-blade/ on GitHub Pages.
const SCOPE = self.registration.scope;
const SHELL = ['./', 'index.html', 'css/styles.css', 'assets/design-tokens.css', 'js/main.js']
  .map((p) => new URL(p, SCOPE).href);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  const isModelFile =
    url.href.startsWith(new URL('assets/models/', SCOPE).href) ||
    (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/@mediapipe/tasks-vision@')) ||
    (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/'));
  if (isModelFile && event.request.method === 'GET') {
    // Cache first: after the first visit hand tracking loads with no download
    event.respondWith(
      caches.open(MODEL_CACHE).then(async (cache) => {
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const response = await fetch(event.request);
        if (response.ok) cache.put(event.request, response.clone());
        return response;
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (url.pathname.endsWith('.js')) {
    event.respondWith(
      // no-cache = always revalidate with the server, so the browser's HTTP
      // cache can't hand back an old module next to a new one after a deploy
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  if (url.href.startsWith(new URL('assets/', SCOPE).href) || url.pathname.endsWith('.css')) {
    event.respondWith(
      // no-cache = always revalidate with the server, so the browser's HTTP
      // cache can't hand back an old module next to a new one after a deploy
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' }).catch(() => caches.match(new URL('index.html', SCOPE).href))
    );
  }
});
