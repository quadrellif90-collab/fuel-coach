/* Fuel Coach — service worker.
   Regola: le richieste di navigazione e i file dell'app passano prima dalla
   rete, così una nuova pubblicazione arriva subito. La cache serve solo come
   ripiego quando la rete non c'è. Lo stato (diario, training, calendario) è
   l'unica risposta API che si conserva: senza rete l'app si apre con l'ultima
   fotografia dei dati, in sola lettura. */
const CACHE_NAME = 'fuel-coach-v4.10.0';
const STATE_CACHE = 'fuel-coach-state-v4.10.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/coaching.js',
  '/extras-coaching.js',
  '/data.js',
  '/theme.js',
  '/physio.js',
  '/radar.js',
  '/health.js',
  '/blood.js',
  '/calendar.js',
  '/timeline.js',
  '/comms.js',
  '/recipes.js',
  '/extras.js',
  '/extras-health.js',
  '/extras-channels.js',
  '/extras-recipes.js',
  '/extras-invites.js',
  '/extras-clinic.js',
  '/extras-calendar.js',
  '/extras-comms.js',
  '/extras-connections.js',
  '/extras-radar.js',
  '/extras-timeline.js',
  '/manifest.json'
].map(function (path) {
  return /\.js$/.test(path) ? path + '?v=' + CACHE_NAME.replace('fuel-coach-v', '') : path;
});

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
        keys.filter(function (k) { return k !== CACHE_NAME && k !== STATE_CACHE; })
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
      if (cached) return cached;
      if (request.mode === 'navigate') return caches.match('/index.html');
      return Response.error();
    });
  });
}

/* Lo stato si conserva a parte: è la vista essenziale da riaprire offline. */
function stateFirst(request) {
  return fetch(request).then(function (response) {
    if (response && response.ok) {
      var clone = response.clone();
      caches.open(STATE_CACHE).then(function (cache) { cache.put(request, clone); }).catch(function () {});
    }
    return response;
  }).catch(function () {
    return caches.match(request).then(function (cached) {
      if (cached) return cached;
      return new Response(JSON.stringify({ error: 'connessione assente: l’ultima copia dei dati non è disponibile' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    });
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  /* Stato dell'archivio: rete prima, ultima copia come ripiego (offline). */
  if (url.pathname === '/api/state') {
    event.respondWith(stateFirst(request));
    return;
  }

  /* Altre API: sempre rete. Se il server non risponde, un errore esplicito è
     meglio di una risposta vecchia spacciata per attuale. */
  if (url.pathname.indexOf('/api/') === 0) {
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
      /\.js$/.test(url.pathname) || url.pathname === '/manifest.json') {
    event.respondWith(networkFirst(request));
    return;
  }

  event.respondWith(
    caches.match(request).then(function (cached) {
      return cached || fetch(request);
    })
  );
});

/* Una nuova versione è pronta: chi ha l'app aperta riceve l'invito a ricaricare. */
self.addEventListener('message', function (event) {
  if (event.data === 'skip-waiting') self.skipWaiting();
});
