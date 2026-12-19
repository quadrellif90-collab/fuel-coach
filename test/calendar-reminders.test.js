'use strict';

/* Promemoria di calendario per sedute lunghe e gare: uno prima, uno
   all'avvio, un sollecito dopo la fine solo se la seduta non è segnata come
   fatta. La prova HTTP usa il lavoro periodico vero (`/api/cron/tick`) e
   controlla che lo stesso avviso non si ripeta, che la copia in app resti
   quando non ci sono canali esterni e che per la gara compaia il riferimento
   al piano approvato. */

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

test('HTTP: sedute lunghe e gare senza spam, con «Fatta» e piano approvato', { timeout: 90000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-calendar-reminders-'));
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
    SUPABASE_SERVICE_KEY: ''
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
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (attempt === 299) throw new Error('server non pronto');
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
    const answer = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.token;
  }

  const coach = await login('coach', coachPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes && state.athletes[0];
  assert.ok(athlete && athlete.id, 'nessun atleta di esempio');
  const athleteUser = state.auth && state.auth[athlete.id] && state.auth[athlete.id].user;
  assert.ok(athleteUser, 'l’atleta di esempio non ha un accesso');

  /* L'atleta entra con un invito: la password la sceglie lui, come nel
     percorso vero, così la prova può segnare la propria seduta come fatta. */
  const invite = await request('POST', '/api/invites', coach, { athleteId: athlete.id });
  assert.equal(invite.status, 200, 'invito atleta: ' + JSON.stringify(invite.body).slice(0, 200));
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.body.url || '');
  assert.ok(inviteToken, 'l’invito non porta il token');
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  const accepted = await request('POST', '/api/invite/' + encodeURIComponent(inviteToken[1]), '', { password: athletePass });
  assert.equal(accepted.status, 200, 'accettazione invito: ' + JSON.stringify(accepted.body).slice(0, 200));
  const athleteToken = await login(athleteUser, athletePass);

  async function tick() {
    const answer = await request('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cronSecret });
    assert.equal(answer.status, 200, 'giro periodico: ' + JSON.stringify(answer.body).slice(0, 300));
    return answer.body;
  }

  async function createEvent(payload) {
    const answer = await request('POST', '/api/calendar/events', coach, payload);
    assert.equal(answer.status, 200, 'evento: ' + JSON.stringify(answer.body).slice(0, 300));
    return answer.body.event;
  }

  async function notificationsOf(eventId) {
    const answer = await request('GET', '/api/notifications', athleteToken);
    assert.equal(answer.status, 200, 'avvisi atleta: ' + JSON.stringify(answer.body).slice(0, 200));
    /* La creazione dell'evento manda già un avviso senza fase: qui contano
       solo le fasi del promemoria. */
    return (answer.body.notifications || []).filter(function (row) {
      return row && row.meta && String(row.meta.eventId || '') === String(eventId) && row.meta.stage;
    });
  }

  async function longSession(offsetMinutes, title) {
    const when = romeAt(offsetMinutes);
    return createEvent({
      title: title, type: 'allenamento', athleteId: athlete.id,
      date: when.date, time: when.time, minutes: 120, load: 'moderato'
    });
  }

  /* 1. Il promemoria prima parte una volta e non si ripete al giro dopo. */
  const first = await longSession(60, 'Lungo prima QA');
  await tick();
  let rows = await notificationsOf(first.id);
  assert.equal(rows.length, 1, 'un solo promemoria prima');
  assert.equal(rows[0].kind, 'calendar');
  assert.equal(rows[0].meta.stage, 'before');
  assert.match(rows[0].text, /Promemoria/);
  await tick();
  rows = await notificationsOf(first.id);
  assert.equal(rows.length, 1, 'lo stesso promemoria non si ripete');

  /* 2. All'avvio parte l'avviso suo, distinto da quello prima. */
  const startEvent = await longSession(0, 'Lungo avvio QA');
  await tick();
  rows = await notificationsOf(startEvent.id);
  assert.equal(rows.length, 1, 'un solo avviso all’avvio');
  assert.equal(rows[0].meta.stage, 'start');
  assert.match(rows[0].text, /Seduta in partenza/);

  /* 3. Il sollecito dopo la fine parte solo se la seduta non è fatta; la
     data segnata chiude quella occorrenza, non tutte. */
  const doneEvent = await longSession(-150, 'Lungo fatta QA');
  const marked = await request('POST', '/api/calendar/events/done', athleteToken, {
    id: doneEvent.id, date: doneEvent.startDate, done: true
  });
  assert.equal(marked.status, 200, 'segna come fatta: ' + JSON.stringify(marked.body).slice(0, 200));
  assert.deepEqual(marked.body.event.doneDates, [doneEvent.startDate]);
  const openEvent = await longSession(-150, 'Lungo aperta QA');
  await tick();
  assert.equal((await notificationsOf(doneEvent.id)).length, 0, 'la seduta fatta non riceve il sollecito');
  rows = await notificationsOf(openEvent.id);
  assert.equal(rows.length, 1, 'la seduta aperta riceve un sollecito');
  assert.equal(rows[0].meta.stage, 'escalation');
  assert.match(rows[0].text, /segnata come fatta/);

  /* 4. La gara cita il piano approvato; una bozza non viene chiamata
     approvata. */
  const raceWhen = romeAt(60);
  const race = await createEvent({
    title: 'Gara QA', type: 'gara', athleteId: athlete.id,
    date: raceWhen.date, time: raceWhen.time, minutes: 90, load: 'gara'
  });
  const plan = await request('POST', '/api/product/race', coach, {
    athleteId: athlete.id, title: 'Gara QA', date: raceWhen.date, start: raceWhen.time,
    rows: [{ minute: 0, product: 'Gel QA', carbs: 30, fluid: 500 },
      { minute: 60, product: 'Borraccia QA', carbs: 60, fluid: 500 }],
    status: 'approved'
  });
  assert.equal(plan.status, 200, 'piano gara: ' + JSON.stringify(plan.body).slice(0, 200));
  const approved = (plan.body.raceStrategies || []).find(function (row) {
    return row && row.title === 'Gara QA' && row.date === raceWhen.date && row.status === 'approved';
  });
  assert.ok(approved, 'il piano gara approvato non è stato salvato');
  await tick();
  rows = await notificationsOf(race.id);
  assert.equal(rows.length, 1, 'un avviso per la gara');
  assert.equal(rows[0].meta.stage, 'before');
  assert.match(rows[0].text, /Piano gara approvato: «Gara QA» v1/);
  assert.equal(rows[0].meta.racePlanId, approved.id);
  assert.equal(rows[0].meta.racePlanVersion, 1);

  /* 5. Senza canale esterno l'avviso in app resta: è il piano B. */
  const prefs = await request('POST', '/api/notify-prefs', athleteToken, {
    notify: { channels: ['app'], events: { calendar: ['app'] }, quiet: { from: '', to: '' } }
  });
  assert.equal(prefs.status, 200, 'preferenze: ' + JSON.stringify(prefs.body).slice(0, 200));
  const appOnly = await longSession(60, 'Solo app QA');
  await tick();
  rows = await notificationsOf(appOnly.id);
  assert.equal(rows.length, 1, 'l’avviso in app resta senza canali esterni');
  assert.equal(rows[0].meta.stage, 'before');
});
