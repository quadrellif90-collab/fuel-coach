'use strict';

/* A3 · la terza prova senza prova, ora scritta: la copia giornaliera fuori dal
   database si ripristina dalla rotta.

   Perché serve: la copia fuori sede è la rete di sicurezza quando la tabella
   dello storico è il problema (`offsite.js` la scrive una al giorno, nel
   bucket `fuel-backups`). Il pannello mostra «Ripristina» sulla sua riga, ma
   finora quella strada non era mai stata percorsa da una prova: un ripristino
   che riporta un archivio mezzo vuoto o senza accessi si sarebbe scoperto
   solo il giorno del disastro.

   Come si prova senza Supabase: il figlio parte con
   `node --require test/fake-sb.js server.js` e un `SUPABASE_URL` che punta
   all'host finto (https://sb-fake.test). Il finto Supabase risponde alle
   stesse chiamate del vero — nessuna rete, nessuna credenziale reale. La copia
   la scrive il server stesso (`POST /api/cron/tick`, che con
   `FC_DISABLE_JOBS=1` è l'unico giro del lavoro periodico), con l'atleta già
   dentro l'archivio e con la sua password.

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
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');

test('HTTP: la copia fuori dal database si ripristina dalla rotta', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-offsite-'));
  const port = portPick();

  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    /* Senza l'interruttore il server girerebbe il lavoro periodico subito dopo
       l'avvio: la copia uscirebbe scritta prima che la prova dia la password
       all'atleta, e il tick successivo sarebbe saltato dalle venti ore di
       throttle. Così il tick è l'unico giro, al momento vero. */
    FC_DISABLE_JOBS: '1',
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    CRON_SECRET: crypto.randomBytes(18).toString('hex'),
    /* Il finto Supabase: lo stesso `fetch` del processo risponde all'host
       finto, così il server crede di parlare con lui. Nessuna rete vera. */
    SUPABASE_URL: 'https://sb-fake.test',
    SUPABASE_SERVICE_KEY: crypto.randomBytes(18).toString('hex')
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
    /* L'output si cattura: un server che muore durante l'avvio, con
       stdio ignorato, nascondeva la causa e la prova diceva solo «terminato». */
    let output = '';
    child = spawn(process.execPath, ['--require', path.join(root, 'test', 'fake-sb.js'), 'server.js'],
      { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', function (chunk) { output += chunk; });
    child.stderr.on('data', function (chunk) { output += chunk; });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) {
        throw new Error('server terminato durante l’avvio (codice ' + child.exitCode + '): ' +
          (output.trim() || 'nessun messaggio').slice(-1200));
      }
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto: ' + (output.trim() || 'nessun messaggio').slice(-1200));
  }

  async function request(method, url, token, body, headers) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(headers || {})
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

  /* L'attesa trenta secondi è la regola del progetto: nella build di Render,
     con la macchina carica, l'avvio superava i dieci (F-014). */
  await start();

  /* ---------------- un atleta con una password vera ---------------- */
  const admin = is('l’amministratore entra', await login('admin', adminPass), 200).token;
  const state = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = state.athletes[0].id;
  const athleteUser = state.auth[athleteId].user;
  const given = is('l’amministratore dà una password all’atleta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const firstPassword = given.temporaryPassword;
  assert.ok(firstPassword, 'la password temporanea arriva una volta sola');
  is('l’atleta entra con la sua password', await login(athleteUser, firstPassword), 200);

  /* ---------------- la copia la scrive il servizio ---------------- */
  /* Con FC_DISABLE_JOBS il lavoro periodico non gira da solo: il tick lo fa
     partire adesso, quando la password dell'atleta è già nell'archivio. La
     copia che ne esce è quella che un giorno vero si troverà nello Storage. */
  is('il tick scrive la copia giornaliera',
    await request('POST', '/api/cron/tick', '', {}, { 'x-cron-secret': env.CRON_SECRET }), 200);
  const backups = is('l’elenco delle copie mostra la copia del giorno',
    await request('GET', '/api/admin/backups', admin), 200);
  assert.equal(backups.offsite.available, true, 'lo Storage finto è raggiungibile');
  const names = (backups.offsite.copies || []).map(function (copy) { return copy.name; })
    .filter(function (name) { return /^fuel-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name); });
  assert.ok(names.length >= 1, 'c’è almeno una copia giornaliera: ' + JSON.stringify(backups.offsite.copies || []).slice(0, 200));
  /* L'elenco arriva dal più recente: la prima è quella di oggi. */
  const copyName = names[0];
  /* Il controllo della copia la legge nello Storage senza ripristinarla: se
     porta gli accessi, è la copia scritta dopo la password. Una copia
     precedente ne avrebbe zero, e la prova lo direbbe invece di fingere. */
  const checked = is('il controllo della copia la legge dallo Storage',
    await request('POST', '/api/admin/snapshot-check', admin, { offsite: copyName }), 200);
  assert.ok(checked.credentials >= 1, 'la copia porta gli accessi scritti con la password dell’atleta: ' +
    JSON.stringify(checked).slice(0, 200));

  /* ---------------- dopo la copia, l'archivio cambia ---------------- */
  const changed = is('l’amministratore cambia la password dell’atleta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const secondPassword = changed.temporaryPassword;
  assert.ok(secondPassword && secondPassword !== firstPassword, 'la nuova password è diversa');
  assert.equal((await login(athleteUser, firstPassword)).status, 401, 'la vecchia password non vale più');
  is('l’atleta entra con la nuova', await login(athleteUser, secondPassword), 200);

  /* ---------------- il ripristino dalla copia fuori sede ---------------- */
  const done = is('l’amministratore ripristina la copia del giorno',
    await request('POST', '/api/admin/restore', admin, { offsite: copyName, confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass }), 200);
  assert.equal(done.schemaVersion, 18, 'l’archivio ripristinato è allo schema corrente');
  assert.equal(done.athletes, state.athletes.length, 'gli atleti tornano dalla copia');
  assert.equal(done.credentialsReset, 0, 'la copia fuori sede porta le credenziali: nessuna azzerata');
  assert.equal(done.tombstoned, 0, 'nessun atleta cancellato');
  assert.ok(Number.isFinite(done.ms), 'il ripristino si misura');
  is('l’atleta entra di nuovo con la password di prima, tornata dalla copia',
    await login(athleteUser, firstPassword), 200);
  assert.equal((await login(athleteUser, secondPassword)).status, 401, 'la password del dopo-copia non esiste più');

  /* ---------------- le guardie, dalla stessa rotta ---------------- */
  assert.equal((await request('POST', '/api/admin/restore', admin, { offsite: copyName }, { 'x-reauth-password': adminPass })).status, 400,
    'senza `confirm: "RIPRISTINA"` il ripristino non parte');
  assert.equal((await request('POST', '/api/admin/restore', admin,
    { offsite: 'fuel-1999-01-01.json.gz', confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass })).status, 404,
    'una copia che non c’è risponde 404');
  assert.equal((await request('POST', '/api/admin/restore', admin,
    { offsite: 'cattivo.json.gz', confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass })).status, 404,
    'un nome che non è una copia risponde lo stesso 404: non si distingue da uno vuoto');
});
