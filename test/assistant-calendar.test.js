'use strict';

/* Calendario degli allenamenti per gli assistenti: lo scope calendar:read e lo
   strumento get_calendar leggono gli eventi dell'atleta nell'intervallo scelto
   (oggi e i prossimi sette giorni se manca), con titolo, tipo, data, ora,
   durata e stato fatto. Restano fuori gli eventi di altri atleti, le note, il
   luogo, il carico e i dati di salute; non si scrive niente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');
const C = require('../calendar.js');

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

function makeEvent(id, title, date, extra) {
  return Object.assign({
    id: id, title: title, type: 'allenamento', startDate: date, endDate: date,
    time: '09:00', endTime: '', allDay: false, athleteIds: ['a1'],
    notes: '', place: '', minutes: 60, load: '', reminder: true,
    doneDates: [], recurrence: { freq: 'nessuna' }
  }, extra || {});
}

test('get_calendar legge gli eventi dell’atleta nell’intervallo e non quelli di altri, senza note né carico', async function () {
  const weekdayOfStart = C.weekday('2026-12-15');
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: [],
    calendar: {
      events: [
        makeEvent('ev_today', 'Seduta di oggi', '2026-12-15', { minutes: 60, doneDates: ['2026-12-15'] }),
        makeEvent('ev_time', 'Seduta con orario', '2026-12-16', { minutes: 0, time: '09:00', endTime: '10:15' }),
        makeEvent('ev_note', 'Seduta con nota', '2026-12-17', { notes: 'Nota riservata di salute', place: 'Studio medico', load: 'intenso' }),
        makeEvent('ev_all', 'Evento per tutti', '2026-12-18', { athleteIds: [] }),
        makeEvent('ev_end', 'Ultimo giorno', '2026-12-22', { type: 'gara', minutes: 180 }),
        makeEvent('ev_out', 'Fuori intervallo', '2026-12-23', { minutes: 45 }),
        makeEvent('ev_other', 'Seduta di Bruno', '2026-12-16', { athleteIds: ['a2'] }),
        makeEvent('ev_week', 'Seduta settimanale', '2026-12-15', {
          recurrence: { freq: 'settimanale', days: [weekdayOfStart] },
          doneDates: ['2026-12-15']
        })
      ]
    }
  };
  const one = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:read'], expiresInDays: 30 });
  assert.equal(one.ok, true);
  const two = A.createAccess(state, 'a2', { label: 'Calendario di Bruno', scopes: ['calendar:read'], expiresInDays: 30 });
  assert.equal(two.ok, true);

  const list = await toolList(state, one.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['get_calendar', 'list_requests'], 'solo lo strumento del calendario e le richieste');

  const read = await callTool(state, one.token, 'get_calendar', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.from, '2026-12-15', 'senza intervallo si parte da oggi');
  assert.equal(payload.to, '2026-12-22', 'senza intervallo si arriva ai prossimi sette giorni');
  const byId = function (id, date) {
    return (payload.events || []).find(function (row) { return row.id === id && (!date || row.date === date); }) || null;
  };
  assert.ok(byId('ev_today'), 'la seduta di oggi è nell’intervallo');
  assert.equal(byId('ev_today').done, true, 'la seduta segnata come fatta si legge');
  assert.ok(byId('ev_time'), 'la seduta con orario è nell’intervallo');
  assert.equal(byId('ev_time').minutes, 75, 'la durata si legge anche dagli orari');
  assert.equal(byId('ev_time').time, '09:00');
  assert.equal(byId('ev_time').type, 'allenamento');
  assert.ok(byId('ev_all'), 'l’evento per tutti è visibile all’atleta');
  assert.ok(byId('ev_note'), 'la seduta con nota è nell’intervallo');
  assert.ok(byId('ev_end'), 'l’ultimo giorno dell’intervallo è incluso');
  assert.equal(byId('ev_end').type, 'gara');
  assert.equal(byId('ev_out'), null, 'un evento fuori intervallo resta fuori');
  assert.equal(byId('ev_other'), null, 'la seduta di un altro atleta resta fuori');
  assert.ok(byId('ev_week', '2026-12-15'), 'la ricorrenza è nella sua prima data');
  assert.equal(byId('ev_week', '2026-12-15').done, true);
  assert.ok(byId('ev_week', '2026-12-22'), 'la ricorrenza torna nella settimana dopo');
  assert.equal(byId('ev_week', '2026-12-22').done, false, 'il fatto vale solo per la data segnata');
  assert.equal(payload.count, payload.events.length);
  assert.deepEqual(Object.keys(byId('ev_note')).sort(), ['date', 'done', 'id', 'minutes', 'time', 'title', 'type'], 'la lettura porta solo i campi del calendario');
  assert.equal(JSON.stringify(payload).includes('Nota riservata'), false, 'le note del calendario non escono');
  assert.equal(JSON.stringify(payload).includes('Studio medico'), false, 'il luogo non esce');
  assert.equal(JSON.stringify(payload).includes('intenso'), false, 'il carico non esce');

  const later = payloadOf(await callTool(state, one.token, 'get_calendar', { from: '2026-12-23', to: '2026-12-23' }, '2026-12-15'));
  assert.equal(later.from, '2026-12-23');
  assert.equal(later.to, '2026-12-23');
  assert.equal(later.events.length, 1, 'l’intervallo scelto legge solo quel giorno');
  assert.equal(later.events[0].id, 'ev_out');
  const fromOnly = payloadOf(await callTool(state, one.token, 'get_calendar', { from: '2026-12-20' }, '2026-12-15'));
  assert.equal(fromOnly.to, '2026-12-27', 'con la sola data iniziale si leggono sette giorni dopo');
  const toOnly = payloadOf(await callTool(state, one.token, 'get_calendar', { to: '2026-12-20' }, '2026-12-15'));
  assert.equal(toOnly.from, '2026-12-13', 'con la sola data finale si parte sette giorni prima');

  const badFrom = await callTool(state, one.token, 'get_calendar', { from: '2026-02-30' }, '2026-12-15');
  assert.match(errorOf(badFrom), /data iniziale/, 'una data iniziale non valida si rifiuta');
  const badTo = await callTool(state, one.token, 'get_calendar', { to: 'domani' }, '2026-12-15');
  assert.match(errorOf(badTo), /data finale/, 'una data finale non valida si rifiuta');
  const badRange = await callTool(state, one.token, 'get_calendar', { from: '2026-12-20', to: '2026-12-19' }, '2026-12-15');
  assert.match(errorOf(badRange), /intervallo/, 'un intervallo rovesciato si rifiuta');

  const other = payloadOf(await callTool(state, two.token, 'get_calendar', {}, '2026-12-15'));
  assert.ok((other.events || []).some((row) => row.id === 'ev_other'), 'l’altro atleta vede la propria seduta');
  assert.equal((other.events || []).some((row) => row.id === 'ev_today'), false, 'l’altro atleta non vede la seduta di questo atleta');
  assert.ok((other.events || []).some((row) => row.id === 'ev_all'), 'l’evento per tutti si vede anche dall’altro atleta');

  const write = await callTool(state, one.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 }, '2026-12-15');
  assert.equal(write.body.error.code, -32003, 'con il solo calendar:read non si chiede nel diario');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura del calendario non crea richieste');
});
