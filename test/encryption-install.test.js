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
});
