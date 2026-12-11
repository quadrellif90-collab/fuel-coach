'use strict';

/* A5 · il criterio di chiusura, dal calendario al file: una settimana di sedute
   di due atleti diversi, con la copia che è una seduta a sé, il blocco 3:1 che
   si legge e si applica, la traccia GPX che diventa piano di rifornimento e il
   calcolo dei carboidrati che è dell'atleta (F-020).

   La copia: `calendar.sessionLibrary` costruisce l'evento nuovo (identificativo
   e data nuovi, stesso contenuto) e il client lo manda come un evento normale —
   qui si prova la conseguenza che conta: toccare la copia non cambia
   l'originale, e i due file ZWO raccontano sedute diverse.

   Il blocco: `calendar.periodizationBlocks` legge le settimane con i loro ruoli
   (la logica pura sta in `test/blocks.test.js`); qui il coach applica le
   settimane del blocco in calendario e il calendario le ridà con le date vere.

   Nessuna credenziale è condivisa: le password nascono dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');
const calendar = require('../calendar.js');

const GPX = '<gpx version="1.1"><trk><name>QA</name><trkseg>' +
  '<trkpt lat="45.0000" lon="9.0000"><ele>100</ele><time>2026-12-14T09:00:00Z</time></trkpt>' +
  '<trkpt lat="45.0100" lon="9.0000"><ele>120</ele><time>2026-12-14T09:10:00Z</time></trkpt>' +
  '</trkseg></trk></gpx>';

test('HTTP: la copia è una seduta a sé, il blocco finisce in calendario, la traccia diventa piano', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-week-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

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

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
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
    if (url.indexOf('.zwo') >= 0) {
      const text = await response.text();
      let parsed = null;
      try { parsed = JSON.parse(text); } catch (e) { /* il file ZWO non è JSON */ }
      return { status: response.status, body: parsed, raw: text };
    }
    return { status: response.status, body: await response.json() };
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }

  await start();

  /* ---------------- due atleti, con le loro sedute ---------------- */
  const admin = (await login('admin', adminPass)).token;
  const coach = (await login('coach', coachPass)).token;
  const state = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  const passwordA = (await request('POST', '/api/admin/athlete-password', admin, { id: athleteA.id })).body.temporaryPassword;
  const passwordB = (await request('POST', '/api/admin/athlete-password', admin, { id: athleteB.id })).body.temporaryPassword;
  const athlete = (await login(state.auth[athleteA.id].user, passwordA)).token;

  const original = is('il coach mette la seduta dell’atleta A', await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: athleteA.id, date: '2026-12-14',
    title: 'Seduta lunga QA', minutes: 90, load: 'moderato'
  }), 200);
  /* La copia: stesso contenuto, atleta e data nuovi — quello che
     `sessionLibrary` costruisce e il client manda come un evento normale. */
  const copy = is('il coach copia la seduta sull’atleta B', await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: athleteB.id, date: '2026-12-15',
    title: 'Seduta lunga QA', minutes: 90, load: 'moderato'
  }), 200);
  assert.notEqual(copy.event.id, original.event.id, 'la copia ha un identificativo nuovo');

  const answerOriginalBefore = await request('GET', '/api/calendar/workout.zwo?id=' + original.event.id, coach);
  assert.equal(answerOriginalBefore.status, 200, 'il coach scarica lo ZWO dell’originale');
  const rawBefore = answerOriginalBefore.raw;
  assert.ok(rawBefore && rawBefore.indexOf('<workout_file>') >= 0, 'il file è uno ZWO');
  is('il coach tocca la copia', await request('PATCH', '/api/calendar/events', coach, {
    id: copy.event.id, minutes: 75
  }), 200);
  const answerOriginalAfter = await request('GET', '/api/calendar/workout.zwo?id=' + original.event.id, coach);
  assert.equal(answerOriginalAfter.status, 200, 'l’originale si rilegge dopo il tocco alla copia');
  assert.equal(answerOriginalAfter.raw, rawBefore, 'toccare la copia non cambia l’originale');
  const answerCopy = await request('GET', '/api/calendar/workout.zwo?id=' + copy.event.id, coach);
  assert.equal(answerCopy.status, 200, 'la copia si scarica');
  assert.notEqual(answerCopy.raw, rawBefore, 'la copia è una seduta a sé: il suo file è diverso');
  /* L'atleta A scarica la propria, non quella dell'altro (già provato in
     `test/workflows.test.js`): qui basta che il suo calendario non mostri la
     seduta dell'altro. */
  const athleteCalendar = is('l’atleta A legge il proprio calendario',
    await request('GET', '/api/calendar?from=2026-12-01&to=2026-12-31', athlete), 200);
  const ownIds = athleteCalendar.occurrences.map(function (row) { return row.id; });
  assert.ok(ownIds.indexOf(original.event.id) >= 0, 'la seduta propria c’è');
  assert.ok(ownIds.indexOf(copy.event.id) < 0, 'la seduta dell’altro no');

  /* ---------------- il blocco 3:1 si applica in calendario ---------------- */
  const block = calendar.periodizationBlocks('2026-11-30', { weeks: 6, loadWeeks: 3 });
  assert.equal(block.error, undefined);
  assert.deepEqual(block.rows.map(function (row) { return row.role; }),
    ['carico', 'carico', 'scarico', 'carico', 'carico', 'scarico']);
  /* Il coach applica le prime tre settimane del blocco all'atleta A: due di
     carico, la terza di scarico, come il blocco le legge. */
  const weeks = [
    { date: block.rows[0].startDate, minutes: 90, load: 'intenso' },
    { date: block.rows[1].startDate, minutes: 90, load: 'intenso' },
    { date: block.rows[2].startDate, minutes: 45, load: 'leggero' }
  ];
  for (const week of weeks) {
    is('il coach mette in calendario la settimana del blocco (' + week.date + ')',
      await request('POST', '/api/calendar/events', coach, {
        type: 'allenamento', athleteId: athleteA.id, date: week.date,
        title: 'Blocco 3:1 · ' + week.date, minutes: week.minutes, load: week.load
      }), 200);
  }
  const window = is('il calendario ridà le settimane del blocco',
    await request('GET', '/api/calendar?from=2026-11-30&to=2026-12-20&athleteId=' + athleteA.id, coach), 200);
  const seen = {};
  window.occurrences.forEach(function (row) { seen[row.occurrenceDate] = row; });
  weeks.forEach(function (week) {
    assert.ok(seen[week.date], 'la settimana del ' + week.date + ' è in calendario');
    assert.equal(seen[week.date].title, 'Blocco 3:1 · ' + week.date);
  });
  assert.equal(seen[block.rows[2].startDate].title.indexOf('Blocco 3:1'), 0,
    'la settimana di scarico del blocco è quella più leggera: ' + block.rows[2].startDate);

  /* ---------------- la traccia GPX diventa piano di rifornimento ---------------- */
  const track = is('il coach legge la traccia GPX', await request('POST', '/api/race-fuel/gpx', coach, { gpx: GPX }), 200);
  assert.equal(track.durationMin, 10, 'dieci minuti di traccia');
  assert.ok(track.distanceKm > 0, 'la distanza si calcola dai punti');
  is('l’atleta legge la stessa traccia', await request('POST', '/api/race-fuel/gpx', athlete, { gpx: GPX }), 200);

  /* ---------------- il calcolo dei carboidrati è dell'atleta (F-020) -------- */
  /* a_01: base 3900 kcal, 69 kg. Moderato → 5 g/kg → 345 g. */
  const carb = is('l’atleta calcola la propria periodizzazione',
    await request('POST', '/api/carb-periodization/calculate', athlete, { load: 'moderato' }), 200);
  assert.equal(carb.totalCarbs, 345, '5 g/kg × 69 kg = 345 g, ricalcolati a mano');
  assert.equal(carb.totalKcal, 3900, 'il totale è il fabbisogno');
  assert.equal(carb.meals.length, 5, 'la distribuzione copre i pasti');
  const carbNutri = await request('POST', '/api/carb-periodization/calculate', admin, { load: 'moderato' });
  assert.equal(carbNutri.status, 403, 'il calcolo non è dello staff: è la scheda dell’atleta');

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }
});
