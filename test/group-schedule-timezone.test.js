'use strict';

/* F-073: l'ora scelta per un messaggio programmato è quella di Roma, non quella
   del processo. Il server di prova parte in UTC, come un container che non ha
   `TZ`; la programmazione per le 09:00 italiane deve valere le 09:00 italiane
   (07:00 o 08:00 UTC secondo l'ora legale) e non le 09:00 UTC. */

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

/* Le 09:00 italiane di domani, e l'istante che valgono: il fuso si ricava da
   Intl, non dal processo di prova (che è in UTC). */
function tomorrowAtNine() {
  const romeDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(Date.now() + 86400000));
  const wall = Date.parse(romeDay + 'T09:00:00Z');
  const offset = (at) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Rome', hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(new Date(at));
    const map = {};
    parts.forEach(function (p) { if (p.type !== 'literal') map[p.type] = p.value; });
    const hour = Number(map.hour) === 24 ? 0 : Number(map.hour);
    return Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hour, Number(map.minute), Number(map.second)) - at;
  };
  let at = wall - offset(wall);
  const fixed = offset(at);
  if (fixed !== offset(wall)) at = wall - fixed;
  return { date: romeDay, time: '09:00', at: at, utcWall: wall, offset: fixed };
}

test('HTTP: l’ora scelta è quella di Roma anche su un server in UTC', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-tz-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const cronSecret = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    /* Il server parte in UTC: se l'ora la decidesse il processo, le 09:00
       italiane diventerebbero le 09:00 UTC. */
    TZ: 'UTC',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    CRON_SECRET: cronSecret,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 900; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  async function request(method, url, token, body, extraHeaders) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(extraHeaders || {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.token;
  }
  async function tick() {
    const answer = await request('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cronSecret });
    assert.equal(answer.status, 200, 'giro periodico: ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.report || {};
  }

  const coach = await login('coach', coachPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const made = await request('POST', '/api/groups', coach, { name: 'Gruppo fuso QA', ids: [athleteA.id] });
  assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body).slice(0, 200));
  const groupId = made.body.group.id;

  const target = tomorrowAtNine();
  const planned = await request('POST', '/api/notify-group', coach, {
    groupId: groupId, text: 'Avviso ore nove italiane QA', kind: 'message', channels: [],
    scheduledDate: target.date, scheduledTime: target.time
  });
  assert.equal(planned.status, 200, 'programma: ' + JSON.stringify(planned.body).slice(0, 300));
  assert.equal(planned.body.scheduled, 1, 'il messaggio è programmato');

  const at = Number(planned.body.scheduledMessage.at);
  assert.equal(at, target.at, 'l’istante è quello delle 09:00 italiane');
  assert.notEqual(at, target.utcWall, 'non è l’istante delle 09:00 UTC: il fuso del processo non conta');
  assert.notEqual(target.offset, 0, 'la prova ha senso solo con uno scostamento da UTC');

  /* A Roma sono le 09:00 di quell'istante. */
  const shown = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(new Date(at));
  assert.equal(shown, target.date + ' ' + target.time, 'l’ora salvata è quella di Roma');

  /* Il giro prima di quell'ora non manda niente: il messaggio non è scaduto. */
  const early = await tick();
  assert.equal(early.scheduledMsgs || 0, 0, 'prima delle 09:00 italiane non parte');
  const still = (await request('GET', '/api/state', coach)).body;
  assert.equal((still.scheduledNotifs || []).length, 1, 'la programmazione resta');
});
