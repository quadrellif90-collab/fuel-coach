'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const root = path.join(__dirname, '..');

test('HTTP promemoria non lettori: una volta, solo chi non ha letto, mai ritirati', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-reminder-'));
  const port = portPick(), pass = crypto.randomBytes(18).toString('hex'), cron = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), NODE_ENV: 'test', FC_DISABLE_JOBS: '1', DATA_DIR: dir,
    COACH_PASSWORD: pass, ADMIN_PASSWORD: pass, CRON_SECRET: cron,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    FC_GROUP_REMINDER_MINUTES: '0', FC_GROUP_REMINDER_FORCE: '1',
    SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', RESEND_API_KEY: '', EMAIL_FROM: '', TELEGRAM_BOT_TOKEN: '', WHATSAPP_TOKEN: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const d = once(child, 'exit'); child.kill('SIGTERM'); await d; } }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let i = 0; i < 300; i++) { try { if (await waitReady(base)) break; } catch (_) {} await new Promise(r => setTimeout(r, 100)); }
  async function req(method, url, token, body, headers) {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(headers || {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  }
  async function login(user) { const r = await req('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  const coach = await login('coach');
  const state = (await req('GET', '/api/state', coach)).body;
  const a = state.athletes[0], b = state.athletes[1];
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  const athlete = await login(state.auth[a.id].user);
  const made = await req('POST', '/api/groups', coach, { name: 'Gruppo promemoria QA', ids: [a.id, b.id] });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const groupId = made.body.group.id;
  let r = await req('POST', '/api/notify-group', coach, { groupId, text: 'Leggete il piano QA', kind: 'message', channels: [] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.sent, 2);
  /* A legge, B no: il promemoria va solo a B, una volta sola. */
  const mine = (await req('GET', '/api/notifications', athlete)).body.notifications.filter(n => n.text === 'Leggete il piano QA');
  assert.equal(mine.length, 1);
  r = await req('POST', '/api/notifications', athlete, { id: mine[0].id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await req('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cron });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.report.groupReminders, 1, JSON.stringify(r.body.report));
  let after = (await req('GET', '/api/state', coach)).body;
  let reminders = after.notifications.filter(n => n.kind === 'group-reminder');
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].to, b.id);
  assert.match(reminders[0].text, /Promemoria/);
  assert.ok(after.notifications.filter(n => n.text === 'Leggete il piano QA').every(n => n.meta.remindedAt));
  r = await req('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cron });
  assert.equal(r.body.report.groupReminders || 0, 0, 'niente secondo sollecito');
  /* Invio ritirato: nessun promemoria. */
  r = await req('POST', '/api/notify-group', coach, { groupId, text: 'Da ritirare QA', kind: 'message', channels: [] });
  assert.equal(r.status, 200);
  const created = r.body.notifications[0].created;
  r = await req('POST', '/api/notify-group/withdraw', coach, { groupId, created, text: 'Da ritirare QA' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await req('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cron });
  assert.equal(r.body.report.groupReminders || 0, 0, 'ritirato: nessun promemoria');
  after = (await req('GET', '/api/state', coach)).body;
  assert.equal(after.notifications.filter(n => n.kind === 'group-reminder').length, 1);
});

test('UI promemoria: le notifiche recenti dicono se il sollecito è partito', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /promemoria ai non lettori inviato/);
});
