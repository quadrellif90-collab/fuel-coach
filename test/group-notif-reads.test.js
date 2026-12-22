'use strict';
/* Esiti di lettura al coach: nel riquadro «Notifiche recenti» ogni invio a un
   gruppo mostra quanti atleti l'hanno letto e quanti no («2 di 5 letti»). Il
   conteggio si aggiorna quando gli atleti leggono e non cambia con le
   notifiche di altri invii. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function loadHelpers() {
  const start = source.indexOf('  function notifBatches(');
  const end = source.indexOf('  function renderGruppi(');
  assert.ok(start > 0 && end > start, 'mancano le funzioni degli esiti di lettura');
  const context = {};
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(typeof context.notifBatches, 'function');
  assert.equal(typeof context.notifReadText, 'function');
  return context;
}

function groupSend(created, group, text, reads) {
  return reads.map(function (read, index) {
    return {
      id: 'n_' + created + '_' + index, to: 'a' + (index + 1), kind: 'message',
      text: text, created: created, read: read, meta: { group: group, from: 'coach' }
    };
  });
}

test('ogni invio a un gruppo dice quanti l’hanno letto di quanti destinatari', function () {
  const helpers = loadHelpers();
  const first = groupSend(1000, 'g1', 'Avviso di gruppo', [true, false, true, false, false]);
  const batches = helpers.notifBatches(first);
  assert.equal(batches.length, 1, 'un solo invio');
  assert.equal(batches[0].count, 5, 'cinque destinatari');
  assert.equal(batches[0].read, 2, 'due hanno letto');
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 2 di 5 letti');
  assert.equal(helpers.notifBatches([]).length, 0, 'senza notifiche nessun invio');
});

test('le notifiche di altri invii non cambiano il conteggio', function () {
  const helpers = loadHelpers();
  const first = groupSend(1000, 'g1', 'Avviso di gruppo', [true, false, false]);
  const second = groupSend(2000, 'g1', 'Avviso di gruppo', [false, false]);
  const all = first.concat(second);
  let batches = helpers.notifBatches(all);
  assert.equal(batches.length, 2, 'due invii distinti');
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 1 di 3 letti');
  assert.equal(helpers.notifReadText(batches[1], batches[1].item), ' · 0 di 2 letti');
  /* Un atleta legge il secondo invio: il primo non cambia. */
  second[0].read = true;
  batches = helpers.notifBatches(all);
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 1 di 3 letti');
  assert.equal(helpers.notifReadText(batches[1], batches[1].item), ' · 1 di 2 letti');
  /* Stesso testo e stesso istante ma un altro gruppo: invio separato. */
  const otherGroup = groupSend(1000, 'g2', 'Avviso di gruppo', [true]);
  batches = helpers.notifBatches(first.concat(otherGroup));
  assert.equal(batches.length, 2, 'gruppi diversi restano invii diversi');
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 1 di 3 letti');
  assert.equal(helpers.notifReadText(batches[1], batches[1].item), ' · 1 di 1 letto');
});

test('un solo destinatario e le notifiche senza gruppo restano chiare', function () {
  const helpers = loadHelpers();
  const single = groupSend(1000, 'g1', 'Avviso singolo', [true]);
  let batches = helpers.notifBatches(single);
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 1 di 1 letto');
  single[0].read = false;
  batches = helpers.notifBatches(single);
  assert.equal(helpers.notifReadText(batches[0], batches[0].item), ' · 0 di 1 letto');
  const direct = [
    { id: 'd1', to: 'coach', kind: 'email', text: 'Email inviata: prova', created: 3000, read: true, meta: {} },
    { id: 'd2', to: 'coach', kind: 'message', text: 'Senza meta', created: 4000, read: false }
  ];
  const directBatches = helpers.notifBatches(direct);
  assert.equal(directBatches.length, 2);
  assert.equal(helpers.notifReadText(directBatches[0], directBatches[0].item), ' · letto');
  assert.equal(helpers.notifReadText(directBatches[1], directBatches[1].item), '');
});

test('HTTP: gli atleti che leggono aggiornano il conteggio del coach senza toccare gli altri invii', { timeout: 180000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-reads-'));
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
    TELEGRAM_BOT_USERNAME: '',
    TELEGRAM_WEBHOOK_SECRET: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_VERIFY_TOKEN: '',
    WHATSAPP_APP_SECRET: ''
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
      try {
        if (await waitReady(base)) return;
      } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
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
    let parsed;
    try { parsed = JSON.parse(text); } catch (_) { parsed = text; }
    return { status: response.status, body: parsed };
  }

  async function stateWithEtag(token, etag) {
    const response = await fetch(base + '/api/state', {
      headers: {
        'X-Requested-With': 'fuel-coach',
        Authorization: 'Bearer ' + token,
        ...(etag ? { 'If-None-Match': etag } : {})
      }
    });
    const text = await response.text();
    let parsed = null;
    if (text) { try { parsed = JSON.parse(text); } catch (_) { parsed = text; } }
    return { status: response.status, body: parsed, etag: response.headers.get('ETag') };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  function batchOf(notifications, groupId, text) {
    return (notifications || []).filter(function (n) {
      return n.meta && n.meta.group === groupId && n.text === text;
    });
  }

  await start();
  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  const archive = await request('GET', '/api/state', admin.token);
  assert.equal(archive.status, 200);
  const athleteA = archive.body.athletes[0];
  const athleteB = archive.body.athletes[1];
  const athleteC = archive.body.athletes[2];
  const passA = crypto.randomBytes(18).toString('hex');
  const setPass = await request('POST', '/api/code', admin.token, { id: athleteA.id, code: passA });
  assert.equal(setPass.status, 200, 'password atleta: ' + JSON.stringify(setPass.body));
  const sessionA = await login(archive.body.auth[athleteA.id].user, passA);

  async function makeGroup(name, ids) {
    const made = await request('POST', '/api/groups', coach.token, { name, ids });
    assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body));
    return made.body.group.id;
  }
  async function notify(groupId, text) {
    const sent = await request('POST', '/api/notify-group', coach.token, { groupId, text, channels: [] });
    assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body));
    return sent.body.notifications;
  }

  const groupOne = await makeGroup('Coppia', [athleteA.id, athleteB.id]);
  const firstBatch = await notify(groupOne, 'Avviso alla coppia');
  const groupOther = await makeGroup('Terzo', [athleteC.id]);
  const otherBatch = await notify(groupOther, 'Avviso al terzo');

  await t.test('prima che leggano, nessuno ha letto', async () => {
    const state = await stateWithEtag(coach.token);
    assert.equal(state.status, 200);
    const rows = batchOf(state.body.notifications, groupOne, 'Avviso alla coppia');
    assert.equal(rows.length, 2, 'un invio per ogni atleta del gruppo');
    assert.equal(rows.every(n => n.read === false), true, 'nessuno ha letto');
  });

  await t.test('quando un atleta legge, il coach vede uno di due letti', async () => {
    const before = await stateWithEtag(coach.token);
    const firstEtag = before.etag;
    assert.ok(firstEtag, 'manca l’etag dell’archivio');
    const target = firstBatch.find(n => n.to === athleteA.id);
    const read = await request('POST', '/api/notifications', sessionA.token, { id: target.id });
    assert.equal(read.status, 200, 'segna la notifica come letta');
    /* Il collegamento del coach rilegge l'archivio con If-None-Match: dopo la
       lettura il corpo cambia, quindi l'etag cambia e arriva lo stato nuovo. */
    const after = await stateWithEtag(coach.token, firstEtag);
    assert.equal(after.status, 200, 'la lettura dell’atleta arriva al coach');
    const rows = batchOf(after.body.notifications, groupOne, 'Avviso alla coppia');
    assert.equal(rows.length, 2);
    assert.equal(rows.filter(n => n.read).length, 1, 'uno di due ha letto');
    const otherRows = batchOf(after.body.notifications, groupOther, 'Avviso al terzo');
    assert.equal(otherRows.length, 1);
    assert.equal(otherRows.every(n => n.read === false), true, 'l’altro invio resta senza letture');
    assert.equal(otherBatch.length, 1);
  });

  await t.test('un altro invio non cambia il conteggio del primo', async () => {
    const secondBatch = await notify(groupOne, 'Secondo avviso alla coppia');
    assert.equal(secondBatch.length, 2);
    const state = await stateWithEtag(coach.token);
    const rows = batchOf(state.body.notifications, groupOne, 'Avviso alla coppia');
    assert.equal(rows.length, 2, 'il primo invio resta di due notifiche');
    assert.equal(rows.filter(n => n.read).length, 1, 'il primo invio resta a uno di due letti');
    const nextRows = batchOf(state.body.notifications, groupOne, 'Secondo avviso alla coppia');
    assert.equal(nextRows.length, 2, 'il secondo invio ha le sue due notifiche');
    assert.equal(nextRows.every(n => n.read === false), true, 'il secondo invio nasce senza letture');
  });
});

test('il riepilogo del coach usa il conteggio per invio', function () {
  assert.match(source, /function notifBatches\(list\) \{/, 'manca il raggruppamento per invio');
  assert.match(source, /if \(n\.read\) batches\[key\]\.read \+= 1;/, 'ogni invio conta chi l’ha letto');
  assert.match(source, /function notifReadText\(batch, n\) \{/, 'manca il testo dell’esito di lettura');
  assert.match(source, /function notifReadCount\(batch\) \{\s*\n\s*return batch\.read \+ ' di ' \+ batch\.count \+ \(batch\.count === 1 \? ' letto' : ' letti'\);/,
    'il numero dice quanti l’hanno letto di quanti destinatari');
  assert.match(source, /return ' · ' \+ notifReadCount\(batch\);/, 'il testo dell’esito usa lo stesso numero');
  assert.match(source, /var batchOrder = notifRecentBatches\(notifs, notifGroup\);/, 'il riquadro usa gli invii raggruppati e filtrati per gruppo');
  assert.match(source, /notifReadText\(batch, n\)/, 'ogni riga del riquadro mostra l’esito di lettura');
  assert.match(source, /var notifs = \(S\.notifications \|\| \[\]\)\.filter\(function \(n\) \{ return n\.kind === 'message' \|\| n\.kind === 'email'; \}\);/,
    'il riquadro legge le notifiche inviate');
});
