'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const activityLoad = require('../activity-load.js');
const root = path.join(__dirname, '..');

test('classificazione seduta: durata, TSS, intensità, gara; mai abbassare', () => {
  const d = '2026-12-22';
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 30 }], d).load, 'leggero');
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 70 }], d).load, 'moderato');
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 40, load: 120 }], d).load, 'intenso');
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 200 }], d).load, 'molto');
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 60, name: 'Gara sociale' }], d).load, 'gara');
  assert.equal(activityLoad.classifyDay([{ date: d, duration: 50, calories: 800 }], d).load, 'moderato');
  assert.equal(activityLoad.classifyDay([{ date: '2026-12-21', duration: 200 }], d), null);
  assert.equal(activityLoad.autoLoadDecision('intenso', { load: 'leggero' }).apply, false);
  assert.equal(activityLoad.autoLoadDecision('leggero', { load: 'intenso' }).apply, true);
});

test('HTTP: attività sincronizzata di oggi alza il carico e attiva la proposta', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-autoload-'));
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
  /* Un atleta senza settimana assegnata parte da «riposo» in qualunque giorno:
     il primo atleta, di venerdì e sabato, ha già «molto» e non alzerebbe il
     carico (F-076). */
  const a = state.athletes.find(x => Array.isArray(x.week) && x.week.length === 0) || state.athletes[0];
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  const athlete = await login(state.auth[a.id].user);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  const csv = 'date,type,name,duration,distance\n' + today + ',Ride,Lungo sincronizzato QA,200,90';
  let r = await req('POST', '/api/upload-activity', athlete, { name: 'lungo.csv', content: csv });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const after = (await req('GET', '/api/state', coach)).body;
  const me = after.athletes.find(x => x.id === a.id);
  const index = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  assert.equal(me.dayLoad[index], 'molto', JSON.stringify(me.dayLoad));
  assert.ok((me.sessionChanges || []).some(x => x.date === today && x.to === 'molto' && /sincronizzazione/.test(x.by)));
  assert.ok(after.notifications.some(n => n.to === a.id && /carico da/.test(n.text)));
  r = await req('GET', '/api/product/operational-day', athlete);
  assert.equal(r.status, 200);
  assert.equal(r.body.day.load, 'molto');
  assert.ok(r.body.day.sessionChange);
});
