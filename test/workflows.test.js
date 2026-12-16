'use strict';
/* Il giro naturale di ogni ruolo, dall'accesso alla chiusura: entra, legge,
   scrive quello che gli compete, ed esce. Non guarda una regola per volta —
   quello lo fanno le altre prove — ma il percorso intero, perché un ruolo si
   rompe più spesso nel passaggio fra due cose che in una sola.

   Le password nascono dentro la prova: nessuna credenziale è condivisa. Il server
   è uno solo per tutto il giro, con un archivio temporaneo suo. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');

test('HTTP: il giro di ogni ruolo, dall’accesso alla chiusura', { timeout: 120000 }, async t => {
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'workflows-'));
  const port = portPick();

  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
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
  for (let attempt = 0; attempt < 300; attempt++) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise(resolve => setTimeout(resolve, 100));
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
    try { payload = text ? JSON.parse(text) : {}; } catch (e) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }

  async function logout(label, token) {
    is(label + ': esce', await request('POST', '/api/logout', token), 200);
    /* La sessione chiusa si legge così: la rotta della sessione c'è sempre e
       non dice più un ruolo, mentre l'archivio risponde 401. */
    const closed = await request('GET', '/api/session', token);
    assert.equal(closed.status, 200, label + ': la rotta della sessione risponde');
    assert.equal(closed.body.role == null, true, label + ': dopo l’uscita non c’è più un ruolo');
    assert.equal((await request('GET', '/api/state', token)).status, 401, label + ': dopo l’uscita non si legge l’archivio');
  }

  /* ---------------- amministratore: dal pannello all'uscita ---------------- */
  const admin = await login('admin', adminPass);
  assert.equal(is('admin: la sessione dice il ruolo', await request('GET', '/api/session', admin), 200).role, 'admin');
  const adminState = is('admin: archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = adminState.athletes[0].id;
  for (const route of [
    '/api/admin/overview', '/api/admin/users', '/api/admin/staff', '/api/admin/system',
    '/api/admin/quotas', '/api/admin/integrity', '/api/admin/sessions', '/api/admin/backup',
    '/api/admin/audit', '/api/admin/ai-connections', '/api/admin/handoff',
    '/api/channels', '/api/ai/status'
  ]) {
    is('admin: ' + route, await request('GET', route, admin, null,
      route === '/api/admin/backup' ? { 'x-reauth-password': adminPass } : null), 200);
  }
  const settings = is('admin: impostazioni', await request('GET', '/api/admin/settings', admin), 200).settings;
  is('admin: salva le stesse impostazioni', await request('POST', '/api/admin/settings', admin, {
    loginMaxFailures: settings.loginMaxFailures,
    rateLimitMax: settings.rateLimitMax,
    snapshotIntervalMinutes: settings.snapshotIntervalMinutes,
    snapshotRetentionDays: settings.snapshotRetentionDays,
    sessionTtlDays: settings.sessionTtlDays,
    separationOfDuties: settings.separationOfDuties,
    allowAthleteSelfPassword: settings.allowAthleteSelfPassword,
    mfaRequiredForStaff: settings.mfaRequiredForStaff
  }), 200);

  /* Un accesso in più si crea e si toglie: il pannello Staff serve a questo. */
  const extra = is('admin: crea un accesso', await request('POST', '/api/admin/staff', admin, {
    name: 'Giro QA', user: 'giro.qa.' + crypto.randomBytes(3).toString('hex'), role: 'nutrizionista'
  }), 200);
  is('admin: toglie l’accesso creato', await request('POST', '/api/admin/staff/remove', admin, { id: extra.staff.id }), 200);

  /* Gli account che servono agli altri giri, e la password dell'atleta. */
  const nutriMade = is('admin: crea il nutrizionista', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutrizionista Giro', user: 'giro.nutri.' + crypto.randomBytes(3).toString('hex'), role: 'nutrizionista'
  }), 200);
  const bothMade = is('admin: crea il nutricoach', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutricoach Giro', user: 'giro.both.' + crypto.randomBytes(3).toString('hex'), role: 'nutricoach'
  }), 200);
  const given = is('admin: password dell’atleta', await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const athleteUser = adminState.auth[athleteId].user;
  await logout('admin', admin);

  /* ---------------- coach: allenamento, atleti, messaggi ------------------ */
  const coach = await login('coach', coachPass);
  assert.equal(is('coach: la sessione dice il ruolo', await request('GET', '/api/session', coach), 200).role, 'coach');
  const coachState = is('coach: archivio', await request('GET', '/api/state', coach), 200);
  assert.equal(coachState.athletes.length > 0, true, 'il coach vede gli atleti');
  for (const route of [
    '/api/athlete/plan?athleteId=' + athleteId,
    '/api/athlete/shopping?athleteId=' + athleteId,
    '/api/coaching?athleteId=' + athleteId,
    '/api/coaching/digest',
    '/api/coaching/queue?athleteId=' + athleteId,
    '/api/coaching/allergens?athleteId=' + athleteId,
    '/api/auto/daily?athleteId=' + athleteId,
    '/api/auto/adherence?athleteId=' + athleteId,
    '/api/messages?athleteId=' + athleteId,
    '/api/plan-templates',
    '/api/ai/status',
    '/api/channels'
  ]) {
    is('coach: ' + route, await request('GET', route, coach), 200);
  }
  const ai = is('coach: assistente', await request('GET', '/api/ai/status', coach), 200);
  assert.deepEqual(ai.domains, ['training'], 'il coach propone l’allenamento');
  is('coach: salva il proprio assistente', await request('POST', '/api/ai/key', coach, {
    apiKey: 'sk-qa-' + crypto.randomBytes(8).toString('hex')
  }), 200);
  is('coach: toglie la chiave', await request('POST', '/api/ai/key', coach, { clear: true }), 200);
  const planned = is('coach: mette una seduta in calendario', await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: athleteId, date: '2026-12-03', title: 'Seduta del giro',
    minutes: 90, load: 'moderato'
  }), 200);
  assert.equal(planned.event.minutes, 90, 'la seduta porta la durata');
  assert.equal(planned.event.load, 'moderato', 'la seduta porta il carico');
  const sessionId = planned.event.id;

  /* La seduta pronta per Zwift o per il rullo: il coach la scarica, l'atleta a
     cui è assegnata la scarica, chiunque altro no. */
  const zwo = await request('GET', '/api/calendar/workout.zwo?id=' + sessionId, coach);
  assert.equal(zwo.status, 200, 'il coach scarica lo ZWO: ' + JSON.stringify(zwo.body).slice(0, 200));
  assert.match(zwo.body.raw || '', /<workout_file>/, 'il file è uno ZWO');
  const noLoad = is('coach: mette una seduta da completare', await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: athleteId, date: '2026-12-08', title: 'Seduta da completare'
  }), 200);
  const unusable = await request('GET', '/api/calendar/workout.zwo?id=' + noLoad.event.id, coach);
  assert.equal(unusable.status, 400, 'senza durata il file non si costruisce');
  assert.equal(unusable.body.code, 'workout-not-usable');
  const race = is('coach: mette una gara in calendario', await request('POST', '/api/calendar/events', coach, {
    type: 'gara', athleteId: athleteId, date: '2026-12-06', title: 'Gara del giro', minutes: 90, load: 'gara'
  }), 200);
  const notTraining = await request('GET', '/api/calendar/workout.zwo?id=' + race.event.id, coach);
  assert.equal(notTraining.status, 400, 'lo ZWO è della seduta, non della gara');
  assert.equal(notTraining.body.code, 'workout-not-training');
  assert.equal((await request('GET', '/api/calendar/workout.zwo?id=ev_inesistente', coach)).status, 404, 'una seduta che non c’è non ha un file');
  /* Senza la chiave personale dell'atleta la seduta non parte: si dice dove
     metterla, invece di fingere un invio. */
  const noIntervals = await request('POST', '/api/calendar/intervals', coach, { id: sessionId });
  assert.equal(noIntervals.status, 400, 'senza Intervals.icu collegato non si manda');
  assert.equal(noIntervals.body.code, 'intervals-not-connected');
  const raceIntervals = await request('POST', '/api/calendar/intervals', coach, { id: race.event.id });
  assert.equal(raceIntervals.status, 400, 'una gara non è una seduta da mandare');
  assert.equal(raceIntervals.body.code, 'workout-not-usable', 'il motivo è la seduta, non la chiave');
  /* La seduta passata si chiude segnandola rivista: la data resta. */
  const reviewedAt = 1730000000000;
  const reviewed = is('coach: segna la seduta come rivista', await request('PATCH', '/api/calendar/events', coach, {
    id: sessionId, reviewedAt: reviewedAt
  }), 200);
  assert.equal(reviewed.event.reviewedAt, reviewedAt, 'la seduta rivista ricorda quando');
  /* Una seduta di un altro atleta: serve a provare che non si scarica. */
  let foreignSessionId = '';
  let foreignRaceId = '';
  if (adminState.athletes[1]) {
    const foreign = is('coach: mette una seduta per un altro atleta', await request('POST', '/api/calendar/events', coach, {
      type: 'allenamento', athleteId: adminState.athletes[1].id, date: '2026-12-09',
      title: 'Seduta di un altro', minutes: 60, load: 'leggero'
    }), 200);
    foreignSessionId = foreign.event.id;
    const foreignRace = is('coach: mette una gara per un altro atleta', await request('POST', '/api/calendar/events', coach, {
      type: 'gara', athleteId: adminState.athletes[1].id, date: '2026-12-10',
      title: 'Gara di un altro', minutes: 90, load: 'gara'
    }), 200);
    foreignRaceId = foreignRace.event.id;
  }
  is('coach: cambia il carico di un giorno', await request('POST', '/api/athlete/training', coach, {
    athleteId: athleteId, index: 2, load: 'intenso'
  }), 200);
  const athleteConsent = await login(athleteUser, given.temporaryPassword);
  is('atleta: consenso salute', await request('POST', '/api/me/health-consent', athleteConsent, { accept: true }), 200);
  is('coach: registra una valutazione', await request('POST', '/api/athlete-tests', coach, {
    athleteId: athleteId, kind: 'bia', weight: 70, fatPct: 15
  }), 200);
  is('coach: scrive all’atleta', await request('POST', '/api/messages', coach, { athleteId: athleteId, text: 'Come va la settimana?' }), 200);
  is('coach: controlla i destinatari', await request('GET', '/api/messages?athleteId=' + athleteId, coach), 200);
  await logout('coach', coach);

  /* ---------------- nutrizionista: dieta, salute, menù --------------------- */
  const nutri = await login(nutriMade.staff.user, nutriMade.password);
  assert.equal(is('nutrizionista: la sessione dice il ruolo', await request('GET', '/api/session', nutri), 200).role, 'nutrizionista');
  is('nutrizionista: archivio', await request('GET', '/api/state', nutri), 200);
  /* Il carico di un giorno è cambiato e la dieta può seguirlo: il nutrizionista
     lo sa, e sa anche che tocca a lui correggere il pre e il post della seduta. */
  const staffNotices = is('nutrizionista: gli avvisi dello staff', await request('GET', '/api/groups', nutri), 200).notifications;
  assert.equal(
    staffNotices.some(n => n.kind === 'nutrition-load' && n.to === nutriMade.staff.id && n.meta && n.meta.athleteId === athleteId),
    true,
    'il nutrizionista è avvisato del cambio di carico'
  );
  is('nutrizionista: piano dell’atleta', await request('GET', '/api/athlete/plan?athleteId=' + athleteId, nutri), 200);
  const scheme = { id: 's_giro', name: 'Giorno del giro', load: 'moderato', meals: [] };
  is('nutrizionista: scrive uno schema', await request('PUT', '/api/state', nutri, {
    collections: { schemes: { upsert: [{ item: scheme }], remove: [] } }
  }), 200);
  /* L'atleta si rilegge aggiornato: quello letto prima della seduta del coach
     riporterebbe indietro il carico, e il server fermerebbe il nutrizionista. */
  const fresh = is('nutrizionista: rilegge l’atleta', await request('GET', '/api/state', nutri), 200)
    .athletes.find(row => row.id === athleteId);
  is('nutrizionista: assegna la dieta del giorno', await request('PUT', '/api/state', nutri, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, fresh, { week: ['s_giro', '', '', '', '', '', ''] }) }], remove: [] } }
  }), 200);
  const template = is('nutrizionista: salva il modello di settimana', await request('POST', '/api/plan-templates', nutri, {
    athleteId: athleteId, name: 'Settimana del giro'
  }), 200);
  is('nutrizionista: applica il modello alla settimana', await request('POST', '/api/plan-templates/apply', nutri, {
    id: template.template.id, athleteId: athleteId
  }), 200);
  is('nutrizionista: salva i predefiniti del carico', await request('POST', '/api/nutrition/presets', nutri, {
    presets: { moderato: 's_giro' }
  }), 200);
  is('nutrizionista: sceglie come segue il carico', await request('POST', '/api/athlete/nutrition-mode', nutri, {
    athleteId: athleteId, mode: 'auto'
  }), 200);
  is('nutrizionista: applica il menù alla settimana', await request('POST', '/api/athlete/nutrition-menu', nutri, {
    athleteId: athleteId, schemeId: 's_giro', scope: 'settimana'
  }), 200);
  is('nutrizionista: registra una visita', await request('POST', '/api/health/visits', nutri, {
    athleteId: athleteId, date: '2026-12-03', type: 'Visita del giro'
  }), 200);
  is('nutrizionista: registra una valutazione', await request('POST', '/api/athlete-tests', nutri, {
    athleteId: athleteId, kind: 'bia', weight: 70, fatPct: 15
  }), 200);
  is('nutrizionista: spunta gli allergeni', await request('POST', '/api/coaching/allergens', nutri, {
    athleteId: athleteId, allergens: ['glutine']
  }), 200);
  is('nutrizionista: scrive all’atleta', await request('POST', '/api/messages', nutri, { athleteId: athleteId, text: 'Il menù è pronto.' }), 200);
  const nutriAi = is('nutrizionista: assistente', await request('GET', '/api/ai/status', nutri), 200);
  assert.deepEqual(nutriAi.domains, ['nutrition'], 'il nutrizionista propone la dieta');
  assert.equal((await request('GET', '/api/channels', nutri)).status, 403, 'i canali sono del coach');
  await logout('nutrizionista', nutri);

  /* ---------------- nutricoach: le due metà insieme ----------------------- */
  const both = await login(bothMade.staff.user, bothMade.password);
  assert.equal(is('nutricoach: la sessione dice il ruolo', await request('GET', '/api/session', both), 200).role, 'nutricoach');
  const bothAi = is('nutricoach: assistente', await request('GET', '/api/ai/status', both), 200);
  assert.deepEqual(bothAi.domains.slice().sort(), ['nutrition', 'training'], 'il nutricoach propone entrambi gli ambiti');
  is('nutricoach: mette una seduta in calendario', await request('POST', '/api/calendar/events', both, {
    type: 'allenamento', athleteId: athleteId, date: '2026-12-04', title: 'Seduta del nutricoach'
  }), 200);
  is('nutricoach: cambia il carico di un giorno', await request('POST', '/api/athlete/training', both, {
    athleteId: athleteId, index: 3, load: 'leggero'
  }), 200);
  is('nutricoach: assegna la dieta del giorno', await request('POST', '/api/athlete/nutrition-menu', both, {
    athleteId: athleteId, schemeId: 's_giro', scope: 'giorno', day: 1
  }), 200);
  is('nutricoach: registra una visita', await request('POST', '/api/health/visits', both, {
    athleteId: athleteId, date: '2026-12-04', type: 'Visita del nutricoach'
  }), 200);
  is('nutricoach: registra una valutazione', await request('POST', '/api/athlete-tests', both, {
    athleteId: athleteId, kind: 'bia', weight: 71, fatPct: 16
  }), 200);
  assert.equal((await request('GET', '/api/channels', both)).status, 403, 'nemmeno il nutricoach ha i canali del coach');
  await logout('nutricoach', both);

  /* ---------------- atleta: i propri dati, fino all'uscita ---------------- */
  const athlete = await login(athleteUser, given.temporaryPassword);
  assert.equal(is('atleta: la sessione dice il ruolo', await request('GET', '/api/session', athlete), 200).role, 'atleta');
  const mine = is('atleta: il proprio spazio', await request('GET', '/api/state', athlete), 200);
  assert.equal(mine.athletes.length, 1, 'l’atleta vede solo sé stesso');
  for (const route of [
    '/api/athlete/plan',
    '/api/athlete/shopping',
    '/api/auto/daily',
    '/api/health/summary?athleteId=' + athleteId,
    '/api/messages',
    '/api/ai/status',
    '/api/channels'
  ]) {
    is('atleta: ' + route, await request('GET', route, athlete), 200);
  }
  /* La propria seduta si scarica; quella di un altro atleta no. */
  const myWorkout = await request('GET', '/api/calendar/workout.zwo?id=' + sessionId, athlete);
  assert.equal(myWorkout.status, 200, 'l’atleta scarica la propria seduta: ' + JSON.stringify(myWorkout.body).slice(0, 200));
  assert.match(myWorkout.body.raw || '', /<workout_file>/, 'il file è uno ZWO');
  if (foreignSessionId) {
    assert.equal(
      (await request('GET', '/api/calendar/workout.zwo?id=' + foreignSessionId, athlete)).status,
      403,
      'la seduta di un altro atleta non si scarica'
    );
  }
  if (foreignRaceId) {
    assert.equal(
      (await request('GET', '/api/calendar/workout.zwo?id=' + foreignRaceId, athlete)).status,
      403,
      'la gara di un altro atleta non si scarica: nemmeno il suo tipo si legge'
    );
  }
  is('atleta: registra un pasto', await request('POST', '/api/product/dish', athlete, {
    name: 'Piatto del giro', grams: 250, kcal: 400, p: 20, c: 50, fat: 12, unit: 'porzione'
  }), 200);
  is('atleta: concede il consenso alla salute', await request('POST', '/api/me/health-consent', athlete, { accept: true }), 200);
  is('atleta: registra un check-in', await request('POST', '/api/checkin', athlete, {
    weight: 70, energy: 4, sleepHours: 8, adherence: 'high'
  }), 200);
  is('atleta: salva il proprio assistente', await request('POST', '/api/ai/key', athlete, {
    apiKey: 'sk-qa-atleta-' + crypto.randomBytes(8).toString('hex')
  }), 200);
  const athleteAi = is('atleta: assistente', await request('GET', '/api/ai/status', athlete), 200);
  assert.deepEqual(athleteAi.domains, ['training'], 'l’atleta propone solo il proprio allenamento');
  assert.equal((await request('POST', '/api/ai/proposal', athlete, {
    athleteId: 'un-altro-atleta', kind: 'training', brief: 'settimana'
  })).body.code, 'ai-own-athlete', 'l’atleta non propone per un altro');
  is('atleta: toglie la chiave', await request('POST', '/api/ai/key', athlete, { clear: true }), 200);
  is('atleta: scrive al coach', await request('POST', '/api/messages', athlete, { athleteId: athleteId, text: 'Grazie, sto bene.' }), 200);
  await logout('atleta', athlete);
});
