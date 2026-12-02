'use strict';
/* Il thread di un atleta è di coach, nutrizionisti e atleta: ognuno vede chi ha
   scritto e a chi, l'atleta sceglie a quale persona scrivere, e l'amministratore
   legge senza partecipare. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('HTTP: messaggi fra coach, nutrizionista e atleta (mai con l’amministratore)', { timeout: 60000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'messages-http-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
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
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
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
  const athlete = local.athletes[0];
  const athletePass = crypto.randomBytes(18).toString('hex');
  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(local.auth[athlete.id].user, athletePass);

  /* L'amministratore crea il nutrizionista: è la persona che entra nel thread. */
  const made = await request('POST', '/api/admin/staff', admin, {
    name: 'Anna Nutri', user: 'anna.nutri', role: 'nutrizionista'
  });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const nutritionistId = made.body.staff.id;
  const nutritionist = await login('anna.nutri', made.body.password);

  /* Il coach scrive all'atleta: il messaggio dice chi lo ha scritto. */
  const fromCoach = await request('POST', '/api/messages', coach, { athleteId: athlete.id, text: 'Come va la settimana?' });
  assert.equal(fromCoach.status, 200);
  assert.equal(fromCoach.body.message.authorName, 'Coach');
  assert.equal(fromCoach.body.message.authorRole, 'coach');
  assert.equal((await request('POST', '/api/messages', nutritionist, { athleteId: athlete.id, text: 'Colazione: 80 g di avena.' })).status, 200);

  /* Il nutrizionista vede la stessa conversazione e chi ha scritto cosa. */
  const thread = await request('GET', '/api/messages?athleteId=' + athlete.id, nutritionist);
  assert.equal(thread.status, 200);
  const authors = thread.body.messages.map(function (m) { return m.authorName; });
  assert.deepEqual(authors, ['Coach', 'Anna Nutri']);
  const roles = thread.body.counterparts.map(function (row) { return row.role; });
  assert.ok(roles.indexOf('nutrizionista') >= 0, 'il nutrizionista è nel thread');
  assert.ok(roles.indexOf('coach') >= 0, 'il coach è nel thread');

  /* L'atleta vede entrambi, sa a chi scrivere e la sua risposta arriva alla
     persona scelta invece che sempre al coach. */
  const mine = await request('GET', '/api/messages', athleteToken);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.messages.length, 2);
  assert.ok(mine.body.counterparts.some(function (row) { return row.id === nutritionistId; }));
  const reply = await request('POST', '/api/messages', athleteToken, {
    athleteId: athlete.id, text: 'Grazie Anna, provo domani.', to: nutritionistId
  });
  assert.equal(reply.status, 200);
  assert.equal(reply.body.message.toName, 'Anna Nutri');
  assert.equal((await request('POST', '/api/messages', athleteToken, { athleteId: athlete.id, text: 'x', to: 'st_inventato' })).status, 400);

  /* L'amministratore legge il thread e non vi scrive. */
  assert.equal((await request('GET', '/api/messages?athleteId=' + athlete.id, admin)).status, 200);
  const adminWrite = await request('POST', '/api/messages', admin, { athleteId: athlete.id, text: 'Sono l’amministratore' });
  assert.equal(adminWrite.status, 403);
  assert.equal(adminWrite.body.code, 'messages-no-admin');

  /* Il messaggio letto dall'atleta non resta «nuovo» per lo staff. */
  const read = await request('POST', '/api/messages/read', nutritionist, { athleteId: athlete.id });
  assert.equal(read.status, 200);
  assert.ok(read.body.changed >= 1, 'la risposta dell’atleta si segna letta');
});
