'use strict';

/* Scrittura del calendario per gli assistenti: lo scope calendar:write e lo
   strumento request_calendar_event chiedono di aggiungere una seduta o un
   impegno per l’atleta dell’accesso (titolo, tipo, data, ora e durata in
   minuti). Il riquadro «Assistenti esterni» mostra l’anteprima; senza conferma
   il calendario non cambia, un altro atleta resta fuori e la conferma scrive
   nel registro chi l’ha chiesta. */

const fs = require('node:fs');
const path = require('node:path');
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
      version: '5.92.0',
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

async function callMcp(state, token, payload, today) {
  const box = mcpBox(state, token, payload, today);
  assert.equal(await routes.publicHandle(box.ctx), true);
  return box.capture;
}

async function callTool(state, token, name, args, today) {
  return await callMcp(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  }, today);
}

async function toolList(state, token, today) {
  return await callMcp(state, token, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, today);
}

function routeBox(state, pathname, method, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: opts.role || '',
      selfId: opts.selfId || '',
      ready: true,
      ip: '',
      today: opts.today || '2026-12-15',
      body: async function () { return opts.body || {}; },
      save: async function () { capture.saved += 1; return true; },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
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

function payloadOf(capture) {
  assert.ok(capture.body && capture.body.result && capture.body.result.content, 'risposta senza contenuto');
  return JSON.parse(capture.body.result.content[0].text);
}

function errorOf(capture) {
  assert.ok(capture.body && capture.body.result, 'risposta senza result');
  return JSON.parse(capture.body.result.content[0].text).error;
}

function freshState() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', week: [], dayLoad: [], foodLog: [], hydration: [] },
      { id: 'a2', name: 'Bruno', week: [], dayLoad: [] }
    ],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: [],
    calendar: {
      events: [
        { id: 'ev_other', title: 'Seduta di Bruno', type: 'allenamento', startDate: '2026-12-16', endDate: '2026-12-16', time: '09:00', athleteIds: ['a2'] }
      ]
    },
    schemes: [], foods: [], recipes: [], nutritionReviews: []
  };
}

test('lo scope calendar:write chiede una seduta, mostra l’anteprima e la conferma la mette in calendario', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const list = await toolList(state, made.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['request_calendar_event', 'request_calendar_done', 'list_requests'], 'con calendar:write si chiede un evento, di segnare una seduta come fatta e si leggono le proprie richieste');

  const asked = await callTool(state, made.token, 'request_calendar_event', {
    title: 'Lungo in bici', type: 'allenamento', date: '2026-12-18', time: '09:30', minutes: 120
  }, '2026-12-15');
  assert.equal(asked.code, 200);
  const request = payloadOf(asked).request;
  assert.equal(request.kind, 'calendar');
  assert.equal(request.status, A.STATUS.pending);
  assert.match(request.summary, /Lungo in bici/);
  assert.match(request.summary, /2026-12-18/);
  assert.match(request.summary, /120 min/);
  assert.equal(state.calendar.events.length, 1, 'senza conferma il calendario non cambia');

  const listBox = routeBox(state, '/api/assistant/access', 'GET', { role: 'atleta', selfId: 'a1', today: '2026-12-15' });
  assert.equal(await routes.handle(listBox.ctx), true);
  assert.equal(listBox.capture.code, 200);
  const pendingRow = (listBox.capture.body.requests || []).find((row) => row.id === request.id);
  assert.ok(pendingRow, 'la richiesta in attesa è nel riquadro');
  assert.deepEqual(pendingRow.preview, {
    kind: 'calendar', title: 'Lungo in bici', type: 'allenamento', date: '2026-12-18', time: '09:30', minutes: 120
  }, 'l’anteprima mostra titolo, tipo, data, ora e durata');
  assert.equal(state.notifications.length, 1, 'la richiesta crea un avviso in app');
  assert.match(state.notifications[0].text, /Calendario/);
  assert.match(state.notifications[0].text, /Lungo in bici/);
  assert.match(state.notifications[0].text, /2026-12-18/);
  assert.match(state.notifications[0].text, /09:30/);
  assert.match(state.notifications[0].text, /120 min/);

  const otherConfirm = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a2', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(otherConfirm.ctx), true);
  assert.equal(otherConfirm.capture.code, 404, 'un altro atleta non conferma la richiesta');
  assert.equal(state.calendar.events.length, 1, 'un altro atleta non tocca il calendario');

  const confirmBox = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(confirmBox.ctx), true);
  assert.equal(confirmBox.capture.code, 200);
  assert.equal(confirmBox.capture.body.applied.kind, 'calendar');
  const event = confirmBox.capture.body.applied.event;
  assert.match(event.id, /^ev_/);
  assert.equal(event.title, 'Lungo in bici');
  assert.equal(event.type, 'allenamento');
  assert.equal(event.startDate, '2026-12-18');
  assert.equal(event.endDate, '2026-12-18');
  assert.equal(event.time, '09:30');
  assert.equal(event.minutes, 120);
  assert.deepEqual(event.athleteIds, ['a1'], 'l’evento è solo dell’atleta dell’accesso');
  assert.equal(event.createdBy, 'assistente');
  assert.equal(state.calendar.events.length, 2, 'alla conferma l’evento entra in calendario');
  assert.ok(state.calendar.events.some((row) => row.id === event.id));
  assert.ok(state.calendar.events.some((row) => row.id === 'ev_other' && row.title === 'Seduta di Bruno'), 'gli eventi di altri atleti restano');
  assert.ok((confirmBox.capture.body.events || []).some((row) => row.id === event.id));
  const audit = (state.audit || []).find((entry) => entry.action === 'assistant.write');
  assert.ok(audit, 'la conferma scrive nel registro');
  assert.equal(audit.role, 'assistente');
  assert.equal(audit.user, 'Calendario', 'il registro porta chi l’ha chiesta');
  assert.equal(audit.target, 'a1');
  assert.equal(audit.meta.kind, 'calendar');
  assert.equal(audit.meta.request, request.id);

  const again = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(again.ctx), true);
  assert.equal(again.capture.code, 409, 'una richiesta già decisa non si applica due volte');
  assert.equal(state.calendar.events.length, 2);
});

test('senza conferma o con il rifiuto il calendario non cambia, e gli errori si dicono', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const before = JSON.stringify(state.calendar.events);

  const rejectedAsk = await callTool(state, made.token, 'request_calendar_event', {
    title: 'Impegno da rifiutare', type: 'altro', date: '2026-12-19', time: '18:00', minutes: 30
  }, '2026-12-15');
  const rejectedRequest = payloadOf(rejectedAsk).request;
  assert.equal(rejectedRequest.kind, 'calendar');
  assert.equal(state.calendar.events.length, 1, 'la richiesta da sola non tocca il calendario');
  const rejectBox = routeBox(state, '/api/assistant/request/reject', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: rejectedRequest.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(rejectBox.ctx), true);
  assert.equal(rejectBox.capture.code, 200);
  assert.equal(rejectBox.capture.body.request.status, A.STATUS.rejected);
  assert.equal(JSON.stringify(state.calendar.events), before, 'il rifiuto non tocca il calendario');

  const minimal = payloadOf(await callTool(state, made.token, 'request_calendar_event', {
    title: 'Solo titolo e data', date: '2026-12-20'
  }, '2026-12-15')).request;
  assert.equal(minimal.kind, 'calendar');
  const previewBox = routeBox(state, '/api/assistant/access', 'GET', { role: 'atleta', selfId: 'a1', today: '2026-12-15' });
  assert.equal(await routes.handle(previewBox.ctx), true);
  const previewRow = (previewBox.capture.body.requests || []).find((row) => row.id === minimal.id);
  assert.deepEqual(previewRow.preview, {
    kind: 'calendar', title: 'Solo titolo e data', type: 'allenamento', date: '2026-12-20', time: '08:00', minutes: 0
  }, 'senza tipo, ora e durata si usano i predefiniti del calendario');

  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { date: '2026-12-20' }, '2026-12-15')), /titolo/, 'senza titolo si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { title: 'Senza data' }, '2026-12-15')), /data/, 'senza data si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { title: 'Data rotta', date: '2026-02-30' }, '2026-12-15')), /data/, 'una data non valida si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { title: 'Tipo rotto', date: '2026-12-20', type: 'inventato' }, '2026-12-15')), /tipo/, 'un tipo sconosciuto si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { title: 'Ora rotta', date: '2026-12-20', time: '9:00' }, '2026-12-15')), /ora/, 'un’ora non valida si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_event', { title: 'Durata rotta', date: '2026-12-20', minutes: -5 }, '2026-12-15')), /durata/, 'una durata negativa si rifiuta');

  const readOnly = A.createAccess(state, 'a1', { label: 'Legge calendario', scopes: ['calendar:read'], expiresInDays: 30 });
  const readTools = await toolList(state, readOnly.token, '2026-12-15');
  assert.deepEqual(readTools.body.result.tools.map((tool) => tool.name), ['get_calendar', 'list_requests'], 'con calendar:read non c’è lo strumento di scrittura');
  const outOfScope = await callTool(state, readOnly.token, 'request_calendar_event', { title: 'Non mia', date: '2026-12-20' }, '2026-12-15');
  assert.equal(outOfScope.body.error.code, -32003, 'con il solo calendar:read non si chiede nel calendario');
});

test('il riquadro mostra l’anteprima dell’evento prima della conferma', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(routes, /name: 'request_calendar_event'/, 'manca lo strumento per chiedere un evento');
  assert.match(routes, /scope: 'calendar:write'/, 'request_calendar_event non chiede lo scope calendar:write');
  assert.match(routes, /kind: 'calendar', event: event/, 'la conferma non mette l’evento in calendario');
  assert.match(ui, /Evento in calendario · «/, 'l’anteprima dell’evento non si mostra nel riquadro');
  assert.match(ui, /Data ' \+ esc\(calDate\)/, 'l’anteprima non mostra la data');
  assert.match(ui, /ora ' \+ esc\(calTime\)/, 'l’anteprima non mostra l’ora');
  assert.match(ui, /esc\(calType\)/, 'l’anteprima non mostra il tipo');
  assert.match(ui, /durata ' \+ esc\(num1\(calMinutes\)\)/, 'l’anteprima non mostra la durata');
  assert.match(ui, /Il calendario cambierà solo alla conferma\./, 'l’anteprima non dice che il calendario cambia alla conferma');
  assert.match(ui, /Array\.isArray\(r\.events\)/, 'la conferma non applica gli eventi del calendario aggiornati');
});
