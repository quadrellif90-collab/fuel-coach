'use strict';

/* Richieste segnate nel riquadro «Assistenti esterni»: ogni richiesta in
   attesa ha una casella e due pulsanti, «Conferma scelte» e «Rifiuta scelte»,
   che decidono insieme tutte quelle segnate. Ognuna entra con la sua anteprima
   e la sua voce nel registro; una già decisa o scaduta non ferma le altre e si
   dice il perché. Nessuna cambia senza il tocco e le non segnate restano. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');

async function settle() {
  for (let i = 0; i < 30; i += 1) {
    await new Promise(function (resolve) { setImmediate(resolve); });
  }
}

function pickBox(id, checked) {
  return {
    checked: checked,
    getAttribute: function (name) { return name === 'data-assistant-pick' ? id : null; }
  };
}

function makeUi(apiImpl) {
  const listeners = [];
  const toasts = [];
  const calls = [];
  const boxes = [];
  const stats = { renders: 0 };
  const state = { recipes: [], athletes: [{ id: 'a1', foodLog: [] }], calendar: { events: [] } };
  const FC = {
    util: {
      api: function (method, url, payload) {
        calls.push({ method: method, url: url, payload: payload });
        return apiImpl(method, url, payload);
      }
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: 'a1' }; },
    LOADS: {},
    DAYS_FULL: []
  };
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    toast: function (text, bad) { toasts.push({ text: text, bad: !!bad }); },
    render: function () { stats.renders += 1; },
    state: function () { return state; },
    athleteById: function (id) {
      return state.athletes.filter(function (row) { return row.id === id; })[0] || null;
    },
    when: function () { return ''; },
    r0: function (n) { return String(n); },
    byId: function () { return null; }
  };
  const document = {
    addEventListener: function (name, fn) { if (name === 'click') listeners.push(fn); },
    querySelectorAll: function (selector) { return selector === '[data-assistant-pick]' ? boxes : []; }
  };
  const window = { FC: FC, FCX: X };
  vm.runInNewContext(source, {
    window: window,
    document: document,
    Promise: Promise,
    Date: Date,
    console: console
  });
  return { listeners: listeners, toasts: toasts, calls: calls, boxes: boxes, state: state, stats: stats, window: window };
}

function click(ui, selector) {
  const element = { getAttribute: function () { return ''; } };
  const target = { closest: function (want) { return want === selector ? element : null; } };
  ui.listeners.forEach(function (fn) { fn({ target: target }); });
}

function routeBox(state, pathname, method, body) {
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: 'atleta',
      selfId: 'a1',
      ready: true,
      ip: '',
      today: '2026-12-15',
      body: async function () { return body || {}; },
      save: async function () { capture.saved += 1; return true; },
      json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length }, entry);
        state.audit.push(item);
        return item;
      },
      notify: function (to, text, meta) {
        if (!Array.isArray(state.notifications)) state.notifications = [];
        const item = {
          id: 'n_' + (state.notifications.length + 1),
          kind: (meta && meta.kind) || 'message',
          to: to, text: text, meta: meta || {}, created: Date.now(), read: false
        };
        state.notifications.push(item);
        return item;
      }
    }
  };
}

test('ogni richiesta in attesa ha la casella e i due pulsanti per le scelte', async function () {
  const ui = makeUi(function () {
    return Promise.resolve({
      scopes: [],
      accesses: [],
      requests: [{
        id: 'r1', kind: 'diary', requester: 'Claude', createdAt: Date.now(),
        payload: { date: '2026-12-15', meal: 'Colazione', foodName: 'Avena', kcal: 300, p: 10, c: 50, fat: 5 }
      }]
    });
  });
  const first = ui.window.FCAssistants.card({ id: 'a1' });
  assert.match(first, /Nessuna modifica in attesa/, 'prima della lettura il riquadro non ha richieste');
  await settle();
  const html = ui.window.FCAssistants.card({ id: 'a1' });
  assert.match(html, /data-assistant-pick="r1"/, 'manca la casella della richiesta');
  assert.match(html, />Conferma scelte</, 'manca il pulsante Conferma scelte');
  assert.match(html, />Rifiuta scelte</, 'manca il pulsante Rifiuta scelte');
  assert.match(html, /data-assistant-confirm-selected=/, 'Conferma scelte non decide le richieste segnate');
  assert.match(html, /data-assistant-reject-selected=/, 'Rifiuta scelte non decide le richieste segnate');
  assert.match(html, /data-assistant-confirm="r1"/, 'la richiesta tiene il suo Conferma');
});

test('le richieste segnate si confermano insieme e una già decisa non ferma le altre', async function () {
  const ui = makeUi(function (method, url, payload) {
    assert.equal(method, 'POST');
    assert.equal(url, '/api/assistant/request/confirm');
    if (payload.id === 'r1') {
      return Promise.resolve({
        ok: true,
        athleteId: 'a1',
        request: { id: 'r1' },
        foodLog: [{ id: 'ext_1', foodName: 'Avena' }],
        applied: { kind: 'diary', entry: { id: 'ext_1' } }
      });
    }
    const error = new Error('richiesta già decisa');
    error.status = 409;
    return Promise.reject(error);
  });
  ui.boxes.push(pickBox('r1', true), pickBox('r2', true), pickBox('r3', false));
  click(ui, '[data-assistant-confirm-selected]');
  await settle();
  assert.deepEqual(ui.calls.map(function (row) { return row.payload.id; }), ['r1', 'r2'], 'decide solo le richieste segnate');
  assert.deepEqual(ui.state.athletes[0].foodLog.map(function (row) { return row.id; }), ['ext_1'], 'la conferma applica l’anteprima');
  assert.equal(ui.stats.renders, 1, 'il riquadro si ridisegna dopo le conferme');
  const last = ui.toasts[ui.toasts.length - 1];
  assert.equal(last.bad, true, 'con una richiesta non applicata il tocco avvisa');
  assert.match(last.text, /Modifica confermata/, 'dice quante ne sono entrate');
  assert.match(last.text, /1 non confermata: richiesta già decisa/, 'dice perché una non è entrata');
  assert.equal(ui.calls.some(function (row) { return row.payload.id === 'r3'; }), false, 'la richiesta non segnata resta in attesa');
});

test('le richieste segnate si rifiutano insieme e senza caselle nessuna cambia', async function () {
  const asked = [];
  const ui = makeUi(function (method, url, payload) {
    asked.push({ method: method, url: url, payload: payload });
    return Promise.resolve({ ok: true, request: { id: payload.id } });
  });
  click(ui, '[data-assistant-reject-selected]');
  await settle();
  assert.equal(asked.length, 0, 'senza caselle segnate nessuna richiesta cambia');
  assert.equal(ui.toasts.length, 1);
  assert.equal(ui.toasts[0].bad, true, 'senza scelte il tocco avvisa');
  assert.match(ui.toasts[0].text, /Segna almeno una richiesta/);

  ui.boxes.push(pickBox('r1', true), pickBox('r2', false));
  click(ui, '[data-assistant-reject-selected]');
  await settle();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].url, '/api/assistant/request/reject');
  assert.equal(asked[0].payload.id, 'r1');
  const last = ui.toasts[ui.toasts.length - 1];
  assert.equal(last.bad, false);
  assert.match(last.text, /Richiesta rifiutata/);
});

test('ogni richiesta decisa ha la sua voce nel registro e una già decisa o scaduta dice il perché', async function () {
  const now = Date.now();
  const day = 86400000;
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [] }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, now);
  assert.equal(made.ok, true);
  const access = A.findAccess(state, made.token, now + 1000);
  const first = A.createRequest(state, access, 'diary', { date: '2026-12-15', meal: 'Colazione', foodName: 'Avena', kcal: 300 }, now + 2000).request;
  const second = A.createRequest(state, access, 'diary', { date: '2026-12-15', meal: 'Pranzo', foodName: 'Pasta', kcal: 500 }, now + 3000).request;
  const decided = A.createRequest(state, access, 'diary', { date: '2026-12-15', meal: 'Cena', foodName: 'Riso', kcal: 400 }, now + 4000).request;
  const expired = A.createRequest(state, access, 'diary', { date: '2026-12-08', meal: 'Spuntino', foodName: 'Bar', kcal: 200 }, now - 8 * day).request;
  const decidedRow = A.findRequest(state, 'a1', decided.id);
  decidedRow.status = A.STATUS.rejected;
  decidedRow.decidedAt = now + 5000;
  decidedRow.decidedBy = 'atleta';
  /* Il riquadro, leggendo, chiude le richieste scadute come alla revoca. */
  assert.equal(A.expireRequests(state, now + 6000).withdrawn, 1, 'la richiesta di otto giorni fa è scaduta');
  assert.equal(A.findRequest(state, 'a1', expired.id).status, A.STATUS.withdrawn);

  async function confirm(id) {
    const box = routeBox(state, '/api/assistant/request/confirm', 'POST', { id: id });
    assert.equal(await routes.handle(box.ctx), true);
    return box.capture;
  }

  const firstBox = await confirm(first.id);
  assert.equal(firstBox.code, 200, 'la richiesta in attesa si conferma');
  assert.equal(firstBox.body.applied.kind, 'diary');

  const decidedBox = await confirm(decided.id);
  assert.equal(decidedBox.code, 409, 'una richiesta già decisa non si applica due volte');
  assert.match(decidedBox.body.error, /già decisa/, 'una già decisa dice il perché');

  const secondBox = await confirm(second.id);
  assert.equal(secondBox.code, 200, 'una già decisa non ferma le altre');

  const expiredBox = await confirm(expired.id);
  assert.equal(expiredBox.code, 409, 'una richiesta scaduta non si applica');
  assert.match(expiredBox.body.error, /scaduta/, 'una scaduta dice il perché');

  const writes = state.audit.filter(function (entry) { return entry.action === 'assistant.write'; });
  assert.equal(writes.length, 2, 'ogni conferma ha la sua voce nel registro');
  assert.deepEqual(
    writes.map(function (row) { return row.meta.request; }).sort(),
    [first.id, second.id].sort(),
    'ogni voce nel registro porta la sua richiesta'
  );
  assert.equal(state.athletes[0].foodLog.length, 2, 'entrano solo le richieste confermate');
});
