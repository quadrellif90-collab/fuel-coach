'use strict';

/* Seduta segnata come fatta dagli assistenti: lo scope calendar:write e lo
   strumento request_calendar_done chiedono di segnare come fatta una seduta
   del calendario dell’atleta, per identificativo e data oppure per data, ora
   e titolo. Il riquadro «Assistenti esterni» mostra l’evento e la data; senza
   conferma la seduta resta da fare, un altro atleta resta fuori e alla
   conferma la seduta si segna come fatta solo per quell’occorrenza, con la
   voce nel registro. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const calendarBook = require('../calendar.js');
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
      version: '5.102.0',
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
        {
          id: 'ev_lungo', title: 'Lungo in bici', type: 'allenamento',
          startDate: '2026-12-18', endDate: '2026-12-18', time: '09:00', minutes: 120,
          athleteIds: ['a1'], doneDates: [],
          recurrence: { freq: 'settimanale', days: [4], dayOfMonth: 18, until: '' }
        },
        {
          id: 'ev_forza', title: 'Forza in palestra', type: 'allenamento',
          startDate: '2026-12-18', endDate: '2026-12-18', time: '18:30', minutes: 60,
          athleteIds: ['a1'], doneDates: []
        },
        {
          id: 'ev_other', title: 'Seduta di Bruno', type: 'allenamento',
          startDate: '2026-12-18', endDate: '2026-12-18', time: '09:00', minutes: 60,
          athleteIds: ['a2'], doneDates: []
        },
        {
          id: 'ev_shared', title: 'Ritrovo gruppo', type: 'altro',
          startDate: '2026-12-19', endDate: '2026-12-19', time: '08:30',
          athleteIds: [], doneDates: []
        }
      ]
    },
    schemes: [], foods: [], recipes: [], nutritionReviews: []
  };
}

test('la richiesta di seduta fatta ha il suo riepilogo e il suo scope', function () {
  assert.ok(A.REQUEST_KINDS.includes('calendar-done'), 'il tipo calendar-done manca dalle richieste');
  assert.equal(A.requestScope('calendar-done'), 'calendar:write', 'la seduta fatta usa lo scope calendar:write');
  assert.equal(A.requestScope('recipe'), 'recipes:write', 'la ricetta usa lo scope delle ricette');
  assert.equal(A.requestScope('diary'), 'diary:write', 'la voce del diario usa lo scope del diario');
  const text = A.summaryOf('calendar-done', { title: 'Lungo in bici', date: '2026-12-18', time: '09:00' });
  assert.match(text, /seduta fatta/);
  assert.match(text, /Lungo in bici/);
  assert.match(text, /2026-12-18/);
  assert.equal(text.includes('09:00'), false, 'il riepilogo non porta l’ora');
});

test('con calendar:write si chiede di segnare come fatta una seduta, l’anteprima mostra l’evento e la data, e la conferma segna solo quell’occorrenza', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const list = await toolList(state, made.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['request_calendar_event', 'request_calendar_done', 'list_requests'], 'con calendar:write si chiede un evento, di segnare una seduta come fatta e si leggono le proprie richieste');

  const asked = await callTool(state, made.token, 'request_calendar_done', { id: 'ev_lungo', date: '2026-12-18' }, '2026-12-15');
  assert.equal(asked.code, 200);
  const request = payloadOf(asked).request;
  assert.equal(request.kind, 'calendar-done');
  assert.equal(request.status, A.STATUS.pending);
  assert.match(request.summary, /seduta fatta/);
  assert.match(request.summary, /Lungo in bici/);
  assert.match(request.summary, /2026-12-18/);
  assert.deepEqual(state.calendar.events[0].doneDates, [], 'senza conferma la seduta resta da fare');

  const listBox = routeBox(state, '/api/assistant/access', 'GET', { role: 'atleta', selfId: 'a1', today: '2026-12-15' });
  assert.equal(await routes.handle(listBox.ctx), true);
  assert.equal(listBox.capture.code, 200);
  const pendingRow = (listBox.capture.body.requests || []).find((row) => row.id === request.id);
  assert.ok(pendingRow, 'la richiesta in attesa è nel riquadro');
  assert.deepEqual(pendingRow.preview, {
    kind: 'calendar-done', eventId: 'ev_lungo', title: 'Lungo in bici', date: '2026-12-18', time: '09:00'
  }, 'l’anteprima mostra l’evento e la data');
  assert.equal(state.notifications.length, 1, 'la richiesta crea un avviso in app');
  assert.match(state.notifications[0].text, /Calendario/);
  assert.match(state.notifications[0].text, /seduta da segnare come fatta/);
  assert.match(state.notifications[0].text, /Lungo in bici/);
  assert.match(state.notifications[0].text, /2026-12-18/);

  const otherConfirm = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a2', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(otherConfirm.ctx), true);
  assert.equal(otherConfirm.capture.code, 404, 'un altro atleta non conferma la richiesta');
  assert.deepEqual(state.calendar.events[0].doneDates, [], 'un altro atleta non tocca il calendario');

  const confirmBox = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(confirmBox.ctx), true);
  assert.equal(confirmBox.capture.code, 200);
  const applied = confirmBox.capture.body.applied;
  assert.equal(applied.kind, 'calendar-done');
  assert.equal(applied.eventId, 'ev_lungo');
  assert.equal(applied.date, '2026-12-18');
  assert.equal(applied.title, 'Lungo in bici');
  assert.equal(applied.done, true);
  assert.equal(applied.changed, true);
  assert.deepEqual(state.calendar.events[0].doneDates, ['2026-12-18'], 'alla conferma la seduta si segna come fatta');
  const confirmedEvent = (confirmBox.capture.body.events || []).find((row) => row.id === 'ev_lungo');
  assert.ok(confirmedEvent && confirmedEvent.doneDates.includes('2026-12-18'), 'la conferma riporta il calendario aggiornato');
  assert.deepEqual(state.calendar.events[1].doneDates, [], 'le altre sedute dello stesso giorno restano da fare');
  const fridays = calendarBook.occurrencesIn(state.calendar.events, '2026-12-18', '2026-12-25', { athleteId: 'a1' })
    .filter((occ) => occ.id === 'ev_lungo');
  assert.equal(fridays.length, 2);
  assert.equal(fridays.find((occ) => occ.occurrenceDate === '2026-12-18').done, true, 'quell’occorrenza è fatta');
  assert.equal(fridays.find((occ) => occ.occurrenceDate === '2026-12-25').done, false, 'la ricorrenza resta aperta sulle altre date');
  const audit = (state.audit || []).find((entry) => entry.action === 'assistant.write');
  assert.ok(audit, 'la conferma scrive nel registro');
  assert.equal(audit.role, 'assistente');
  assert.equal(audit.user, 'Calendario', 'il registro porta chi l’ha chiesta');
  assert.equal(audit.target, 'a1');
  assert.equal(audit.meta.kind, 'calendar-done');
  assert.equal(audit.meta.request, request.id);

  const again = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: request.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(again.ctx), true);
  assert.equal(again.capture.code, 409, 'una richiesta già decisa non si applica due volte');
  assert.deepEqual(state.calendar.events[0].doneDates, ['2026-12-18']);
});

test('senza identificativo la seduta si sceglie per data, ora e titolo; un altro atleta resta fuori', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  const before = JSON.stringify(state.calendar.events);

  const byTitle = await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-18', time: '18:30', title: 'Forza in palestra'
  }, '2026-12-15');
  const byTitleRequest = payloadOf(byTitle).request;
  assert.equal(byTitleRequest.kind, 'calendar-done');
  assert.deepEqual(byTitleRequest.payload, {
    eventId: 'ev_forza', date: '2026-12-18', title: 'Forza in palestra', time: '18:30'
  }, 'per data, ora e titolo si riconosce la seduta giusta');
  assert.match(byTitleRequest.summary, /Forza in palestra/);
  assert.match(byTitleRequest.summary, /2026-12-18/);
  assert.equal(JSON.stringify(state.calendar.events), before, 'la richiesta da sola non tocca il calendario');

  const rejectBox = routeBox(state, '/api/assistant/request/reject', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: byTitleRequest.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(rejectBox.ctx), true);
  assert.equal(rejectBox.capture.code, 200);
  assert.equal(rejectBox.capture.body.request.status, A.STATUS.rejected);
  assert.equal(JSON.stringify(state.calendar.events), before, 'il rifiuto non tocca il calendario');

  const shared = await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-19', time: '08:30', title: 'Ritrovo gruppo'
  }, '2026-12-15');
  assert.equal(payloadOf(shared).request.payload.eventId, 'ev_shared', 'un evento di tutti si può segnare come fatta');

  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-18', time: '09:00', title: 'Seduta di Bruno'
  }, '2026-12-15')), /nessuna seduta/, 'la seduta di un altro atleta resta fuori');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    id: 'ev_other', date: '2026-12-18'
  }, '2026-12-15')), /non è dell’atleta/, 'per identificativo la seduta di un altro atleta resta fuori');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    id: 'ev_lungo', date: '2026-12-19'
  }, '2026-12-15')), /non cade/, 'una seduta che non cade in quella data si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    id: 'ev_inesistente', date: '2026-12-18'
  }, '2026-12-15')), /non trovata/, 'un identificativo che non esiste si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    id: 'ev_lungo', date: '2026-02-30'
  }, '2026-12-15')), /data/, 'una data non valida si rifiuta');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-18', title: 'Forza in palestra'
  }, '2026-12-15')), /ora/, 'senza identificativo serve l’ora');
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-18', time: '18:30'
  }, '2026-12-15')), /titolo/, 'senza identificativo serve il titolo');
});

test('una seduta già fatta si rifiuta, la sola lettura non chiede e un evento cambiato prima della conferma risponde 409', async function () {
  const state = freshState();
  state.calendar.events[0].doneDates = ['2026-12-18'];
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  assert.match(errorOf(await callTool(state, made.token, 'request_calendar_done', {
    id: 'ev_lungo', date: '2026-12-18'
  }, '2026-12-15')), /già segnata come fatta/, 'una seduta già fatta si rifiuta');

  const readOnly = A.createAccess(state, 'a1', { label: 'Legge calendario', scopes: ['calendar:read'], expiresInDays: 30 });
  const readTools = await toolList(state, readOnly.token, '2026-12-15');
  assert.deepEqual(readTools.body.result.tools.map((tool) => tool.name), ['get_calendar', 'list_requests'], 'con calendar:read non c’è lo strumento della seduta fatta');
  const outOfScope = await callTool(state, readOnly.token, 'request_calendar_done', { id: 'ev_forza', date: '2026-12-18' }, '2026-12-15');
  assert.equal(outOfScope.body.error.code, -32003, 'con il solo calendar:read non si segna una seduta come fatta');

  const asked = await callTool(state, made.token, 'request_calendar_done', { id: 'ev_forza', date: '2026-12-18' }, '2026-12-15');
  const pending = payloadOf(asked).request;
  state.calendar.events[1].startDate = '2026-12-22';
  state.calendar.events[1].endDate = '2026-12-22';
  const movedConfirm = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: pending.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(movedConfirm.ctx), true);
  assert.equal(movedConfirm.capture.code, 409, 'se la seduta non cade più in quella data la richiesta non si applica');
  assert.equal(movedConfirm.capture.body.code, 'assistant-calendar-changed');
  assert.deepEqual(state.calendar.events[1].doneDates, [], 'la richiesta non applicata non segna niente');

  const second = await callTool(state, made.token, 'request_calendar_done', { id: 'ev_forza', date: '2026-12-22' }, '2026-12-15');
  const secondRequest = payloadOf(second).request;
  state.calendar.events[1].doneDates = ['2026-12-22'];
  const alreadyConfirm = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: secondRequest.id }, today: '2026-12-15'
  });
  assert.equal(await routes.handle(alreadyConfirm.ctx), true);
  assert.equal(alreadyConfirm.capture.code, 200, 'se nel frattempo l’atleta l’ha segnata, la conferma si chiude lo stesso');
  assert.equal(alreadyConfirm.capture.body.applied.changed, false);
  assert.deepEqual(state.calendar.events[1].doneDates, ['2026-12-22'], 'la data già segnata non si ripete');
});

test('il riquadro mostra la seduta e la data prima della conferma', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const source = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(source, /name: 'request_calendar_done'/, 'manca lo strumento per segnare la seduta come fatta');
  assert.match(source, /request_calendar_done[\s\S]{0,300}scope: 'calendar:write'/, 'request_calendar_done non chiede lo scope calendar:write');
  assert.match(source, /kind: 'calendar-done'/, 'la conferma non segna la seduta come fatta');
  assert.match(source, /doneDates/, 'la conferma non scrive le date fatte');
  assert.match(ui, /Seduta da segnare come fatta · «/, 'l’anteprima della seduta non si mostra nel riquadro');
  assert.match(ui, /Data ' \+ esc\(doneDate\)/, 'l’anteprima non mostra la data');
  assert.match(ui, /Senza conferma la seduta resta da fare/, 'l’anteprima non dice che senza conferma resta da fare');
  assert.match(ui, /request\.kind === 'calendar-done'/, 'l’anteprima di riserva non conosce la seduta fatta');
});
