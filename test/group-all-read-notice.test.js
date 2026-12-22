'use strict';

/* Avviso al coach quando tutti hanno letto: quando l'ultimo atleta legge un
   invio a un gruppo nasce un solo avviso per il coach, con il tocco che apre
   «Chi ha letto l'invio»; niente per gli invii ritirati né per i programmati
   non partiti. */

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

test('HTTP: l’ultimo atleta che legge fa nascere un solo avviso per il coach', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-all-read-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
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

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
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

  await start();
  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  const athleteC = state.athletes[2];
  assert.ok(athleteA && athleteB && athleteC, 'servono tre atleti di esempio');

  async function athleteSession(athlete) {
    const pass = crypto.randomBytes(18).toString('hex');
    assert.equal((await request('POST', '/api/code', admin, { id: athlete.id, code: pass })).status, 200);
    return login(state.auth[athlete.id].user, pass);
  }
  const tokenA = await athleteSession(athleteA);
  const tokenB = await athleteSession(athleteB);
  const tokenC = await athleteSession(athleteC);

  async function makeGroup(name, ids) {
    const made = await request('POST', '/api/groups', coach, { name, ids });
    assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body).slice(0, 200));
    return made.body.group.id;
  }
  async function coachNotifs() {
    const answer = await request('GET', '/api/state', coach);
    assert.equal(answer.status, 200, 'archivio coach');
    return answer.body.notifications || [];
  }
  function rowsOf(list, text) {
    return list.filter(function (n) { return n && n.text === text; });
  }

  async function notify(groupId, text) {
    const sent = await request('POST', '/api/notify-group', coach,
      { groupId, text, kind: 'message', channels: [] });
    assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body).slice(0, 200));
    return sent.body.notifications || [];
  }
  async function notices() {
    return (await coachNotifs()).filter(function (n) { return n.kind === 'group-read' && n.to === 'coach'; });
  }
  async function readOne(token, batch, athlete) {
    const target = batch.find(function (n) { return n.to === athlete.id; });
    assert.ok(target, 'notifica per ' + athlete.id);
    const answer = await request('POST', '/api/notifications', token, { id: target.id });
    assert.equal(answer.status, 200, 'segna letta: ' + JSON.stringify(answer.body).slice(0, 200));
  }

  const groupId = await makeGroup('Terzetto letture QA', [athleteA.id, athleteB.id, athleteC.id]);
  const batch = await notify(groupId, 'Avviso letto da tutti QA');
  assert.equal(batch.length, 3);
  assert.equal((await notices()).length, 0, 'nessun avviso prima delle letture');

  await readOne(tokenA, batch, athleteA);
  assert.equal((await notices()).length, 0, 'un lettore su tre non basta');
  await readOne(tokenB, batch, athleteB);
  assert.equal((await notices()).length, 0, 'due lettori su tre non bastano');
  await readOne(tokenC, batch, athleteC);
  let list = await notices();
  assert.equal(list.length, 1, 'l’ultimo lettore fa nascere l’avviso');
  assert.match(list[0].text, /Tutti hanno letto «Avviso letto da tutti QA» · Terzetto letture QA/);
  assert.equal(list[0].meta.group, groupId);
  assert.equal(String(list[0].meta.batchCreated), String(batch[0].created));
  assert.equal(list[0].meta.batchText, 'Avviso letto da tutti QA');
  assert.equal(list[0].read, false, 'l’avviso nasce da leggere per il coach');

  /* Rileggere non crea un secondo avviso: una volta per invio. */
  await readOne(tokenC, batch, athleteC);
  assert.equal((await notices()).length, 1, 'nessun doppione alla rilettura');

  /* «Segna tutte come lette» completa un secondo invio e avvisa una volta. */
  const second = await notify(groupId, 'Secondo avviso letto QA');
  await readOne(tokenA, second, athleteA);
  await readOne(tokenB, second, athleteB);
  assert.equal((await notices()).length, 1, 'il secondo invio non è ancora completo');
  const all = await request('POST', '/api/notifications', tokenC, { all: true });
  assert.equal(all.status, 200);
  list = await notices();
  assert.equal(list.length, 2, 'anche «segna tutte» fa nascere l’avviso');
  assert.match(list[1].text, /Secondo avviso letto QA/);

  /* Invio ritirato: le non lette spariscono e nessun avviso nasce. */
  const withdrawnBatch = await notify(groupId, 'Avviso ritirato QA');
  await readOne(tokenA, withdrawnBatch, athleteA);
  const withdrawn = await request('POST', '/api/notify-group/withdraw', coach, {
    groupId, created: withdrawnBatch[0].created, text: withdrawnBatch[0].text
  });
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.body.removed, 2, 'ritirate le due non lette');
  assert.equal((await notices()).length, 2, 'nessun avviso per l’invio ritirato');
  const kept = rowsOf(await coachNotifs(), 'Avviso ritirato QA');
  assert.equal(kept.length, 1, 'resta solo la letta');
  assert.equal(kept[0].meta.withdrawn, true, 'la letta porta il segno del ritiro');
  await readOne(tokenA, withdrawnBatch, athleteA);
  assert.equal((await notices()).length, 2, 'il ritirato non avvisa nemmeno dopo');

  /* Programmato non partito: nessuna notifica, nessun avviso. */
  const tomorrow = new Date(Date.now() + 86400000);
  const dateStr = tomorrow.getFullYear() + '-' +
    String(tomorrow.getMonth() + 1).padStart(2, '0') + '-' +
    String(tomorrow.getDate()).padStart(2, '0');
  const planned = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Avviso programmato QA', kind: 'message', channels: [],
    scheduledDate: dateStr, scheduledTime: '09:00'
  });
  assert.equal(planned.status, 200, 'programma: ' + JSON.stringify(planned.body).slice(0, 200));
  assert.equal(planned.body.scheduled, 1);
  assert.equal(rowsOf(await coachNotifs(), 'Avviso programmato QA').length, 0,
    'il programmato non ha ancora notifiche');
  assert.equal((await notices()).length, 2, 'nessun avviso per il programmato non partito');
  const cancelled = await request('POST', '/api/notify-group/cancel', coach,
    { id: planned.body.scheduledMessage.id });
  assert.equal(cancelled.status, 200);
});

test('in Gruppi gli avvisi «tutti hanno letto» si toccano e aprono l’invio', function () {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(source, /<h2>Avvisi letture<\/h2>/, 'manca la scheda degli avvisi');
  assert.match(source, /n\.kind === 'group-read' && n\.to === 'coach'/,
    'la scheda mostra gli avvisi per il coach');
  assert.match(source, /data-group-read-notice="' \+ esc\(n\.id\) \+ '"/,
    'ogni avviso si tocca');
  assert.match(source, /var groupReadNotice = t\.closest\('\[data-group-read-notice\]'\);/,
    'manca il tocco sull’avviso');
  assert.match(source, /openNotifBatch\(noticeKey\);/,
    'il tocco apre «Chi ha letto l’invio»');
  assert.match(server, /function groupAllReadNotices\(changed\) \{/,
    'manca la creazione dell’avviso sul server');
  assert.match(server, /pushNotificationTo\('group-read', 'coach', text, \{/,
    'l’avviso va al coach');
  assert.match(server, /if \(batch\.some\(function \(n\) \{ return n\.meta && n\.meta\.withdrawn; \}\)\) return;/,
    'gli invii ritirati non avvisano');
  assert.match(server, /Object\.assign\(\{\}, n\.meta, \{ withdrawn: true \}\)/,
    'il ritiro segna le lette che restano');
});
