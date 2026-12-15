'use strict';
/* La prova del fronte A3: l'archivio si esporta, si ripristina, e un ripristino
   non deve lasciare fuori le persone in silenzio.

   Perché serve: l'esportazione è la copia che l'amministratore tiene per il
   disastro. Senza `?credentials=1` la copia non porta le credenziali degli
   atleti, e il ripristino le rigenera: chi aveva la sua password ne trova una
   che nessuno conosce. Una copia così si ripristina solo se chi lo fa lo dice.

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

test('HTTP: l’archivio esportato si ripristina, e senza credenziali lo dice', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-archive-'));
  const port = portPick();

  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: crypto.randomBytes(18).toString('hex'),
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
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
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
    return { status: response.status, body: await response.json() };
  }

  async function login(user, pass) {
    return request('POST', '/api/login', '', { user, pass });
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 160));
    return answer.body;
  }

  await start();

  /* ---------------- un atleta con una password vera ---------------- */
  const admin = is('l’amministratore entra', await login('admin', adminPass), 200).token;
  const state = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = state.athletes[0].id;
  const athleteUser = state.auth[athleteId].user;
  const given = is('l’amministratore dà una password all’atleta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const athletePass = given.temporaryPassword;
  assert.ok(athletePass, 'la password temporanea arriva una volta sola');
  is('l’atleta entra con la sua password', await login(athleteUser, athletePass), 200);

  /* ---------------- esportazione con le credenziali ---------------- */
  const full = is('l’amministratore esporta con le credenziali',
    await request('GET', '/api/admin/export?credentials=1', admin, null, { 'x-reauth-password': adminPass }), 200);
  assert.ok(full.auth && full.auth[athleteId], 'la copia chiesta con le credenziali le porta');
  assert.equal(full.exportedBy, 'admin', 'la copia dice chi l’ha scritta');
  assert.equal(full.sessions, undefined, 'le sessioni non finiscono nella copia');
  assert.equal(full.invites, undefined, 'i link di invito non finiscono nella copia');
  assert.equal(full.mfa, undefined, 'SEC-10: MFA non finisce nella copia');
  assert.equal(full.passkeys, undefined, 'SEC-10: passkey non finiscono nella copia');
  assert.ok(full.exportIntegrity && full.exportIntegrity.digest, 'SEC-10: copia sigillata da impronta');

  /* ---------------- il ripristino non cambia le password ---------------- */
  const done = is('l’amministratore ripristina la copia completa',
    await request('POST', '/api/admin/restore', admin, { snapshot: full, confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass }), 200);
  assert.equal(done.schemaVersion, 18, 'l’archivio ripristinato è allo schema corrente');
  assert.equal(done.athletes, state.athletes.length, 'gli atleti tornano tutti');
  assert.equal(done.credentialsReset, 0, 'la copia con le credenziali non azzera nessun accesso');
  is('dopo il ripristino l’atleta entra con la stessa password', await login(athleteUser, athletePass), 200);

  /* ---------------- le due guardie del ripristino ---------------- */
  assert.equal((await request('POST', '/api/admin/restore', admin, { snapshot: full }, { 'x-reauth-password': adminPass })).status, 400,
    'senza `confirm: "RIPRISTINA"` il ripristino non parte');
  assert.equal((await request('POST', '/api/admin/restore', admin, { snapshot: {}, confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass })).status, 400,
    'un archivio senza atleti non si ripristina');

  /* ---------------- la copia senza credenziali ---------------- */
  const plain = is('l’amministratore esporta senza credenziali',
    await request('GET', '/api/admin/export', admin, null, { 'x-reauth-password': adminPass }), 200);
  assert.equal(plain.auth, undefined, 'senza `?credentials=1` la copia non porta le credenziali');
  assert.equal(plain.adminPass, undefined, 'e nemmeno la password dell’amministratore');

  const silent = await request('POST', '/api/admin/restore', admin, { snapshot: plain, confirm: 'RIPRISTINA' }, { 'x-reauth-password': adminPass });
  assert.equal(silent.status, 409,
    'una copia senza credenziali non si ripristina in silenzio: gli atleti resterebbero fuori — ' +
    silent.status + ' ' + JSON.stringify(silent.body).slice(0, 160));
  assert.equal(silent.body.code, 'credentials-missing', 'la risposta dice perché');

  /* Chi lo fa apposta lo dice, e la risposta dice quanti accessi ha azzerato. */
  const onPurpose = is('l’amministratore ripristina lo stesso, sapendolo',
    await request('POST', '/api/admin/restore', admin, {
      snapshot: plain, confirm: 'RIPRISTINA', resetCredentials: true
    }, { 'x-reauth-password': adminPass }), 200);
  assert.ok(onPurpose.credentialsReset >= 1, 'il ripristino dice quanti accessi ha azzerato');
  assert.equal((await login(athleteUser, athletePass)).status, 401,
    'azzerati gli accessi, la vecchia password non vale più');
});
