/* Fuel Coach — service worker.
   Regola: le richieste di navigazione e i file dell'app passano prima dalla
   rete, così una nuova pubblicazione arriva subito. La cache serve solo come
   ripiego quando la rete non c'è. La versione nel nome svuota le cache vecchie. */
const CACHE_NAME = 'fuel-coach-v3.6.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/data.js',
  '/theme.js',
  '/physio.js',
  '/recipes.js',
  '/extras.js',
  '/extras-health.js',
  '/extras-channels.js',
  '/extras-recipes.js',
  '/extras-invites.js',
  '/manifest.json'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(STATIC_ASSETS);
    }).catch(function () { /* una risorsa mancante non deve bloccare l'installazione */ })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
            .map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

function networkFirst(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      var clone = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(request, clone); }).catch(function () {});
    }
    return response;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      return cached || caches.match('/index.html');
    });
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* API: sempre rete. Se il server non risponde, un errore esplicito è meglio
     di una risposta vecchia spacciata per attuale. */
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(function () {
        return new Response(JSON.stringify({ error: 'connessione assente: riprova quando torni in linea' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
      })
    );
    return;
  }

  /* Navigazione e file dell'app: rete prima, cache come ripiego. */
  if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html' ||
      url.pathname === '/app.js' || url.pathname === '/data.js' || url.pathname === '/manifest.json' || url.pathname === '/sw.js' ||
      url.pathname.indexOf('/extras') === 0) {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      return cached || fetch(request);
    })
  );
});
