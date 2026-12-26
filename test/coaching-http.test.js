'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP: cinque esperimenti, isolamento, salvataggio coach e riavvio', { timeout: 60000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'coaching-http-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; } }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* startup */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  await start();
  const local = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  const a = local.athletes[0], b = local.athletes[1];
  const coach = await login('coach', coachPass);
  const firstPass = crypto.randomBytes(18).toString('hex');
  const secondPass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: a.id, code: firstPass })).status, 200);
  assert.equal((await request('POST', '/api/code', coach, { id: b.id, code: secondPass })).status, 200);
  const athlete = await login(local.auth[a.id].user, firstPass);
  const second = await login(local.auth[b.id].user, secondPass);
  assert.equal((await request('GET', '/api/coaching')).status, 401);
  assert.equal((await request('GET', '/api/coaching?athleteId=' + a.id, second)).status, 403);
  assert.equal((await request('POST', '/api/coaching/intro', athlete, { text: 'forged' })).status, 403);
  const before = await request('GET', '/api/state', coach);
  assert.equal((await request('POST', '/api/coaching/intro', coach, { athleteId: a.id, text: 'Benvenuto: scrivimi nei Messaggi.' })).status, 200);
  /* Nota settimanale del coach: una per settimana, la scrive solo il coach,
     resta sul solo atleta e non tocca piano, diario o check-in. */
  const noteBefore = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === a.id);
  let wr = await request('POST', '/api/coaching/week-note', coach, { athleteId: a.id, week: '2026-12-23', text: '  Tieni alta l’idratazione questa settimana.  ' });
  assert.equal(wr.status, 200);
  assert.equal(wr.body.weeklyCoachNotes.length, 1);
  assert.equal(wr.body.weeklyCoachNotes[0].week, '2026-12-21');
  assert.equal(wr.body.weeklyCoachNotes[0].text, 'Tieni alta l’idratazione questa settimana.');
  assert.equal((await request('POST', '/api/coaching/week-note', athlete, { athleteId: a.id, week: '2026-12-21', text: 'forged' })).status, 403);
  assert.equal((await request('POST', '/api/coaching/week-note', coach, { athleteId: a.id, week: 'non-valida', text: 'x' })).status, 400);
  assert.equal((await request('POST', '/api/coaching/week-note', coach, { athleteId: a.id, week: '2026-12-21', text: 'x'.repeat(501) })).status, 400);
  wr = await request('POST', '/api/coaching/week-note', coach, { athleteId: a.id, week: '2026-12-21', text: 'Nota aggiornata' });
  assert.equal(wr.status, 200);
  assert.equal(wr.body.weeklyCoachNotes.length, 1);
  assert.equal(wr.body.weeklyCoachNotes[0].text, 'Nota aggiornata');
  const noteAfter = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === a.id);
  assert.deepEqual(noteAfter.week, noteBefore.week);
  assert.deepEqual(noteAfter.foodLog, noteBefore.foodLog);
  assert.deepEqual(noteAfter.log, noteBefore.log);
  assert.equal(noteAfter.weeklyCoachNotes.length, 1);
  const ownAthlete = await request('GET', '/api/state', athlete);
  assert.equal(ownAthlete.status, 200);
  assert.equal(ownAthlete.body.athletes[0].weeklyCoachNotes[0].text, 'Nota aggiornata');
  const otherAthlete = await request('GET', '/api/state', second);
  assert.equal(otherAthlete.status, 200);
  assert.equal((otherAthlete.body.athletes[0].weeklyCoachNotes || []).length, 0);
  assert.equal((await request('GET', '/api/coaching?athleteId=' + a.id, second)).status, 403);
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: env.TZ || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  let r = await request('POST', '/api/coaching/fuel', athlete, { date, sport: 'ciclismo', duration: 90, carbsPerHour: 60, symptoms: 0, products: 'Prova demo' });
  assert.equal(r.status, 200); assert.equal(r.body.fuelTrials.length, 1);
  r = await request('POST', '/api/coaching/requests', athlete, { date, reason: 'viaggio', note: 'Pranzo fuori casa' });
  assert.equal(r.status, 200); const id = r.body.planRequests[0].id;
  assert.equal((await request('POST', '/api/coaching/requests', athlete, { date, reason: 'viaggio' })).status, 409);
  /* Presa in carico: la richiesta resta aperta (aspetta la risposta), non si
     prende due volte, e chi risponde non viene bloccato dalla presa in carico. */
  assert.equal((await request('POST', '/api/coaching/queue/take', coach, { athleteId: a.id, id })).status, 200);
  assert.equal((await request('POST', '/api/coaching/queue/take', coach, { athleteId: a.id, id })).status, 409);
  assert.equal((await request('POST', '/api/coaching/queue/take', second, { athleteId: a.id, id })).status, 403);
  r = await request('GET', '/api/coaching/queue?athleteId=' + a.id, coach);
  assert.equal(r.body.rows[0].status, 'presa in carico');
  assert.equal((await request('POST', '/api/coaching/requests', athlete, { date, reason: 'viaggio' })).status, 409, 'resta aperta: nessun doppione');
  assert.equal((await request('PATCH', '/api/coaching/requests', second, { athleteId: a.id, id, reply: 'forged' })).status, 403);
  assert.equal((await request('PATCH', '/api/coaching/requests', coach, { athleteId: a.id, id, reply: 'Concordiamo l’alternativa nei Messaggi.' })).status, 200);
  r = await request('GET', '/api/coaching?athleteId=' + a.id, coach);
  assert.equal((await request('POST', '/api/coaching/plan-versions', coach, { athleteId: a.id, reason: 'Prima settimana concordata', plan: r.body.currentPlan })).status, 200);
  // Un vecchio client non può cancellare i nuovi campi gestiti dagli endpoint.
  assert.equal((await request('PUT', '/api/state', coach, before.body)).status, 200);
  r = await request('GET', '/api/coaching', athlete);
  assert.equal(r.body.planHistory.length, 1);
  assert.equal(r.body.planRequests[0].status, 'resolved');
  assert.equal(r.body.fuelTrials.length, 1);
  assert.equal(r.body.weeklyCoachNotes[0].text, 'Nota aggiornata');
  assert.ok(r.body.readiness.every(row => row.ok));
  await stop(); await start();
  r = await request('GET', '/api/coaching', await login(local.auth[a.id].user, firstPass));
  assert.equal(r.body.planHistory[0].reason, 'Prima settimana concordata');
  assert.equal(r.body.fuelTrials[0].symptoms, 0);
  assert.equal(r.body.planRequests[0].reply, 'Concordiamo l’alternativa nei Messaggi.');
  assert.equal(r.body.weeklyCoachNotes[0].text, 'Nota aggiornata');
  assert.equal(r.body.weeklyCoachNotes.length, 1);
});
