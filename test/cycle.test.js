'use strict';

/* Diario del ciclo: voci facoltative (mestruazioni, sintomi e temperatura
   basale), fase e previsione dichiarate come stime, fase accanto ai carichi
   settimanali, consenso ai dati di salute e nessuna modifica al piano. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const cycle = require('../cycle.js');
const health = require('../health.js');
const fieldcrypto = require('../fieldcrypto.js');
const privacy = require('../privacy.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

function addDays(date, days) {
  const n = Date.parse(date + 'T00:00:00Z');
  return new Date(n + days * 86400000).toISOString().slice(0, 10);
}

test('diario del ciclo: voci facoltative, sintomi noti e temperatura basale validata', function () {
  assert.ok(cycle.SYMPTOMS.some(function (s) { return s.key === 'crampi' && s.label === 'Crampi'; }));
  assert.equal(cycle.symptomLabel('mal-di-testa'), 'Mal di testa');
  assert.equal(cycle.symptomLabel('sconosciuto'), '');
  assert.equal(cycle.DEFAULT_CYCLE_LENGTH, 28);
  assert.equal(cycle.DEFAULT_PERIOD_LENGTH, 5);
  assert.match(cycle.DISCLAIMER, /non è una diagnosi/);
  assert.match(cycle.DISCLAIMER, /non modifica il piano/);

  const entry = cycle.cleanEntry({
    date: '2026-12-01',
    period: true,
    symptoms: ['mal-di-testa', 'crampi', 'crampi', 'sconosciuto'],
    temperature: '36,55'
  });
  assert.equal(entry.error, undefined);
  assert.deepEqual(entry.entry, {
    date: '2026-12-01',
    period: true,
    symptoms: ['crampi', 'mal-di-testa'],
    temperature: 36.55
  });
  const fromString = cycle.cleanEntry({ symptoms: 'gonfiore, umore', period: 'on' }, '2026-12-02');
  assert.equal(fromString.entry.date, '2026-12-02');
  assert.equal(fromString.entry.period, true);
  assert.deepEqual(fromString.entry.symptoms, ['gonfiore', 'umore']);
  const tempOnly = cycle.cleanEntry({ date: '2026-12-03', temperature: 36.4 });
  assert.equal(tempOnly.entry.temperature, 36.4);
  assert.equal(tempOnly.entry.period, false);

  assert.match(cycle.cleanEntry({ date: 'ieri', period: true }).error, /data non valida/);
  assert.match(cycle.cleanEntry({ period: true }).error, /data non valida/);
  assert.match(cycle.cleanEntry({ date: '2026-12-01' }).error, /almeno un dato/);
  assert.match(cycle.cleanEntry({ date: '2026-12-01', period: false, symptoms: ['ignoto'] }).error, /almeno un dato/);
  assert.match(cycle.cleanEntry({ date: '2026-12-01', temperature: 33.9 }).error, /34 e 42/);
  assert.match(cycle.cleanEntry({ date: '2026-12-01', temperature: 42.1 }).error, /34 e 42/);
  assert.match(cycle.cleanEntry({ date: '2026-12-01', temperature: 'abc' }).error, /34 e 42/);
});

test('ordinamento e analisi: nessuna mutazione, niente fase senza periodo, stime dichiarate', function () {
  const entries = [
    { id: 'c2', date: '2026-12-01', period: false, symptoms: ['gonfiore'], temperature: 36.6, at: 2 },
    { id: 'c1', date: '2026-11-28', period: true, symptoms: ['crampi'], temperature: 36.4, at: 1 },
    { id: 'c3', date: '2026-12-25', period: true, symptoms: [], temperature: null, at: 3 },
    { id: 'bad', date: 'non-data', period: true }
  ];
  const sorted = cycle.sortedEntries(entries);
  assert.deepEqual(sorted.map(function (r) { return r.id; }), ['c1', 'c2', 'c3']);
  const original = entries.slice().reverse();
  const before = JSON.stringify(original);
  const result = cycle.analysis(original, '2026-12-20');
  assert.equal(JSON.stringify(original), before, 'l’analisi non modifica le voci');
  assert.equal(result.today, '2026-12-20');
  assert.equal(result.entries, 2, 'la voce futura resta fuori');
  assert.equal(result.hasData, true);
  assert.equal(result.hasPeriod, true);
  assert.equal(result.lastPeriodStart, '2026-11-28');
  assert.equal(result.cycleDay, 23);
  assert.equal(result.cycleLength, 28);
  assert.equal(result.cycleLengthEstimated, true);
  assert.equal(result.periodLength, 5);
  assert.equal(result.periodLengthEstimated, true);
  assert.equal(result.phase, 'luteal');
  assert.equal(result.phaseLabel, 'Fase luteale');
  assert.deepEqual(result.prediction, {
    nextPeriod: '2026-12-26',
    daysToNextPeriod: 6,
    fertileFrom: '2027-01-03',
    fertileTo: '2027-01-09'
  });
  assert.equal(result.disclaimer, cycle.DISCLAIMER);

  const menstrual = cycle.analysis([{ date: '2026-12-18', period: true }], '2026-12-20');
  assert.equal(menstrual.cycleDay, 3);
  assert.equal(menstrual.phaseLabel, 'Mestruazioni');
  const ovulation = cycle.analysis([{ date: '2026-12-07', period: true }], '2026-12-20');
  assert.equal(ovulation.cycleDay, 14);
  assert.equal(ovulation.phaseLabel, 'Ovulazione');
  const follicular = cycle.analysis([{ date: '2026-12-10', period: true }], '2026-12-16');
  assert.equal(follicular.phaseLabel, 'Fase follicolare');

  const noData = cycle.analysis([], '2026-12-20');
  assert.equal(noData.hasData, false);
  assert.equal(noData.phase, null);
  assert.equal(noData.prediction, null);
  assert.equal(noData.cycleLength, null);
  const symptomsOnly = cycle.analysis([{ date: '2026-12-10', period: false, symptoms: ['crampi'], temperature: 36.5 }], '2026-12-20');
  assert.equal(symptomsOnly.hasData, true);
  assert.equal(symptomsOnly.hasPeriod, false);
  assert.equal(symptomsOnly.phase, null);
  assert.equal(symptomsOnly.prediction, null);
});

test('analisi: medie dai cicli registrati, periodo reale e previsione che avanza', function () {
  const regular = [
    { date: '2026-10-01', period: true }, { date: '2026-10-02', period: true }, { date: '2026-10-03', period: true },
    { date: '2026-10-29', period: true }, { date: '2026-10-30', period: true }, { date: '2026-10-31', period: true }
  ];
  const fixed = cycle.analysis(regular, '2026-11-11');
  assert.equal(fixed.cycleLength, 28);
  assert.equal(fixed.cycleLengthEstimated, false);
  assert.equal(fixed.periodLength, 3);
  assert.equal(fixed.periodLengthEstimated, false);
  assert.equal(fixed.cycleDay, 14);
  assert.equal(fixed.phaseLabel, 'Ovulazione');

  const variable = [
    { date: '2026-08-01', period: true }, { date: '2026-08-02', period: true },
    { date: '2026-08-31', period: true }, { date: '2026-09-01', period: true }, { date: '2026-09-02', period: true },
    { date: '2026-09-29', period: true }
  ];
  const averaged = cycle.analysis(variable, '2026-10-05');
  assert.equal(averaged.cycleLength, 30, 'media di 30 e 29 giorni');
  assert.equal(averaged.cycleLengthEstimated, false);
  assert.equal(averaged.periodLength, 3, 'il blocco di un giorno non entra nella media del periodo');
  assert.equal(averaged.periodLengthEstimated, false);
  assert.equal(averaged.prediction.nextPeriod, '2026-10-29');

  const rolled = cycle.analysis([{ date: '2026-10-01', period: true }], '2026-12-20');
  assert.equal(rolled.prediction.nextPeriod, '2026-12-24');
  assert.equal(rolled.prediction.daysToNextPeriod, 4);
  assert.equal(rolled.prediction.fertileFrom >= rolled.prediction.nextPeriod, true);
});

test('cifratura a riposo e cancellazione: il diario del ciclo è un dato sanitario', function () {
  const state = {
    athletes: [{
      id: 'a1',
      cycleLog: [{ id: 'cy1', date: '2026-12-01', period: true, symptoms: ['crampi'], temperature: 36.6, at: 1 }]
    }]
  };
  const env = { FC_SECRET_KEY: 'a'.repeat(64) };
  const sealed = fieldcrypto.sealState(state, env);
  const row = sealed.state.athletes[0].cycleLog[0];
  assert.equal(row.date, undefined);
  assert.equal(row.period, undefined);
  assert.equal(row.symptoms, undefined);
  assert.equal(row.temperature, undefined);
  assert.ok(row.sealed_date && row.sealed_period && row.sealed_symptoms && row.sealed_temperature);
  const opened = fieldcrypto.openState(JSON.parse(JSON.stringify(sealed.state)), env);
  assert.deepEqual(opened.state.athletes[0].cycleLog, state.athletes[0].cycleLog);

  const found = privacy.collectDeletion({ athletes: [{ id: 'a1', cycleLog: [{}, {}] }] }, 'a1');
  assert.equal(found.counts.cycleLog, 2);
});

test('HTTP: consenso, voci, riepilogo, export, cancellazione e piano intatto', { timeout: 90000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-cycle-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: directory,
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: coachPass,
      ADMIN_PASSWORD: adminPass,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(up, 'il server non è partito');

  const call = (method, url, token, body) => fetch(base + url, {
    method,
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const post = (url, token, body) => call('POST', url, token, body);
  const get = (url, token) => call('GET', url, token);

  const coach = (await (await post('/api/login', '', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const withAuth = (stateBody.athletes || []).filter((a) => stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user);
  assert.ok(withAuth.length >= 2, 'servono due atleti di esempio con accesso');
  const athlete = withAuth[0];
  const other = withAuth[1];

  async function loginAthlete(entry) {
    const invite = await (await post('/api/invites', coach, { athleteId: entry.id })).json();
    const token = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
    assert.ok(token, 'l’invito non porta il token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/invite/' + encodeURIComponent(token[1]), '', { password: pass })).status, 200);
    const session = (await (await post('/api/login', '', { user: stateBody.auth[entry.id].user, pass })).json()).token;
    assert.ok(session, 'login atleta non riuscito');
    return session;
  }
  const mine = await loginAthlete(athlete);
  const theirs = await loginAthlete(other);

  const planOf = (stateObj, athleteId) => {
    const row = (stateObj.athletes || []).find((a) => a.id === athleteId) || {};
    return JSON.stringify({ week: row.week, dayLoad: row.dayLoad, foodLog: row.foodLog, log: row.log, calendar: stateObj.calendar });
  };
  const beforeState = await (await get('/api/state', coach)).json();
  const planBefore = planOf(beforeState, athlete.id);

  const preRes = await get('/api/health/summary?athleteId=' + athlete.id, mine);
  assert.equal(preRes.status, 200, 'la lettura resta possibile senza consenso');
  const pre = await preRes.json();
  const today = pre.cycleSummary.today;
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(pre.cycleDiary, []);
  assert.equal(pre.cycleSummary.hasData, false);
  assert.equal(pre.cycleSummary.hasPeriod, false);
  assert.equal(pre.cycleSummary.phase, null);

  const noConsent = await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, period: true });
  assert.equal(noConsent.status, 409, 'senza consenso la voce non entra');
  assert.equal((await noConsent.json()).code, 'health-consent');
  assert.equal((await post('/api/me/health-consent', mine, { accept: true })).status, 200);
  assert.equal((await post('/api/me/health-consent', theirs, { accept: true })).status, 200);

  assert.equal((await post('/api/health/cycle', theirs, { athleteId: athlete.id, date: today, period: true })).status, 403, 'un altro atleta non scrive questo diario');
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: 'ieri', period: true })).status, 400);
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today })).status, 400, 'almeno un dato');
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, temperature: 43 })).status, 400);
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, temperature: 'abc' })).status, 400);
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, symptoms: ['sconosciuto'] })).status, 400);

  const first = await post('/api/health/cycle', mine, {
    athleteId: athlete.id,
    date: today,
    period: true,
    symptoms: ['mal-di-testa', 'crampi', 'crampi'],
    temperature: '36,55'
  });
  assert.equal(first.status, 200, 'con il consenso la voce entra');
  const firstBody = await first.json();
  assert.ok(firstBody.entry && firstBody.entry.id, 'la risposta porta la voce salvata');
  assert.equal(firstBody.entry.date, today);
  assert.equal(firstBody.entry.period, true);
  assert.deepEqual(firstBody.entry.symptoms, ['crampi', 'mal-di-testa']);
  assert.equal(firstBody.entry.temperature, 36.55);
  assert.equal(firstBody.cycleDiary.length, 1);
  assert.equal(firstBody.cycleSummary.hasPeriod, true);
  assert.equal(firstBody.cycleSummary.phase, 'menstrual');
  assert.equal(firstBody.cycleSummary.cycleDay, 1);
  assert.equal(firstBody.cycleSummary.prediction.nextPeriod, addDays(today, 28));

  const earlier = addDays(today, -28);
  const second = await post('/api/health/cycle', mine, { athleteId: athlete.id, date: earlier, period: true });
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.cycleDiary.length, 2);
  assert.deepEqual(secondBody.cycleDiary.map(function (r) { return r.date; }), [earlier, today]);
  assert.equal(secondBody.cycleSummary.cycleLength, 28);
  assert.equal(secondBody.cycleSummary.cycleLengthEstimated, false);

  const todayEntryId = firstBody.entry.id;
  const upsert = await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, period: false, symptoms: ['gonfiore'], temperature: 36.6 });
  assert.equal(upsert.status, 200);
  const upsertBody = await upsert.json();
  assert.equal(upsertBody.entry.id, todayEntryId, 'stessa data aggiorna la voce senza duplicarla');
  assert.equal(upsertBody.cycleDiary.length, 2);
  assert.equal(upsertBody.entry.period, false);
  assert.deepEqual(upsertBody.entry.symptoms, ['gonfiore']);
  assert.equal(upsertBody.entry.temperature, 36.6);
  assert.equal(upsertBody.cycleSummary.hasPeriod, true);
  assert.equal(upsertBody.cycleSummary.cycleDay, 29);

  const afterState = await (await get('/api/state', coach)).json();
  const savedAthlete = (afterState.athletes || []).find((a) => a.id === athlete.id);
  assert.ok(savedAthlete && Array.isArray(savedAthlete.cycleLog) && savedAthlete.cycleLog.length === 2, 'le voci restano nell’archivio');
  const savedToday = savedAthlete.cycleLog.find((r) => r.date === today);
  assert.equal(savedToday.id, todayEntryId);
  assert.deepEqual(savedToday.symptoms, ['gonfiore']);
  assert.equal(planOf(afterState, athlete.id), planBefore, 'il diario non cambia piano, carichi, calendario o diario alimentare');
  const untouched = (afterState.athletes || []).find((a) => a.id === other.id);
  assert.ok(!untouched.cycleLog || untouched.cycleLog.length === 0, 'il diario di un altro atleta resta vuoto');

  const summaryRes = await get('/api/health/summary?athleteId=' + athlete.id, mine);
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.cycleDiary.length, 2);
  assert.equal(summary.cycleSummary.hasPeriod, true);
  const staffSummary = await get('/api/health/summary?athleteId=' + athlete.id, coach);
  assert.equal(staffSummary.status, 200, 'lo staff vede il diario');
  assert.equal((await staffSummary.json()).cycleDiary.length, 2);
  assert.equal((await get('/api/health/summary?athleteId=' + athlete.id, theirs)).status, 403, 'un altro atleta non vede questo diario');

  const exported = await get('/api/health/export?athleteId=' + athlete.id, mine);
  assert.equal(exported.status, 200);
  const exportBody = await exported.json();
  assert.equal(exportBody.cycleDiary.length, 2, 'l’esportazione porta il diario del ciclo');
  assert.equal(exportBody.cycleSummary.hasPeriod, true);

  const earlierEntry = secondBody.cycleDiary.find((r) => r.date === earlier);
  assert.equal((await call('DELETE', '/api/health/cycle', theirs, { id: earlierEntry.id, athleteId: athlete.id })).status, 403, 'un altro atleta non cancella');
  assert.equal((await call('DELETE', '/api/health/cycle', mine, { id: 'cy_inesistente', athleteId: athlete.id })).status, 404);
  const delEarlier = await call('DELETE', '/api/health/cycle', mine, { id: earlierEntry.id, athleteId: athlete.id });
  assert.equal(delEarlier.status, 200);
  const delEarlierBody = await delEarlier.json();
  assert.equal(delEarlierBody.cycleDiary.length, 1);
  assert.equal(delEarlierBody.cycleSummary.hasPeriod, false, 'senza periodo registrato la fase non si inventa');
  assert.equal(delEarlierBody.cycleSummary.phase, null);
  const delToday = await call('DELETE', '/api/health/cycle', mine, { id: todayEntryId, athleteId: athlete.id });
  assert.equal(delToday.status, 200);
  const delTodayBody = await delToday.json();
  assert.deepEqual(delTodayBody.cycleDiary, []);
  assert.equal((await call('DELETE', '/api/health/cycle', mine, { id: todayEntryId, athleteId: athlete.id })).status, 404);

  assert.equal((await post('/api/me/health-consent', mine, { accept: false })).status, 200);
  assert.equal((await post('/api/health/cycle', mine, { athleteId: athlete.id, date: today, period: true })).status, 409, 'dopo la revoca la voce torna rifiutata');
  assert.equal((await get('/api/health/summary?athleteId=' + athlete.id, mine)).status, 200, 'la lettura resta possibile');
});

/* ---------------- interfaccia: scheda vera in vm ---------------- */

const UI_TODAY = '2026-12-20';

function flush() {
  return Promise.resolve().then(function () { return Promise.resolve(); }).then(function () { return Promise.resolve(); });
}

function makeCycleUi(options) {
  const opts = options || {};
  const initial = opts.entries || [
    { id: 'cy_1', date: '2026-11-28', period: true, symptoms: ['crampi'], temperature: 36.4, at: 1 },
    { id: 'cy_2', date: '2026-12-01', period: false, symptoms: ['gonfiore', 'umore'], temperature: 36.6, at: 2 }
  ];
  const athlete = {
    id: 'a1', name: 'Rita', log: [], week: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'],
    dayLoad: { 0: 'media' }, foodLog: [{ id: 'f1', date: UI_TODAY, kcal: 500 }],
    activities: [], cycleLog: initial.map(function (r) { return Object.assign({}, r); })
  };
  const state = {
    athletes: [athlete], foods: [],
    calendar: { events: [{ id: 'e1', athleteIds: ['a1'], startDate: '2026-12-21', endDate: '2026-12-21', type: 'allenamento', title: 'Seduta' }] }
  };
  const listeners = { click: [], change: [] };
  const apiCalls = [];
  const toasts = [];
  const elements = {
    clinicCycleDate: { value: UI_TODAY },
    clinicCycleTemp: { value: '' },
    clinicCyclePeriod: { checked: false }
  };
  cycle.SYMPTOMS.forEach(function (s) { elements['clinicCycleSymptom_' + s.key] = { checked: false }; });
  const summary = {
    athleteId: athlete.id,
    metrics: [], bodyMeasures: [], visits: [], injuries: [], panels: [], attachments: [], progressPhotos: [],
    sources: {}, latestPanel: null, menstrualCycle: null,
    cycleDiary: initial.map(function (r) { return Object.assign({}, r); }),
    summary: { latest: {}, alerts: [] }
  };
  summary.cycleSummary = cycle.analysis(summary.cycleDiary, UI_TODAY);
  let nextId = 1;
  const FC = {
    util: {
      api: function (method, url, body) {
        apiCalls.push({ method: method, url: url, body: body });
        if (method === 'GET' && url.indexOf('/api/health/summary') === 0) return Promise.resolve(summary);
        if (method === 'POST' && url === '/api/health/cycle') {
          const entry = {
            id: 'cy_new' + (nextId++), at: 100, updatedAt: 100,
            date: body.date, period: body.period, symptoms: body.symptoms.slice(), temperature: body.temperature
          };
          const existing = summary.cycleDiary.findIndex(function (row) { return row.date === entry.date; });
          if (existing >= 0) {
            entry.id = summary.cycleDiary[existing].id;
            summary.cycleDiary[existing] = entry;
          } else {
            summary.cycleDiary.push(entry);
          }
          summary.cycleDiary.sort(function (x, y) { return String(x.date).localeCompare(String(y.date)); });
          summary.cycleSummary = cycle.analysis(summary.cycleDiary, UI_TODAY);
          return Promise.resolve({ ok: true, entry: entry, cycleDiary: summary.cycleDiary.slice(), cycleSummary: summary.cycleSummary });
        }
        if (method === 'DELETE' && url === '/api/health/cycle') {
          summary.cycleDiary = summary.cycleDiary.filter(function (row) { return row.id !== body.id; });
          summary.cycleSummary = cycle.analysis(summary.cycleDiary, UI_TODAY);
          return Promise.resolve({ ok: true, cycleDiary: summary.cycleDiary.slice(), cycleSummary: summary.cycleSummary });
        }
        return Promise.resolve({});
      },
      render: function () {},
      openModal: function () {}, closeModal: function () {}, toast: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id, healthConsent: !opts.noConsent }; },
    getState: function () { return state; },
    model: { athleteById: function (id) { return id === athlete.id ? athlete : null; } }
  };
  const X = {
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    byId: function (id) { return elements[id] || null; },
    render: function () {},
    toast: function (message, isError) { toasts.push({ message: message, error: !!isError }); },
    today: function () { return UI_TODAY; },
    r0: function (n) { return String(n); }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return {}; }
  };
  const window = {
    FC: FC,
    FCX: X,
    FCHealth: health,
    FCBlood: null,
    FCPhysio: require('../physio.js'),
    FCCycle: cycle,
    print: function () {}
  };
  vm.runInNewContext(read('extras-clinic.js'), {
    window: window, document: document,
    setTimeout: function () { return 1; },
    Promise: Promise, Date: Date, console: console
  });
  function click(attrs) {
    const target = {
      getAttribute: function (name) { return attrs[name] == null ? null : attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(attrs, name); },
      closest: function (selector) {
        const match = /^\[([^\]]+)\]$/.exec(selector);
        return match && Object.prototype.hasOwnProperty.call(attrs, match[1]) ? target : null;
      }
    };
    for (const fn of listeners.click) fn({ target: target });
  }
  return {
    athlete: athlete, state: state, window: window, elements: elements,
    apiCalls: apiCalls, toasts: toasts, click: click
  };
}

test('dalla scheda Salute: fase, previsione e diario facoltativo; salva, elimina e non tocca il piano', async function () {
  const ui = makeCycleUi();
  const beforeState = JSON.stringify(ui.state);
  const planBefore = JSON.stringify({
    week: ui.athlete.week, dayLoad: ui.athlete.dayLoad, foodLog: ui.athlete.foodLog, log: ui.athlete.log, calendar: ui.state.calendar
  });
  ui.window.FCClinic.athletePane(ui.athlete);
  await flush();
  const overview = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(overview, /Diario del ciclo · Fase luteale · giorno 23 · prossimo periodo 2026-12-26/);
  assert.match(overview, /data-clinic-tab="ciclo"[^>]*>Ciclo<\/button>/);
  assert.equal(JSON.stringify(ui.state), beforeState, 'disegnare la scheda non cambia l’archivio');

  ui.click({ 'data-clinic-tab': 'ciclo' });
  const html = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(html, /<h2>Fase e previsione<\/h2>/);
  assert.match(html, /Fase luteale/);
  assert.match(html, /giorno 23 del ciclo/);
  assert.match(html, /2026-12-26/);
  assert.match(html, /tra 6 giorni/);
  assert.match(html, /2027-01-03 – 2027-01-09/);
  assert.match(html, /non è una diagnosi né un metodo contraccettivo/);
  assert.match(html, /La fase non modifica il piano/);
  assert.match(html, /Facoltativo: mestruazioni, sintomi e temperatura basale/);
  assert.match(html, /id="clinicCycleDate" type="date" value="2026-12-20"/);
  assert.match(html, /id="clinicCycleTemp"/);
  assert.match(html, /id="clinicCyclePeriod"/);
  assert.match(html, /id="clinicCycleSymptom_crampi"/);
  assert.match(html, /Crampi/);
  assert.match(html, /data-clinic-cycle-save="1" data-athlete="a1">Salva voce/);
  assert.match(html, /data-clinic-cycle-del="cy_1" data-athlete="a1"/);
  assert.match(html, /data-clinic-cycle-del="cy_2" data-athlete="a1"/);
  assert.match(html, /Crampi/);
  assert.match(html, /Gonfiore, Sbalzi d’umore/);
  assert.match(html, /36,4 °C/);
  assert.doesNotMatch(html, /Per registrare il diario del ciclo serve il consenso/, 'con il consenso il richiamo non compare');
  assert.equal(JSON.stringify(ui.state), beforeState, 'la fase disegnata non cambia l’archivio');

  ui.elements.clinicCycleDate.value = '2026-12-20';
  ui.elements.clinicCycleTemp.value = '36,7';
  ui.elements.clinicCyclePeriod.checked = false;
  ui.elements.clinicCycleSymptom_crampi.checked = false;
  ui.elements.clinicCycleSymptom_gonfiore.checked = true;
  ui.click({ 'data-clinic-cycle-save': '1', 'data-athlete': 'a1' });
  await flush();
  const post = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/health/cycle'; })[0];
  assert.ok(post, 'la voce parte verso la rotta del diario del ciclo');
  assert.equal(post.body.athleteId, 'a1');
  assert.equal(post.body.date, '2026-12-20');
  assert.equal(post.body.period, false);
  assert.deepEqual(post.body.symptoms, ['gonfiore']);
  assert.equal(post.body.temperature, 36.7);
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Diario del ciclo salvato'; }));
  assert.ok(ui.athlete.cycleLog.some(function (r) { return r.date === '2026-12-20' && r.temperature === 36.7; }), 'la copia locale si aggiorna');
  assert.equal(JSON.stringify({
    week: ui.athlete.week, dayLoad: ui.athlete.dayLoad, foodLog: ui.athlete.foodLog, log: ui.athlete.log, calendar: ui.state.calendar
  }), planBefore, 'salvare il diario non cambia piano, carichi, calendario o pasti');

  const postsBefore = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/health/cycle'; }).length;
  ui.elements.clinicCycleDate.value = '2026-12-20';
  ui.elements.clinicCycleTemp.value = '';
  ui.elements.clinicCyclePeriod.checked = false;
  ui.elements.clinicCycleSymptom_crampi.checked = false;
  ui.elements.clinicCycleSymptom_gonfiore.checked = false;
  ui.click({ 'data-clinic-cycle-save': '1', 'data-athlete': 'a1' });
  await flush();
  assert.equal(ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/health/cycle'; }).length, postsBefore, 'senza dati non si invia nulla');
  assert.ok(ui.toasts.some(function (t) { return t.error && /almeno un dato/.test(t.message); }));

  ui.click({ 'data-clinic-cycle-del': 'cy_1', 'data-athlete': 'a1' });
  await flush();
  const del = ui.apiCalls.filter(function (c) { return c.method === 'DELETE' && c.url === '/api/health/cycle'; })[0];
  assert.ok(del, 'la voce si elimina dalla rotta del diario del ciclo');
  assert.equal(del.body.id, 'cy_1');
  assert.equal(del.body.athleteId, 'a1');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Voce eliminata'; }));
  assert.ok(!ui.athlete.cycleLog.some(function (r) { return r.id === 'cy_1'; }), 'la voce eliminata sparisce dalla copia locale');
  assert.equal(JSON.stringify({
    week: ui.athlete.week, dayLoad: ui.athlete.dayLoad, foodLog: ui.athlete.foodLog, log: ui.athlete.log, calendar: ui.state.calendar
  }), planBefore, 'eliminare una voce non cambia il piano');
});

test('dalla scheda Salute: nessun dato inventato, richiamo al consenso e vista staff in sola lettura', async function () {
  const empty = makeCycleUi({ entries: [] });
  empty.window.FCClinic.athletePane(empty.athlete);
  await flush();
  empty.click({ 'data-clinic-tab': 'ciclo' });
  const emptyHtml = empty.window.FCClinic.athletePane(empty.athlete);
  assert.match(emptyHtml, /La fase e la previsione compaiono dopo aver registrato almeno un giorno di mestruazioni/);
  assert.match(emptyHtml, /Nessuna voce nel diario del ciclo/);
  assert.match(emptyHtml, /non è una diagnosi né un metodo contraccettivo/);
  assert.doesNotMatch(emptyHtml, /Prossimo periodo/);

  const noConsent = makeCycleUi({ noConsent: true });
  noConsent.window.FCClinic.athletePane(noConsent.athlete);
  await flush();
  noConsent.click({ 'data-clinic-tab': 'ciclo' });
  const consentHtml = noConsent.window.FCClinic.athletePane(noConsent.athlete);
  assert.match(consentHtml, /Per registrare il diario del ciclo serve il consenso ai dati di salute/);
  assert.match(consentHtml, /data-x-tab="profilo"/);

  const staff = makeCycleUi();
  const before = JSON.stringify(staff.state);
  staff.window.FCClinic.coachPane(staff.athlete);
  await flush();
  staff.click({ 'data-clinic-tab': 'ciclo' });
  staff.window.FCClinic.coachPane(staff.athlete);
  await flush();
  const staffHtml = staff.window.FCClinic.coachPane(staff.athlete);
  assert.match(staffHtml, /Sola lettura: il diario del ciclo lo registra l’atleta/);
  assert.match(staffHtml, /Fase luteale/);
  assert.match(staffHtml, /2026-12-26/);
  assert.doesNotMatch(staffHtml, /id="clinicCycleForm"/);
  assert.doesNotMatch(staffHtml, /data-clinic-cycle-save/);
  assert.doesNotMatch(staffHtml, /data-clinic-cycle-del/);
  assert.equal(JSON.stringify(staff.state), before, 'la vista staff è in sola lettura');
});

function makeExtrasUi(entries) {
  const TODAY = '2026-12-23';
  const contentEl = { innerHTML: '' };
  const host = {
    innerHTML: '',
    calls: 0,
    querySelector: function (sel) {
      if (sel !== '.athlete-content') return null;
      this.calls += 1;
      return this.calls % 2 === 0 ? contentEl : null;
    }
  };
  const athlete = {
    id: 'a1', name: 'Rita', base: 2900, weight: 70,
    log: [], foodLog: [], hydration: [], activities: [], notes: [], weeklyCoachNotes: [], wellness: [],
    integrations: { strava: { connected: false } },
    week: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'], dayLoad: { 0: 'media' },
    cycleLog: entries || [{ id: 'cy_1', date: '2026-12-01', period: true, symptoms: ['crampi'], temperature: 36.4, at: 1 }]
  };
  const other = { id: 'a2', name: 'Altro atleta', log: [], foodLog: [], hydration: [], activities: [], notes: [], wellness: [] };
  const state = {
    athletes: [athlete, other], notifications: [], nutritionReviews: [], foods: [],
    calendar: { events: [{ id: 'e1', athleteIds: ['a1'], startDate: '2026-12-22', endDate: '2026-12-22', type: 'allenamento', title: 'Seduta', minutes: 60, intensity: 'media', doneDates: [] }] }
  };
  const listeners = {};
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value); },
      api: function () { return Promise.resolve({}); },
      toast: function () {},
      num: function (value) { return Number(value) || 0; },
      num1: function (value) { return String(Math.round((Number(value) || 0) * 10) / 10); },
      r0: function (value) { return String(Math.round(Number(value) || 0)); },
      today: function () { return TODAY; },
      save: function () {},
      render: function () {},
      uid: function (prefix) { return String(prefix || '') + '1'; }
    },
    model: {
      athleteById: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
      foodById: function () { return null; },
      schemeById: function () { return null; },
      computeDay: function () { return null; },
      macroTargets: function () { return { p: 0, c: 0, f: 0 }; },
      dayTarget: function () { return 0; }
    },
    render: { roDay: function () { return ''; }, integrations: function () { return ''; } },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: 'a1' }; },
    getDay: function () { return 2; },
    DAYS: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    DAYS_FULL: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
    LOADS: {},
    GOALS: {}
  };
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function (id) { return id === 'view-mio' ? host : null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {}, click: function () {}, remove: function () {} }; },
    body: { appendChild: function () {} },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const window = {
    FC: FC,
    FCCalendar: require('../calendar.js'),
    FCPhysio: require('../physio.js'),
    FCCycle: cycle,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  vm.runInNewContext(read('extras.js'), {
    window: window,
    document: document,
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Date: Date,
    JSON: JSON,
    Promise: Promise,
    console: console,
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    setInterval: setInterval,
    clearInterval: clearInterval
  });
  function render(tab) {
    window.FCAthlete.setThemeTab(tab);
    window.FCAthlete.render({}, state);
    return contentEl.innerHTML;
  }
  return { render: render, athlete: athlete, state: state };
}

test('Settimana e Allenamenti: la fase del ciclo sta accanto ai carichi, in sola lettura', function () {
  const ui = makeExtrasUi();
  const before = JSON.stringify(ui.athlete);
  const week = ui.render('settimana');
  const planAt = week.indexOf('week-plan-compare');
  const planTo = week.indexOf('Nota settimanale del coach');
  assert.ok(planAt > 0 && planTo > planAt, 'il confronto settimanale è presente');
  const planCard = week.slice(planAt, planTo);
  assert.match(planCard, /cycle-phase-chip">Ciclo: Fase luteale · giorno 23/);
  assert.doesNotMatch(planCard, /<button|<input|<select|<form|data-act|data-x-/, 'il confronto con la fase resta in sola lettura');
  const training = ui.render('allenamenti');
  assert.match(training, /Forma e fatica/);
  assert.match(training, /cycle-phase-chip">Ciclo: Fase luteale · giorno 23/);
  assert.equal(JSON.stringify(ui.athlete), before, 'mostrare la fase non cambia piano, carichi o diario');

  const noPeriod = makeExtrasUi([{ id: 'cy_1', date: '2026-12-20', period: false, symptoms: ['crampi'], temperature: null, at: 1 }]);
  const noChip = noPeriod.render('settimana');
  assert.doesNotMatch(noChip, /cycle-phase-chip/, 'senza periodo registrato non si inventa una fase');
});

test('statico: modulo, rotta, consenso, fase settimanale, versione e documenti collegati', function () {
  const route = read('routes/health.js');
  assert.match(route, /'\/api\/health\/cycle'/);
  assert.match(route, /const WRITES = \[[\s\S]*'\/api\/health\/cycle'/);
  assert.match(route, /cycleBook\.cleanEntry/);
  assert.match(route, /CAPS\.cycleEntries/);
  assert.match(route, /limite diario del ciclo raggiunto/);
  assert.match(route, /cycleDiary: cycleBook\.sortedEntries\(athlete\.cycleLog\)/);
  assert.match(route, /cycleSummary: cycleBook\.analysis\(athlete\.cycleLog, today\)/);
  const server = read('server.js');
  assert.match(server, /Array\.isArray\(p\.cycleLog\) && p\.cycleLog\.length/);
  assert.match(server, /delete a\.cycleLog/);
  assert.match(server, /'cycleLog'/);
  assert.match(server, /'\/cycle\.js': \['cycle\.js'/);
  const cryptoBook = read('fieldcrypto.js');
  assert.match(cryptoBook, /cycleLog: \['date', 'period', 'symptoms', 'temperature'\]/);
  assert.match(read('privacy.js'), /cycleLog: count\(athlete\.cycleLog\)/);
  assert.match(read('index.html'), /<script defer src="cycle\.js\?v=/);
  assert.match(read('sw.js'), /'\/cycle\.js'/);
  assert.match(read('Dockerfile'), /cycle\.js/);
  assert.match(read('package.json'), /cycle\.js/);
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /\['ciclo', 'Ciclo'\]/);
  assert.match(clinic, /function cycleSection\(/);
  assert.match(clinic, /function cycleEntryForm\(/);
  assert.match(clinic, /function saveCycleEntry\(/);
  assert.match(clinic, /function deleteCycleEntry\(/);
  assert.match(clinic, /function applyCycleDiary\(/);
  assert.match(clinic, /data-clinic-cycle-save/);
  assert.match(clinic, /data-clinic-cycle-del/);
  assert.match(clinic, /data-x-tab="profilo"/);
  assert.doesNotMatch(clinic, /\sstyle="/, 'la scheda Salute non scrive stili a mano');
  assert.doesNotMatch(clinic, /<table\b/, 'la scheda Salute non usa tabelle');
  const extras = read('extras.js');
  assert.match(extras, /function cyclePhaseChip\(a\)/);
  const tabAt = extras.indexOf('  function tabSettimana(a) {');
  const tabTo = extras.indexOf('  /* ---- viste del coach');
  const tabSettimana = extras.slice(tabAt, tabTo);
  const planAt = tabSettimana.indexOf('var planCard');
  const planTo = tabSettimana.indexOf('return summary + planCard');
  const planCard = tabSettimana.slice(planAt, planTo);
  assert.match(planCard, /cyclePhaseChip\(a\)/);
  const allenamenti = extras.slice(extras.indexOf('  function tabAllenamenti(a) {'), extras.indexOf('  function athleteTrainingZones(a) {'));
  assert.match(allenamenti, /cyclePhaseChip\(a\)/);

  const version = JSON.parse(read('package.json')).version;
  const escVersion = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + escVersion));
  assert.match(read('README.md'), /cycle\.js/);
  assert.match(read('README.md'), /diario del ciclo/i);
  assert.match(read('PRIVACY.md'), /diario del ciclo/i);
  assert.match(read('Docs/GUIDA-COACH.md'), /diario del ciclo/i);
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(escVersion));
  assert.match(read('audit/STATE.md'), new RegExp(escVersion));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(escVersion));
  assert.match(read('WORKLOG.md'), new RegExp(escVersion));
});
