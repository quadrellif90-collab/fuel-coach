'use strict';

/* Promemoria di idratazione la sera: all'ora scelta nel Profilo, se l'atleta
   è ancora sotto l'obiettivo di idratazione del giorno, riceve un avviso in
   app (e Web Push se lo ha attivato). Si manda una volta al giorno, non
   arriva se l'obiettivo è già raggiunto né a chi ha spento gli avvisi, e il
   tocco apre il Diario. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const engagement = require('../engagement.js');
const operationalDay = require('../operational-day.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('l’ora scelta e gli avvisi accesi o spenti si leggono dal Profilo', function () {
  assert.equal(engagement.HYDRATION_TIME, '20:00');
  assert.deepEqual(engagement.hydrationConfig({}), { enabled: true, time: '20:00' }, 'senza scelta parte acceso alle 20:00');
  assert.deepEqual(engagement.hydrationConfig({ hydrationReminder: { enabled: false, time: '21:30' } }),
    { enabled: false, time: '21:30' }, 'ora e interruttore si conservano');
  assert.deepEqual(engagement.hydrationConfig({ hydrationReminder: { time: '25:99' } }),
    { enabled: true, time: '20:00' }, 'un’ora non valida torna a quella predefinita');
  assert.deepEqual(engagement.cleanHydration({ time: '19:15', enabled: false }),
    { value: { enabled: false, time: '19:15' } });
  assert.deepEqual(engagement.cleanHydration({ time: '07:00' }),
    { value: { enabled: true, time: '07:00' } }, 'senza interruttore resta acceso');
  assert.ok(engagement.cleanHydration({ time: '7:00' }).error, 'l’ora si scrive HH:MM');
  assert.ok(engagement.cleanHydration({}).error, 'senza ora si rifiuta');
  assert.ok(engagement.cleanHydration({ time: '20:00', enabled: 'sì' }).error, 'l’interruttore deve essere vero o falso');
});

test('sotto l’obiettivo e all’ora scelta arriva un avviso, una volta al giorno', function () {
  const athlete = { id: 'a1', name: 'Anna', hydrationReminder: { enabled: true, time: '20:00' } };
  assert.strictEqual(engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 19, minute: 59, goalMl: 2500, gotMl: 1000, sent: {} }),
    null, 'prima dell’ora scelta non arriva');
  const at = engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 1000, sent: {} });
  assert.ok(at, 'all’ora scelta arriva');
  assert.equal(at.kind, 'hydration');
  assert.equal(at.key, 'hydration:2026-12-23');
  assert.equal(at.goalMl, 2500);
  assert.equal(at.gotMl, 1000);
  assert.match(at.text, /1,0 L/);
  assert.match(at.text, /2,5 L/);
  assert.match(at.text, /Diario/);

  const after = engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 21, minute: 30, goalMl: 2500, gotMl: 1000, sent: {} });
  assert.ok(after, 'dopo l’ora scelta, se non è ancora partito, arriva');
  assert.strictEqual(engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 1000, sent: { 'hydration:2026-12-23': true } }),
    null, 'lo stesso giorno non si ripete');
  const next = engagement.hydrationReminder({ athlete: athlete, today: '2026-12-24', hour: 20, minute: 0, goalMl: 2500, gotMl: 1000, sent: { 'hydration:2026-12-23': true } });
  assert.ok(next, 'il giorno dopo può tornare');
  assert.equal(next.key, 'hydration:2026-12-24');
});

test('non arriva se l’obiettivo è raggiunto né a chi ha spento gli avvisi', function () {
  const athlete = { id: 'a1', name: 'Anna' };
  assert.strictEqual(engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 2500, sent: {} }),
    null, 'obiettivo raggiunto: niente avviso');
  assert.strictEqual(engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 3000, sent: {} }),
    null, 'obiettivo superato: niente avviso');
  assert.strictEqual(engagement.hydrationReminder({ athlete: athlete, today: '2026-12-23', hour: 20, minute: 0, goalMl: 0, gotMl: 0, sent: {} }),
    null, 'senza obiettivo non si inventa un promemoria');
  const off = { id: 'a2', name: 'Bruno', hydrationReminder: { enabled: false, time: '20:00' } };
  assert.strictEqual(engagement.hydrationReminder({ athlete: off, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 500, sent: {} }),
    null, 'a chi ha spento gli avvisi non arriva');
  const paused = { id: 'a3', name: 'Carla', paused: true };
  assert.strictEqual(engagement.hydrationReminder({ athlete: paused, today: '2026-12-23', hour: 20, minute: 0, goalMl: 2500, gotMl: 500, sent: {} }),
    null, 'un atleta in pausa non riceve avvisi');
  const custom = { id: 'a4', name: 'Dora', hydrationReminder: { enabled: true, time: '21:15' } };
  assert.strictEqual(engagement.hydrationReminder({ athlete: custom, today: '2026-12-23', hour: 21, minute: 14, goalMl: 2500, gotMl: 500, sent: {} }),
    null, 'prima delle 21:15 non arriva');
  const due = engagement.hydrationReminder({ athlete: custom, today: '2026-12-23', hour: 21, minute: 15, goalMl: 2500, gotMl: 500, sent: {} });
  assert.ok(due, 'alle 21:15 arriva');
  assert.equal(due.goalMl, 2500);
});

test('l’obiettivo di idratazione del giorno parte dal peso e dal carico', function () {
  assert.equal(operationalDay.hydrationGoal({ weight: 70, base: 2500, targetKcal: 2500 }), 2300, '33 ml per kg arrotondati a 50');
  assert.equal(operationalDay.hydrationGoal({ weight: 70, base: 2600, targetKcal: 2860 }), 2600, '100 ml in più per ogni 100 kcal di carico');
  assert.equal(operationalDay.hydrationGoal({ weight: 50 }), 2000, 'almeno 2 litri');
  assert.equal(operationalDay.hydrationGoal({ weight: 90, base: 2500, targetKcal: 4000 }), 4450, '2950 più 1500 di carico');
  assert.equal(operationalDay.hydrationGoal({ weight: 90, base: 2000, targetKcal: 4000 }), 4500, 'al massimo 4,5 litri');
  assert.equal(operationalDay.hydrationGoal({}), 2500, 'senza peso si parte da 2,5 litri');
});

test('il tocco sull’avviso apre il Diario, in app e dal Web Push', function () {
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const assistants = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(channels, /n\.kind === 'hydration'/, 'l’avviso di idratazione non si può toccare');
  assert.match(assistants, /note\.kind === 'hydration'/, 'il tocco in app non riconosce l’avviso di idratazione');
  assert.match(assistants, /getElementById\('xHydrationCard'\)/, 'il tocco in app non porta all’idratazione');
  assert.match(extras, /id="xHydrationCard"/, 'manca l’ancora dell’idratazione nel Diario');
  assert.match(app, /hydration: 'diario'/, 'il tocco sul Web Push non apre il Diario');
  assert.match(app, /getElementById\('xHydrationCard'\)/, 'il tocco sul Web Push non porta all’idratazione');
  assert.match(server, /engagementBook\.hydrationReminder\(/, 'il lavoro periodico non cerca il promemoria di idratazione');
  assert.match(server, /runHydrationReminders\(now\)/, 'il giro non chiama il promemoria di idratazione');
  assert.match(server, /operationalDayBook\.hydrationGoal\(/, 'il promemoria non calcola l’obiettivo di idratazione');
  assert.match(server, /pushNotificationTo\(nudge\.kind, athlete\.id, nudge\.text/, 'l’avviso non arriva nell’app e sul Web Push');
  assert.match(server, /athlete\.reminderSent\[nudge\.key\] = true/, 'l’avviso inviato non si ricorda');
});

test('nel Profilo si scelgono l’ora e gli avvisi del promemoria di idratazione', function () {
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  assert.match(extras, /function hydrationReminderCard\(a\)/, 'manca il riquadro del promemoria');
  assert.match(extras, /<h2>Promemoria di idratazione<\/h2>/, 'manca il titolo del riquadro');
  assert.match(extras, /id="xHydrationTime" type="time"/, 'manca l’ora scelta nel Profilo');
  assert.match(extras, /id="xHydrationEnabled"/, 'manca l’interruttore degli avvisi');
  assert.match(extras, /<span>Avvisi di idratazione<\/span>/, 'l’interruttore non dice cosa spegne');
  assert.match(extras, /data-x-hydration-reminder="1">Salva promemoria<\//, 'manca il pulsante per salvare');
  assert.match(extras, /hydrationReminderCard\(a\) \+/, 'la scheda Profilo non porta il riquadro');
  assert.match(extras, /api\('POST', '\/api\/me\/hydration-reminder', \{ time: time, enabled: enabled \}\)/,
    'il Profilo non salva il promemoria');
  assert.match(extras, /var hydrationReminderBtn = t\.closest\('\[data-x-hydration-reminder\]'\);/);
  assert.match(extras, /if \(hydrationReminderBtn\) \{ saveHydrationReminder\(\); return; \}/);
  assert.match(extras, /FCOperationalDay\.hydrationGoal/, 'il Diario non usa l’obiettivo di idratazione condiviso');
});

test('HTTP: il promemoria di idratazione si salva, parte una volta al giorno e non arriva spento o a obiettivo raggiunto', { timeout: 120000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-hydration-reminder-'));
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
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  await start();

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
  async function tick() {
    const answer = await request('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': cronSecret });
    assert.equal(answer.status, 200, 'giro periodico: ' + JSON.stringify(answer.body).slice(0, 300));
    return answer.body.report || {};
  }

  const coach = await login('coach', coachPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const withAuth = (state.athletes || []).filter((a) => state.auth && state.auth[a.id] && state.auth[a.id].user);
  assert.ok(withAuth.length >= 3, 'servono tre atleti di esempio con accesso');
  const athleteA = withAuth[0];
  const athleteB = withAuth[1];
  const athleteC = withAuth[2];

  async function loginAthlete(a) {
    const user = state.auth[a.id].user;
    const invite = await request('POST', '/api/invites', coach, { athleteId: a.id });
    assert.equal(invite.status, 200, 'invito atleta: ' + JSON.stringify(invite.body).slice(0, 200));
    const found = /invito=([A-Za-z0-9_-]+)/.exec(invite.body.url || '');
    assert.ok(found, 'l’invito non porta il token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await request('POST', '/api/invite/' + encodeURIComponent(found[1]), '', { password: pass })).status, 200);
    return login(user, pass);
  }
  const tokenA = await loginAthlete(athleteA);
  const tokenB = await loginAthlete(athleteB);
  const tokenC = await loginAthlete(athleteC);

  async function notificationsFor(token) {
    const answer = await request('GET', '/api/notifications', token);
    assert.equal(answer.status, 200, 'avvisi atleta: ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.notifications || [];
  }

  assert.equal((await request('GET', '/api/me/hydration-reminder')).status, 401, 'senza sessione non si legge');
  assert.equal((await request('POST', '/api/me/hydration-reminder', '', { time: '20:00', enabled: true })).status, 401, 'senza sessione non si salva');
  assert.equal((await request('GET', '/api/me/hydration-reminder', coach)).status, 403, 'lo staff non legge il profilo dell’atleta');
  assert.equal((await request('POST', '/api/me/hydration-reminder', coach, { time: '20:00', enabled: true })).status, 403, 'lo staff non salva il profilo dell’atleta');

  const initial = await request('GET', '/api/me/hydration-reminder', tokenA);
  assert.equal(initial.status, 200);
  assert.deepEqual(initial.body.hydrationReminder, { enabled: true, time: '20:00' }, 'senza scelta parte acceso alle 20:00');

  const badTime = await request('POST', '/api/me/hydration-reminder', tokenA, { time: '25:00', enabled: true });
  assert.equal(badTime.status, 400, 'un’ora non valida si rifiuta');
  assert.match(badTime.body.error, /ora/);
  const badToggle = await request('POST', '/api/me/hydration-reminder', tokenA, { time: '20:00', enabled: 'sì' });
  assert.equal(badToggle.status, 400, 'un interruttore non vero o falso si rifiuta');

  /* A: avvisi accesi e ora già passata (00:00); B: avvisi spenti; C: obiettivo già raggiunto. */
  const savedA = await request('POST', '/api/me/hydration-reminder', tokenA, { time: '00:00', enabled: true });
  assert.equal(savedA.status, 200, 'salvataggio: ' + JSON.stringify(savedA.body).slice(0, 200));
  assert.deepEqual(savedA.body.hydrationReminder, { enabled: true, time: '00:00' });
  const savedB = await request('POST', '/api/me/hydration-reminder', tokenB, { time: '00:00', enabled: false });
  assert.equal(savedB.status, 200);
  assert.deepEqual(savedB.body.hydrationReminder, { enabled: false, time: '00:00' });
  assert.equal((await request('POST', '/api/me/hydration-reminder', tokenC, { time: '00:00', enabled: true })).status, 200);
  const drank = await request('POST', '/api/hydration', tokenC, { amount: 5000 });
  assert.equal(drank.status, 200, 'idratazione di oggi: ' + JSON.stringify(drank.body).slice(0, 200));

  const beforeA = await notificationsFor(tokenA);
  assert.equal(beforeA.some((n) => n.kind === 'hydration'), false, 'prima del giro non c’è nessun avviso');

  const first = await tick();
  assert.ok(Number(first.hydrationNudges) >= 1, 'il giro manda il promemoria: ' + JSON.stringify(first).slice(0, 300));
  const afterA = await notificationsFor(tokenA);
  const hydrationA = afterA.filter((n) => n.kind === 'hydration');
  assert.equal(hydrationA.length, 1, 'un solo avviso di idratazione per l’atleta');
  assert.match(hydrationA[0].text, /Diario/, 'l’avviso invita ad aprire il Diario');
  assert.equal(hydrationA[0].read, false);
  assert.ok(Number(hydrationA[0].meta.goalMl) >= 2000 && Number(hydrationA[0].meta.goalMl) <= 4500, 'l’avviso porta l’obiettivo del giorno');
  assert.equal(Number(hydrationA[0].meta.gotMl), 0, 'senza idratazione registrata si parte da zero');
  assert.equal((await notificationsFor(tokenB)).some((n) => n.kind === 'hydration'), false, 'a chi ha spento gli avvisi non arriva');
  assert.equal((await notificationsFor(tokenC)).some((n) => n.kind === 'hydration'), false, 'a obiettivo raggiunto non arriva');

  const second = await tick();
  assert.equal(Number(second.hydrationNudges || 0), 0, 'nello stesso giorno non si ripete');
  assert.equal((await notificationsFor(tokenA)).filter((n) => n.kind === 'hydration').length, 1);

  /* La scelta resta dopo il riavvio del server. */
  await stop();
  await start();
  const coachAgain = await login('coach', coachPass);
  const reread = await request('GET', '/api/state', coachAgain);
  assert.equal(reread.status, 200);
  const storedA = (reread.body.athletes || []).find((a) => a.id === athleteA.id) || {};
  assert.deepEqual(storedA.hydrationReminder, { enabled: true, time: '00:00' }, 'la scelta sopravvive al riavvio');
  const storedB = (reread.body.athletes || []).find((a) => a.id === athleteB.id) || {};
  assert.deepEqual(storedB.hydrationReminder, { enabled: false, time: '00:00' }, 'anche gli avvisi spenti restano');
});
