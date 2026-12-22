'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const root = path.join(__dirname, '..');

test('HTTP piano collettivo: anteprima, eccezioni, conferma, isolamento', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-groupplan-'));
  const port = portPick(), pass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', FC_DISABLE_JOBS: '1', DATA_DIR: dir,
    COACH_PASSWORD: pass, ADMIN_PASSWORD: pass, FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', RESEND_API_KEY: '', EMAIL_FROM: '', TELEGRAM_BOT_TOKEN: '', WHATSAPP_TOKEN: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const d = once(child, 'exit'); child.kill('SIGTERM'); await d; } }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if (await waitReady(base)) break; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
  async function req(method, url, token, body) {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  }
  async function login(user) { const r = await req('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  const coach = await login('coach');
  const admin = await login('admin');
  const state = (await req('GET', '/api/state', coach)).body;
  const a = state.athletes[0], b = state.athletes[1], c = state.athletes[2];
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  const athlete = await login(state.auth[a.id].user);
  const made = await req('POST', '/api/groups', coach, { name: 'Gruppo piano QA', ids: [a.id, b.id] });
  const groupId = made.body.group.id;
  const scheme = state.schemes.find(s => s.id !== a.week[2]) || state.schemes[0];
  assert.equal((await req('POST', '/api/groups/plan', athlete, { groupId, index: 2, schemeId: scheme.id })).status, 403);
  assert.equal((await req('POST', '/api/groups/plan', coach, { groupId, index: 2, schemeId: scheme.id })).status, 403, 'la dieta non è del coach');
  let r = await req('POST', '/api/groups/plan', admin, { groupId, index: 2, schemeId: scheme.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.preview, true);
  assert.equal(r.body.rows.length, 2);
  let after = (await req('GET', '/api/state', coach)).body;
  assert.notEqual(after.athletes.find(x => x.id === a.id).week[2], scheme.id, 'anteprima non applica');
  r = await req('POST', '/api/groups/plan', admin, { groupId, index: 2, schemeId: scheme.id, confirm: true, excludeIds: [b.id] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.updated, 1);
  assert.equal(r.body.excluded, 1);
  after = (await req('GET', '/api/state', coach)).body;
  assert.equal(after.athletes.find(x => x.id === a.id).week[2], scheme.id);
  assert.notEqual(after.athletes.find(x => x.id === b.id).week[2], scheme.id, 'eccezione intatta');
  assert.equal(after.athletes.find(x => x.id === c.id).week[2], c.week[2], 'fuori gruppo intatto');
  assert.ok(after.notifications.some(n => n.to === a.id && /Piano di mercoledì aggiornato/.test(n.text)));
  assert.ok(!after.notifications.some(n => n.to === b.id && /Piano di mercoledì/.test(n.text)));
  assert.equal((await req('POST', '/api/groups/plan', admin, { groupId, index: 9, schemeId: scheme.id, confirm: true })).status, 400);
  assert.equal((await req('POST', '/api/groups/plan', admin, { groupId, index: 2, schemeId: 'nope', confirm: true })).status, 404);
  assert.equal((await req('POST', '/api/groups/plan', admin, { groupId, index: 2, schemeId: scheme.id, confirm: true, excludeIds: [a.id, b.id] })).status, 400);
});

test('UI piano collettivo: pulsante, anteprima ed eccezioni collegati', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /data-group-plan=/);
  assert.match(app, /function groupPlanModal/);
  assert.match(app, /Anteprima differenze/);
  assert.match(app, /data-group-plan-include/);
  assert.match(app, /\/api\/groups\/plan/);
});
