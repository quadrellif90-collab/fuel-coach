'use strict';
/* Web Push lato HTTP: la sottoscrizione del browser si lega alla persona
   della sessione; la chiave privata VAPID e le sottoscrizioni restano sul
   server (non escono in /api/state); la revoca tocca solo le proprie e la
   sottoscrizione sopravvive al riavvio. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

function subscriptionFor(endpoint) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint: endpoint,
    expirationTime: null,
    keys: {
      p256dh: ecdh.getPublicKey(null, 'uncompressed').toString('base64url'),
      auth: crypto.randomBytes(16).toString('base64url')
    }
  };
}

test('HTTP Web Push: chiave pubblica, sottoscrizione legata alla persona e revoca che non tocca gli altri', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'push-http-'));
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
  const local = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  const athlete = local.athletes[0];
  assert.ok(local.pushKeys && local.pushKeys.publicKey, 'le chiavi VAPID nascono al primo avvio e stanno nell’archivio');
  assert.equal(local.pushKeys.privateKey.length, 43, 'la privata è di 32 byte in base64url');
  const athletePass = crypto.randomBytes(18).toString('hex');
  const coach = await login('coach', coachPass);
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(local.auth[athlete.id].user, athletePass);

  /* Senza sessione niente chiave. */
  assert.equal((await request('GET', '/api/push/key')).status, 401);

  const before = await request('GET', '/api/push/key', athleteToken);
  assert.equal(before.status, 200);
  assert.equal(before.body.key, local.pushKeys.publicKey, 'la chiave pubblica è quella dell’installazione');
  assert.equal(Buffer.from(before.body.key, 'base64url').length, 65);
  assert.equal(before.body.subscribed, false);

  /* Un indirizzo fuori dai servizi push noti non si sottoscrive. */
  const bad = await request('POST', '/api/push/subscribe', athleteToken, { subscription: subscriptionFor('https://evil.example/push') });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /indirizzo/);

  const athleteSub = subscriptionFor('https://fcm.googleapis.com/fcm/send/atleta-demo');
  assert.equal((await request('POST', '/api/push/subscribe', athleteToken, { subscription: athleteSub })).status, 200);
  assert.equal((await request('GET', '/api/push/key', athleteToken)).body.subscribed, true);

  /* Il coach ha la sua, e la revoca dell’uno non tocca l’altra. */
  const coachSub = subscriptionFor('https://updates.push.services.mozilla.com/wpush/v2/coach-demo');
  assert.equal((await request('GET', '/api/push/key', coach)).body.subscribed, false);
  assert.equal((await request('POST', '/api/push/subscribe', coach, { subscription: coachSub })).status, 200);
  const gone = await request('POST', '/api/push/unsubscribe', coach, { endpoint: coachSub.endpoint });
  assert.equal(gone.status, 200);
  assert.equal(gone.body.removed, 1);
  assert.equal((await request('GET', '/api/push/key', coach)).body.subscribed, false);
  assert.equal((await request('GET', '/api/push/key', athleteToken)).body.subscribed, true, 'la revoca del coach non tocca la sottoscrizione dell’atleta');

  /* Al browser non escono la chiave privata, le sottoscrizioni o le loro chiavi. */
  const clientState = JSON.stringify((await request('GET', '/api/state', athleteToken)).body);
  assert.ok(clientState.indexOf('p256dh') < 0, 'la chiave del browser resta sul server');
  assert.ok(clientState.indexOf('pushSubscriptions') < 0, 'le sottoscrizioni restano sul server');
  assert.ok(clientState.indexOf('pushKeys') < 0, 'le chiavi VAPID restano sul server');
  assert.ok(clientState.indexOf(local.pushKeys.privateKey) < 0, 'la chiave privata VAPID non esce verso il browser');

  /* La sottoscrizione sopravvive al riavvio: sta nell’archivio, non in memoria. */
  await stop();
  await start();
  const again = await login(local.auth[athlete.id].user, athletePass);
  assert.equal((await request('GET', '/api/push/key', again)).body.subscribed, true, 'la sottoscrizione sopravvive al riavvio');
  const cleared = await request('POST', '/api/push/unsubscribe', again, {});
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.removed, 1);
  assert.equal((await request('GET', '/api/push/key', again)).body.subscribed, false);
});
