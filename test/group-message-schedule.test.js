'use strict';

/* Messaggio di gruppo programmato: nel riquadro si sceglie data e ora di
   invio, il messaggio resta in attesa e parte da solo a quell'ora — solo
   allora nascono le notifiche e compare tra le notifiche recenti. Prima
   dell'invio si può annullare: sparisce senza lasciare notifiche. Senza data
   parte subito, come prima. */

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

function romeAt(offsetMinutes) {
  const at = new Date(Date.now() + Number(offsetMinutes || 0) * 60000);
  const text = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Rome',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(at);
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

test('HTTP: il messaggio di gruppo programmato parte da solo all’ora scelta e si annulla senza notifiche', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-schedule-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const cronSecret = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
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

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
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
    assert.equal(answer.status, 200, 'giro periodico: ' + JSON.stringify(answer.body).slice(0, 300));
    return answer.body.report || {};
  }

  await start();
  let coach = await login('coach', coachPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes && state.athletes[0];
  const athleteB = state.athletes && state.athletes[1];
  assert.ok(athleteA && athleteB, 'servono due atleti di esempio');
  const athleteUser = state.auth && state.auth[athleteA.id] && state.auth[athleteA.id].user;
  assert.ok(athleteUser, 'l’atleta di esempio non ha un accesso');

  /* L’atleta entra con la password scelta dall’amministratore, come nel
     percorso vero. */
  const admin = await login('admin', adminPass);
  const passA = crypto.randomBytes(18).toString('hex');
  const code = await request('POST', '/api/code', admin, { id: athleteA.id, code: passA });
  assert.equal(code.status, 200, 'password atleta: ' + JSON.stringify(code.body).slice(0, 200));
  let athleteToken = await login(athleteUser, passA);

  const made = await request('POST', '/api/groups', coach, { name: 'Gruppo QA', ids: [athleteA.id, athleteB.id] });
  assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body).slice(0, 200));
  const groupId = made.body.group.id;

  async function athleteNotifs() {
    const answer = await request('GET', '/api/notifications', athleteToken);
    assert.equal(answer.status, 200, 'avvisi atleta: ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.notifications || [];
  }

  /* 1. Programmato: resta in attesa e non nascono notifiche. */
  const later = romeAt(90);
  const planned = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Avviso programmato QA', kind: 'message', channels: [],
    scheduledDate: later.date, scheduledTime: later.time
  });
  assert.equal(planned.status, 200, 'programma messaggio: ' + JSON.stringify(planned.body).slice(0, 200));
  assert.equal(planned.body.ok, true);
  assert.equal(planned.body.scheduled, 1, 'il messaggio è programmato');
  assert.equal(planned.body.sent, 0, 'nessun invio immediato');
  assert.ok(Array.isArray(planned.body.notifications) && planned.body.notifications.length === 0, 'nessuna notifica creata');
  const plannedId = planned.body.scheduledMessage && planned.body.scheduledMessage.id;
  assert.match(String(plannedId || ''), /^sn_/, 'la programmazione ha un identificativo');
  assert.equal(planned.body.scheduledMessage.groupId, groupId);
  assert.ok(Number(planned.body.scheduledMessage.at) > Date.now(), 'l’ora scelta è nel futuro');

  const stateAfterPlan = (await request('GET', '/api/state', coach)).body;
  assert.ok(Array.isArray(stateAfterPlan.scheduledNotifs), 'lo stato porta le programmazioni');
  assert.ok(stateAfterPlan.scheduledNotifs.some(function (item) { return item.id === plannedId; }), 'la programmazione è nello stato');
  assert.equal((stateAfterPlan.notifications || []).filter(function (n) { return n.text === 'Avviso programmato QA'; }).length, 0,
    'prima dell’invio non compare tra le notifiche');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Avviso programmato QA'; }).length, 0,
    'l’atleta non ha ancora l’avviso');

  /* 2. Il giro periodico prima dell’ora non manda niente e non toglie niente. */
  const early = await tick();
  assert.equal(early.scheduledMsgs || 0, 0, 'prima dell’ora non parte nulla');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Avviso programmato QA'; }).length, 0);
  const stateStillPlanned = (await request('GET', '/api/state', coach)).body;
  assert.ok((stateStillPlanned.scheduledNotifs || []).some(function (item) { return item.id === plannedId; }),
    'la programmazione resta in attesa dopo il giro');

  /* 3. Annullare toglie il messaggio e non lascia notifiche. */
  assert.equal((await request('POST', '/api/notify-group/cancel', athleteToken, { id: plannedId })).status, 403,
    'solo lo staff annulla');
  const cancelled = await request('POST', '/api/notify-group/cancel', coach, { id: plannedId });
  assert.equal(cancelled.status, 200, 'annulla: ' + JSON.stringify(cancelled.body).slice(0, 200));
  assert.equal(cancelled.body.cancelled, plannedId);
  assert.equal((cancelled.body.scheduledNotifs || []).length, 0, 'la programmazione è sparita');
  assert.equal((await request('POST', '/api/notify-group/cancel', coach, { id: plannedId })).status, 404,
    'una programmazione che non c’è risponde 404');
  const afterCancel = (await request('GET', '/api/state', coach)).body;
  assert.equal((afterCancel.notifications || []).filter(function (n) { return n.text === 'Avviso programmato QA'; }).length, 0,
    'annullare non lascia notifiche');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Avviso programmato QA'; }).length, 0);

  /* 4. Date e ore sbagliate sono rifiutate; un messaggio senza data parte subito. */
  const badDate = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Data sbagliata QA', scheduledDate: '2026-13-40', scheduledTime: '10:00'
  });
  assert.equal(badDate.status, 400);
  assert.match(badDate.body.error, /data di invio non valida/);
  const badTime = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Ora sbagliata QA', scheduledDate: later.date, scheduledTime: '25:99'
  });
  assert.equal(badTime.status, 400);
  assert.match(badTime.body.error, /ora di invio non valida/);
  const half = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Solo data QA', scheduledDate: later.date
  });
  assert.equal(half.status, 400);
  assert.match(half.body.error, /ora di invio non valida/);

  const immediate = await request('POST', '/api/notify-group', coach, { groupId, text: 'Avviso subito QA', kind: 'message', channels: [] });
  assert.equal(immediate.status, 200, 'invio subito: ' + JSON.stringify(immediate.body).slice(0, 200));
  assert.equal(immediate.body.sent, 2, 'parte subito per i due atleti');
  assert.ok(!immediate.body.scheduled, 'senza data non è programmato');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Avviso subito QA'; }).length, 1,
    'l’avviso immediato arriva');

  /* 5. Quando arriva l’ora, il messaggio parte da solo: il giro periodico
     crea le notifiche, toglie la programmazione e le fa comparire tra le
     notifiche recenti. Per far scadere l’ora si riporta indietro l’istante
     nell’archivio, a server spento. */
  const due = romeAt(90);
  const plannedDue = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Avviso che parte da solo QA', kind: 'message', channels: [],
    scheduledDate: due.date, scheduledTime: due.time
  });
  assert.equal(plannedDue.status, 200, 'programma messaggio in scadenza: ' + JSON.stringify(plannedDue.body).slice(0, 200));
  assert.equal(plannedDue.body.scheduled, 1);
  const dueId = plannedDue.body.scheduledMessage.id;

  await stop();
  const stateFile = path.join(directory, 'state.json');
  const local = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const slot = (local.scheduledNotifs || []).find(function (item) { return item.id === dueId; });
  assert.ok(slot, 'la programmazione è nell’archivio');
  slot.at = Date.now() - 60000;
  fs.writeFileSync(stateFile, JSON.stringify(local));
  await start();
  coach = await login('coach', coachPass);
  athleteToken = await login(athleteUser, passA);

  const sent = await tick();
  assert.equal(sent.scheduledMsgs, 1, 'il messaggio programmato parte al giro');
  const stateSent = (await request('GET', '/api/state', coach)).body;
  assert.equal((stateSent.scheduledNotifs || []).filter(function (item) { return item.id === dueId; }).length, 0,
    'la programmazione è tolta dopo l’invio');
  const created = (stateSent.notifications || []).filter(function (n) {
    return n.text === 'Avviso che parte da solo QA' && n.meta && n.meta.group === groupId && n.meta.from === 'coach';
  });
  assert.equal(created.length, 2, 'una notifica per ogni atleta del gruppo');
  assert.deepEqual(created.map(function (n) { return n.to; }).sort(), [athleteA.id, athleteB.id].sort());
  const mine = (await athleteNotifs()).filter(function (n) { return n.text === 'Avviso che parte da solo QA'; });
  assert.equal(mine.length, 1, 'l’atleta riceve l’avviso quando parte');
  assert.equal(mine[0].kind, 'message');
  assert.equal(mine[0].read, false);

  const again = await tick();
  assert.equal(again.scheduledMsgs || 0, 0, 'un messaggio già partito non si ripete');
  const stateAgain = (await request('GET', '/api/state', coach)).body;
  assert.equal((stateAgain.notifications || []).filter(function (n) { return n.text === 'Avviso che parte da solo QA'; }).length, 2,
    'nessun doppione dopo un altro giro');

  /* 6. Un'ora già passata non diventa un invio immediato: il coach crede di
     aver programmato, e il messaggio partirebbe davanti a tutti. */
  const past = romeAt(-45);
  const late = await request('POST', '/api/notify-group', coach, {
    groupId, text: 'Ora passata QA', kind: 'message', channels: [],
    scheduledDate: past.date, scheduledTime: past.time
  });
  assert.equal(late.status, 400, 'un’ora passata è rifiutata');
  assert.match(late.body.error, /l’ora scelta è già passata/);
  assert.equal((await request('GET', '/api/state', coach)).body.notifications.filter(function (n) { return n.text === 'Ora passata QA'; }).length, 0,
    'il messaggio rifiutato non esce');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Ora passata QA'; }).length, 0,
    'e non arriva a nessun atleta');

  /* 7. Eliminare il gruppo porta via le sue programmazioni: non restano
     nell'archivio messaggi che non si possono né vedere né annullare. */
  const doomed = romeAt(120);
  const doomedGroup = await request('POST', '/api/groups', coach, { name: 'Gruppo da eliminare QA', ids: [athleteA.id, athleteB.id] });
  assert.equal(doomedGroup.status, 200, 'gruppo: ' + JSON.stringify(doomedGroup.body).slice(0, 200));
  const doomedId = doomedGroup.body.group.id;
  const stillPlanned = await request('POST', '/api/notify-group', coach, {
    groupId: doomedId, text: 'Avviso di un gruppo che sparisce QA', kind: 'message', channels: [],
    scheduledDate: doomed.date, scheduledTime: doomed.time
  });
  assert.equal(stillPlanned.status, 200, 'programma: ' + JSON.stringify(stillPlanned.body).slice(0, 200));
  assert.equal(stillPlanned.body.scheduled, 1);

  /* Il client elimina il gruppo con il salvataggio per differenza: la
     programmazione deve sparire anche da quella strada. */
  const patched = await request('PUT', '/api/state', coach, {
    collections: { groups: { remove: [doomedId] } }
  });
  assert.equal(patched.status, 200, 'salvataggio per differenza: ' + JSON.stringify(patched.body).slice(0, 200));
  const afterPatch = (await request('GET', '/api/state', coach)).body;
  assert.equal((afterPatch.scheduledNotifs || []).filter(function (item) { return item.groupId === doomedId; }).length, 0,
    'la programmazione del gruppo eliminato è sparita');
  const tickAfterDelete = await tick();
  assert.equal(tickAfterDelete.scheduledMsgs || 0, 0, 'il messaggio del gruppo eliminato non parte');
  assert.equal((await athleteNotifs()).filter(function (n) { return n.text === 'Avviso di un gruppo che sparisce QA'; }).length, 0);

  /* Anche la rotta di eliminazione fa lo stesso, e dice quante ne ha tolte. */
  const groupTwo = await request('POST', '/api/groups', coach, { name: 'Gruppo con rotta QA', ids: [athleteA.id] });
  const groupTwoId = groupTwo.body.group.id;
  const plannedTwo = await request('POST', '/api/notify-group', coach, {
    groupId: groupTwoId, text: 'Avviso con rotta QA', kind: 'message', channels: [],
    scheduledDate: doomed.date, scheduledTime: doomed.time
  });
  assert.equal(plannedTwo.body.scheduled, 1);
  const deleted = await request('DELETE', '/api/groups', coach, { id: groupTwoId });
  assert.equal(deleted.status, 200, 'elimina gruppo: ' + JSON.stringify(deleted.body).slice(0, 200));
  assert.equal(deleted.body.cancelled, 1, 'la rotta dice quante programmazioni ha tolto');
});

test('nel riquadro del gruppo si sceglie data e ora e si annulla la programmazione', function () {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(source, /id="grpNotifDate"/, 'manca il campo della data di invio');
  assert.match(source, /id="grpNotifTime"/, 'manca il campo dell’ora di invio');
  assert.match(source, /type="date"/, 'la data si sceglie da un campo data');
  assert.match(source, /type="time"/, 'l’ora si sceglie da un campo ora');
  assert.match(source, /Senza data il messaggio parte subito/, 'il riquadro dice cosa succede senza data');
  assert.match(source, /payload\.scheduledDate = schedDate; payload\.scheduledTime = schedTime;/, 'la data e l’ora scelte vanno al server');
  assert.match(source, /if \(r\.scheduled\) \{/, 'il client riconosce il messaggio programmato');
  assert.match(source, /S\.scheduledNotifs = \(S\.scheduledNotifs \|\| \[\]\)\.concat\(\[r\.scheduledMessage\]\);/, 'la programmazione entra nello stato del client');
  assert.match(source, /data-group-sched-cancel="/, 'ogni programmazione ha il pulsante per annullare');
  assert.match(source, /Annulla programmazione/, 'il pulsante dice cosa fa');
  assert.match(source, /function cancelScheduledGroup\(el\) \{/, 'manca l’annullamento della programmazione');
  assert.match(source, /'\/api\/notify-group\/cancel'/, 'il client chiama la rotta di annullamento');
  assert.match(source, /if \(Array\.isArray\(st\.scheduledNotifs\)\) S\.scheduledNotifs = st\.scheduledNotifs;/, 'lo stato del client legge le programmazioni');
  assert.match(server, /function runScheduledGroupMessages\(now\) \{/, 'manca il giro delle programmazioni');
  assert.match(server, /const scheduledMsgs = await runScheduledGroupMessages\(now\);/, 'il giro periodico manda le programmazioni');
  assert.match(server, /pathname === '\/api\/notify-group\/cancel' && req\.method === 'POST'/, 'manca la rotta di annullamento');
  assert.match(server, /scheduledNotifs: state\.scheduledNotifs \|\| \[\],/, 'lo stato del coach porta le programmazioni');
  /* F-070 e F-072: un'ora passata non diventa un invio immediato, e un gruppo
     eliminato porta via le sue programmazioni. */
  assert.match(server, /l’ora scelta è già passata: scegli un orario futuro/, 'un’ora passata è rifiutata');
  assert.match(server, /function pruneScheduledNotifs\(\) \{/, 'manca la pulizia delle programmazioni senza gruppo');
  assert.match(server, /var dCancelled = pruneScheduledNotifs\(\);/, 'la rotta di eliminazione toglie anche le programmazioni');
  assert.match(server, /pruneScheduledNotifs\(\);\s*\n\s*if \(Array\.isArray\(body\.removedFoodIds\)\)/, 'il salvataggio per differenza toglie le programmazioni senza gruppo');
});
