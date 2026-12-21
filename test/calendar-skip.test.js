'use strict';

/* Saltare una sola occorrenza di una seduta ricorrente: nel calendario una
   seduta che si ripete si salta in una data sola e l'occorrenza resta visibile
   come «saltata». La ricorrenza continua sulle altre date, la seduta d'origine
   non cambia, una seduta saltata non manda promemoria né solleciti e «Fatta»
   non la segna; togliendo «saltata» la seduta torna da fare come prima. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../calendar.js');
const planning = require('../routes/planning.js');
const A = require('../assistant.js');
const assistantRoutes = require('../routes/assistant.js');

function weeklyEvent(extra) {
  return Object.assign({
    id: 'ev_lungo', title: 'Lungo settimanale', type: 'allenamento',
    startDate: '2026-05-10', endDate: '2026-05-10', time: '09:00', minutes: 150,
    load: 'moderato', athleteIds: ['a1'], doneDates: [], skippedDates: [],
    recurrence: { freq: 'settimanale', days: [calendar.weekday('2026-05-10')], dayOfMonth: 10, until: '' }
  }, extra || {});
}

function freshState() {
  return {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    calendar: {
      events: [
        weeklyEvent(),
        {
          id: 'ev_other', title: 'Seduta di Bruno', type: 'allenamento',
          startDate: '2026-05-12', endDate: '2026-05-12', time: '10:00', minutes: 60,
          athleteIds: ['a2'], doneDates: [], skippedDates: [],
          recurrence: { freq: 'settimanale', days: [calendar.weekday('2026-05-12')], dayOfMonth: 12, until: '' }
        }
      ]
    },
    audit: [], notifications: [], assistantAccesses: [], assistantRequests: []
  };
}

function routeBox(state, pathname, method, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      params: { get: function (name) { return (opts.query && opts.query[name]) || ''; } },
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: opts.role || '',
      isStaff: !!opts.isStaff,
      selfId: opts.selfId || '',
      ready: opts.ready !== false,
      ip: '',
      today: opts.today || '2026-12-15',
      body: async function () { return opts.body || {}; },
      save: async function () {
        capture.saved += 1;
        return opts.save !== false;
      },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
      audit: function (action, target, extra) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length, action: action, target: target }, extra || {});
        state.audit.push(item);
        return item;
      }
    }
  };
}

async function callRoute(state, pathname, method, options) {
  const box = routeBox(state, pathname, method, options);
  assert.equal(await planning.handle(box.ctx), true, pathname + ' non gestita');
  return box.capture;
}

function mcpBox(state, token, payload, today) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  return {
    capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {} },
      res: {
        setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
        writeHead: function (code) { capture.code = code; },
        end: function () { /* risposta vuota */ }
      },
      ready: true,
      state: state,
      today: today || '2026-12-15',
      version: '5.104.0',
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

async function callTool(state, token, name, args) {
  const box = mcpBox(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  });
  assert.equal(await assistantRoutes.publicHandle(box.ctx), true);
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

test('una seduta ricorrente si salta in una data sola e la ricorrenza continua sulle altre date', function () {
  const cleaned = calendar.cleanEvent({
    title: 'Lungo settimanale', startDate: '2026-05-10', type: 'allenamento', time: '09:00', minutes: 150,
    recurrence: { freq: 'settimanale', days: [calendar.weekday('2026-05-10')] },
    doneDates: ['2026-05-10', '2026-05-17'],
    skippedDates: ['2026-05-17', 'ieri', '2026-05-17']
  });
  assert.deepEqual(cleaned.event.skippedDates, ['2026-05-17'], 'si conservano solo date vere, senza doppioni');
  assert.deepEqual(cleaned.event.doneDates, ['2026-05-10'], 'una data saltata non resta tra le fatte');
  assert.equal(cleaned.event.recurrence.freq, 'settimanale', 'la ricorrenza resta quella');
  assert.equal(cleaned.event.title, 'Lungo settimanale', 'la seduta d’origine non cambia');
  assert.equal(cleaned.event.time, '09:00');
  assert.equal(cleaned.event.minutes, 150);

  const event = weeklyEvent({ doneDates: ['2026-05-10'], skippedDates: ['2026-05-17'] });
  const occurrences = calendar.occurrencesIn([event], '2026-05-10', '2026-05-31');
  assert.equal(occurrences.length, 4, 'la ricorrenza continua sulle altre date');
  assert.deepEqual(occurrences.map((occ) => occ.occurrenceDate), ['2026-05-10', '2026-05-17', '2026-05-24', '2026-05-31']);
  assert.equal(occurrences[0].skipped, false);
  assert.equal(occurrences[0].done, true, 'la prima data resta fatta');
  assert.equal(occurrences[1].skipped, true, 'l’occorrenza saltata resta visibile e segnata come saltata');
  assert.equal(occurrences[1].done, false, 'una seduta saltata non è fatta');
  assert.equal(occurrences[2].skipped, false);
  assert.equal(occurrences[2].done, false, 'la settimana dopo resta da fare');
  assert.equal(occurrences[3].skipped, false);
  assert.equal(event.title, 'Lungo settimanale', 'la seduta d’origine non cambia');
  assert.deepEqual(event.skippedDates, ['2026-05-17'], 'solo la data saltata è segnata sull’evento');
});

test('una seduta saltata non manda promemoria né solleciti', function () {
  const long = {
    id: 'ev_lungo', title: 'Lungo', type: 'allenamento', startDate: '2026-05-10', occurrenceDate: '2026-05-10',
    time: '08:00', minutes: 120, athleteIds: ['a1'], recurrence: { freq: 'nessuna' },
    reminder: true, done: false, skipped: false
  };
  assert.deepEqual(calendar.reminderStages(long).map((s) => s.stage), ['before', 'start', 'escalation']);
  const skipped = Object.assign({}, long, { skipped: true });
  assert.deepEqual(calendar.reminderStages(skipped), [], 'senza promemoria, avvio né sollecito');
  assert.deepEqual(calendar.reminderStages(skipped, calendar.stamp('2026-05-10', '08:00') + 1000), [],
    'nella finestra dell’avvio la seduta saltata non manda niente');

  const events = [weeklyEvent({ skippedDates: ['2026-05-17'] })];
  const reminders = calendar.remindersBetween(events, '2026-05-10', '2026-05-24');
  assert.deepEqual(reminders.map((row) => row.date), ['2026-05-10', '2026-05-24'],
    'la data saltata non manda il promemoria, le altre sì');
  const race = calendar.reminderStages(Object.assign({}, long, { type: 'gara', skipped: true }));
  assert.deepEqual(race, [], 'anche una gara saltata non manda promemoria né solleciti');
});

test('togliendo «saltata» la seduta torna da fare come prima', function () {
  const event = weeklyEvent({ skippedDates: ['2026-05-17'] });
  const skipped = calendar.occurrencesIn([event], '2026-05-17', '2026-05-17')[0];
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.done, false);
  assert.deepEqual(calendar.reminderStages(skipped), [], 'l’occorrenza saltata non manda promemoria né solleciti');
  const back = calendar.cleanEvent(Object.assign({}, event, { skippedDates: [] }), '2026-05-10');
  assert.deepEqual(back.event.skippedDates, [], '«saltata» si toglie');
  assert.deepEqual(back.event.doneDates, [], 'e la seduta non diventa fatta');
  const again = calendar.occurrencesIn([back.event], '2026-05-17', '2026-05-17')[0];
  assert.equal(again.skipped, false, 'l’occorrenza torna da fare');
  assert.equal(again.done, false);
  assert.deepEqual(calendar.reminderStages(again).map((s) => s.stage), ['before', 'start', 'escalation'],
    'promemoria e solleciti tornano come prima');
  const reminders = calendar.remindersBetween([back.event], '2026-05-10', '2026-05-24');
  assert.deepEqual(reminders.map((row) => row.date), ['2026-05-10', '2026-05-17', '2026-05-24'],
    'il promemoria torna anche sulla data che era saltata');
});

test('l’atleta salta una data sola e la seduta d’origine non cambia', async function () {
  const state = freshState();
  const before = JSON.parse(JSON.stringify(state.calendar.events[0]));
  const saved = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17' }
  });
  assert.equal(saved.code, 200);
  assert.equal(saved.body.ok, true);
  assert.equal(saved.body.skipped, true);
  assert.equal(saved.body.date, '2026-05-17');
  const row = state.calendar.events[0];
  assert.deepEqual(row.skippedDates, ['2026-05-17'], 'si salta solo la data scelta');
  assert.deepEqual(row.doneDates, [], 'la seduta d’origine non si tocca');
  assert.equal(row.title, before.title);
  assert.equal(row.time, before.time);
  assert.equal(row.minutes, before.minutes);
  assert.deepEqual(row.recurrence, before.recurrence, 'la ricorrenza resta com’era');
  assert.equal(state.calendar.events[1].skippedDates.length, 0, 'le sedute degli altri atleti restano');
  const occurrences = calendar.occurrencesIn(state.calendar.events, '2026-05-10', '2026-05-31');
  const mine = occurrences.filter((occ) => occ.id === 'ev_lungo');
  assert.equal(mine.length, 4, 'l’occorrenza resta visibile in calendario');
  assert.equal(mine.find((occ) => occ.occurrenceDate === '2026-05-17').skipped, true);
  assert.equal(mine.find((occ) => occ.occurrenceDate === '2026-05-24').skipped, false);
  const audit = (state.audit || []).find((entry) => entry.action === 'calendar.skip');
  assert.ok(audit, 'il salto scritto nel registro');
  assert.equal(audit.target, 'ev_lungo');
  assert.equal(audit.date, '2026-05-17');
  assert.equal(audit.skipped, true);

  const again = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17' }
  });
  assert.equal(again.code, 200);
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-17'], 'la stessa data non si ripete');

  const foreign = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_other', date: '2026-05-12' }
  });
  assert.equal(foreign.code, 403, 'un altro atleta resta fuori');
  assert.deepEqual(state.calendar.events[1].skippedDates, []);
  const missing = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_niente', date: '2026-05-17' }
  });
  assert.equal(missing.code, 404);
  const wrongDate = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-11' }
  });
  assert.equal(wrongDate.code, 400, 'una data in cui la seduta non cade si rifiuta');
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-17']);

  const coach = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'coach', isStaff: true, body: { id: 'ev_lungo', date: '2026-05-24' }
  });
  assert.equal(coach.code, 200, 'anche il coach salta una data sola');
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-17', '2026-05-24']);

  const rolledBack = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', save: false, body: { id: 'ev_lungo', date: '2026-05-31' }
  });
  assert.equal(rolledBack.code, 503);
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-17', '2026-05-24'], 'se il salvataggio non riesce non cambia niente');
});

test('«Fatta» non segna una seduta saltata e togliendo «saltata» torna da fare', async function () {
  const state = freshState();
  await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17' }
  });
  const refused = await callRoute(state, '/api/calendar/events/done', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17', done: true }
  });
  assert.equal(refused.code, 409, '«Fatta» non segna una seduta saltata');
  assert.equal(refused.body.code, 'calendar-skipped');
  assert.deepEqual(state.calendar.events[0].doneDates, [], 'la data saltata non diventa fatta');

  const undone = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17', skipped: false }
  });
  assert.equal(undone.code, 200);
  assert.equal(undone.body.skipped, false);
  assert.deepEqual(state.calendar.events[0].skippedDates, [], '«saltata» si toglie');
  const occurrence = calendar.occurrencesIn(state.calendar.events, '2026-05-17', '2026-05-17')[0];
  assert.equal(occurrence.skipped, false, 'la seduta torna da fare come prima');
  assert.equal(occurrence.done, false);

  const marked = await callRoute(state, '/api/calendar/events/done', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17', done: true }
  });
  assert.equal(marked.code, 200, 'tolta «saltata» si può segnare come fatta');
  assert.deepEqual(state.calendar.events[0].doneDates, ['2026-05-17']);

  const skipDone = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'ev_lungo', date: '2026-05-17' }
  });
  assert.equal(skipDone.code, 200, 'saltare una seduta già fatta si può');
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-17']);
  assert.deepEqual(state.calendar.events[0].doneDates, [], 'e la toglie dalle fatte');
});

test('l’assistente non segna come fatta una seduta saltata', async function () {
  const state = freshState();
  state.calendar.events[0].startDate = '2026-12-18';
  state.calendar.events[0].endDate = '2026-12-18';
  state.calendar.events[0].recurrence = { freq: 'settimanale', days: [4], dayOfMonth: 18, until: '' };
  state.calendar.events[0].skippedDates = ['2026-12-18'];
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);

  const skippedAsk = await callTool(state, made.token, 'request_calendar_done', { id: 'ev_lungo', date: '2026-12-18' });
  assert.match(errorOf(skippedAsk), /saltata/, 'una seduta saltata non si chiede come fatta');
  const byTitle = await callTool(state, made.token, 'request_calendar_done', {
    date: '2026-12-18', time: '09:00', title: 'Lungo settimanale'
  });
  assert.match(errorOf(byTitle), /saltata/, 'anche per data, ora e titolo la seduta saltata si rifiuta');

  const otherDay = await callTool(state, made.token, 'request_calendar_done', { id: 'ev_lungo', date: '2026-12-25' });
  assert.equal(otherDay.code, 200, 'la settimana dopo resta da fare');
  const request = payloadOf(otherDay).request;
  assert.equal(request.kind, 'calendar-done');

  state.calendar.events[0].skippedDates = ['2026-12-18', '2026-12-25'];
  const confirm = routeBox(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: request.id }
  });
  assert.equal(await assistantRoutes.handle(confirm.ctx), true);
  assert.equal(confirm.capture.code, 409, 'se la seduta è stata saltata prima della conferma la richiesta non si applica');
  assert.equal(confirm.capture.body.code, 'assistant-calendar-changed');
  assert.deepEqual(state.calendar.events[0].doneDates, [], 'la seduta saltata non si segna come fatta');
});

test('il calendario segna l’occorrenza come «saltata» e offre «Salta» e «Togli saltata»', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-calendar.js'), 'utf8');
  assert.match(ui, /function skipButton\(occ\)/, 'manca il pulsante per saltare l’occorrenza');
  assert.match(ui, /recurrence\.freq !== 'nessuna'/, '«Salta» è per una seduta che si ripete');
  assert.match(ui, /data-cal-skip="/, 'il pulsante non porta l’occorrenza');
  assert.match(ui, />Togli saltata</, 'manca «Togli saltata»');
  assert.match(ui, />Salta</, 'manca «Salta»');
  assert.match(ui, /'\/api\/calendar\/events\/skip'/, 'il pulsante non chiama la rotta del salto');
  assert.match(ui, /occ\.skipped \? '<small>saltata<\/small>'/, 'l’occorrenza saltata non è segnata nel calendario');
  assert.match(ui, /'<span class="chip">Saltata<\/span>'/, 'l’occorrenza saltata non è segnata tra i prossimi impegni');
  assert.match(ui, /occ\.skipped \? ' · saltata' : ''/, 'l’elenco del calendario non dice «saltata»');
  const skipAt = ui.indexOf("t.closest('[data-cal-skip]')");
  const doneAt = ui.indexOf("t.closest('[data-cal-done]')");
  assert.ok(skipAt > 0, 'manca il tocco su «Salta»');
  assert.ok(doneAt > skipAt, 'il salto e «Fatta» restano separati');
  const skipBlock = ui.slice(skipAt, doneAt);
  assert.match(skipBlock, /skipped: skipOn/, 'il salto non manda l’esito scelto');
  assert.match(skipBlock, /FC\.util\.render\(\)/, 'dopo il salto il calendario si ridisegna');
  assert.doesNotMatch(skipBlock, /FC\.render\(\s*\)/, 'il ridisegno non passa da FC.render()');
  assert.match(ui, /\(occ\.skipped\s*\n\s*\? '<span class="chip">Saltata<\/span>'/, '«Fatta» resta fuori per una seduta saltata');
});
