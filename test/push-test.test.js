'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const root = path.join(__dirname, '..');

function subscriptionFor(endpoint) {
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  return { endpoint, expirationTime: null, keys: {
    p256dh: ecdh.getPublicKey(null, 'uncompressed').toString('base64url'),
    auth: crypto.randomBytes(16).toString('base64url') } };
}

test('avviso di prova: senza sottoscrizione 409, con sottoscrizione invia e limita', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-pushtest-'));
  const port = portPick(), pass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', FC_DISABLE_JOBS: '1', DATA_DIR: dir,
    COACH_PASSWORD: pass, ADMIN_PASSWORD: pass, FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', RESEND_API_KEY: '', EMAIL_FROM: '', TELEGRAM_BOT_TOKEN: '', WHATSAPP_TOKEN: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const x = once(child, 'exit'); child.kill('SIGTERM'); await x; } }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if (await waitReady(base)) break; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
  async function req(method, url, token, body) {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  }
  let r = await req('POST', '/api/login', '', { user: 'coach', pass });
  const coach = r.body.token;
  r = await req('POST', '/api/push/test', coach, { delaySeconds: 0 });
  assert.equal(r.status, 409);
  r = await req('POST', '/api/push/subscribe', coach, { subscription: subscriptionFor('https://fcm.googleapis.com/fcm/send/prova-qa') });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await req('POST', '/api/push/test', coach, { delaySeconds: 0 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.subscriptions, 1);
  r = await req('POST', '/api/push/test', coach, { delaySeconds: 0 });
  assert.equal(r.status, 429, 'una prova al minuto');
  const state = (await req('GET', '/api/state', coach)).body;
  assert.ok(state.notifications.some(n => n.kind === 'test' && /Avviso di prova/.test(n.text)));
});
