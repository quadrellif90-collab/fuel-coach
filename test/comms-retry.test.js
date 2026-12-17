'use strict';
/* Centro comunicazioni (NOT-06): lo staff trova l'errore di canale in un luogo
   e rimette in coda un invio fallito; la ripresa azzera i tentativi (al tetto
   di cinque) e consegna subito. Nessun canale esterno: solo app. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP Comunicazioni: invio fallito rimesso in coda e consegnato, errori di canale in un luogo', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'comms-retry-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, NODE_ENV: 'test', COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', FC_DISABLE_JOBS: '1' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; } }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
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
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token; }

  await start();
  /* Si spegne prima di toccare l'archivio: il lavoro periodico o un timer
     dell'audit del server acceso riscriverebbero lo stato in memoria sopra
     le modifiche, e la prova diventerebbe incerta. */
  await stop();
  const stateFile = path.join(directory, 'state.json');
  const local = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const athlete = local.athletes[0];
  const failedAt = Date.now() - 3600000;
  local.comms.queue.push({
    id: 'cq_prova', itemId: '', athleteId: athlete.id, text: 'Promemoria di prova', subject: 'Fuel Coach',
    channels: ['app'], status: 'failed', attempts: 5, nextAttemptAt: 0, quiet: null, created: failedAt,
    error: 'email: canale non configurato sul server'
  });
  local.comms.queue.push({
    id: 'cq_inviata', itemId: '', athleteId: athlete.id, text: 'Già inviata', subject: 'Fuel Coach',
    channels: ['app'], status: 'sent', attempts: 1, nextAttemptAt: 0, quiet: null, created: failedAt, sentAt: failedAt, error: ''
  });
  local.comms.log.push({
    id: 'lg_prova', itemId: '', athleteId: athlete.id, channel: 'email', ok: false,
    error: 'canale non configurato sul server', at: failedAt
  });
  fs.writeFileSync(stateFile, JSON.stringify(local));
  await start();
  const coach = await login('coach', coachPass);

  /* Lo staff legge gli errori di canale e le consegne in un solo posto. */
  const view = await request('GET', '/api/comms', coach);
  assert.equal(view.status, 200);
  assert.ok(view.body.log.some(function (row) { return row.id === 'lg_prova' && row.channel === 'email' && row.error; }), 'l’errore di canale si legge');
  const failed = view.body.queue.find(function (row) { return row.id === 'cq_prova'; });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.attempts, 5);

  /* Senza sessione non si riprova; l'atleta non scrive le comunicazioni. */
  assert.equal((await request('POST', '/api/comms/queue/retry', '', { id: 'cq_prova' })).status, 401);
  const athletePass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(local.auth[athlete.id].user, athletePass);
  assert.equal((await request('POST', '/api/comms/queue/retry', athleteToken, { id: 'cq_prova' })).status, 403);

  /* Una voce che non c'è, o già inviata, non si riprova. */
  assert.equal((await request('POST', '/api/comms/queue/retry', coach, { id: 'cq_inventato' })).status, 404);
  const notFailed = await request('POST', '/api/comms/queue/retry', coach, { id: 'cq_inviata' });
  assert.equal(notFailed.status, 409);
  assert.match(notFailed.body.error, /non è un invio fallito/);

  /* La ripresa azzera i tentativi, consegna subito e avvisa nell'app. */
  const retried = await request('POST', '/api/comms/queue/retry', coach, { id: 'cq_prova' });
  assert.equal(retried.status, 200, JSON.stringify(retried.body));
  assert.equal(retried.body.entry.status, 'sent');
  assert.equal(retried.body.entry.attempts, 1, 'i tentativi ripartono da uno');
  assert.equal(retried.body.entry.error, '');
  const notifs = await request('GET', '/api/notifications', athleteToken);
  assert.equal(notifs.status, 200);
  assert.ok(notifs.body.notifications.some(function (n) { return n.text === 'Promemoria di prova' && n.to === athlete.id; }),
    'l’avviso in-app esiste dopo la ripresa');

  /* Riprovare un invio già inviato non manda un secondo avviso. */
  assert.equal((await request('POST', '/api/comms/queue/retry', coach, { id: 'cq_prova' })).status, 409);
  const after = await request('GET', '/api/notifications', athleteToken);
  assert.equal(after.body.notifications.filter(function (n) { return n.text === 'Promemoria di prova'; }).length, 1);

  /* L'audit dice che la ripresa è stata fatta e che esito ha avuto. */
  const admin = await login('admin', adminPass);
  const auditLog = await request('GET', '/api/admin/audit?limit=50', admin);
  assert.equal(auditLog.status, 200);
  assert.ok(auditLog.body.entries.some(function (e) {
    return e.action === 'comms.retry' && e.meta && e.meta.status === 'sent';
  }), 'l’audit dice la ripresa e il suo esito');
  const finalView = await request('GET', '/api/comms', coach);
  assert.ok(finalView.body.queue.some(function (row) { return row.id === 'cq_prova' && row.status === 'sent'; }));
});

test('interfaccia: gli errori di canale e «Riprova» stanno nel centro comunicazioni', function () {
  const source = fs.readFileSync(path.join(__dirname, '..', 'extras-comms.js'), 'utf8');
  assert.match(source, /function errorsCard\(data\)/, 'la scheda degli errori di canale');
  assert.match(source, /<h2>Errori di invio<\/h2>/);
  assert.match(source, /data-cm-retry-queue="' \+ esc\(row\.id\) \+ '"/, 'il pulsante «Riprova» sulla voce fallita');
  assert.match(source, /'\/api\/comms\/queue\/retry'/);
  assert.match(source, /errorsCard\(cache\.data\)/, 'la scheda si disegna nel centro comunicazioni');
});
