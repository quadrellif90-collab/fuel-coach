'use strict';
/* Collegamento guidato Telegram dal profilo: la rotta genera per l'atleta un
   codice monouso che scade dopo poco e restituisce il deep link al bot. Nessun
   bot vero: token e username sono di prova e l'indirizzo pubblico non c'è,
   quindi il webhook non si registra e nessun invio esce verso Telegram. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP telegram-link: codice monouso, scadenza breve e deep link del bot', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'telegram-link-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', TELEGRAM_WEBHOOK_SECRET: 'prova-segreto-telegram', TELEGRAM_BOT_TOKEN: 'bot-prova', TELEGRAM_BOT_USERNAME: 'fuel_coach_qa_bot', PUBLIC_BASE_URL: '', RENDER_EXTERNAL_URL: '' };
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
  const coach = await login('coach', coachPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];
  const athletePass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(state.auth[athlete.id].user, athletePass);

  const first = await request('POST', '/api/channels/telegram-link', athleteToken, {});
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.match(first.body.code, /^[0-9A-F]{8}$/, 'codice monouso di 8 caratteri esadecimali');
  assert.equal(first.body.botUsername, 'fuel_coach_qa_bot');
  assert.equal(first.body.deepLink, 'https://t.me/fuel_coach_qa_bot?start=' + first.body.code, 'il deep link porta il codice');
  assert.ok(Number(first.body.expiresInMinutes) > 0 && Number(first.body.expiresInMinutes) <= 15, 'scade dopo poco');

  const saved = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  const contact = saved.athletes.find(a => a.id === athlete.id).contact;
  assert.equal(contact.linkCode, first.body.code, 'il codice è legato a quell’atleta');
  const ttl = Number(contact.linkCodeExpiresAt) - Date.now();
  assert.ok(ttl > 14 * 60 * 1000 && ttl <= 15 * 60 * 1000 + 5000, 'la scadenza breve è salvata con il codice');

  /* Un'altra chiamata sostituisce il codice: quello vecchio non resta valido. */
  const second = await request('POST', '/api/channels/telegram-link', athleteToken, {});
  assert.equal(second.status, 200, JSON.stringify(second.body));
  const replaced = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8')).athletes.find(a => a.id === athlete.id).contact;
  assert.equal(replaced.linkCode, second.body.code, 'il nuovo codice sostituisce il precedente');
});
