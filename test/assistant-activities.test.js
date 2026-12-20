'use strict';

/* Attività dell’atleta per gli assistenti: lo scope activities:read e lo
   strumento get_activities leggono le ultime attività dell’atleta
   nell’intervallo scelto (gli ultimi trenta giorni se manca), con data, tipo,
   durata in minuti, carico e fonte. Restano fuori le attività di altri atleti,
   i file GPX, gli allegati e le note; non si scrive niente. */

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

function makeActivity(date, extra) {
  return Object.assign({
    id: 'act_' + date, pass_id: 101, date: date, name: 'Seduta del giorno',
    type: 'Ride', sport: 'ciclismo', duration: 60, load: 80, source: 'Strava',
    notes: 'Nota riservata attività', gpx: '<gpx>traccia segreta</gpx>',
    attachments: [{ id: 'att1', name: 'allegato-riservato.pdf' }]
  }, extra || {});
}

test('get_activities legge le ultime attività dell’atleta nell’intervallo e non quelle di altri, senza GPX né allegati', async function () {
  const state = {
    athletes: [
      {
        id: 'a1', name: 'Anna',
        activities: [
          makeActivity('2026-11-15', { duration: 50, load: 70 }),
          makeActivity('2026-11-16', { duration: 90, load: 110, source: 'Intervals.icu' }),
          { id: 'act_sport', date: '2026-12-05', sport: 'corsa', duration: 45, source: 'Strava' },
          makeActivity('2026-12-15', { type: 'Run', sport: 'corsa', duration: 60, load: 75, source: 'Garmin' }),
          makeActivity('2026-12-16', { duration: 30, load: 40 }),
          { id: 'act_bad', date: 'non-data', type: 'Ride', duration: 10, load: 10, source: 'Strava' }
        ],
        attachments: [{ id: 'att_file', name: 'referto-riservato.pdf' }]
      },
      { id: 'a2', name: 'Bruno', activities: [makeActivity('2026-12-15', { type: 'Ride', duration: 120, load: 150 })] }
    ],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const one = A.createAccess(state, 'a1', { label: 'Attività', scopes: ['activities:read'], expiresInDays: 30 });
  assert.equal(one.ok, true);
  const two = A.createAccess(state, 'a2', { label: 'Attività di Bruno', scopes: ['activities:read'], expiresInDays: 30 });
  assert.equal(two.ok, true);

  const list = await toolList(state, one.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['get_activities', 'list_requests'], 'solo lo strumento delle attività e le richieste');

  const read = await callTool(state, one.token, 'get_activities', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.from, '2026-11-16', 'senza intervallo si parte ventinove giorni prima di oggi');
  assert.equal(payload.to, '2026-12-15', 'senza intervallo si arriva a oggi');
  const byDuration = function (duration) {
    return (payload.activities || []).find(function (row) { return row.duration === duration; }) || null;
  };
  assert.ok(byDuration(90), 'il primo giorno degli ultimi trenta è incluso');
  assert.deepEqual(byDuration(90), {
    date: '2026-11-16', type: 'Ride', duration: 90, load: 110, source: 'Intervals.icu'
  }, 'la lettura porta data, tipo, durata in minuti, carico e fonte');
  assert.deepEqual(byDuration(45), {
    date: '2026-12-05', type: 'corsa', duration: 45, load: null, source: 'Strava'
  }, 'senza carico resta null e il tipo si legge dallo sport');
  assert.ok(byDuration(60), 'l’attività di oggi è inclusa');
  assert.equal(byDuration(60).type, 'Run');
  assert.equal(byDuration(60).load, 75);
  assert.equal(byDuration(60).source, 'Garmin');
  assert.equal(byDuration(50), null, 'un’attività di trenta giorni fa resta fuori dal predefinito');
  assert.equal(byDuration(30), null, 'un’attività dopo oggi resta fuori dal predefinito');
  assert.equal(payload.count, payload.activities.length);
  assert.equal(payload.count, 3);
  assert.deepEqual(Object.keys(byDuration(90)).sort(), ['date', 'duration', 'load', 'source', 'type'], 'la lettura porta solo i campi dell’attività');
  assert.equal(JSON.stringify(payload).includes('Nota riservata attività'), false, 'le note delle attività non escono');
  assert.equal(JSON.stringify(payload).includes('traccia segreta'), false, 'i file GPX non escono');
  assert.equal(JSON.stringify(payload).includes('allegato-riservato'), false, 'gli allegati non escono');
  assert.equal(JSON.stringify(payload).includes('referto-riservato'), false, 'gli allegati dell’atleta non escono');
  assert.equal(JSON.stringify(payload).includes('"120"'), false, 'l’attività di un altro atleta non esce');
  assert.equal(JSON.stringify(payload).includes('"150"'), false, 'il carico di un’altra attività non esce');

  const chosen = payloadOf(await callTool(state, one.token, 'get_activities', { from: '2026-12-15', to: '2026-12-15' }, '2026-12-15'));
  assert.equal(chosen.from, '2026-12-15');
  assert.equal(chosen.to, '2026-12-15');
  assert.equal(chosen.activities.length, 1, 'l’intervallo scelto legge solo quel giorno');
  assert.equal(chosen.activities[0].duration, 60);
  const fromOnly = payloadOf(await callTool(state, one.token, 'get_activities', { from: '2026-12-14' }, '2026-12-15'));
  assert.equal(fromOnly.to, '2027-01-12', 'con la sola data iniziale si leggono trenta giorni dopo');
  const toOnly = payloadOf(await callTool(state, one.token, 'get_activities', { to: '2026-12-14' }, '2026-12-15'));
  assert.equal(toOnly.from, '2026-11-15', 'con la sola data finale si parte ventinove giorni prima');

  const badFrom = await callTool(state, one.token, 'get_activities', { from: '2026-02-30' }, '2026-12-15');
  assert.match(errorOf(badFrom), /data iniziale/, 'una data iniziale non valida si rifiuta');
  const badTo = await callTool(state, one.token, 'get_activities', { to: 'domani' }, '2026-12-15');
  assert.match(errorOf(badTo), /data finale/, 'una data finale non valida si rifiuta');
  const badRange = await callTool(state, one.token, 'get_activities', { from: '2026-12-20', to: '2026-12-19' }, '2026-12-15');
  assert.match(errorOf(badRange), /intervallo/, 'un intervallo rovesciato si rifiuta');

  const other = payloadOf(await callTool(state, two.token, 'get_activities', {}, '2026-12-15'));
  assert.equal(other.athleteId, 'a2');
  assert.equal(other.activities.length, 1, 'l’altro atleta legge solo le proprie attività');
  assert.equal(other.activities[0].duration, 120, 'l’altro atleta vede la propria attività');
  assert.equal(other.activities[0].load, 150);
  assert.equal(JSON.stringify(other).includes('"75"'), false, 'l’altro atleta non vede le attività di questo atleta');

  const write = await callTool(state, one.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 }, '2026-12-15');
  assert.equal(write.body.error.code, -32003, 'con il solo activities:read non si chiede nel diario');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura delle attività non crea richieste');
});
