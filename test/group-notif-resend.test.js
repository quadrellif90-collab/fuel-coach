'use strict';

/* Reinvia lo stesso messaggio al gruppo: da «Notifiche recenti» il coach
   conferma e parte un nuovo invio con testo, tipo e canali già scelti, ai
   membri attuali del gruppo; il vecchio invio e i suoi esiti di lettura
   restano com'erano. */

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

test('HTTP: il reinvio crea un nuovo invio uguale ai membri attuali e lascia il vecchio', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-resend-'));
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

  const pass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', admin, { id: athleteA.id, code: pass })).status, 200);
  const tokenA = await login(state.auth[athleteA.id].user, pass);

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

  const groupId = await makeGroup('Coppia reinvio QA', [athleteA.id, athleteB.id]);
  const sent = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Avviso da reinviare QA', kind: 'email', channels: ['email', 'telegram']
  });
  assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body).slice(0, 200));
  const original = sent.body.notifications || [];
  assert.equal(original.length, 2, 'un invio per ogni atleta del gruppo');
  assert.deepEqual(original[0].meta.channels, ['email', 'telegram'],
    'i canali scelti restano registrati nell’invio');

  /* Un atleta legge il vecchio invio: il suo esito deve restare. */
  const readTarget = original.find(function (n) { return n.to === athleteA.id; });
  assert.equal((await request('POST', '/api/notifications', tokenA, { id: readTarget.id })).status, 200);

  /* Il gruppo cresce: il reinvio va ai membri attuali, non ai vecchi. */
  const grown = await request('PUT', '/api/groups', coach,
    { id: groupId, ids: [athleteA.id, athleteB.id, athleteC.id] });
  assert.equal(grown.status, 200, 'allarga gruppo: ' + JSON.stringify(grown.body).slice(0, 200));

  const head = original[0];
  const resent = await request('POST', '/api/notify-group/resend', coach, {
    groupId: head.meta.group, created: head.created, text: head.text,
    channels: ['whatsapp']
  });
  assert.equal(resent.status, 200, 'reinvia: ' + JSON.stringify(resent.body).slice(0, 200));
  assert.equal(resent.body.ok, true);
  assert.equal(resent.body.sent, 3, 'reinvio ai tre membri attuali');
  assert.deepEqual(resent.body.channels, ['email', 'telegram'],
    'canali dell’invio originale, non quelli indicati dal client');
  const fresh = resent.body.notifications || [];
  assert.equal(fresh.length, 3);
  assert.ok(fresh.every(function (n) { return n.kind === 'email' && !n.read; }),
    'stesso tipo, tutte da leggere');
  assert.ok(fresh.every(function (n) {
    return n.meta.group === groupId && n.meta.channels.join() === 'email,telegram';
  }), 'stesso gruppo e stessi canali registrati');
  assert.ok(fresh.some(function (n) { return n.to === athleteC.id; }),
    'anche il nuovo membro riceve il reinvio');

  /* Il vecchio invio resta con i suoi esiti; il nuovo è un invio a parte. */
  const list = rowsOf(await coachNotifs(), 'Avviso da reinviare QA');
  assert.equal(list.length, 5, 'vecchio invio più reinvio');
  const oldRows = list.filter(function (n) { return String(n.created) === String(head.created); });
  assert.equal(oldRows.length, 2, 'il vecchio invio non cambia destinatari');
  assert.equal(oldRows.filter(function (n) { return n.read; }).length, 1,
    'chi aveva letto resta letto nel vecchio invio');
  const newRows = list.filter(function (n) { return String(n.created) !== String(head.created); });
  assert.equal(newRows.length, 3, 'il reinvio è un invio separato');
  assert.ok(newRows.every(function (n) { return !n.read; }), 'il reinvio parte da leggere per tutti');

  /* Solo lo staff reinvia; invio non indicato 400, invio assente 404. */
  assert.equal((await request('POST', '/api/notify-group/resend', tokenA, {
    groupId: head.meta.group, created: head.created, text: head.text
  })).status, 403, 'solo lo staff reinvia');
  const missing = await request('POST', '/api/notify-group/resend', coach, {});
  assert.equal(missing.status, 400);
  assert.match(missing.body.error, /invio non indicato/);
  const unknown = await request('POST', '/api/notify-group/resend', coach, {
    groupId, created: 12345, text: 'Invio che non esiste QA'
  });
  assert.equal(unknown.status, 404);
  assert.match(unknown.body.error, /invio non trovato/);
  assert.equal(rowsOf(await coachNotifs(), 'Avviso da reinviare QA').length, 5,
    'un reinvio rifiutato non crea niente');

  /* Gruppo eliminato: il reinvio non parte. */
  const goneId = await makeGroup('Gruppo da eliminare QA', [athleteA.id]);
  const goneSent = await request('POST', '/api/notify-group', coach, {
    groupId: goneId, text: 'Avviso gruppo sparito QA', kind: 'message', channels: []
  });
  assert.equal(goneSent.status, 200);
  const goneHead = (goneSent.body.notifications || [])[0];
  assert.deepEqual(goneHead.meta.channels, [], 'solo app resta registrato come nessun canale esterno');
  assert.equal((await request('DELETE', '/api/groups', coach, { id: goneId })).status, 200);
  const goneResent = await request('POST', '/api/notify-group/resend', coach, {
    groupId: goneHead.meta.group, created: goneHead.created, text: goneHead.text
  });
  assert.equal(goneResent.status, 404);
  assert.match(goneResent.body.error, /gruppo non trovato/);
});

test('in «Notifiche recenti» ogni invio a un gruppo ha «Reinvia» con conferma', function () {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(source, /data-notif-resend="' \+ esc\(batch\.key\) \+ '">Reinvia<\/button>/,
    'ogni invio a un gruppo ha il pulsante per reinviare');
  assert.match(source, /function resendNotifModal\(key\) \{/, 'manca la conferma del reinvio');
  assert.match(source, /Il vecchio invio e i suoi esiti di lettura restano\./,
    'la conferma dice che il vecchio invio resta');
  assert.match(source, /canali: ' \+\s*\n?\s*esc\(notifChannelsLabel\(batch\)\)/,
    'la conferma mostra i canali già scelti');
  assert.match(source, /canali esterni non registrati per questo invio/,
    'per gli invii vecchi si dice che i canali esterni non sono noti');
  assert.match(source, /data-notif-resend-confirm="' \+ esc\(batch\.key\) \+ '">Reinvia ora<\/button>/,
    'la conferma ha il pulsante di reinvio');
  assert.match(source, /api\('POST', '\/api\/notify-group\/resend', \{/,
    'il client chiama la rotta del reinvio');
  assert.match(source, /toast\('Messaggio reinviato a ' \+ \(r\.sent \|\| 0\) \+ ' atleti' \+ extra\);/,
    'dice a quanti atleti è stato reinviato');
  assert.match(source, /var notifResend = t\.closest\('\[data-notif-resend\]'\);/,
    'manca il tocco sul pulsante');
  assert.match(server, /pathname === '\/api\/notify-group\/resend' && req\.method === 'POST'/,
    'manca la rotta del reinvio');
  assert.match(server, /channels: groupChannelsChosen\(item\.channels, item\.kind\)/,
    'anche gli invii programmati registrano i canali scelti');
  assert.match(server, /if \(!sOriginal\) return sendJson\(res, 404, \{ error: 'invio non trovato' \}\);/,
    'un invio assente non reinvia niente');
});
