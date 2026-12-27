'use strict';

/* Priorità delle gare: A obiettivo, B allenamento, C partecipazione. Si sceglie
   nel calendario (evento gara) e nella scheda gara (piano gara); le viste e i
   riepiloghi del coach mettono in evidenza le gare A e distinguono quelle di
   contorno, senza modificare automaticamente il piano. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../calendar.js');
const comms = require('../comms.js');
const product = require('../product.js');
const planning = require('../routes/planning.js');
const productRoutes = require('../routes/product.js');
const assistantBook = require('../assistant.js');
const assistantRoutes = require('../routes/assistant.js');

const root = path.join(__dirname, '..');

function planningBox(state, pathname, method, opts) {
  const o = opts || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      params: { get: function (name) { return (o.query && o.query[name]) || ''; } },
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: o.role || '',
      isStaff: !!o.isStaff,
      canWriteTraining: o.canWriteTraining,
      selfId: o.selfId || '',
      ready: o.ready !== false,
      ip: '',
      today: o.today || '2026-12-02',
      body: async function () { return o.body || {}; },
      save: async function () { capture.saved += 1; return o.save !== false; },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
      audit: function (action, target, extra) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length, action: action, target: target }, extra || {});
        state.audit.push(item);
        return item;
      },
      notify: function () { return null; }
    }
  };
}

async function callPlanning(state, pathname, method, opts) {
  const box = planningBox(state, pathname, method, opts);
  assert.equal(await planning.handle(box.ctx), true, pathname + ' non gestita');
  return box.capture;
}

function productBox(state, pathname, method, opts) {
  const o = opts || {};
  const capture = { code: 0, body: null, saved: 0 };
  const role = o.role || 'atleta';
  return {
    capture,
    ctx: {
      pathname: pathname,
      params: { get: function (name) { return (o.query && o.query[name]) || ''; } },
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: role,
      selfId: o.selfId || '',
      isStaff: !!o.isStaff,
      ready: o.ready !== false,
      today: o.today || '2026-12-02',
      ip: '',
      body: async function () { return o.body || {}; },
      save: async function () { capture.saved += 1; return o.save !== false; },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
      audit: function () { return null; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        state.audit.push(entry);
        return entry;
      },
      athlete: function (id) { return (state.athletes || []).find(function (a) { return a.id === String(id || ''); }) || null; },
      notify: function () { return null; }
    }
  };
}

async function callProduct(state, pathname, method, opts) {
  const box = productBox(state, pathname, method, opts);
  assert.equal(await productRoutes.handle(box.ctx), true, pathname + ' non gestita');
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
      today: today || '2026-12-02',
      version: '5.174.0',
      body: async function () { return payload; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; },
      notify: function (to, text, meta) {
        if (!Array.isArray(state.notifications)) state.notifications = [];
        const item = { id: 'n_' + (state.notifications.length + 1), kind: (meta && meta.kind) || 'message', to: to, text: text, meta: meta || {}, created: Date.now(), read: false };
        state.notifications.push(item);
        return item;
      }
    }
  };
}

async function callTool(state, token, name, args) {
  const box = mcpBox(state, token, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} } });
  assert.equal(await assistantRoutes.publicHandle(box.ctx), true);
  return box.capture;
}

function toolPayload(capture) {
  assert.ok(capture.body && capture.body.result && capture.body.result.content, 'risposta senza contenuto');
  return JSON.parse(capture.body.result.content[0].text);
}

test('nel calendario la gara ha priorità A, B o C; senza scelta vale B e gli altri eventi non ne hanno', function () {
  assert.deepEqual(calendar.RACE_PRIORITIES.map((row) => row.key), ['A', 'B', 'C']);
  const race = calendar.cleanEvent({ title: 'Gran Fondo', type: 'gara', startDate: '2026-05-10' });
  assert.equal(race.event.priority, 'B', 'senza scelta vale allenamento');
  assert.equal(calendar.cleanEvent({ title: 'Gran Fondo', type: 'gara', startDate: '2026-05-10', priority: 'a' }).event.priority, 'A');
  assert.equal(calendar.cleanEvent({ title: 'Gran Fondo', type: 'gara', startDate: '2026-05-10', priority: 'C' }).event.priority, 'C');
  assert.equal(calendar.cleanEvent({ title: 'Gran Fondo', type: 'gara', startDate: '2026-05-10', priority: 'Z' }).event.priority, 'B', 'una priorità sconosciuta non entra');
  assert.equal(calendar.cleanEvent({ title: 'Lungo', type: 'allenamento', startDate: '2026-05-10', priority: 'A' }).event.priority, '', 'la priorità è solo delle gare');
  const occ = calendar.occurrencesIn([race.event], '2026-05-10', '2026-05-10')[0];
  assert.equal(occ.priority, 'B');
  const a = calendar.occurrencesIn([calendar.cleanEvent({ title: 'Obiettivo', type: 'gara', startDate: '2026-05-10', priority: 'A' }).event], '2026-05-10', '2026-05-10')[0];
  assert.equal(a.priority, 'A');
  assert.equal(calendar.racePriorityText('A'), 'Priorità A · obiettivo');
  assert.equal(calendar.racePriorityText('b'), 'Priorità B · allenamento');
  assert.equal(calendar.racePriorityLabel('c'), 'Partecipazione');
});

test('il riepilogo del coach mette in evidenza le gare A e distingue quelle di contorno', function () {
  const events = [
    { id: 'r1', title: 'Gran Fondo', type: 'gara', priority: 'A', startDate: '2026-05-10', time: '08:00', athleteIds: ['a1'], recurrence: { freq: 'nessuna' } },
    { id: 'r2', title: 'Criterium', type: 'gara', priority: 'C', startDate: '2026-05-10', time: '15:00', athleteIds: [], recurrence: { freq: 'nessuna' } },
    { id: 'r3', title: 'Gara di allenamento', type: 'gara', priority: 'B', startDate: '2026-05-10', time: '18:00', athleteIds: [], recurrence: { freq: 'nessuna' } }
  ];
  const text = calendar.coachDigest(events, '2026-05-10', []);
  assert.match(text, /★ 08:00 Gran Fondo · Gara · Priorità A · obiettivo \(1 atleti\)/, 'la gara A è in evidenza');
  assert.match(text, /15:00 Criterium · Gara · Priorità C · partecipazione/, 'la gara di contorno si distingue');
  assert.match(text, /18:00 Gara di allenamento · Gara · Priorità B · allenamento/);
  assert.ok(text.indexOf('★ 08:00 Gran Fondo') < text.indexOf('15:00 Criterium'), 'la gara A resta davanti');
  assert.match(text, /Gare di oggi: 1 gara priorità A \(obiettivo\) · 2 gare di contorno \(B o C\)/);
  const onlyB = calendar.coachDigest([{ id: 'rb', title: 'Allenante', type: 'gara', priority: 'B', startDate: '2026-05-10', time: '09:00', athleteIds: [], recurrence: { freq: 'nessuna' } }], '2026-05-10', []);
  assert.match(onlyB, /Gare di oggi: 0 gare priorità A \(obiettivo\) · 1 gara di contorno \(B o C\)/);
  const withoutRaces = calendar.coachDigest([{ id: 'e1', title: 'Palestra', type: 'allenamento', startDate: '2026-05-10', time: '07:00', athleteIds: [], recurrence: { freq: 'nessuna' } }], '2026-05-10', []);
  assert.doesNotMatch(withoutRaces, /Gare di oggi/);
});

test('nella scheda gara il piano ha la priorità e il confronto fra versioni la mostra', function () {
  const body = { title: 'Gran Fondo', date: '2026-12-15', start: '08:00', rows: [{ minute: 20, product: 'Gel', carbs: 25, fluid: 250 }] };
  assert.equal(product.cleanRace(body).value.priority, 'B', 'senza scelta vale allenamento');
  assert.equal(product.cleanRace(Object.assign({}, body, { priority: 'a' })).value.priority, 'A');
  assert.equal(product.cleanRace(Object.assign({}, body, { priority: 'x' })).value.priority, 'B');
  assert.match(product.raceText(Object.assign({}, product.cleanRace(Object.assign({}, body, { priority: 'A' })).value, { status: 'approved' })), /Priorità A · obiettivo/);
  assert.equal(product.racePriorityText('C'), 'Priorità C · partecipazione');
  const plan = Object.assign({ version: 2, status: 'approved', priority: 'A' }, body, {
    history: [Object.assign({ version: 1, status: 'approved', title: 'Gran Fondo', date: '2026-12-15', start: '08:00', rows: body.rows })]
  });
  const diffs = product.raceVersionDiffs(plan);
  const change = diffs[0].changes.find((row) => row.field === 'priority');
  assert.ok(change, 'il cambio di priorità entra nel confronto');
  assert.equal(change.label, 'Priorità');
  assert.equal(change.from, 'B', 'una versione vecchia senza priorità vale B');
  assert.equal(change.to, 'A');
  const same = product.raceVersionDiffs({
    version: 2, status: 'approved', title: 'Gran Fondo', date: '2026-12-15', start: '08:00', rows: body.rows,
    history: [Object.assign({ version: 1, status: 'approved', title: 'Gran Fondo', date: '2026-12-15', start: '08:00', rows: body.rows })]
  });
  assert.deepEqual(same[0].changes, [], 'senza priorità diverse nessun falso cambio');
});

test('rotta calendario: la priorità si sceglie sull’evento gara e resta solo lì', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', week: [null, null, null, null, null, null, null], overrides: {} }],
    schemes: [{ id: 's1', load: 'moderato', meals: [] }],
    calendar: { events: [] }, audit: [], notifications: [], specialDays: []
  };
  const weekBefore = JSON.stringify(state.athletes[0]);
  const created = await callPlanning(state, '/api/calendar/events', 'POST', {
    role: 'coach', isStaff: true,
    body: { title: 'Gran Fondo', type: 'gara', startDate: '2026-12-10', time: '08:00', priority: 'A', athleteIds: ['a1'] }
  });
  assert.equal(created.code, 200);
  assert.equal(created.body.event.priority, 'A');
  const id = created.body.event.id;
  const put = await callPlanning(state, '/api/calendar/events', 'PUT', {
    role: 'coach', isStaff: true, body: { id: id, priority: 'C' }
  });
  assert.equal(put.code, 200);
  assert.equal(put.body.event.priority, 'C', 'la priorità si cambia dall’evento');
  assert.equal(put.body.event.type, 'gara');
  const session = await callPlanning(state, '/api/calendar/events', 'POST', {
    role: 'coach', isStaff: true,
    body: { title: 'Lungo', type: 'allenamento', startDate: '2026-12-11', priority: 'A' }
  });
  assert.equal(session.body.event.priority, '', 'solo le gare hanno la priorità');
  assert.equal(JSON.stringify(state.athletes[0]), weekBefore, 'il piano dell’atleta non cambia');
  const list = await callPlanning(state, '/api/calendar', 'GET', {
    role: 'atleta', selfId: 'a1', query: { from: '2026-12-01', to: '2026-12-31' }
  });
  assert.equal(list.code, 200);
  const occ = list.body.occurrences.find((row) => row.id === id);
  assert.equal(occ.priority, 'C', 'l’occorrenza porta la priorità');
});

test('rotta gara: la priorità si salva nel piano, l’approvazione e l’assistente la conservano', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', raceStrategies: [], week: [null, null, null, null, null, null, null], schemes: [] }],
    schemes: [], foods: [], audit: [], notifications: [], assistantAccesses: [], assistantRequests: []
  };
  const weekBefore = JSON.stringify(state.athletes[0].week);
  const plan = { title: 'Gran Fondo', date: '2026-12-20', start: '08:00', priority: 'A', rows: [{ minute: 20, product: 'Gel', carbs: 25, fluid: 250 }] };
  let r = await callProduct(state, '/api/product/race', 'POST', { role: 'atleta', selfId: 'a1', body: plan });
  assert.equal(r.code, 200);
  let race = r.body.raceStrategies[0];
  assert.equal(race.priority, 'A');
  assert.equal(race.status, 'draft');
  assert.equal(JSON.stringify(state.athletes[0].week), weekBefore, 'il piano di allenamento non cambia');
  r = await callProduct(state, '/api/product/race', 'POST', { role: 'coach', isStaff: true, body: Object.assign({}, race, { athleteId: 'a1', status: 'approved' }) });
  assert.equal(r.code, 200);
  race = r.body.raceStrategies[0];
  assert.equal(race.priority, 'A', 'l’approvazione conserva la priorità');
  assert.equal(race.status, 'approved');
  assert.equal(race.version, 2);

  const made = assistantBook.createAccess(state, 'a1', { label: 'Assistente', scopes: ['race:read', 'race:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const ask = await callTool(state, made.token, 'request_race_change', { id: race.id, note: 'Nuova nota' });
  const request = toolPayload(ask).request;
  assert.equal(request.kind, 'race');
  const capture = { code: 0, body: null };
  const ctx = {
    pathname: '/api/assistant/request/confirm',
    params: { get: function () { return ''; } },
    req: { method: 'POST', headers: {} },
    res: {},
    state: state,
    role: 'atleta',
    selfId: 'a1',
    ready: true,
    today: '2026-12-02',
    ip: '',
    body: async function () { return { id: request.id }; },
    save: async function () { return true; },
    json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
    auditEntry: function (entry) { if (!Array.isArray(state.audit)) state.audit = []; state.audit.push(entry); return entry; }
  };
  assert.equal(await assistantRoutes.handle(ctx), true);
  assert.equal(capture.code, 200, 'conferma: ' + JSON.stringify(capture.body).slice(0, 200));
  const updated = state.athletes[0].raceStrategies[0];
  assert.equal(updated.note, 'Nuova nota');
  assert.equal(updated.priority, 'A', 'la modifica dell’assistente non azzera la priorità');
  assert.equal(JSON.stringify(state.athletes[0].week), weekBefore, 'la priorità non tocca il piano');
});

test('il riepilogo settimanale del coach mette in evidenza le gare A in arrivo e conta quelle di contorno', function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-01' }], log: [{ date: '2026-12-01', adherence: 'high' }], planRequests: [] }],
    calendar: {
      events: [
        { id: 'r1', title: 'Gran Fondo', type: 'gara', priority: 'A', startDate: '2026-12-07', athleteIds: ['a1'] },
        { id: 'r2', title: 'Criterium', type: 'gara', priority: 'B', startDate: '2026-12-05', athleteIds: [] },
        { id: 'r3', title: 'Gara lontana', type: 'gara', priority: 'A', startDate: '2027-02-01', athleteIds: ['a1'] },
        { id: 'r4', title: 'Gara passata', type: 'gara', priority: 'A', startDate: '2026-11-01', athleteIds: ['a1'] },
        { id: 'e1', title: 'Lungo', type: 'allenamento', priority: 'A', startDate: '2026-12-07', athleteIds: ['a1'] }
      ]
    }
  };
  const digest = comms.weeklyDigest(state, { today: '2026-12-02' });
  assert.equal(digest.racesA.length, 1, 'solo la gara A nei prossimi 30 giorni');
  assert.equal(digest.racesA[0].title, 'Gran Fondo');
  assert.equal(digest.racesA[0].days, 5);
  assert.deepEqual(digest.racesA[0].athletes, ['Anna']);
  assert.equal(digest.racesOther, 1, 'la gara di allenamento è di contorno');
  assert.match(digest.text, /Gare priorità A in arrivo nei prossimi 30 giorni: Gran Fondo · 2026-12-07 \(tra 5 giorni\) · Anna/);
  assert.match(digest.text, /Gare di contorno \(priorità B o C\) in arrivo: 1 gara/);
  assert.equal(digest.ok, true, 'una gara in arrivo non è un problema da segnalare');
  const none = comms.weeklyDigest({ athletes: [], calendar: { events: [] } }, { today: '2026-12-02' });
  assert.match(none.text, /Gare priorità A in arrivo nei prossimi 30 giorni: nessuna/);
  assert.match(none.text, /Gare di contorno \(priorità B o C\) in arrivo: nessuna/);
});

test('interfaccia: priorità nel calendario e nella scheda gara', function () {
  const cal = fs.readFileSync(path.join(root, 'extras-calendar.js'), 'utf8');
  assert.match(cal, /id="calPriority"/, 'manca la scelta della priorità nell’evento');
  assert.match(cal, /priority: \(X\.byId\('calPriority'\) \|\| \{\}\)\.value \|\| 'B'/, 'la priorità non entra nell’evento salvato');
  assert.match(cal, /C\.racePriorityText\(priority\)/, 'il calendario non mostra la priorità');
  assert.match(cal, /racesA/, 'il riepilogo del mese non conta le gare A');
  assert.match(cal, /gara priorità A/, 'manca la legenda delle gare A');
  assert.match(cal, /★ /, 'le gare A non si distinguono');
  const productUi = fs.readFileSync(path.join(root, 'extras-product.js'), 'utf8');
  assert.match(productUi, /id="racePriority"/, 'manca la scelta della priorità nella scheda gara');
  assert.match(productUi, /priority:v\('racePriority'\)/, 'la priorità non entra nel piano gara salvato');
  assert.match(productUi, /function priorityChip\(r\)/, 'manca il contrassegno della priorità');
  assert.match(productUi, /priorityChip\(r\)/, 'la priorità non compare nella scheda gara');
  assert.match(productUi, /P\.racePriorityText/, 'manca il testo della priorità nella scheda gara');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /calendarBook\.coachDigest\(/, 'il riepilogo del coach usa il digest del calendario');
});
