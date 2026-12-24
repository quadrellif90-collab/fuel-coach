'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function worker(online = true) {
  const listeners = {};
  const cached = new Map();
  const fetched = [];
  const shown = [];
  const opened = [];
  const windows = [];
  let precached = [];
  const origin = 'https://fuel.test';
  const key = request => typeof request === 'string' ? request : request.url;
  const cache = {
    addAll: async paths => { precached = paths; },
    put: async (request, response) => { cached.set(key(request), response); }
  };
  const context = {
    Request, Response, URL, Promise,
    self: {
      location: { origin },
      addEventListener: (name, fn) => { listeners[name] = fn; },
      skipWaiting() {},
      registration: { showNotification: async (title, options) => { shown.push({ title, options }); } },
      clients: { claim() {}, matchAll: async () => windows, openWindow: async url => { opened.push(url); } }
    },
    caches: { open: async () => cache, match: async request => cached.get(key(request))?.clone(), keys: async () => [], delete: async () => true },
    fetch: async request => {
      fetched.push(key(request));
      if (!online) throw new Error('offline');
      return new Response('current script', { headers: { 'Content-Type': 'application/javascript' } });
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../sw'), 'utf8'), context);
  return { listeners, cached, fetched, precached: () => precached, origin, shown, opened, windows };
}

for (const file of ['theme.js', 'physio.js', 'recipes.js', 'health.js', 'extras-clinic.js']) {
  test(file + ': una copia vecchia non nasconde quella disponibile in rete', async () => {
    const w = worker();
    const request = new Request(w.origin + '/' + file);
    w.cached.set(request.url, new Response('old script'));
    let result;
    w.listeners.fetch({ request, respondWith: p => { result = p; } });
    assert.equal(await (await result).text(), 'current script');
    assert.deepEqual(w.fetched, [request.url]);
  });
}

test('offline: uno script in cache funziona; uno mancante non riceve HTML', async () => {
  const w = worker(false);
  w.cached.set('/index.html', new Response('<html>app</html>'));
  const request = new Request(w.origin + '/theme.js');
  let result;
  w.listeners.fetch({ request, respondWith: p => { result = p; } });
  assert.equal((await result).type, 'error');
  w.cached.set(request.url, new Response('cached script'));
  w.listeners.fetch({ request, respondWith: p => { result = p; } });
  assert.equal(await (await result).text(), 'cached script');
});

test('tutti gli script HTML e precaricati usano la versione del rilascio', async () => {
  const w = worker();
  let installed;
  w.listeners.install({ waitUntil: promise => { installed = promise; } });
  await installed;
  const version = require('../package.json').version;
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(match => match[1]);
  for (const script of scripts) {
    assert.ok(script.endsWith('?v=' + version), script);
    assert.ok(w.precached().includes('/' + script), 'script non disponibile offline: ' + script);
  }
});

test('lo stato privato non viene letto dalla cache offline', async () => {
  const w = worker(false);
  const request = new Request(w.origin + '/api/state');
  w.cached.set(request.url, new Response('{"private":"legacy"}'));
  let result; w.listeners.fetch({ request, respondWith: p => { result = p; } });
  const response = await result;
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /legacy/);
});


test('push: la notifica mostra testo e destinazione, e il clic apre l’app sulla schermata giusta', async () => {
  const w = worker();
  let pushed;
  w.listeners.push({
    data: { json: () => ({ title: 'Fuel Coach', body: 'Ciao Giulia', tag: 'n_1', url: '/?push=message' }) },
    waitUntil: promise => { pushed = promise; }
  });
  await pushed;
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0].title, 'Fuel Coach');
  assert.equal(w.shown[0].options.body, 'Ciao Giulia');
  assert.equal(w.shown[0].options.tag, 'n_1');
  assert.equal(w.shown[0].options.data.url, '/?push=message');

  /* Nessuna finestra aperta: il clic ne apre una nuova sull’indirizzo. */
  let opened;
  w.listeners.notificationclick({
    notification: { close() {}, data: w.shown[0].options.data },
    waitUntil: promise => { opened = promise; }
  });
  await opened;
  assert.deepEqual(w.opened, [w.origin + '/?push=message']);

  /* Una finestra di Fuel Coach già aperta torna davanti e va alla schermata. */
  const client = { url: w.origin + '/', focus: async () => { client.focused = true; }, navigate: async url => { client.gone = url; } };
  w.windows.push(client);
  let focused;
  w.listeners.notificationclick({
    notification: { close() {}, data: { url: '/?push=plan' } },
    waitUntil: promise => { focused = promise; }
  });
  await focused;
  assert.equal(client.focused, true);
  assert.equal(client.gone, w.origin + '/?push=plan');
  assert.equal(w.opened.length, 1, 'non apre una seconda finestra');

  /* Senza dati si mostra comunque «Fuel Coach» e il clic apre la radice. */
  let empty;
  w.listeners.push({ data: null, waitUntil: promise => { empty = promise; } });
  await empty;
  assert.equal(w.shown[1].title, 'Fuel Coach');
  assert.equal(w.shown[1].options.data.url, '/');
});
