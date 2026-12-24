'use strict';
/* `/opsz` non deve dipendere dalla sveglia esterna di GitHub: il lavoro
   periodico gira nel processo, e la copia di ripristino nell'archivio è una
   seconda protezione accanto all'artefatto cifrato fuori sede. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), net = require('node:net');
const { spawn } = require('node:child_process'), { once } = require('node:events');

function freePort() {
  return new Promise(function (resolve, reject) {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', function () {
      const port = probe.address().port;
      probe.close(function () { resolve(port); });
    });
  });
}

test('HTTP sonde: /opsz usa il lavoro periodico interno e la copia di ripristino', { timeout: 120000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-ops-'));
  const pass = crypto.randomBytes(18).toString('hex');
  const token = crypto.randomBytes(20).toString('hex');
  const port = await freePort();
  const env = {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    PORT: String(port),
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    BACKUP_TOKEN: token,
    CRON_SECRET: token
  };
  let child;
  t.after(async () => {
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let output = '';
  const startedAt = Date.now();
  child = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (b) => { output += b; });
  child.stderr.on('data', (b) => { output += b; });

  const base = 'http://127.0.0.1:' + port;
  const get = async (url) => {
    const r = await fetch(base + url);
    return { status: r.status, body: await r.json() };
  };
  let ready = null;
  /* Trenta secondi, come le altre prove HTTP: la build di Render ha meno CPU
     della macchina di sviluppo, e con dieci secondi questo file cadeva a caso
     (F-014). Un processo morto si vede subito, perché il ciclo esce. */
  for (let i = 0; i < 300; i += 1) {
    try {
      const r = await get('/readyz');
      if (r.status === 200) { ready = r; break; }
    } catch (e) { /* il server sta ancora ascoltando */ }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, 'il server non è diventato pronto: ' + output.slice(-500));
  assert.equal(ready.body.ready, true);

  /* Nessuna chiamata a /api/cron/tick: il cron deve risultare fresco grazie al
     lavoro periodico del processo. */
  const first = await get('/opsz');
  assert.equal(first.body.cron, true, 'il lavoro periodico interno deve soddisfare il cron');
  assert.equal(first.body.backup, false, 'nessuna ricevuta di backup ancora');
  assert.equal(first.body.backupRecent, false);
  assert.equal(first.body.backupHours, null, 'mai fatto: nessuna età da mostrare');
  assert.equal(first.body.snapshot, false, 'archivio su file: nessuna copia remota');
  assert.equal(first.status, 503, 'senza backup fuori sede la sonda resta in allarme');

  /* Il pannello Backup del coach mostra la stessa età, prima della soglia. */
  const unauth = await fetch(base + '/api/backup-status');
  assert.equal(unauth.status, 401, 'lo stato del backup richiede una sessione');
  const login = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
    body: JSON.stringify({ user: 'coach', pass })
  });
  const coachToken = (await login.json()).token;
  assert.ok(coachToken, 'login coach non riuscito');
  const asCoach = async (url) => {
    const r = await fetch(base + url, {
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', Authorization: 'Bearer ' + coachToken }
    });
    return { status: r.status, body: await r.json() };
  };
  const empty = await asCoach('/api/backup-status');
  assert.equal(empty.status, 200);
  assert.deepEqual([empty.body.at, empty.body.hours, empty.body.recent, empty.body.stale], [null, null, false, true]);
  assert.deepEqual([empty.body.warnHours, empty.body.stopHours], [36, 72]);

  const receipt = await fetch(base + '/api/ops/backup-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', 'x-backup-token': token },
    body: '{}'
  });
  assert.equal(receipt.status, 200);

  const after = await get('/opsz');
  assert.equal(after.status, 200);
  assert.deepEqual(Object.keys(after.body).sort(),
    ['backup', 'backupHours', 'backupRecent', 'cron', 'memory', 'ok', 'probes', 'ready', 'snapshot', 'uptimeMinutes', 'workMinutes']);
  assert.equal(after.body.ok, true);
  assert.ok(after.body.memory && Number.isFinite(after.body.memory.rssMb) && Number.isFinite(after.body.memory.heapUsedMb),
    '/opsz mostra RSS e heap usato in MB');
  assert.equal(after.body.memory.thresholdMb, 256, 'soglia dichiarata della memoria');
  assert.equal(after.body.memory.over, false, 'sotto soglia non c’è avviso');
  assert.equal(after.body.memory.warning, '');
  assert.equal(after.body.backup, true);
  assert.equal(after.body.backupRecent, true);
  assert.equal(after.body.backupHours, 0);
  assert.equal(after.body.cron, true);
  /* L'età del lavoro periodico si confronta con il suo periodo (65 s), non con
     zero: fra un giro e l'altro l'età cresce fino al giro successivo, e su una
     macchina lenta la lettura arriva a metà intervallo. F-045: la build di
     Render si fermava qui due volte di fila, e la riprova isolata — più veloce
     — passava. «Meno di un minuto» è la stessa regola che legge chi guarda
     `/opsz` (Docs/ADMIN.md: oltre 25 minuti il lavoro non gira). */
  assert.ok(Number.isFinite(after.body.workMinutes) && after.body.workMinutes <= 1,
    'il lavoro periodico deve essere in corso (età entro il suo periodo): ' + after.body.workMinutes);
  /* L'uptime si confronta con il tempo davvero trascorso da quando il processo
     è stato avviato, non con zero: su una build lenta il minuto scade. */
  const elapsedMinutes = Math.round((Date.now() - startedAt) / 60000);
  assert.ok(Math.abs(after.body.uptimeMinutes - elapsedMinutes) <= 1,
    'uptimeMinutes ' + after.body.uptimeMinutes + ' non corrisponde ai ' + elapsedMinutes + ' minuti trascorsi');
  assert.ok(after.body.probes.readyz >= 1, 'il polling su /readyz deve essere contato');
  assert.ok(after.body.probes.opsz >= 2, 'ogni lettura di /opsz si conta');
  assert.equal(after.body.probes.lastPath, '/opsz');
  assert.ok(Number.isFinite(after.body.probes.lastMinutes));

  const fresh = await asCoach('/api/backup-status');
  assert.equal(fresh.status, 200);
  assert.equal(fresh.body.hours, 0, 'la ricevuta appena registrata ha età zero');
  assert.equal(fresh.body.recent, true);
  assert.equal(fresh.body.stale, false);
  assert.ok(fresh.body.at > 0, 'la data dell’ultimo backup deve essere nota');

  /* Recupero delle password dimenticate: credenziale tecnica + conferma. */
  const post = (url, headers, body) => fetch(base + url, {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, headers),
    body: JSON.stringify(body || {})
  });
  assert.equal((await post('/api/ops/reset-passwords', {}, { confirm: 'RESET' })).status, 403,
    'senza token il recupero deve essere chiuso');
  assert.equal((await post('/api/ops/reset-passwords', { 'x-backup-token': token + 'x' }, { confirm: 'RESET' })).status, 403,
    'un token sbagliato non reimposta nulla');
  assert.equal((await post('/api/ops/reset-passwords', { 'x-backup-token': token }, {})).status, 400,
    'serve la conferma esplicita');

  /* Recupero per email: senza posta configurata si ferma **prima** di cambiare
     le password, così non si resta senza accesso e senza email. */
  const noMail = await post('/api/ops/reset-passwords', { 'x-backup-token': token }, { confirm: 'RESET', email: true });
  assert.equal(noMail.status, 409, 'senza posta configurata il recupero per email si ferma');
  const noMailBody = await noMail.json();
  assert.match(noMailBody.error, /posta non configurata/);
  assert.equal(noMailBody.coach, undefined, 'nessuna password torna al chiamante in modalità email');
  assert.equal(noMailBody.admin, undefined);

  const reset = await post('/api/ops/reset-passwords', { 'x-backup-token': token }, { confirm: 'RESET' });
  assert.equal(reset.status, 200, 'il recupero con la credenziale tecnica deve riuscire');
  const newPasswords = await reset.json();
  assert.ok(newPasswords.admin.password && newPasswords.admin.password.length >= 12, 'password amministratore generata');
  assert.equal(newPasswords.coach, undefined, 'il recupero non tocca il coach: le password le assegna l’amministratore');

  const oldSession = await asCoach('/api/backup-status');
  assert.equal(oldSession.status, 200, 'il recupero dell’amministratore non chiude la sessione del coach');

  const loginWith = async (user, pass) => {
    const r = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      body: JSON.stringify({ user, pass })
    });
    return r.status;
  };
  assert.equal(await loginWith('coach', pass), 200, 'la password del coach resta quella di prima');
  assert.equal(await loginWith('admin', pass), 401, 'la vecchia password dell’amministratore non vale più');
  assert.equal(await loginWith('admin', newPasswords.admin.password), 200, 'la nuova password dell’amministratore deve entrare');

  /* Le variabili d'ambiente sono ancora impostate: la scelta fatta ora prevale
     per l'amministratore, mentre il coach non è stato toccato. */
  const info = await get('/api/login-info');
  assert.equal(info.body.adminPasswordFromEnv, false, 'la password scelta prevale sull’ambiente');
  assert.equal(info.body.coachPasswordFromEnv, true, 'il coach non è stato toccato: resta quella dell’ambiente');
});

/* Regole pure: la copia dentro l'archivio non tiene verde la sonda quando il
   backup cifrato fuori sede è vecchio. Soglia tollerante: 72 ore. */
test('stato operativo: un backup fuori sede troppo vecchio fa scattare la sonda', () => {
  const { opsStatus, OPS_WINDOWS } = require('../readiness');
  const now = Date.parse('2026-11-30T12:00:00Z');
  const hoursAgo = (h) => now - h * 3600000;
  const base = { now, ready: true, workAt: hoursAgo(0.2), bootAt: hoursAgo(9), jobsEnabled: true, snapshotAt: hoursAgo(0.5) };

  const fresh = opsStatus(Object.assign({}, base, { backupAt: hoursAgo(20) }));
  assert.deepEqual([fresh.ok, fresh.backup, fresh.backupRecent, fresh.backupHours], [true, true, true, 20]);

  /* Ritardo di GitHub: oltre le 36 ore ma entro le 72 resta verde. */
  const late = opsStatus(Object.assign({}, base, { backupAt: hoursAgo(50) }));
  assert.deepEqual([late.ok, late.backup, late.backupRecent, late.backupHours], [true, true, false, 50]);

  /* Troppo vecchio: rosso anche con la copia di ripristino recente e il cron fresco. */
  const stale = opsStatus(Object.assign({}, base, { backupAt: hoursAgo(OPS_WINDOWS.backupMaxAgeMs / 3600000 + 1) }));
  assert.deepEqual([stale.ok, stale.backup, stale.backupHours, stale.snapshot], [false, false, 73, true]);

  /* Mai fatto: rosso. */
  const never = opsStatus(Object.assign({}, base, { backupAt: 0 }));
  assert.deepEqual([never.ok, never.backup, never.backupHours], [false, false, null]);

  /* Archivio non pronto o lavoro periodico fermo: rosso comunque. */
  assert.equal(opsStatus(Object.assign({}, base, { backupAt: hoursAgo(1), ready: false })).ok, false);
  assert.equal(opsStatus(Object.assign({}, base, { backupAt: hoursAgo(1), workAt: hoursAgo(30), bootAt: hoursAgo(9) })).ok, false);
});

test('la sonda /readyz sveglia il lavoro periodico anche senza ping', { timeout: 120000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-readyz-'));
  const pass = crypto.randomBytes(18).toString('hex');
  const port = await freePort();
  /* Senza il timer interno: se il lavoro gira, l'unica causa è la sonda. */
  const env = {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    PORT: String(port),
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass
  };
  let child;
  t.after(async () => {
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let output = '';
  child = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (b) => { output += b; });
  child.stderr.on('data', (b) => { output += b; });
  const base = 'http://127.0.0.1:' + port;
  const get = async (url) => {
    const r = await fetch(base + url);
    return { status: r.status, body: await r.json() };
  };
  let ready = null;
  /* Trenta secondi, come le altre prove HTTP: la build di Render ha meno CPU
     della macchina di sviluppo, e con dieci secondi questo file cadeva a caso
     (F-014). Un processo morto si vede subito, perché il ciclo esce. */
  for (let i = 0; i < 300; i += 1) {
    try {
      const r = await get('/readyz');
      if (r.status === 200) { ready = r; break; }
    } catch (e) { /* il server sta ancora ascoltando */ }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, 'il server non è diventato pronto: ' + output.slice(-500));

  /* Il primo /readyz del polling ha già svegliato il lavoro: la sonda lo
     dichiara con l'età del lavoro entro il suo periodo e la cron fresca.
     Nessun /api/ping viene chiamato in questo test. L'età si legge come nel
     primo caso (F-045): zero sarebbe un'affermazione sull'orologio, non sul
     comportamento. */
  let ops = await get('/opsz');
  assert.ok(Number.isFinite(ops.body.workMinutes) && ops.body.workMinutes <= 1,
    '/readyz deve far partire il lavoro periodico: ' + ops.body.workMinutes);
  assert.equal(ops.body.cron, true, 'senza sveglia esterna la cron resterebbe ferma');
  assert.ok(ops.body.probes.readyz >= 1, 'le sonde del polling sono state contate');
  assert.equal(ops.body.probes.ping, 0, 'il test non ha mai chiamato /api/ping');

  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  const at = server.indexOf("pathname === '/readyz' || pathname === '/opsz'");
  assert.ok(at > 0, 'manca la rotta condivisa /readyz e /opsz');
  const block = server.slice(at, at + 900);
  assert.match(block, /noteProbe\(pathname === '\/readyz' \? 'readyz' : 'opsz'/, 'la sonda deve essere contata');
  assert.match(block, /wakeScheduledWork\(\)/, '/readyz deve svegliare il lavoro periodico');
});
