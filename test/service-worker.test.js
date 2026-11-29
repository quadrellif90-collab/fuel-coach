'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function worker(online = true) {
  const listeners = {};
  const cached = new Map();
  const fetched = [];
  let precached = [];
  const origin = 'https://fuel.test';
  const key = request => typeof request === 'string' ? request : request.url;
  const cache = {
    addAll: async paths => { precached = paths; },
    put: async (request, response) => { cached.set(key(request), response); }
  };
  const context = {
    Request, Response, URL, Promise,
    self: { location: { origin }, addEventListener: (name, fn) => { listeners[name] = fn; }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: async () => cache, match: async request => cached.get(key(request))?.clone(), keys: async () => [], delete: async () => true },
    fetch: async request => {
      fetched.push(key(request));
      if (!online) throw new Error('offline');
      return new Response('current script', { headers: { 'Content-Type': 'application/javascript' } });
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../sw'), 'utf8'), context);
  return { listeners, cached, fetched, precached: () => precached, origin };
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
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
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
