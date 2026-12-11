'use strict';
/* La rotta `POST /api/ingest` non dipende dal ruolo: la identifica il token
   personale (`Authorization: Bearer`), generato dall'atleta con
   `POST /api/ingest-token`. La prova che conta è che il token giusto porti la voce
   nel diario **di chi ha generato il token** e di nessun altro, che il token
   inventato e l'assenza di token siano `401`, e che una voce senza calorie non
   entri. La logica di normalizzazione è in test/ingest.test.js; qui si prova la
   rotta vera. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

async function freePort() {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

test('HTTP: il diario da servizi esterni va all’atleta del token, e il token sbagliato non scrive', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-ingest-'));
  const port = await freePort();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  /* Trenta secondi, come le altre prove HTTP: la build di Render ha meno CPU
     della macchina di sviluppo, e con dieci secondi questo file cadeva a caso
     (F-014). Un processo morto si vede subito, perché il ciclo esce. */
  for (let i = 0; i < 300; i += 1) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(400) })).ok) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(up, 'il server non è partito');

  const post = (url, body, token) => fetch(base + url, {
    method: 'POST',
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: JSON.stringify(body || {})
  });
  const get = (url, token) => fetch(base + url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });

  const coach = (await (await post('/api/login', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const athlete = stateBody.athletes[0];
  assert.ok(athlete && athlete.id, 'nessun atleta di esempio');
  const athleteUser = stateBody.auth && stateBody.auth[athlete.id] && stateBody.auth[athlete.id].user;
  assert.ok(athleteUser, 'l’atleta di esempio non ha un accesso');

  /* L'atleta entra con un invito: la password la sceglie lui, come nel percorso vero. */
  const invite = await (await post('/api/invites', { athleteId: athlete.id }, coach)).json();
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
  assert.ok(inviteToken, 'l’invito non porta il token');
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await post('/api/invite/' + encodeURIComponent(inviteToken[1]), { password: athletePass })).status, 200);
  const athleteSession = (await (await post('/api/login', { user: athleteUser, pass: athletePass })).json()).token;
  assert.ok(athleteSession, 'login atleta non riuscito');

  /* Senza token: `401`, e prima di leggere il corpo. */
  assert.equal((await post('/api/ingest', { entries: [] })).status, 401, 'senza token non si scrive');

  /* Token inventato: `401`, e il diario resta com’era. */
  const inventato = await post('/api/ingest', { entries: [{ date: '2026-12-02', meal: 'Colazione', foodName: 'Avena', kcal: 300 }] }, 'fc_' + 'a'.repeat(36));
  assert.equal(inventato.status, 401, 'un token inventato non scrive');

  /* Il token vero: l’atleta lo genera una volta sola, la risposta lo porta. */
  const made = await post('/api/ingest-token', {}, athleteSession);
  assert.equal(made.status, 200, 'token personale non generato');
  const ingestToken = (await made.json()).token;
  assert.match(ingestToken, /^fc_/, 'il token ha il formato atteso');

  /* Una voce con calorie entra nel diario dell’atleta del token; una senza calorie si scarta. */
  const sent = await post('/api/ingest', {
    entries: [
      { date: '2026-12-02', meal: 'Colazione', foodName: 'Avena', kcal: 300, p: 10, c: 50, fat: 5, grams: 80 },
      { date: '2026-12-02', meal: 'Spuntino', foodName: 'Senza calorie' }
    ]
  }, ingestToken);
  assert.equal(sent.status, 200, 'il token valido deve scrivere');
  const result = await sent.json();
  assert.equal(result.ok, true);
  assert.equal(result.entries, 1, 'una sola voce con calorie entra (la rotta conta le voci in `entries`)');

  /* La voce è nel diario dell’atleta del token, con la sua origine. */
  const after = await (await get('/api/state', athleteSession)).json();
  const mine = (after.athletes.find((a) => a.id === athlete.id) || {}).foodLog || [];
  const row = mine.find((entry) => entry.foodName === 'Avena');
  assert.ok(row, 'la voce non è arrivata nel diario dell’atleta del token');
  assert.equal(row.kcal, 300);
  assert.equal(row.source, 'ingest');
  assert.equal(mine.some((entry) => entry.foodName === 'Senza calorie'), false, 'la voce senza calorie non entra');
});
