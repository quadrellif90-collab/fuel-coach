/* Fuel Coach — service worker.
   Regola: le richieste di navigazione e i file dell'app passano prima dalla
   rete, così una nuova pubblicazione arriva subito. La cache serve solo come
   ripiego quando la rete non c'è. I dati privati richiedono la rete e non vengono conservati nella cache. */
const CACHE_NAME = 'fuel-coach-v5.209.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/app.js',
  '/gpx.js',
  '/expenditure.js',
  '/device.js',
  '/product.js',
  '/operational-day.js',
  '/fueling-plan.js',
  '/carb-codes.js',
  '/offline.js',
  '/extras-product.js',
  '/extras-security.js',
  '/coaching.js',
  '/extras-coaching.js',
  '/extras-nutrition.js',
  '/extras-ai.js',
  '/share.js',
  '/extras-share.js',
  '/data.js',
  '/theme.js',
  '/app.css',
  '/physio.js',
  '/radar.js',
  '/health.js',
  '/equipment.js',
  '/cycle.js',
  '/blood.js',
  '/calendar.js',
  '/activity-analysis.js',
  '/best-efforts.js',
  '/activity-fixes.js',
  '/activity-weather.js',
  '/activity-media.js',
  '/segments.js',
  '/workout.js',
  '/challenges.js',
  '/progress-share.js',
  '/progress-share-page.js',
  '/progress.html',
  '/timeline.js',
  '/comms.js',
  '/recipes.js',
  '/cooking.js',
  '/shopping.js',
  '/portions.js',
  '/evidence.js',
  '/install.js',
  '/push-prompt.js',
  '/extras.js',
  '/extras-governance.js',
  '/extras-admin.js',
  '/extras-health.js',
  '/extras-channels.js',
  '/extras-assistants.js',
  '/extras-recipes.js',
  '/extras-invites.js',
  '/extras-clinic.js',
  '/extras-calendar.js',
  '/extras-comms.js',
  '/extras-connections.js',
  '/extras-radar.js',
  '/extras-timeline.js',
  '/extras-support.js',
  '/fonts/manrope-latin-wght-normal.woff2',
  '/fonts/barlow-condensed-latin-600-normal.woff2',
  '/fonts/barlow-condensed-latin-700-normal.woff2',
  '/fonts/barlow-condensed-latin-800-normal.woff2',
  '/manifest.json'
].map(function (path) {
  return /\.(?:js|css)$/.test(path) ? path + '?v=' + CACHE_NAME.replace('fuel-coach-v', '') : path;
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
        keys.filter(function (k) { return k.indexOf('fuel-coach-') === 0 && k !== CACHE_NAME; })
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

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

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
      /\.(?:js|css)$/.test(url.pathname) || url.pathname === '/manifest.json') {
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
  if (event.data === 'purge-private-data') event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.indexOf('fuel-coach-state-') === 0).map(k => caches.delete(k)))));
});

/* Web Push: il messaggio arriva cifrato al service worker e la notifica si
   vede anche ad app chiusa. Il testo e la destinazione vengono dal server;
   senza dati si mostra comunque «Fuel Coach». */
self.addEventListener('push', function (event) {
  var data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch (e) { data = { body: event.data ? String(event.data.text() || '') : '' }; }
  if (!data || typeof data !== 'object') data = {};
  event.waitUntil(self.registration.showNotification(String(data.title || 'Fuel Coach'), {
    body: String(data.body || ''),
    tag: String(data.tag || 'fuel-coach'),
    data: { url: String(data.url || '/') }
  }));
});

/* Il clic apre l'app sull'indirizzo che il server ha indicato (?push=…):
   se una finestra di Fuel Coach è già aperta la riporta davanti e la porta
   lì, altrimenti ne apre una nuova. */
self.addEventListener('notificationclick', function (event) {
  var notification = event.notification || {};
  var data = notification.data && typeof notification.data === 'object' ? notification.data : {};
  var target = self.location.origin + '/';
  try { target = new URL(String(data.url || '/'), self.location.origin).href; } catch (e) { target = self.location.origin + '/'; }
  if (notification.close) notification.close();
  event.waitUntil((async function () {
    var all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (var i = 0; i < all.length; i += 1) {
      var client = all[i];
      if (!client || !client.url) continue;
      var origin = '';
      try { origin = new URL(client.url).origin; } catch (e) { origin = ''; }
      if (origin !== self.location.origin) continue;
      if (client.focus) await client.focus();
      if (client.url !== target && client.navigate) {
        try { await client.navigate(target); } catch (e) { /* resta dov'è */ }
      }
      return;
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
