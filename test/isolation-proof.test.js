'use strict';
/* Prova di isolamento per cliente/atleta: un atleta non legge né scrive
   i dati di un altro attraverso le rotte principali. È la prova che il
   modello a installazione dedicata richiede prima del pilota. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const root = path.join(__dirname, '..');

test('isolamento: atleta A non accede ai dati di atleta B', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-iso-'));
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
    const text = await r.text();
    let json = {}; try { json = JSON.parse(text); } catch (_) {}
    return { status: r.status, body: json, text };
  }
  async function login(user) { const r = await req('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  const coach = await login('coach');
  const state = (await req('GET', '/api/state', coach)).body;
  const [a, b] = state.athletes;
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  await req('POST', '/api/code', coach, { id: b.id, code: pass });
  const athleteA = await login(state.auth[a.id].user);

  const attempts = [
    ['GET', '/api/product?athleteId=' + b.id, null],
    ['GET', '/api/product/operational-day?athleteId=' + b.id, null],
    ['POST', '/api/product/remaining-meals', { action: 'confirm', date: '2026-12-22', athleteId: b.id }],
    ['POST', '/api/product/focus', { key: 'diario', athleteId: b.id }],
    ['GET', '/api/product/pilot', null],
    ['GET', '/api/product/attention', null],
    ['GET', '/api/groups/shopping?groupId=x', null],
    ['POST', '/api/groups/plan', { day: 0, schemeId: 'x', confirm: true }]
  ];
  for (const [method, url, body] of attempts) {
    const r = await req(method, url, athleteA, body);
    assert.ok([400, 403, 404, 405].includes(r.status), method + ' ' + url + ' → ' + r.status);
    assert.ok(!r.text.includes(b.name) || r.status !== 200, 'nessun dato di B in ' + url);
  }
  /* Lo stato visto dall'atleta non contiene gli altri atleti. */
  const mine = await req('GET', '/api/state', athleteA);
  assert.equal(mine.status, 200);
  const seen = (mine.body.athletes || []).map(x => x.id);
  assert.ok(!seen.includes(b.id), 'stato atleta senza altri atleti: ' + seen.join(','));
  /* Pilota: metriche aggregate solo staff, con ritenzione dichiarata. */
  const pilot = await req('GET', '/api/product/pilot', coach);
  assert.equal(pilot.status, 200);
  assert.ok('activeRate' in pilot.body && 'diaryDaysMedian' in pilot.body && 'adaptedDays' in pilot.body);
});
