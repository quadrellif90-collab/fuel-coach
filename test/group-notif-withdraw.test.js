'use strict';

/* Ritira le notifiche non lette di un invio: nel riquadro «Notifiche recenti»
   del coach un invio a un gruppo si può ritirare — toglie le sole notifiche
   non lette di quell'invio e dice quante ne ha tolte; quelle già lette
   restano, gli altri invii non si toccano, senza non lette da ritirare lo dice
   e il thread dei messaggi non cambia. */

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

test('HTTP: ritirare un invio toglie le sole notifiche non lette e lascia lette, altri invii e thread', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-withdraw-'));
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
    const set = await request('POST', '/api/code', admin, { id: athlete.id, code: pass });
    assert.equal(set.status, 200, 'password atleta: ' + JSON.stringify(set.body).slice(0, 200));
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
  async function notify(groupId, text) {
    const sent = await request('POST', '/api/notify-group', coach, { groupId, text, kind: 'message', channels: [] });
    assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body).slice(0, 200));
    return sent.body.notifications || [];
  }
  async function coachNotifs() {
    const answer = await request('GET', '/api/state', coach);
    assert.equal(answer.status, 200, 'archivio coach');
    return answer.body.notifications || [];
  }
  async function athleteNotifs(token) {
    const answer = await request('GET', '/api/notifications', token);
    assert.equal(answer.status, 200, 'avvisi atleta: ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.notifications || [];
  }
  async function threadOf(athlete) {
    const answer = await request('GET', '/api/messages?athleteId=' + encodeURIComponent(athlete.id), coach);
    assert.equal(answer.status, 200, 'thread: ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.messages || [];
  }
  function rowsOf(list, text) {
    return list.filter(function (n) { return n && n.text === text; });
  }

  const groupMain = await makeGroup('Terzetto QA', [athleteA.id, athleteB.id, athleteC.id]);
  const groupOther = await makeGroup('Coppia QA', [athleteA.id, athleteB.id]);

  const firstBatch = await notify(groupMain, 'Avviso da ritirare QA');
  assert.equal(firstBatch.length, 3, 'un invio per ogni atleta del gruppo');
  const otherBatch = await notify(groupOther, 'Avviso di un altro invio QA');
  assert.equal(otherBatch.length, 2);
  const allBatch = await notify(groupMain, 'Avviso tutto da ritirare QA');
  assert.equal(allBatch.length, 3);

  /* Un atleta del primo invio lo legge: quella notifica deve restare. */
  const readTarget = firstBatch.find(function (n) { return n.to === athleteA.id; });
  const read = await request('POST', '/api/notifications', tokenA, { id: readTarget.id });
  assert.equal(read.status, 200, 'segna letta: ' + JSON.stringify(read.body).slice(0, 200));
  const threadBeforeA = await threadOf(athleteA);
  const threadBeforeB = await threadOf(athleteB);

  /* 1. Ritirare toglie le sole non lette dell'invio scelto e dice quante. */
  const head = firstBatch[0];
  const withdrawn = await request('POST', '/api/notify-group/withdraw', coach, {
    groupId: head.meta.group, created: head.created, text: head.text
  });
  assert.equal(withdrawn.status, 200, 'ritira: ' + JSON.stringify(withdrawn.body).slice(0, 200));
  assert.equal(withdrawn.body.ok, true);
  assert.equal(withdrawn.body.removed, 2, 'ritirate le due non lette');

  let list = await coachNotifs();
  let left = rowsOf(list, 'Avviso da ritirare QA');
  assert.equal(left.length, 1, 'resta solo quella già letta');
  assert.equal(left[0].to, athleteA.id, 'resta quella di chi ha letto');
  assert.equal(left[0].read, true);
  assert.equal(rowsOf(list, 'Avviso di un altro invio QA').length, 2, 'l’altro invio non si tocca');
  assert.equal(rowsOf(list, 'Avviso di un altro invio QA').every(function (n) { return !n.read; }), true);
  assert.equal(rowsOf(list, 'Avviso tutto da ritirare QA').length, 3, 'il terzo invio non si tocca');

  /* Le notifiche tolte non arrivano più all'atleta; quella letta resta. */
  assert.equal(rowsOf(await athleteNotifs(tokenA), 'Avviso da ritirare QA').length, 1, 'chi ha letto la conserva');
  assert.equal(rowsOf(await athleteNotifs(tokenB), 'Avviso da ritirare QA').length, 0, 'chi non aveva letto non la ha più');
  assert.equal(rowsOf(await athleteNotifs(tokenC), 'Avviso da ritirare QA').length, 0);
  assert.equal(rowsOf(await athleteNotifs(tokenA), 'Avviso di un altro invio QA').length, 1, 'l’altro invio resta a chi doveva');
  assert.equal(rowsOf(await athleteNotifs(tokenB), 'Avviso di un altro invio QA').length, 1);

  /* Il thread dei messaggi non cambia. */
  assert.deepEqual(await threadOf(athleteA), threadBeforeA, 'il thread dell’atleta non cambia');
  assert.deepEqual(await threadOf(athleteB), threadBeforeB, 'il thread degli altri non cambia');

  /* L'archivio su disco ha già tolto le non lette. */
  const disk = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  const onDisk = rowsOf(disk.notifications || [], 'Avviso da ritirare QA');
  assert.equal(onDisk.length, 1, 'nell’archivio resta solo la letta');
  assert.equal(onDisk[0].read, true);

  /* 2. Senza non lette da ritirare lo dice: niente cambia. */
  const beforeAgain = JSON.stringify(await coachNotifs());
  const again = await request('POST', '/api/notify-group/withdraw', coach, {
    groupId: head.meta.group, created: head.created, text: head.text
  });
  assert.equal(again.status, 200, 'secondo ritiro: ' + JSON.stringify(again.body).slice(0, 200));
  assert.equal(again.body.ok, true);
  assert.equal(again.body.removed, 0, 'nessuna non letta da ritirare');
  assert.equal(JSON.stringify(await coachNotifs()), beforeAgain, 'un ritiro senza non lette non cambia niente');

  /* 3. Un invio con tutte le non lette si ritira per intero. */
  const allHead = allBatch[0];
  const allDone = await request('POST', '/api/notify-group/withdraw', coach, {
    groupId: allHead.meta.group, created: allHead.created, text: allHead.text
  });
  assert.equal(allDone.status, 200, 'ritira tutte: ' + JSON.stringify(allDone.body).slice(0, 200));
  assert.equal(allDone.body.removed, 3, 'ritirate tutte e tre');
  list = await coachNotifs();
  assert.equal(rowsOf(list, 'Avviso tutto da ritirare QA').length, 0, 'l’invio ritirato per intero sparisce');
  assert.equal(rowsOf(list, 'Avviso da ritirare QA').length, 1, 'la letta resta');
  assert.equal(rowsOf(list, 'Avviso di un altro invio QA').length, 2, 'l’altro invio resta');
  assert.equal(rowsOf(await athleteNotifs(tokenC), 'Avviso tutto da ritirare QA').length, 0);
  assert.deepEqual(await threadOf(athleteA), threadBeforeA, 'il thread resta dopo il ritiro intero');

  /* 4. Solo lo staff ritira; un invio non indicato risponde 400; un invio
     che non c'è non toglie niente. */
  assert.equal((await request('POST', '/api/notify-group/withdraw', tokenA, {
    groupId: head.meta.group, created: head.created, text: head.text
  })).status, 403, 'solo lo staff ritira');
  const missing = await request('POST', '/api/notify-group/withdraw', coach, {});
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /invio non indicato/);
  const partial = await request('POST', '/api/notify-group/withdraw', coach, { groupId: groupMain, text: 'Avviso di un altro invio QA' });
  assert.equal(partial.status, 400);
  const unknown = await request('POST', '/api/notify-group/withdraw', coach, {
    groupId: groupMain, created: 12345, text: 'Invio che non esiste QA'
  });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.removed, 0);
  assert.equal(rowsOf(await coachNotifs(), 'Avviso di un altro invio QA').length, 2, 'un invio che non c’è non tocca gli altri');
});

test('nel riquadro «Notifiche recenti» ogni invio a un gruppo ha «Ritira non lette»', function () {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(source, /function notifBatchKey\(n\) \{/, 'manca la chiave dell’invio, condivisa da raggruppamento e ritiro');
  assert.match(source, /var key = notifBatchKey\(n\);/, 'il raggruppamento usa la stessa chiave');
  assert.match(source, /data-notif-withdraw="' \+ esc\(batch\.key\) \+ '"/, 'ogni invio a un gruppo ha il pulsante per ritirare');
  assert.match(source, /Ritira non lette/, 'il pulsante dice cosa ritira');
  assert.match(source, /\(groupSend \? '<button type="button" class="btn ghost sm" data-notif-resend="[^]*?data-notif-withdraw=/, 'solo l’invio a un gruppo si ritira');
  assert.match(source, /function withdrawNotifBatch\(el\) \{/, 'manca il ritiro nel client');
  assert.match(source, /api\('POST', '\/api\/notify-group\/withdraw', \{/, 'il client chiama la rotta del ritiro');
  assert.match(source, /groupId: item\.meta\.group,\s*\n\s*created: item\.created,\s*\n\s*text: item\.text/, 'il client indica l’invio da ritirare');
  assert.match(source, /if \(!removed\) \{ toast\('Nessuna notifica non letta da ritirare'\); return; \}/, 'senza non lette lo dice');
  assert.match(source, /return !\(notifBatchKey\(n\) === key && !n\.read\);/, 'toglie dallo stato del client le sole non lette');
  assert.match(source, /toast\(removed === 1 \? '1 notifica non letta ritirata' : removed \+ ' notifiche non lette ritirate'\);/,
    'dice quante ne ha tolte');
  assert.match(source, /var notifWithdraw = t\.closest\('\[data-notif-withdraw\]'\);/, 'manca il tocco sul pulsante');
  assert.match(source, /withdrawNotifBatch\(notifWithdraw\);/, 'il tocco non ritira l’invio');
  assert.match(server, /pathname === '\/api\/notify-group\/withdraw' && req\.method === 'POST'/, 'manca la rotta del ritiro');
  assert.match(server, /return !\(wOfSend\(n\) && !n\.read\);/, 'il server toglie le sole non lette di quell’invio');
  assert.match(server, /if \(!wRemoved\.length\) return sendJson\(res, 200, \{ ok: true, removed: 0 \}\);/, 'senza non lette non salva niente');
  assert.match(server, /return sendJson\(res, 200, \{ ok: true, removed: wRemoved\.length \}\);/, 'il server dice quante ne ha tolte');
});
