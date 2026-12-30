'use strict';

/* Recupero e prontezza per gli assistenti: lo scope recovery:read e lo
   strumento get_recovery leggono sonno, HRV, frequenza a riposo, prontezza e
   dati del ciclo dell'atleta nell'intervallo scelto (gli ultimi trenta giorni
   se manca), solo con il consenso ai dati di salute e senza vedere altri
   atleti. Restano fuori note, esami del sangue, visite e dati di altri atleti;
   non si scrive niente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const privacy = require('../privacy.js');
const routes = require('../routes/assistant.js');

function mcpBox(state, token, payload, today, extraCtx) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  const res = {
    setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
    writeHead: function (code) { capture.code = code; },
    end: function () { /* risposta vuota */ }
  };
  return {
    capture,
    ctx: Object.assign({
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
    }, extraCtx || {})
  };
}

async function callTool(state, token, name, args, today, extraCtx) {
  const box = mcpBox(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  }, today, extraCtx);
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

function buildState() {
  const a1 = {
    id: 'a1', name: 'Anna',
    metrics: [
      { id: 'm1', date: '2026-12-01', hrv: 60, rhr: 50, sleep: 7.5, weight: 71, note: 'Nota salute metriche' },
      { id: 'm2', date: '2026-12-05', hrv: 65, rhr: 51, sleep: 7 },
      { id: 'm3', date: '2026-12-10', hrv: 70, rhr: 48, sleep: 8 },
      { id: 'm4', date: '2026-12-15', hrv: 80, rhr: 46, sleep: 7.8 },
      { id: 'm_weight', date: '2026-12-12', weight: 70.5 },
      { id: 'm_old', date: '2026-10-01', hrv: 55, rhr: 52, sleep: 6 },
      { id: 'm_future', date: '2026-12-20', hrv: 90, rhr: 44, sleep: 9 }
    ],
    log: [
      { id: 'l1', date: '2026-12-10', weight: 71, sleepHours: 9.5, restingHr: 55, hrv: 40, energy: 4, soreness: 2, note: 'Nota privata check-in' },
      { id: 'l2', date: '2026-12-12', sleepHours: 6.5, restingHr: 53, hrv: 52, weight: 70.5, note: 'Nota privata check-in' },
      { id: 'l3', date: '2026-12-13', weight: 70 },
      { id: 'l_today', date: '2026-12-15', weight: 70.2, energy: 5, soreness: 1 },
      { id: 'l_old', date: '2026-11-01', sleepHours: 5, restingHr: 60, hrv: 30 },
      { id: 'l_future', date: '2026-12-20', sleepHours: 9, restingHr: 42, hrv: 95 }
    ],
    cycleLog: [
      { id: 'c1', date: '2026-12-01', period: true, symptoms: ['crampi'], temperature: 36.4, note: 'Nota ciclo privata' },
      { id: 'c2', date: '2026-12-10', period: false, symptoms: ['mal-di-testa'], temperature: 36.6 },
      { id: 'c_old', date: '2026-10-15', period: true, symptoms: ['gonfiore'], temperature: 36.5 },
      { id: 'c_future', date: '2026-12-20', period: true, symptoms: [], temperature: 37 }
    ],
    bloodPanels: [{ id: 'bp1', date: '2026-12-10', note: 'Esame del sangue riservato' }],
    visits: [{ id: 'vs1', date: '2026-12-10', doctor: 'Dottor riservato', outcome: 'Visita riservata' }]
  };
  const a2 = {
    id: 'a2', name: 'Bruno',
    metrics: [{ id: 'bm1', date: '2026-12-14', hrv: 137, rhr: 37, sleep: 9.4 }],
    log: [{ id: 'bl1', date: '2026-12-14', energy: 3, soreness: 3 }],
    cycleLog: [{ id: 'bc1', date: '2026-12-14', period: true, symptoms: ['nausea'], temperature: 37.2 }],
    bloodPanels: [], visits: []
  };
  const state = { athletes: [a1, a2], assistantAccesses: [], assistantRequests: [], audit: [], notifications: [] };
  privacy.recordConsent(state, { athlete: a1, granted: true, version: privacy.HEALTH_CONSENT_VERSION, at: 1000 });
  privacy.recordConsent(state, { athlete: a2, granted: true, version: privacy.HEALTH_CONSENT_VERSION, at: 1000 });
  return state;
}

test('recovery:read è nel catalogo, apre solo get_recovery e non scrive', async function () {
  const state = buildState();
  const made = A.createAccess(state, 'a1', { label: 'Recupero', scopes: ['recovery:read'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  assert.deepEqual(made.access.scopes, ['recovery:read']);
  assert.equal(A.scopeAllows(A.findAccess(state, made.token), 'recovery:read'), true);
  assert.equal(A.scopeAllows(A.findAccess(state, made.token), 'checkin:read'), false);
  assert.ok(A.createRequest(state, A.findAccess(state, made.token), 'diary', { foodName: 'Avena', kcal: 300 }).error, 'con il solo recovery:read non si chiede nel diario');

  const list = await toolList(state, made.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map(function (tool) { return tool.name; }), ['get_recovery', 'list_requests'], 'solo recupero e richieste');

  const noScope = A.createAccess(state, 'a1', { label: 'Check-in', scopes: ['checkin:read'], expiresInDays: 30 });
  assert.equal(noScope.ok, true);
  const without = await toolList(state, noScope.token, '2026-12-15');
  assert.deepEqual(without.body.result.tools.map(function (tool) { return tool.name; }), ['get_checkins', 'list_requests'], 'senza recovery:read lo strumento non c’è');
  const denied = await callTool(state, noScope.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(denied.body.error.code, -32003, 'senza scope la chiamata si rifiuta');
  assert.match(denied.body.error.message, /recovery:read/, 'l’errore dice quale scope manca');

  const write = await callTool(state, made.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 }, '2026-12-15');
  assert.equal(write.body.error.code, -32003, 'con il solo recovery:read non si chiede nel diario');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura del recupero non crea richieste');
});

test('get_recovery legge sonno, HRV, FC a riposo, prontezza e ciclo nell’intervallo, con il consenso', async function () {
  const state = buildState();
  const made = A.createAccess(state, 'a1', { label: 'Recupero', scopes: ['recovery:read'], expiresInDays: 30 });
  const other = A.createAccess(state, 'a2', { label: 'Recupero di Bruno', scopes: ['recovery:read'], expiresInDays: 30 });
  const before = JSON.stringify(state.athletes);

  const read = await callTool(state, made.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.from, '2026-11-16', 'senza intervallo si parte ventinove giorni prima di oggi');
  assert.equal(payload.to, '2026-12-15', 'senza intervallo si arriva a oggi');
  assert.equal(payload.count, payload.recovery.length);
  assert.deepEqual(payload.recovery.map(function (row) { return row.date; }), ['2026-12-01', '2026-12-05', '2026-12-10', '2026-12-12', '2026-12-15'], 'solo i giorni con sonno, HRV o FC a riposo nell’intervallo');
  const byDate = function (date) {
    return payload.recovery.find(function (row) { return row.date === date; }) || null;
  };
  assert.deepEqual(byDate('2026-12-10'), { date: '2026-12-10', sleep: 8, hrv: 70, restingHr: 48 }, 'la misurazione clinica prevale sul check-in dello stesso giorno');
  assert.deepEqual(byDate('2026-12-12'), { date: '2026-12-12', sleep: 6.5, hrv: 52, restingHr: 53 }, 'il check-in completa i giorni senza misurazione');
  assert.deepEqual(byDate('2026-12-15'), { date: '2026-12-15', sleep: 7.8, hrv: 80, restingHr: 46 });
  assert.equal(byDate('2026-12-13'), null, 'un check-in con solo il peso non crea una riga di recupero');
  assert.equal(byDate('2026-10-01'), null, 'un dato fuori dall’intervallo resta fuori');
  assert.equal(byDate('2026-12-20'), null, 'un dato dopo oggi resta fuori dal predefinito');
  assert.deepEqual(Object.keys(byDate('2026-12-15')).sort(), ['date', 'hrv', 'restingHr', 'sleep'], 'solo sonno, HRV e frequenza a riposo');

  assert.equal(payload.readiness.today, '2026-12-15');
  assert.equal(payload.readiness.ok, true, 'la prontezza si calcola sulla baseline personale');
  assert.ok(typeof payload.readiness.score === 'number' && payload.readiness.score >= 0 && payload.readiness.score <= 100);
  assert.deepEqual(payload.readiness.components.map(function (row) { return row.key; }), ['hrv', 'rhr', 'sleep', 'checkin']);
  assert.ok(payload.readiness.band, 'la fascia rispetto alla media è dichiarata');

  assert.equal(payload.cycle.count, payload.cycle.diary.length);
  assert.deepEqual(payload.cycle.diary, [
    { date: '2026-12-01', period: true, symptoms: ['crampi'], temperature: 36.4 },
    { date: '2026-12-10', period: false, symptoms: ['mal-di-testa'], temperature: 36.6 }
  ], 'il diario del ciclo è filtrato all’intervallo e senza note');
  assert.equal(payload.cycle.summary.today, '2026-12-15');
  assert.equal(payload.cycle.summary.lastPeriodStart, '2026-12-01');
  assert.match(payload.cycle.summary.disclaimer, /non è una diagnosi/);
  assert.deepEqual(Object.keys(payload.cycle.diary[0]).sort(), ['date', 'period', 'symptoms', 'temperature']);

  const text = JSON.stringify(payload);
  assert.equal(text.includes('Nota salute metriche'), false, 'le note delle misure non escono');
  assert.equal(text.includes('Nota privata check-in'), false, 'le note dei check-in non escono');
  assert.equal(text.includes('Nota ciclo privata'), false, 'le note del ciclo non escono');
  assert.equal(text.includes('Esame del sangue'), false, 'gli esami del sangue non escono');
  assert.equal(text.includes('Dottor riservato'), false, 'le visite non escono');
  assert.equal(text.includes('Visita riservata'), false, 'le visite non escono');
  assert.equal(text.includes('137'), false, 'i dati di un altro atleta non escono');
  assert.equal(text.includes('nausea'), false, 'il ciclo di un altro atleta non esce');

  const chosen = payloadOf(await callTool(state, made.token, 'get_recovery', { from: '2026-12-10', to: '2026-12-10' }, '2026-12-15'));
  assert.equal(chosen.from, '2026-12-10');
  assert.equal(chosen.to, '2026-12-10');
  assert.deepEqual(chosen.recovery.map(function (row) { return row.date; }), ['2026-12-10'], 'l’intervallo scelto legge solo quel giorno');
  assert.deepEqual(chosen.cycle.diary.map(function (row) { return row.date; }), ['2026-12-10']);
  assert.equal(chosen.readiness.today, '2026-12-10', 'la prontezza si calcola alla fine dell’intervallo scelto');
  assert.equal(chosen.cycle.summary.today, '2026-12-10');

  const fromOnly = payloadOf(await callTool(state, made.token, 'get_recovery', { from: '2026-12-10' }, '2026-12-15'));
  assert.equal(fromOnly.from, '2026-12-10');
  assert.equal(fromOnly.to, '2027-01-08', 'con la sola data iniziale si leggono trenta giorni');
  const toOnly = payloadOf(await callTool(state, made.token, 'get_recovery', { to: '2026-12-10' }, '2026-12-15'));
  assert.equal(toOnly.from, '2026-11-11', 'con la sola data finale si parte ventinove giorni prima');

  const badFrom = await callTool(state, made.token, 'get_recovery', { from: '2026-02-30' }, '2026-12-15');
  assert.match(errorOf(badFrom), /data iniziale/, 'una data iniziale non valida si rifiuta');
  const badTo = await callTool(state, made.token, 'get_recovery', { to: 'domani' }, '2026-12-15');
  assert.match(errorOf(badTo), /data finale/, 'una data finale non valida si rifiuta');
  const badRange = await callTool(state, made.token, 'get_recovery', { from: '2026-12-20', to: '2026-12-19' }, '2026-12-15');
  assert.match(errorOf(badRange), /intervallo/, 'un intervallo rovesciato si rifiuta');

  const otherPayload = payloadOf(await callTool(state, other.token, 'get_recovery', {}, '2026-12-15'));
  assert.equal(otherPayload.athleteId, 'a2');
  assert.deepEqual(otherPayload.recovery, [{ date: '2026-12-14', sleep: 9.4, hrv: 137, restingHr: 37 }], 'l’altro atleta legge solo i propri dati');
  assert.deepEqual(otherPayload.cycle.diary, [{ date: '2026-12-14', period: true, symptoms: ['nausea'], temperature: 37.2 }]);
  assert.equal(JSON.stringify(otherPayload).includes('crampi'), false, 'l’altro atleta non vede il ciclo di questo atleta');
  assert.equal(JSON.stringify(otherPayload).includes('70.5'), false, 'l’altro atleta non vede le misure di questo atleta');

  assert.equal(JSON.stringify(state.athletes), before, 'la lettura non modifica i dati dell’atleta');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura non crea richieste');
});

test('senza consenso ai dati di salute get_recovery risponde con un errore chiaro e non mostra dati', async function () {
  const state = buildState();
  const athlete = {
    id: 'a3', name: 'Carla',
    metrics: [{ id: 'cm1', date: '2026-12-15', hrv: 77, rhr: 41, sleep: 7.1 }],
    log: [], cycleLog: [{ id: 'cc1', date: '2026-12-15', period: true, symptoms: ['crampi'], temperature: 36.8 }]
  };
  state.athletes.push(athlete);
  const access = A.createAccess(state, 'a3', { label: 'Recupero', scopes: ['recovery:read'], expiresInDays: 30 });

  const none = await callTool(state, access.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(none.code, 200);
  assert.equal(none.body.result.isError, true, 'senza consenso è un errore dello strumento');
  const noneBody = JSON.parse(none.body.result.content[0].text);
  assert.match(noneBody.error, /consenso/, 'l’errore dice che serve il consenso');
  assert.equal(noneBody.code, 'health-consent');
  assert.equal(none.body.result.content[0].text.includes('77'), false, 'senza consenso non esce nessun dato di salute');
  assert.equal(none.body.result.content[0].text.includes('crampi'), false, 'senza consenso non esce il ciclo');

  privacy.recordConsent(state, { athlete: athlete, granted: true, version: '2025-01', at: 2000 });
  const oldVersion = await callTool(state, access.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(oldVersion.body.result.isError, true, 'un consenso di una versione vecchia non basta');
  assert.equal(JSON.parse(oldVersion.body.result.content[0].text).code, 'health-consent');

  privacy.recordConsent(state, { athlete: athlete, granted: true, version: privacy.HEALTH_CONSENT_VERSION, at: 3000 });
  const granted = await callTool(state, access.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(granted.body.result.isError, undefined, 'con il consenso la lettura riesce');
  const payload = payloadOf(granted);
  assert.equal(payload.athleteId, 'a3');
  assert.deepEqual(payload.recovery, [{ date: '2026-12-15', sleep: 7.1, hrv: 77, restingHr: 41 }]);
  assert.equal(payload.cycle.diary.length, 1);

  privacy.recordConsent(state, { athlete: athlete, granted: false, version: privacy.HEALTH_CONSENT_VERSION, at: 4000 });
  const revoked = await callTool(state, access.token, 'get_recovery', {}, '2026-12-15');
  assert.equal(revoked.body.result.isError, true, 'dopo la revoca la lettura si ferma');
  assert.equal(JSON.parse(revoked.body.result.content[0].text).code, 'health-consent');
  assert.equal(revoked.body.result.content[0].text.includes('77'), false, 'dopo la revoca non esce nessun dato di salute');

  const legacy = {
    id: 'a4', name: 'Dario',
    metrics: [{ id: 'dm1', date: '2026-12-15', hrv: 66, rhr: 45, sleep: 6.8 }], log: [], cycleLog: []
  };
  state.athletes.push(legacy);
  const legacyAccess = A.createAccess(state, 'a4', { label: 'Recupero', scopes: ['recovery:read'], expiresInDays: 30 });
  const denied = await callTool(state, legacyAccess.token, 'get_recovery', {}, '2026-12-15', { healthConsentFor: function () { return false; } });
  assert.equal(denied.body.result.isError, true, 'il consenso dell’atleta deciso dal server vale anche senza righe locali');
  assert.equal(JSON.parse(denied.body.result.content[0].text).code, 'health-consent');
  const allowed = await callTool(state, legacyAccess.token, 'get_recovery', {}, '2026-12-15', { healthConsentFor: function (id) { return id === 'a4'; } });
  assert.equal(allowed.body.result.isError, undefined, 'con il consenso del server la lettura riesce');
  assert.equal(payloadOf(allowed).athleteId, 'a4');
});
