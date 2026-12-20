'use strict';

/* Check-in dell’atleta per gli assistenti: lo scope checkin:read e lo strumento
   get_checkins leggono i check-in dell’atleta nell’intervallo scelto (gli ultimi
   quattordici giorni se manca), con data, peso, sonno, energia, frequenza a
   riposo, HRV e dolori. Restano fuori i check-in di altri atleti, le note, gli
   esami del sangue e le visite; non si scrive niente. */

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

function errorOf(capture) {
  assert.ok(capture.body && capture.body.result, 'risposta senza result');
  return JSON.parse(capture.body.result.content[0].text).error;
}

function makeCheckin(date, extra) {
  return Object.assign({
    id: 'l_' + date, date: date, at: 1, weight: 70, energy: 4, sleepHours: 8,
    adherence: 'high', restingHr: 48, hrv: 72, soreness: 2, note: '', author: 'atleta'
  }, extra || {});
}

test('get_checkins legge i check-in dell’atleta nell’intervallo e non quelli di altri, senza esami né visite', async function () {
  const state = {
    athletes: [
      {
        id: 'a1', name: 'Anna',
        log: [
          makeCheckin('2026-12-01', { weight: 71.2 }),
          makeCheckin('2026-12-02', { weight: 71, note: 'Nota riservata di salute' }),
          { id: 'l_min', date: '2026-12-05', weight: 70.6 },
          makeCheckin('2026-12-10', { weight: 70.4, sleepHours: 7.5, energy: 3, restingHr: 49, hrv: 68, soreness: 4 }),
          makeCheckin('2026-12-15', { weight: 70.1, sleepHours: 8, energy: 5, restingHr: 46, hrv: 80, soreness: 1 }),
          makeCheckin('2026-12-16', { weight: 69.9 }),
          { id: 'l_bad', date: 'non-data', weight: 1 }
        ],
        bloodPanels: [{ id: 'bp1', date: '2026-12-10', note: 'Esame del sangue riservato' }],
        visits: [{ id: 'vs1', date: '2026-12-10', doctor: 'Dottor riservato', outcome: 'Visita riservata' }]
      },
      { id: 'a2', name: 'Bruno', log: [makeCheckin('2026-12-15', { weight: 82.5 })] }
    ],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const one = A.createAccess(state, 'a1', { label: 'Check-in', scopes: ['checkin:read'], expiresInDays: 30 });
  assert.equal(one.ok, true);
  const two = A.createAccess(state, 'a2', { label: 'Check-in di Bruno', scopes: ['checkin:read'], expiresInDays: 30 });
  assert.equal(two.ok, true);

  const list = await toolList(state, one.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['get_checkins', 'list_requests'], 'solo lo strumento dei check-in e le richieste');

  const read = await callTool(state, one.token, 'get_checkins', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.from, '2026-12-02', 'senza intervallo si parte tredici giorni prima di oggi');
  assert.equal(payload.to, '2026-12-15', 'senza intervallo si arriva a oggi');
  const byDate = function (date) {
    return (payload.checkins || []).find(function (row) { return row.date === date; }) || null;
  };
  assert.ok(byDate('2026-12-02'), 'il primo giorno degli ultimi quattordici è incluso');
  assert.equal(byDate('2026-12-02').weight, 71);
  assert.ok(byDate('2026-12-05'), 'un check-in con solo il peso è nella lettura');
  assert.deepEqual(byDate('2026-12-05'), {
    date: '2026-12-05', weight: 70.6, sleepHours: null, energy: null, restingHr: null, hrv: null, soreness: null
  }, 'i dati che mancano restano null, non inventati');
  assert.ok(byDate('2026-12-10'), 'il check-in nel mezzo è nella lettura');
  assert.deepEqual(byDate('2026-12-10'), {
    date: '2026-12-10', weight: 70.4, sleepHours: 7.5, energy: 3, restingHr: 49, hrv: 68, soreness: 4
  }, 'la lettura porta data, peso, sonno, energia, FC a riposo, HRV e dolori');
  assert.ok(byDate('2026-12-15'), 'il check-in di oggi è nella lettura');
  assert.equal(byDate('2026-12-15').hrv, 80);
  assert.equal(byDate('2026-12-01'), null, 'un check-in di quindici giorni fa resta fuori dal predefinito');
  assert.equal(byDate('2026-12-16'), null, 'un check-in dopo oggi resta fuori dal predefinito');
  assert.equal(payload.count, payload.checkins.length);
  assert.equal(payload.count, 4);
  assert.deepEqual(Object.keys(byDate('2026-12-15')).sort(), ['date', 'energy', 'hrv', 'restingHr', 'sleepHours', 'soreness', 'weight'], 'la lettura porta solo i campi del check-in');
  assert.equal(JSON.stringify(payload).includes('Nota riservata'), false, 'le note dei check-in non escono');
  assert.equal(JSON.stringify(payload).includes('Esame del sangue'), false, 'gli esami del sangue non escono');
  assert.equal(JSON.stringify(payload).includes('Dottor riservato'), false, 'le visite non escono');
  assert.equal(JSON.stringify(payload).includes('Visita riservata'), false, 'le visite non escono');
  assert.equal(JSON.stringify(payload).includes('82.5'), false, 'il check-in di un altro atleta non esce');

  const chosen = payloadOf(await callTool(state, one.token, 'get_checkins', { from: '2026-12-10', to: '2026-12-10' }, '2026-12-15'));
  assert.equal(chosen.from, '2026-12-10');
  assert.equal(chosen.to, '2026-12-10');
  assert.equal(chosen.checkins.length, 1, 'l’intervallo scelto legge solo quel giorno');
  assert.equal(chosen.checkins[0].energy, 3);
  const fromOnly = payloadOf(await callTool(state, one.token, 'get_checkins', { from: '2026-12-14' }, '2026-12-15'));
  assert.equal(fromOnly.to, '2026-12-27', 'con la sola data iniziale si leggono quattordici giorni dopo');
  const toOnly = payloadOf(await callTool(state, one.token, 'get_checkins', { to: '2026-12-14' }, '2026-12-15'));
  assert.equal(toOnly.from, '2026-12-01', 'con la sola data finale si parte tredici giorni prima');

  const badFrom = await callTool(state, one.token, 'get_checkins', { from: '2026-02-30' }, '2026-12-15');
  assert.match(errorOf(badFrom), /data iniziale/, 'una data iniziale non valida si rifiuta');
  const badTo = await callTool(state, one.token, 'get_checkins', { to: 'domani' }, '2026-12-15');
  assert.match(errorOf(badTo), /data finale/, 'una data finale non valida si rifiuta');
  const badRange = await callTool(state, one.token, 'get_checkins', { from: '2026-12-20', to: '2026-12-19' }, '2026-12-15');
  assert.match(errorOf(badRange), /intervallo/, 'un intervallo rovesciato si rifiuta');

  const other = payloadOf(await callTool(state, two.token, 'get_checkins', {}, '2026-12-15'));
  assert.equal(other.athleteId, 'a2');
  assert.equal(other.checkins.length, 1, 'l’altro atleta legge solo i propri check-in');
  assert.equal(other.checkins[0].weight, 82.5, 'l’altro atleta vede il proprio check-in');
  assert.equal(JSON.stringify(other).includes('70.4'), false, 'l’altro atleta non vede i check-in di questo atleta');

  const write = await callTool(state, one.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 }, '2026-12-15');
  assert.equal(write.body.error.code, -32003, 'con il solo checkin:read non si chiede nel diario');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura dei check-in non crea richieste');
});
