'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const P = require('../product.js');
const root = path.join(__dirname, '..');

test('lampo puro: pasto dall’ora, chip preferiti+recenti con dose, come ieri', () => {
  assert.equal(P.mealForHour(8), 'Colazione');
  assert.equal(P.mealForHour(13), 'Pranzo');
  assert.equal(P.mealForHour(20), 'Cena');
  const a = { foodFavorites: ['f1'], foodLog: [
    { foodId: 'f2', grams: 80, date: '2026-12-21', meal: 'Pranzo', kcal: 200 },
    { foodId: 'f1', grams: 150, date: '2026-12-21', meal: 'Pranzo', kcal: 300 },
    { foodId: 'f2', grams: 90, date: '2026-12-20', meal: 'Cena', kcal: 220 }
  ] };
  const chips = P.quickChips(a, [{ id: 'f1', name: 'Pasta' }, { id: 'f2', name: 'Pollo' }]);
  assert.deepEqual(chips.map(c => [c.foodId, c.grams, c.favorite]), [['f1', 150, true], ['f2', 80, false]]);
  const y = P.yesterdayMeal(a, '2026-12-22', 'Pranzo');
  assert.deepEqual([y.date, y.entries, y.kcal], ['2026-12-21', 2, 500]);
  assert.equal(P.yesterdayMeal(a, '2026-12-22', 'Cena'), null);
});

test('HTTP: registrazione un tocco, mediana misurata e come ieri', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-quick-'));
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
  const a = state.athletes[0], food = state.foods.find(f => !P.quality(f).missing.length);
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  const athlete = await login(state.auth[a.id].user);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  const yesterday = P.days(today, -1);
  /* Ieri: due voci a pranzo. */
  for (let i = 0; i < 2; i++) {
    const r = await req('POST', '/api/product/diary', athlete, { clientId: 'quick-y-' + i + '-abcdefghij', date: yesterday, kind: 'food', foodId: food.id, grams: 100 + i * 50, meal: 'Pranzo' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
  }
  /* Come ieri: un tocco, tutto il pasto. */
  let r = await req('POST', '/api/product/diary', athlete, { clientId: 'quick-come-ieri-abcde', date: today, kind: 'food', meal: 'Pranzo', repeatDate: yesterday });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.foodLog.filter(x => x.date === today && x.meal === 'Pranzo').length, 2);
  /* Chip un tocco: mediana dei tempi server su 20 registrazioni. */
  const times = [];
  for (let i = 0; i < 20; i++) {
    const start = Date.now();
    r = await req('POST', '/api/product/diary', athlete, { clientId: 'quick-chip-' + i + '-abcdefgh', date: today, kind: 'food', foodId: food.id, grams: 100, meal: 'Cena' });
    times.push(Date.now() - start);
    assert.equal(r.status, 200);
  }
  times.sort((x, y) => x - y);
  const median = times[10];
  console.log('mediana registrazione lampo (server locale): ' + median + ' ms su 20');
  assert.ok(median < 30000, 'mediana sotto 30 secondi: ' + median + ' ms');
});
