'use strict';

/* A6 · il criterio di chiusura, da `audit/PLAN.md` §A6: i dati sanitari
   **cifrati a riposo** (`fieldcrypto`) e leggibili solo dal server, provati su
   un'installazione vera, end-to-end:

   1. l'amministratore (che copre anche la nutrizione) registra una visita con
      i campi sensibili — medico, studio, esito — attraverso l'API;
   2. la lettura attraverso l'API torna **in chiaro** (il server lavora in
      chiaro: è quello che i pannelli mostrano);
   3. il server si spegne: il `state.json` su disco contiene il sigillo
      (`sealed_`) e **non contiene il testo** del medico né dello studio — chi
      legge il file senza la chiave non legge il referto;
   4. il server si riaccende: la lettura attraverso l'API riporta i campi in
      chiaro, con lo stesso identificativo della visita.

   Nessuna credenziale è condivisa: le password nascono dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');
const DOCTOR = 'Dr. Rossi QA';
const PLACE = 'Studio QA Milano';
const OUTCOME = 'Esito regolare QA';
const CHECKIN_NOTE = 'gambe pesanti dopo il lungo QA';
const METRIC_NOTE = 'peso a digiuno QA';
const CYCLE_SYMPTOM = 'mal-di-schiena';

test('HTTP: la visita entra in chiaro via API, sta cifrata su disco e riapre al riavvio', { timeout: 120000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-crypto-'));
  const port = portPick();

  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  const file = path.join(directory, 'state.json');
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }

  /* ---------------- la visita entra attraverso l'API ---------------- */
  await start();
  const admin = (await login('admin', adminPass)).token;
  const state = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = state.athletes[0].id;
  const given = is('admin: password atleta', await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const athleteToken = (await login(state.auth[athleteId].user, given.temporaryPassword)).token;
  is('atleta: consenso salute', await request('POST', '/api/me/health-consent', athleteToken, { accept: true }), 200);
  const visit = is('l’amministratore registra la visita con i campi sensibili',
    await request('POST', '/api/health/visits', admin, {
      athleteId, date: '2026-12-10', type: 'Visita QA di cifratura',
      doctor: DOCTOR, place: PLACE, outcome: OUTCOME
    }), 200);
  const visitId = visit.visit.id;
  assert.ok(visitId, 'la visita ha un identificativo');

  /* Anche le misure sanitarie e biometriche entrano dall'API in chiaro. */
  const metric = is('l’atleta registra una misura', await request('POST', '/api/health/metrics', athleteToken, {
    date: '2026-12-11', weight: 71.4, hrv: 58, note: METRIC_NOTE
  }), 200);
  const metricId = metric.metric.id;
  const measure = is('l’atleta registra una circonferenza', await request('POST', '/api/health/body-measures', athleteToken, {
    date: '2026-12-11', site: 'waist', value: 81.2, unit: 'cm'
  }), 200);
  const measureId = measure.measure.id;
  const cycle = is('l’atleta registra una voce del ciclo', await request('POST', '/api/health/cycle', athleteToken, {
    date: '2026-12-11', period: true, symptoms: [CYCLE_SYMPTOM], temperature: 36.6
  }), 200);
  const cycleId = cycle.entry.id;
  const checkin = is('l’atleta registra il check-in', await request('POST', '/api/checkin', athleteToken, {
    weight: 71.4, energy: 3, sleepHours: 7, restingHr: 49, hrv: 58, soreness: 2, note: CHECKIN_NOTE
  }), 200);
  const checkinId = checkin.log[checkin.log.length - 1].id;
  const assessment = is('lo staff registra una valutazione', await request('POST', '/api/athlete-tests', admin, {
    athleteId, kind: 'bia', date: '2026-12-11', weight: 71.4, fatPct: 15.2, note: 'BIA di QA'
  }), 200);
  const testId = assessment.test.id;

  /* In memoria il server lavora in chiaro: è quello che i pannelli mostrano. */
  const before = is('la lettura attraverso l’API riporta la visita in chiaro',
    await request('GET', '/api/health/summary?athleteId=' + athleteId, admin), 200);
  const readBack = (before.visits || []).find(function (row) { return row.id === visitId; });
  assert.ok(readBack, 'la visita è nel riepilogo');
  assert.equal(readBack.doctor, DOCTOR, 'il medico si legge in chiaro');
  assert.equal(readBack.place, PLACE, 'lo studio si legge in chiaro');
  assert.equal(readBack.outcome, OUTCOME, 'l’esito si legge in chiaro');

  /* ---------------- sul disco il testo non c'è ---------------- */
  await stop();
  const disk = fs.readFileSync(file, 'utf8');
  const archive = JSON.parse(disk);
  assert.ok(/sealed_/.test(disk), 'sul disco c’è il sigillo della cifratura');
  assert.equal(disk.indexOf(DOCTOR), -1, 'il nome del medico NON è in chiaro su disco');
  assert.equal(disk.indexOf(PLACE), -1, 'lo studio NON è in chiaro su disco');
  assert.equal(disk.indexOf(OUTCOME), -1, 'l’esito NON è in chiaro su disco');
  const diskVisit = archive.athletes.find(function (a) { return a.id === athleteId; }).visits
    .find(function (row) { return row.id === visitId; });
  assert.ok(diskVisit, 'la visita è sull’archivio, non sparita');
  assert.ok(diskVisit.sealed_doctor && diskVisit.sealed_place && diskVisit.sealed_outcome,
    'i tre campi sensibili sono sigillati uno per uno');

  /* Misure sanitarie e biometriche: su disco non c'è il valore né la nota. */
  const diskAthlete = archive.athletes.find(function (a) { return a.id === athleteId; });
  assert.equal(disk.indexOf(CHECKIN_NOTE), -1, 'la nota del check-in NON è in chiaro su disco');
  assert.equal(disk.indexOf(METRIC_NOTE), -1, 'la nota della misura NON è in chiaro su disco');
  const diskMetric = diskAthlete.metrics.find(function (row) { return row.id === metricId; });
  assert.ok(diskMetric && diskMetric.sealed_weight && diskMetric.sealed_hrv && diskMetric.sealed_date,
    'misura sigillata campo per campo');
  assert.equal(diskMetric.weight, undefined, 'il peso della misura non è in chiaro su disco');
  assert.ok(diskMetric.source, 'la fonte resta leggibile per la fusione');
  const diskMeasure = diskAthlete.bodyMeasures.find(function (row) { return row.id === measureId; });
  assert.ok(diskMeasure && diskMeasure.sealed_value && diskMeasure.sealed_site && diskMeasure.sealed_date,
    'circonferenza sigillata');
  const diskCycle = diskAthlete.cycleLog.find(function (row) { return row.id === cycleId; });
  assert.ok(diskCycle && diskCycle.sealed_date && diskCycle.sealed_symptoms && diskCycle.sealed_temperature,
    'diario del ciclo sigillato');
  assert.equal(disk.indexOf(CYCLE_SYMPTOM), -1, 'il sintomo del ciclo NON è in chiaro su disco');
  const diskCheckin = diskAthlete.log.find(function (row) { return row.id === checkinId; });
  assert.ok(diskCheckin && diskCheckin.sealed_note && diskCheckin.sealed_weight && diskCheckin.sealed_sleepHours,
    'check-in sigillato');
  assert.equal(diskCheckin.author, 'atleta', 'l’autore resta leggibile');
  const diskTest = diskAthlete.tests.find(function (row) { return row.id === testId; });
  assert.ok(diskTest && diskTest.sealed_kind && diskTest.sealed_fatPct && diskTest.sealed_note,
    'valutazione BIA sigillata');
  assert.equal(disk.indexOf('BIA di QA'), -1, 'la nota della BIA NON è in chiaro su disco');

  /* ---------------- il riavvio riapre ---------------- */
  await start();
  const again = (await login('admin', adminPass)).token;
  const after = is('dopo il riavvio la lettura attraverso l’API riapre',
    await request('GET', '/api/health/summary?athleteId=' + athleteId, again), 200);
  const reopened = (after.visits || []).find(function (row) { return row.id === visitId; });
  assert.ok(reopened, 'la visita torna dopo il riavvio');
  assert.equal(reopened.doctor, DOCTOR, 'il medico torna in chiaro');
  assert.equal(reopened.place, PLACE, 'lo studio torna in chiaro');
  assert.equal(reopened.outcome, OUTCOME, 'l’esito torna in chiaro');

  const reopenedMetric = (after.metrics || []).find(function (row) { return row.id === metricId; });
  assert.ok(reopenedMetric && reopenedMetric.weight === 71.4 && reopenedMetric.hrv === 58,
    'la misura torna dal disco in chiaro con i suoi valori');
  assert.equal(reopenedMetric.note, METRIC_NOTE);
  const reopenedMeasure = (after.bodyMeasures || []).find(function (row) { return row.id === measureId; });
  assert.ok(reopenedMeasure && reopenedMeasure.value === 81.2 && reopenedMeasure.cm === 81.2,
    'la circonferenza torna in chiaro');
  const reopenedCycle = (after.cycleDiary || []).find(function (row) { return row.id === cycleId; });
  assert.ok(reopenedCycle && reopenedCycle.period === true && reopenedCycle.temperature === 36.6,
    'la voce del ciclo torna in chiaro');
  assert.deepEqual(reopenedCycle.symptoms, [CYCLE_SYMPTOM]);

  const archiveAfter = is('dopo il riavvio l’amministratore rilegge l’archivio',
    await request('GET', '/api/state', again), 200);
  const athleteAfter = archiveAfter.athletes.find(function (a) { return a.id === athleteId; });
  const reopenedCheckin = (athleteAfter.log || []).find(function (row) { return row.id === checkinId; });
  assert.ok(reopenedCheckin && reopenedCheckin.sleepHours === 7 && reopenedCheckin.restingHr === 49,
    'il check-in torna in chiaro');
  assert.equal(reopenedCheckin.note, CHECKIN_NOTE);
  const reopenedTest = (athleteAfter.tests || []).find(function (row) { return row.id === testId; });
  assert.ok(reopenedTest && reopenedTest.fatPct === 15.2 && reopenedTest.weight === 71.4,
    'la valutazione BIA torna in chiaro');
  assert.equal(reopenedTest.note, 'BIA di QA');
});
