'use strict';

/* La coda offline sopravvive alla riapertura e alla sessione scaduta: la chiave
   sta in una copia locale (in browser IndexedDB), la copia dello stato e le
   voci sono cifrate in localStorage. Il lock fra schede evita due invii dello
   stesso elemento. Qui si usa vm con uno storage finto: nessun browser, nessuna
   rete. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'offline.js'), 'utf8');
const ProductBook = require('../product.js');

function memoryStorage(initial) {
  const data = new Map(Object.entries(initial || {}));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
    key(index) { return Array.from(data.keys())[index] || null; },
    get length() { return data.size; }
  };
}

function makeWorld(options) {
  const opts = options || {};
  const ref = { me: opts.me || null, state: opts.state || null, calls: [], renders: 0, refreshes: 0 };
  const network = opts.network || { online: false, fail401: false, delay: 0, calls: ref.calls };
  const FC = {
    getMe: () => ref.me,
    getState: () => ref.state,
    getRole: () => ref.me && ref.me.role || '',
    acceptProduct: (result) => {
      if (!result || !result.athleteId || !ref.state) return;
      const athlete = ref.state.athletes.find((a) => a.id === result.athleteId);
      if (!athlete) return;
      ['foodLog', 'hydration', 'raceStrategies', 'log'].forEach((key) => {
        if (result[key] !== undefined) athlete[key] = result[key];
      });
      if (result.weight !== undefined) athlete.weight = result.weight;
    },
    util: {
      today: () => '2026-05-10',
      render: () => { ref.renders += 1; },
      api: async (method, url, body) => {
        const call = { method, url, body: body == null ? body : JSON.parse(JSON.stringify(body)) };
        ref.calls.push(call);
        if (network.delay) await new Promise((resolve) => setTimeout(resolve, network.delay));
        if (network.fail401) { const error = new Error('sessione scaduta'); error.status = 401; throw error; }
        if (!network.online) { const error = new Error('connessione assente'); error.status = 503; throw error; }
        if (url === '/api/product/diary') return { athleteId: ref.me.athleteId, ok: true };
        if (url === '/api/food-log') return { athleteId: ref.me.athleteId, ok: true };
        if (url === '/api/checkin') return { ok: true, log: [], weight: ref.me ? ref.state.athletes[0].weight : null };
        if (url === '/api/product/race') return { athleteId: ref.me.athleteId, raceStrategies: [] };
        return { ok: true };
      }
    },
    render: {
      refresh: async () => { ref.refreshes += 1; }
    }
  };
  const window = { FC, FCProductBook: ProductBook, addEventListener: () => {} };
  const context = {
    window,
    document: { body: { hasAttribute: () => false } },
    localStorage: opts.localStorage,
    sessionStorage: opts.sessionStorage || memoryStorage(),
    crypto: webcrypto,
    btoa,
    atob,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    console,
    FC,
    FCProductBook: ProductBook
  };
  context.self = context;
  context.globalThis = context;
  vm.runInNewContext(source, context);
  return { context, FC, offline: window.FCOffline, ref, network };
}

function freshState() {
  return {
    foods: [{ id: 'f1', name: 'Pasta', kcal: 350, p: 12, c: 70, fat: 2 }],
    athletes: [{
      id: 'a1', name: 'Anna', weight: 70,
      foodLog: [], hydration: [], log: [], raceStrategies: []
    }]
  };
}

test('offline: copia cifrata e coda sopravvivono alla riapertura e alla sessione scaduta', async function () {
  const local = memoryStorage();
  const session = memoryStorage();
  const state = freshState();
  const me = { role: 'atleta', athleteId: 'a1', name: 'Anna', permissions: [] };
  const first = makeWorld({ localStorage: local, sessionStorage: session, state, me });
  await first.offline.cache(me, state, true);
  assert.equal(first.offline.enabled(), true, 'per l’atleta la copia offline è attiva di serie');

  first.network.online = false;
  const queued = await first.offline.send({ kind: 'water', date: '2026-05-10', amount: 250 });
  assert.equal(queued.queued, true);
  assert.equal(first.offline.count(), 1);
  assert.equal(state.athletes[0].hydration.length, 1, 'l’acqua si vede subito nel diario');
  const stored = JSON.parse(local.getItem('fuelcoach.pending.v1'));
  assert.equal(stored.length, 1);
  assert.deepEqual(Object.keys(stored[0]).sort(), ['at', 'data', 'iv', 'owner']);
  assert.equal(JSON.stringify(stored).includes('"amount":250'), false, 'il payload non è in chiaro');

  /* Riapertura: la sessione della scheda è vuota, ma la chiave e la copia
     restano nel dispositivo. */
  const second = makeWorld({ localStorage: local, sessionStorage: memoryStorage(), state: freshState(), me: null });
  const restored = await second.offline.restore();
  assert.ok(restored && restored.me && restored.state, 'la copia cifrata si riapre');
  assert.equal(restored.me.athleteId, 'a1');
  assert.equal(restored.state.athletes[0].hydration.length, 1, 'la copia contiene l’acqua in attesa');
  second.ref.me = restored.me;
  second.ref.state = restored.state;

  /* Sessione scaduta: il primo tentativo non toglie la voce dalla coda. */
  second.network.fail401 = true;
  await assert.rejects(second.offline.sync(), /sessione scaduta/);
  assert.equal(second.offline.count(), 1, 'la sessione scaduta non perde la coda');
  second.network.fail401 = false;
  second.network.online = true;
  const before = second.ref.calls.length;
  await second.offline.sync();
  assert.equal(second.offline.count(), 0, 'al ritorno della sessione la voce parte');
  const sent = second.ref.calls.slice(before).filter((call) => call.url === '/api/product/diary');
  assert.equal(sent.length, 1);
  assert.match(sent[0].body.clientId, /^[a-zA-Z0-9_-]{12,80}$/);
  assert.equal(sent[0].body.op, undefined);
  assert.equal(second.ref.refreshes, 1);
});

test('offline: check-in e gara si compilano e si svuotano una volta sola', async function () {
  const local = memoryStorage();
  const state = freshState();
  const me = { role: 'atleta', athleteId: 'a1', name: 'Anna', permissions: [] };
  const world = makeWorld({ localStorage: local, state, me });
  world.network.online = false;
  const checkin = await world.offline.sendCheckin({ weight: 70, energy: 4, sleepHours: 8, note: 'ok' });
  assert.equal(checkin.queued, true);
  assert.equal(world.offline.count(), 1);
  assert.equal(state.athletes[0].log.length, 1, 'il check-in si vede subito');
  assert.equal(state.athletes[0].log[0].author, 'atleta');

  const race = await world.offline.sendRace({
    athleteId: 'a1', title: 'Gara offline', date: '2026-05-10', start: '08:00',
    rows: [{ minute: 20, product: 'Gel', carbs: 25, fluid: 250 }]
  });
  assert.equal(race.queued, true);
  assert.equal(world.offline.count(), 2);
  assert.equal(state.athletes[0].raceStrategies.length, 1, 'la bozza di gara si vede subito');
  assert.match(state.athletes[0].raceStrategies[0].id, /^race_/);
  assert.equal(state.athletes[0].raceStrategies[0].status, 'draft');

  world.network.online = true;
  await world.offline.sync();
  assert.equal(world.offline.count(), 0);
  const urls = world.ref.calls.map((call) => call.url);
  assert.ok(urls.includes('/api/checkin'));
  assert.ok(urls.includes('/api/product/race'));
  const raceCall = world.ref.calls.find((call) => call.url === '/api/product/race');
  assert.match(raceCall.body.id, /^race_[a-zA-Z0-9_-]{12,80}$/);
  assert.match(raceCall.body.clientId, /^[a-zA-Z0-9_-]{12,80}$/);
});

test('offline: due schede non mandano due volte la stessa voce', async function () {
  const local = memoryStorage();
  const state = freshState();
  const me = { role: 'atleta', athleteId: 'a1', name: 'Anna', permissions: [] };
  const first = makeWorld({ localStorage: local, state, me });
  first.network.online = false;
  await first.offline.send({ kind: 'water', date: '2026-05-10', amount: 250 });
  assert.equal(first.offline.count(), 1);

  const calls = [];
  const network = { online: true, fail401: false, delay: 30, calls: calls };
  const second = makeWorld({ localStorage: local, state, me, network });
  second.ref.calls = calls;
  first.network.online = true;
  first.network.delay = 30;
  first.ref.calls = calls;
  await Promise.all([first.offline.sync(), second.offline.sync()]);
  const sent = calls.filter((call) => call.url === '/api/product/diary');
  assert.equal(sent.length, 1, 'solo una scheda invia la voce in coda');
  assert.equal(first.offline.count(), 0);
  assert.equal(second.offline.count(), 0);
});
