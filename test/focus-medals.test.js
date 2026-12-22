'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const P = require('../product.js');
const root = path.join(__dirname, '..');

test('focus e medaglie puri: dati veri, livelli, peso mancante dichiarato', () => {
  const a = { weight: 70, weeklyFocus: { key: 'diario', week: P.week('2026-12-22') },
    foodLog: Array.from({ length: 60 }, (_, i) => ({ date: P.days('2026-12-22', -(i % 10)), p: 130 })),
    hydration: [{ date: '2026-12-22', amount: 2100 }],
    log: [{ date: '2026-12-22', author: 'atleta' }],
    remainingAdjustments: [{ status: 'confirmed' }] };
  const f = P.focusProgress(a, '2026-12-22');
  assert.equal(f.chosen, 'diario');
  assert.ok(f.options.every(o => o.available && o.value != null));
  const noWeight = P.focusProgress({ foodLog: [] }, '2026-12-22');
  assert.equal(noWeight.options.find(o => o.key === 'proteine').available, false);
  const m = P.medals(a);
  assert.equal(m.find(x => x.key === 'pasti').tier, 'bronzo');
  assert.equal(m.find(x => x.key === 'adattamento').tier, 'bronzo');
  assert.equal(m.find(x => x.key === 'diario').value, 10);
});

test('HTTP: atleta sceglie il focus, staff no, payload con medaglie', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-focus-'));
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
  async function login(user) { const r = await req('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  const coach = await login('coach');
  const state = (await req('GET', '/api/state', coach)).body;
  const a = state.athletes[0];
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  const athlete = await login(state.auth[a.id].user);
  let r = await req('POST', '/api/product/focus', coach, { athleteId: a.id, key: 'diario' });
  assert.equal(r.status, 403);
  r = await req('POST', '/api/product/focus', athlete, { key: 'inventato' });
  assert.equal(r.status, 400);
  r = await req('POST', '/api/product/focus', athlete, { key: 'idratazione' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.focus.chosen, 'idratazione');
  assert.ok(Array.isArray(r.body.medals) && r.body.medals.length === 5);
});
