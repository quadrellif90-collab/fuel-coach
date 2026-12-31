'use strict';

/* HTTP: il registro consegne è in sola lettura per lo staff, conserva solo
   data, canale, esito, motivo e destinatario breve, si filtra per canale ed
   esito e non modifica archivio, preferenze o code di invio. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };

test('la scheda Canali dello staff mostra il registro in sola lettura con filtri e stato vuoto', function () {
  const ui = read('extras-channels.js');
  assert.match(ui, /\/api\/channels\/deliveries/);
  assert.match(ui, /var isStaffViewer = who === 'coach' \|\| who === 'admin';/);
  assert.match(ui, /id="chanDeliveryChannel"/);
  assert.match(ui, /id="chanDeliveryOutcome"/);
  assert.match(ui, /Nessuna consegna registrata/);
  assert.match(ui, /Nessuna consegna con questi filtri/);
  assert.match(ui, /Sola lettura:/);
  assert.match(ui, /Motivo: /);
  assert.match(ui, /Destinatario: /);
  assert.match(ui, /data-act="x-deliveries-retry"/);
  assert.match(ui, /document\.addEventListener\('change'/);
  assert.match(read('server.js'), /channelsDeliveries/);
  assert.match(read('server.js'), /channels\.useDeliverySink/);
  assert.match(read('channels.js'), /function useDeliverySink/);
  assert.match(read('push.js'), /onResult/);
  assert.match(read('delivery-log.js'), /function listForClient/);
  assert.match(read('Dockerfile'), /delivery-log\.js/);
  assert.ok(JSON.parse(read('package.json')).scripts.check.includes('delivery-log.js'));
});

test('HTTP: registro consegne per canale ed esito, senza testo né dati di salute, in sola lettura', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-deliveries-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const env = {
    PATH: process.env.PATH,
    DATA_DIR: dir,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    EMAIL_VERIFIED: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: ''
  };
  let child = null;
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    const base = 'http://127.0.0.1:' + port;
    let up = false;
    for (let i = 0; i < 300; i += 1) {
      try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
      if (child.exitCode !== null) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    assert.ok(up, 'il server non è partito');
    return base;
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    child = null;
  }
  t.after(async function () {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  let base = await start();
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: Object.assign(
        { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
        token ? { Authorization: 'Bearer ' + token } : {}
      ),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, 'login ' + user + ': ' + JSON.stringify(result.body).slice(0, 160));
    return result.body.token;
  }
  async function athleteToken(athlete) {
    const state = await request('GET', '/api/state', coach);
    assert.equal(state.status, 200);
    const pass = crypto.randomBytes(15).toString('hex');
    assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: pass })).status, 200);
    return login(state.body.auth[athlete.id].user, pass);
  }

  let coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  let state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];
  let athleteSession = await athleteToken(athlete);

  assert.equal((await request('GET', '/api/channels/deliveries')).status, 401);
  assert.equal((await request('GET', '/api/channels/deliveries', athleteSession)).status, 403);
  const empty = await request('GET', '/api/channels/deliveries', coach);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.entries, []);
  assert.equal(empty.body.total, 0);
  assert.equal(empty.body.empty, true);
  assert.deepEqual(empty.body.channels.map(function (row) { return row.key; }), ['email', 'telegram', 'whatsapp', 'web_push']);
  assert.equal((await request('GET', '/api/channels/deliveries', admin)).status, 200);

  /* Il coach ha i recapiti per identificare i destinatari in forma breve. */
  const savedContact = await request('POST', '/api/channels/contact', coach, {
    email: 'coach.privato@esempio.test',
    whatsapp: '+39 333 1234567',
    telegramChatId: '424242',
    pref: { email: false, telegram: false, whatsapp: false, app: true }
  });
  assert.equal(savedContact.status, 200, JSON.stringify(savedContact.body));

  /* La prova senza canali configurati registra tre esiti non riusciti. */
  const proof = await request('POST', '/api/channels/test', coach, { channels: ['email', 'telegram', 'whatsapp'] });
  assert.equal(proof.status, 200);
  ['email', 'telegram', 'whatsapp'].forEach(function (channel) {
    assert.equal(proof.body.results[channel].ok, false);
  });

  const logged = await request('GET', '/api/channels/deliveries', coach);
  assert.equal(logged.status, 200);
  assert.equal(logged.body.entries.length, 3);
  assert.equal(logged.body.total, 3);
  assert.equal(logged.body.matched, 3);
  assert.equal(logged.body.empty, false);
  assert.deepEqual(logged.body.entries.map(function (row) { return row.channel; }).sort(), ['email', 'telegram', 'whatsapp']);
  logged.body.entries.forEach(function (row) {
    assert.equal(row.ok, false);
    assert.ok(row.error && row.error.length > 0, 'motivo dell’errore presente');
    assert.ok(row.outcomeLabel === 'Non riuscita');
    assert.ok(row.channelLabel);
    assert.ok(row.at > 0);
    assert.deepEqual(Object.keys(row).sort(), ['at', 'channel', 'channelLabel', 'error', 'id', 'ok', 'outcome', 'outcomeLabel', 'recipient']);
  });
  const allText = JSON.stringify(logged.body.entries);
  assert.ok(!allText.includes('coach.privato@esempio.test'), 'email completa non esposta');
  assert.ok(!allText.includes('393331234567'), 'numero completo non esposto');
  assert.ok(!allText.includes('424242'), 'chat id completo non esposto');
  assert.ok(!allText.includes('Prova di consegna'), 'testo del messaggio non conservato');
  assert.ok(logged.body.entries.some(function (row) { return row.recipient === 'c***@e***.test'; }));
  assert.ok(logged.body.entries.some(function (row) { return row.recipient === '…4567'; }));
  assert.ok(logged.body.entries.some(function (row) { return row.recipient === 'chat …4242'; }));

  /* Filtro per canale ed esito. */
  const onlyEmail = await request('GET', '/api/channels/deliveries?channel=email', coach);
  assert.equal(onlyEmail.status, 200);
  assert.equal(onlyEmail.body.entries.length, 1);
  assert.ok(onlyEmail.body.entries.every(function (row) { return row.channel === 'email'; }));
  const onlyOk = await request('GET', '/api/channels/deliveries?outcome=ok', coach);
  assert.equal(onlyOk.status, 200);
  assert.equal(onlyOk.body.entries.length, 0);
  assert.equal(onlyOk.body.total, 3);
  assert.equal(onlyOk.body.matched, 0);
  assert.equal(onlyOk.body.empty, true);
  const onlyFailed = await request('GET', '/api/channels/deliveries?outcome=failed', coach);
  assert.equal(onlyFailed.body.entries.length, 3);
  const combo = await request('GET', '/api/channels/deliveries?channel=whatsapp&outcome=failed', coach);
  assert.equal(combo.body.entries.length, 1);
  assert.equal(combo.body.entries[0].channel, 'whatsapp');
  assert.equal((await request('GET', '/api/channels/deliveries?channel=slack', coach)).status, 400);
  assert.equal((await request('GET', '/api/channels/deliveries?outcome=boh', coach)).status, 400);
  assert.equal((await request('POST', '/api/channels/deliveries', coach, {})).status, 405);

  /* Il registro è persistito; il riquadro in lettura non tocca archivio, preferenze o coda. */
  await new Promise(function (resolve) { setTimeout(resolve, 450); });
  const archivePath = path.join(dir, 'state.json');
  const before = JSON.parse(fs.readFileSync(archivePath, 'utf8'));
  assert.equal(before.deliveryLog.length, 3);
  assert.ok(!JSON.stringify(before.deliveryLog).includes('Prova di consegna'));
  const snapshot = JSON.stringify({
    coachProfile: before.coachProfile,
    comms: before.comms,
    deliveryLog: before.deliveryLog
  });
  const clientState = await request('GET', '/api/state', coach);
  assert.equal(JSON.stringify(clientState.body).includes('deliveryLog'), false);
  await request('GET', '/api/channels/deliveries', coach);
  await request('GET', '/api/channels/deliveries?channel=telegram&outcome=failed', admin);
  await new Promise(function (resolve) { setTimeout(resolve, 150); });
  const after = JSON.parse(fs.readFileSync(archivePath, 'utf8'));
  assert.equal(JSON.stringify({
    coachProfile: after.coachProfile,
    comms: after.comms,
    deliveryLog: after.deliveryLog
  }), snapshot, 'la lettura e i filtri non modificano l’archivio');

  /* Un esito Web Push già in archivio compare, si filtra e resta senza testo. */
  await stop();
  const archived = JSON.parse(fs.readFileSync(archivePath, 'utf8'));
  const now = Date.now();
  archived.deliveryLog.push(
    { id: 'dl_push_ok', at: now + 10, channel: 'web_push', ok: true, error: '', recipient: 'a_01' },
    { id: 'dl_push_failed', at: now + 20, channel: 'web_push', ok: false, error: 'Push HTTP 410', recipient: 'st_1' }
  );
  fs.writeFileSync(archivePath, JSON.stringify(archived));
  base = await start();
  coach = await login('coach', coachPass);

  const logAll = await request('GET', '/api/channels/deliveries', coach);
  assert.equal(logAll.status, 200);
  assert.equal(logAll.body.total, 5);
  assert.equal(logAll.body.entries.length, 5);
  assert.equal(logAll.body.entries[0].id, 'dl_push_failed', 'la più recente in cima');
  assert.equal(logAll.body.entries[0].channel, 'web_push');
  assert.equal(logAll.body.entries[0].channelLabel, 'Web Push');
  assert.equal(logAll.body.entries[0].outcomeLabel, 'Non riuscita');
  assert.equal(logAll.body.entries[0].recipient, 'st_1');
  assert.equal(logAll.body.entries[0].error, 'Push HTTP 410');
  const pushOk = await request('GET', '/api/channels/deliveries?channel=web_push&outcome=ok', coach);
  assert.equal(pushOk.status, 200);
  assert.equal(pushOk.body.entries.length, 1);
  assert.equal(pushOk.body.entries[0].id, 'dl_push_ok');
  assert.equal(pushOk.body.entries[0].recipient, 'a_01');
  const failedAll = await request('GET', '/api/channels/deliveries?outcome=failed', coach);
  assert.equal(failedAll.body.entries.length, 4);
});
