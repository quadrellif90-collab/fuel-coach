'use strict';

/* A3 · l'ultima attesa: un archivio di una versione precedente si apre su
   un'**installazione di prova**. `test/migrations.test.js` prova la migrazione
   come funzione; qui la si prova *eseguita*: il server parte con uno
   `state.json` a schema v1 (quello che una vecchia installazione aveva), legge
   l'archivio, lo porta allo schema corrente, e chi lo usa entra e ritrova i
   suoi dati. E un secondo avvio non cambia niente: migrare due volte lo stesso
   archivio, in un processo vero, conserva i dati e le password.

   La forma dell'archivio v1 è quella di `makeState_v1()` in
   `test/migrations.test.js`; gli identificativi sono di prova. Nessuna
   credenziale è condivisa: le password nascono dentro la prova. */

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
const seed = require('../data.js');

test('HTTP: l’archivio di una versione precedente si apre su un’installazione di prova', { timeout: 120000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-old-install-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  const file = path.join(directory, 'state.json');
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
    let output = '';
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', function (chunk) { output += chunk; });
    child.stderr.on('data', function (chunk) { output += chunk; });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) {
        throw new Error('server terminato durante l’avvio (codice ' + child.exitCode + '): ' +
          (output.trim() || 'nessun messaggio').slice(-1200));
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto: ' + (output.trim() || 'nessun messaggio').slice(-1200));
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
    return { status: response.status, body: await response.json() };
  }

  async function login(user, pass) {
    return request('POST', '/api/login', '', { user, pass });
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 160));
    return answer.body;
  }

  /* ---------------- l'archivio di una volta, a schema v1 ---------------- */
  const schemes = seed.buildDefaultSchemes();
  const oldFood = { id: 'f_vecchio', name: 'Panforte storico', cat: 'Dolci', kcal: 466, p: 6.2, c: 54, fat: 25, scale: true };
  const oldScheme = schemes[0];
  const oldAthlete = {
    id: 'a_vecchio',
    name: 'Atleta di una volta',
    primarySport: 'corsa',
    base: 3200,
    weight: 71.5,
    week: [oldScheme.id],
    overrides: {},
    notes: []
  };
  fs.writeFileSync(file, JSON.stringify({
    v: 1,
    schemaVersion: 1,
    foods: [oldFood],
    schemes: schemes,
    athletes: [oldAthlete],
    savedStudies: []
  }));

  /* ---------------- il server parte con l'archivio vecchio ---------------- */
  await start();
  const admin = is('l’amministratore entra', await login('admin', adminPass), 200).token;
  const state = is('l’amministratore legge l’archivio migrato', await request('GET', '/api/state', admin), 200);
  assert.equal(state.schemaVersion, 18, 'l’archivio vecchio si apre allo schema corrente');
  const athlete = state.athletes.find(function (a) { return a.id === 'a_vecchio'; });
  assert.ok(athlete, 'l’atleta di una volta c’è ancora: ' + JSON.stringify(state.athletes.map(function (a) { return a.id; })));
  assert.equal(athlete.name, 'Atleta di una volta', 'il nome resta');
  assert.equal(athlete.weight, 71.5, 'il peso resta');
  assert.equal(athlete.week[0], oldScheme.id, 'la settimana punta ancora allo schema che aveva');
  const food = state.foods.find(function (f) { return f.id === 'f_vecchio'; });
  assert.ok(food && food.name === 'Panforte storico', 'l’alimento di una volta resta');
  /* La migrazione aggiunge, non toglie: l'alimento senza fonte registrata è
     marcato come storico, perché nessuno lo usi credendolo verificato. */
  assert.ok(food.source && food.source.type === 'legacy' && food.source.verified === false,
    'l’alimento senza fonte è marcato «legacy, da verificare»: ' + JSON.stringify(food.source || {}).slice(0, 200));
  const scheme = state.schemes.find(function (s) { return s.id === oldScheme.id; });
  assert.ok(scheme && scheme.name === oldScheme.name, 'lo schema resta');

  /* Il nome utente sta nell'accesso, non sull'atleta. */
  const athleteUser = state.auth[athlete.id].user;
  assert.ok(athleteUser, 'l’accesso ricreato ha un nome utente');

  /* L'installazione non inventa un accesso: lo dichiara. Il controllo di
     integrità elenca l'atleta ricreato senza password (F-013). */
  const integrity = is('l’amministratore legge il controllo di integrità',
    await request('GET', '/api/admin/integrity', admin), 200);
  const missing = (integrity.issues || []).find(function (issue) {
    return issue.code === 'atleta-senza-accesso' && String(issue.ref || '').indexOf(athleteUser) >= 0;
  });
  assert.ok(missing, 'l’accesso ricreato senza password si elenca: ' + JSON.stringify(integrity.issues || []).slice(0, 300));

  /* ---------------- chi lo usa entra e ritrova i dati ---------------- */
  const given = is('l’amministratore dà una password all’atleta di una volta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athlete.id }), 200);
  const athletePass = given.temporaryPassword;
  assert.ok(athletePass, 'la password temporanea arriva una volta sola');
  const athleteSession = is('l’atleta di una volta entra', await login(athleteUser, athletePass), 200).token;
  const own = is('l’atleta legge il proprio archivio', await request('GET', '/api/state', athleteSession), 200);
  assert.ok(Array.isArray(own.foods) && own.foods.some(function (f) { return f.id === 'f_vecchio'; }),
    'l’atleta ritrova il suo alimento');

  /* ---------------- un secondo avvio non cambia niente ---------------- */
  await stop();
  await start();
  const again = is('l’amministratore rientra', await login('admin', adminPass), 200).token;
  const reread = is('l’amministratore rilegge l’archivio', await request('GET', '/api/state', again), 200);
  assert.equal(reread.schemaVersion, 18, 'il secondo avvio resta allo schema corrente');
  const againAthlete = reread.athletes.find(function (a) { return a.id === 'a_vecchio'; });
  assert.ok(againAthlete && againAthlete.name === 'Atleta di una volta', 'l’atleta resta');
  const againFood = reread.foods.find(function (f) { return f.id === 'f_vecchio'; });
  assert.ok(againFood && againFood.name === 'Panforte storico', 'l’alimento resta');
  is('l’atleta entra con la stessa password dopo il secondo avvio',
    await login(athleteUser, athletePass), 200);
});
