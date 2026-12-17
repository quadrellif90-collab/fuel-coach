'use strict';
/* F-008: la disponibilità della configurazione iniziale dell'amministratore
   (`POST /api/admin-claim`). Quattro casi, uno per motivo: la variabile
   `ADMIN_PASSWORD`, nessun accesso coach, la finestra di 72 ore scaduta, e la
   password generata che si può ancora scegliere.

   La prova che c'era copriva solo il blocco per tentativi. Qui ci sono i quattro
   casi di disponibilità, il primo accesso dell'amministratore con la password
   scelta, e la finestra che dopo la prima volta si chiude.

   Le password nascono dentro la prova; le installazioni hanno archivi temporanei
   separati e porte effimere. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

/* Una installazione usa e getta: archivio suo, porta sua, server in processo. */
function instance() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-admin-claim-'));
  let child = null;
  let base = '';

  async function stop() {
    if (child && child.exitCode === null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    child = null;
  }

  async function start(env) {
    let output = '';
    let errors = '';
    child = spawn(process.execPath, ['server.js'], {
      cwd: root,
      env: Object.assign({
        PATH: process.env.PATH,
        NODE_ENV: 'test',
        FC_DISABLE_JOBS: '1',
        PORT: '0',
        DATA_DIR: dir
      }, env),
      stdio: ['ignore', 'pipe', 'pipe']
    });
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { errors += chunk; });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      const found = /RESTORE_PORT=(\d+)/.exec(output);
      if (found) {
        base = 'http://127.0.0.1:' + found[1];
        try {
          if ((await fetch(base + '/readyz', { signal: AbortSignal.timeout(500) })).ok) return;
        } catch (_) { /* avvio */ }
      }
      if (child.exitCode !== null) {
        throw new Error('server terminato durante l’avvio: ' + (errors.trim() || output.trim() || 'nessun messaggio'));
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto: ' + (errors.trim() || 'nessun messaggio'));
  }

  async function request(method, url, body, token) {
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
    try { payload = text ? JSON.parse(text) : {}; } catch (e) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }

  return { dir, start, stop, request, file: () => path.join(dir, 'state.json') };
}

test('F-008: la finestra dell’amministratore si apre una volta, solo nelle condizioni vere', { timeout: 120000 }, async (t) => {
  const coachPass = crypto.randomBytes(18).toString('hex');
  const newPass = crypto.randomBytes(12).toString('hex');

  /* 1. Installazione nuova: password generata, coach presente, finestra aperta.
     La password del coach sbagliata è 403, la nuova troppo corta è 400, poi si
     sceglie (200) e l'amministratore entra con quella. Una seconda volta è 409. */
  const fresh = instance();
  t.after(async () => { await fresh.stop(); fs.rmSync(fresh.dir, { recursive: true, force: true }); });
  await fresh.start({ COACH_PASSWORD: coachPass });
  assert.equal((await fresh.request('POST', '/api/admin-claim', { coachPass: 'sbagliata', newPass })).status, 403,
    'con la password del coach sbagliata non si configura');
  assert.equal((await fresh.request('POST', '/api/admin-claim', { coachPass, newPass: 'corta' })).status, 400,
    'la nuova password dell’amministratore ha un minimo');
  assert.equal((await fresh.request('POST', '/api/admin-claim', { coachPass, newPass })).status, 200,
    'con il coach giusto la finestra si usa');
  assert.equal((await fresh.request('POST', '/api/login', { user: 'admin', pass: newPass })).status, 200,
    'l’amministratore entra con la password scelta');
  assert.equal((await fresh.request('POST', '/api/admin-claim', { coachPass, newPass })).status, 409,
    'dopo la prima volta la finestra è chiusa');
  await fresh.stop();

  /* 2. Con `ADMIN_PASSWORD` nell'ambiente la finestra non si apre: quella
     password la gestisce la variabile, non l'app. */
  const envManaged = instance();
  t.after(async () => { await envManaged.stop(); fs.rmSync(envManaged.dir, { recursive: true, force: true }); });
  await envManaged.start({ ADMIN_PASSWORD: newPass });
  const fromEnv = await envManaged.request('POST', '/api/admin-claim', { coachPass, newPass });
  assert.equal(fromEnv.status, 409, 'con ADMIN_PASSWORD la finestra non si apre');
  assert.match(fromEnv.body.error || '', /ADMIN_PASSWORD/, 'il motivo dice quale variabile la gestisce');
  await envManaged.stop();

  /* 3. Senza un accesso coach non c'è con cosa dimostrare l'identità: 409. */
  const noCoach = instance();
  t.after(async () => { await noCoach.stop(); fs.rmSync(noCoach.dir, { recursive: true, force: true }); });
  await noCoach.start({});
  const withoutCoach = await noCoach.request('POST', '/api/admin-claim', { coachPass, newPass });
  assert.equal(withoutCoach.status, 409, 'senza coach la finestra non si apre');
  assert.match(withoutCoach.body.error || '', /non è più disponibile/, 'il motivo dice che non è più disponibile');
  await noCoach.stop();

  /* 4. Dopo 72 ore la finestra è chiusa anche se il coach c'è: si sposta la
     data di creazione nell'archivio e si riavvia. */
  const expired = instance();
  t.after(async () => { await expired.stop(); fs.rmSync(expired.dir, { recursive: true, force: true }); });
  await expired.start({ COACH_PASSWORD: coachPass });
  const info = await expired.request('GET', '/api/login-info');
  assert.equal(info.body.adminPasswordGenerated, true, 'all’avvio la password è generata');
  /* Il primo avvio tiene lo stato in memoria: una scrittura vera lo mette
     nell'archivio, e solo allora se ne legge la data. Si spegne prima di
     toccare l'archivio: un timer dell'audit (100 ms) o una scrittura del
     server riscriverebbe la data recente sopra quella spostata. */
  const coach = (await expired.request('POST', '/api/login', { user: 'coach', pass: coachPass })).body.token;
  assert.ok(coach, 'il coach entra');
  assert.equal((await expired.request('POST', '/api/groups', { name: 'QA finestra' }, coach)).status, 200,
    'una scrittura crea l’archivio');
  await expired.stop();
  const stored = JSON.parse(fs.readFileSync(expired.file(), 'utf8'));
  assert.ok(stored && stored.adminPass && stored.adminPass.createdAt, 'l’archivio dice quando è stata generata');
  stored.adminPass.createdAt = Date.now() - 73 * 3600 * 1000;
  fs.writeFileSync(expired.file(), JSON.stringify(stored));
  await expired.start({ COACH_PASSWORD: coachPass });
  const tooLate = await expired.request('POST', '/api/admin-claim', { coachPass, newPass });
  assert.equal(tooLate.status, 409, 'dopo 72 ore la finestra è chiusa');
  assert.match(tooLate.body.error || '', /non è più disponibile/, 'il motivo dice che non è più disponibile');
  await expired.stop();
});
