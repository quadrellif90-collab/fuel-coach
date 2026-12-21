'use strict';

/* Lista della spesa dell’atleta per gli assistenti: lo scope shopping:read e lo
   strumento get_shopping_list leggono la lista della settimana scelta (quella
   corrente se manca) con nome, quantità, unità, reparto e se è già comprato.
   Restano fuori la lista di altri atleti, le note, i prezzi e i dati di salute;
   non si scrive niente e con il solo shopping:read non si chiede nel diario. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function mcpBox(state, token, payload, today) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  const res = {
    setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
    writeHead: function (code) { capture.code = code; },
    end: function () { /* risposta vuota */ }
  };
  return {
    capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {} },
      res: res,
      ready: true,
      state: state,
      today: today || '2026-12-15',
      body: async function () { return payload; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; },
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

async function callTool(state, token, name, args, today) {
  const box = mcpBox(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  }, today);
  assert.equal(await routes.publicHandle(box.ctx), true);
  return box.capture;
}

async function toolList(state, token, today) {
  const box = mcpBox(state, token, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, today);
  assert.equal(await routes.publicHandle(box.ctx), true);
  return box.capture;
}

function payloadOf(capture) {
  assert.ok(capture.body && capture.body.result && capture.body.result.content, 'risposta senza contenuto');
  return JSON.parse(capture.body.result.content[0].text);
}

function toolErrorOf(capture) {
  assert.ok(capture.body && capture.body.result && capture.body.result.content, 'risposta senza contenuto');
  return JSON.parse(capture.body.result.content[0].text).error;
}

function makeState() {
  return {
    athletes: [
      {
        id: 'a1', name: 'Anna', nutritionMode: 'manuale',
        week: ['s1', '', '', '', '', '', ''],
        foodLog: [
          { id: 'fl1', foodId: 'f_pasta', foodName: 'Pasta', date: '2026-12-15', grams: 110, kcal: 388, note: 'Nota privata' },
          { id: 'fl2', foodId: 'f_acqua', foodName: 'Acqua', date: '2026-12-14', grams: 500, kcal: 0 },
          { id: 'fl3', foodId: 'f_riso', foodName: 'Riso', date: '2026-12-16', grams: 90, kcal: 300 },
          { id: 'fl4', foodId: 'f_riso', foodName: 'Riso', date: '2026-12-08', grams: 70, kcal: 240 }
        ]
      },
      {
        id: 'a2', name: 'Bruno', nutritionMode: 'manuale',
        week: ['s2', '', '', '', '', '', ''],
        foodLog: [{ id: 'fl5', foodId: 'f_pane', foodName: 'Pane', date: '2026-12-15', grams: 150, kcal: 360 }]
      }
    ],
    schemes: [
      {
        id: 's1', name: 'Giorno pasta', load: 'moderato',
        meals: [
          { name: 'Colazione', items: [{ foodId: 'f_pasta', grams: 100 }, { foodId: 'f_riso', grams: 80 }] },
          { name: 'Pranzo', items: [{ foodId: 'f_pasta', grams: 120 }, { foodId: 'f_acqua', grams: 300 }] }
        ]
      },
      { id: 's2', name: 'Giorno pane', load: 'leggero', meals: [{ name: 'Pranzo', items: [{ foodId: 'f_pane', grams: 200 }] }] }
    ],
    foods: [
      { id: 'f_pasta', name: 'Pasta', category: 'Cereali', kcal: 353, p: 11, c: 71, fat: 1.5, unit: 'g', note: 'Nota segreta', price: 1.5, allergens: 'glutine' },
      { id: 'f_riso', name: 'Riso', category: 'Cereali', kcal: 332, p: 7, c: 79, fat: 0.6, unit: 'g' },
      { id: 'f_acqua', name: 'Acqua', category: 'Bevande', kcal: 0, p: 0, c: 0, fat: 0, unit: 'ml' },
      { id: 'f_pane', name: 'Pane', category: 'Cereali', kcal: 240, p: 9, c: 45, fat: 2, unit: 'g' }
    ],
    nutritionPresets: null,
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
}

test('get_shopping_list legge la lista della settimana con quantità, unità, reparto e già comprato', async function () {
  const state = makeState();
  const athletesBefore = JSON.stringify(state.athletes);
  const one = A.createAccess(state, 'a1', {
    label: 'Spesa', scopes: ['shopping:read'], expiresInDays: 30
  });
  assert.equal(one.ok, true);

  const list = await toolList(state, one.token, '2026-12-15');
  assert.deepEqual(
    list.body.result.tools.map((tool) => tool.name),
    ['get_shopping_list', 'list_requests'],
    'con shopping:read c’è lo strumento della spesa e le proprie richieste'
  );

  const read = await callTool(state, one.token, 'get_shopping_list', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.week, '2026-12-14', 'senza settimana vale quella corrente, dal lunedì');
  assert.equal(payload.from, '2026-12-14');
  assert.equal(payload.to, '2026-12-20');
  assert.equal(payload.count, 3);
  const byName = function (name) {
    return (payload.items || []).find(function (row) { return row.name === name; }) || null;
  };
  const pasta = byName('Pasta');
  assert.ok(pasta, 'la pasta è nella lista');
  assert.equal(pasta.quantity, 220, 'le grammature si sommano nella settimana');
  assert.equal(pasta.unit, 'g');
  assert.equal(pasta.category, 'Cereali', 'il reparto è quello dell’alimento');
  assert.equal(pasta.bought, true, 'la pasta è nel diario di oggi: già comprata');
  const riso = byName('Riso');
  assert.equal(riso.quantity, 80);
  assert.equal(riso.bought, false, 'un giorno dopo oggi e una settimana prima non contano');
  const acqua = byName('Acqua');
  assert.equal(acqua.quantity, 300);
  assert.equal(acqua.unit, 'ml', 'l’unità resta quella dell’alimento');
  assert.equal(acqua.bought, true, 'l’acqua del 14 dicembre è nella settimana richiesta');
  assert.equal(payload.items.some(function (row) { return row.name === 'Pane'; }), false, 'la lista di un altro atleta resta fuori');
  payload.items.forEach(function (row) {
    assert.deepEqual(Object.keys(row).sort(), ['bought', 'category', 'name', 'quantity', 'unit'], 'senza note, prezzi né dati di salute');
  });
  assert.equal(JSON.stringify(payload.items).includes('Nota segreta'), false, 'le note non escono');
  assert.equal(JSON.stringify(payload.items).includes('glutine'), false, 'gli allergeni non escono');
  assert.equal(JSON.stringify(state.athletes), athletesBefore, 'la lettura non scrive niente');
});

test('la settimana scelta decide i giorni già comprati, e una data sbagliata si rifiuta', async function () {
  const state = makeState();
  const one = A.createAccess(state, 'a1', {
    label: 'Spesa', scopes: ['shopping:read'], expiresInDays: 30
  });

  const past = await callTool(state, one.token, 'get_shopping_list', { week: '2026-12-10' }, '2026-12-15');
  assert.equal(past.code, 200);
  const pastPayload = payloadOf(past);
  assert.equal(pastPayload.week, '2026-12-07', 'la settimana scelta parte dal lunedì');
  assert.equal(pastPayload.to, '2026-12-13');
  const pastRiso = (pastPayload.items || []).find(function (row) { return row.name === 'Riso'; });
  assert.equal(pastRiso.bought, true, 'nella settimana passata il giorno 8 dicembre conta');
  const pastPasta = (pastPayload.items || []).find(function (row) { return row.name === 'Pasta'; });
  assert.equal(pastPasta.bought, false, 'un giorno di un’altra settimana non conta');

  const future = await callTool(state, one.token, 'get_shopping_list', { week: '2026-12-25' }, '2026-12-15');
  const futurePayload = payloadOf(future);
  assert.equal(futurePayload.week, '2026-12-21');
  (futurePayload.items || []).forEach(function (row) {
    assert.equal(row.bought, false, 'una settimana futura non ha niente di già comprato');
  });

  const bad = await callTool(state, one.token, 'get_shopping_list', { week: 'non-data' }, '2026-12-15');
  assert.equal(bad.code, 200);
  assert.match(toolErrorOf(bad), /data non valida/, 'una data sbagliata si dice');
});

test('senza lo scope shopping:read lo strumento manca, e con il solo shopping:read non si chiede nel diario', async function () {
  const state = makeState();
  const planOnly = A.createAccess(state, 'a1', {
    label: 'Piano', scopes: ['plan:read'], expiresInDays: 30
  });
  const tools = await toolList(state, planOnly.token, '2026-12-15');
  assert.equal(tools.body.result.tools.some(function (tool) { return tool.name === 'get_shopping_list'; }), false, 'senza lo scope lo strumento non c’è');
  const denied = await callTool(state, planOnly.token, 'get_shopping_list', {}, '2026-12-15');
  assert.equal(denied.body.error.code, -32003, 'senza lo scope la chiamata si rifiuta');

  const shoppingOnly = A.createAccess(state, 'a1', {
    label: 'Solo spesa', scopes: ['shopping:read'], expiresInDays: 30
  });
  const writeAsk = await callTool(state, shoppingOnly.token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Colazione', foodName: 'Avena', kcal: 300
  }, '2026-12-15');
  assert.equal(writeAsk.body.error.code, -32003, 'con il solo shopping:read non si chiede nel diario');
});
