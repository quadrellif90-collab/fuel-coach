'use strict';

/* Il recapito per le segnalazioni di sicurezza si sceglie dal pannello Sistema:
   lo salva solo l'amministratore nell'archivio, un recapito sbagliato non entra
   e /.well-known/security.txt lo pubblica. Senza recapito il file dice che non è
   configurato, non se ne inventa uno. */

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

test('pannello Sistema: il modulo del contatto di sicurezza', function () {
  const admin = fs.readFileSync(path.join(root, 'extras-admin.js'), 'utf8');
  assert.match(admin, /function contactCard\(/, 'manca il riquadro del contatto');
  assert.match(admin, /id="securityContactInput"/, 'manca il campo del recapito');
  assert.match(admin, /data-admin-system="security-contact-save"/, 'manca il salvataggio del recapito');
  assert.ok(admin.includes('/api/admin/security-contact'), 'il pannello non usa la rotta del recapito');
  assert.match(admin, /Lascia vuoto e salva per togliere il recapito/, 'non si dice come togliere il recapito');
});

test('HTTP: il contatto si salva nell’archivio, lo cambia solo l’amministratore, uno sbagliato non entra', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-contact-'));
  const password = crypto.randomBytes(18).toString('hex');
  const secret = crypto.randomBytes(32).toString('hex');
  let child;
  let base = '';
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    child = null;
  }
  async function start(extraEnv) {
    const port = portPick();
    child = spawn(process.execPath, ['server.js'], {
      cwd: root,
      env: {
        PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
        FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
        FC_SECRET_KEY: secret, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '',
        SECURITY_CONTACT: '', ...(extraEnv || {})
      },
      stdio: 'ignore'
    });
    base = 'http://127.0.0.1:' + port;
    for (let i = 0; i < 300; i += 1) {
      try { if (await waitReady(base)) return; } catch (_) { /* attesa */ }
      if (child.exitCode !== null) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    assert.fail('server non pronto');
  }
  t.after(async function () {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const r = await request('POST', '/api/login', '', { user: user, pass: pass || password });
    assert.equal(r.status, 200, 'login ' + user);
    return r.body.token;
  }
  async function securityTxt() {
    const response = await fetch(base + '/.well-known/security.txt');
    return { status: response.status, body: await response.text() };
  }
  async function systemRow(admin) {
    const system = await request('GET', '/api/admin/system', admin);
    assert.equal(system.status, 200);
    return {
      summary: system.body.securityContact,
      row: system.body.rows.filter(function (row) { return row.key === 'contatto'; })[0]
    };
  }
  function assertNoContact(text) {
    assert.doesNotMatch(text, /^Contact:/m, 'nessun Contact senza recapito');
    assert.match(text, /^# Contact non configurato/m, 'la mancanza si dichiara');
  }

  await start();
  const admin = await login('admin');
  const coach = await login('coach');
  const state = await request('GET', '/api/state', coach);
  assert.equal(state.status, 200);
  const athlete = state.body.athletes[0];
  const code = await request('POST', '/api/code', coach, { id: athlete.id, code: password });
  assert.equal(code.status, 200);
  const athleteToken = await login(state.body.auth[athlete.id].user);

  let current = await systemRow(admin);
  assert.equal(current.summary.configured, false, 'senza recapito non è configurato');
  assert.equal(current.summary.source, 'none');
  assert.equal(current.row.state, 'spento');
  assert.equal(current.row.value, 'non configurato');
  assert.match(current.row.hint, /pannello Sistema/);
  assertNoContact((await securityTxt()).body);

  /* Lo cambia solo l'amministratore. */
  const noAuth = await request('POST', '/api/admin/security-contact', '', { contact: 'mailto:coach@example.org' });
  assert.equal(noAuth.status, 401);
  const byCoach = await request('POST', '/api/admin/security-contact', coach, { contact: 'mailto:coach@example.org' });
  assert.equal(byCoach.status, 403);
  const byAthlete = await request('POST', '/api/admin/security-contact', athleteToken, { contact: 'mailto:atleta@example.org' });
  assert.equal(byAthlete.status, 403);
  assertNoContact((await securityTxt()).body, 'i ruoli non amministratori non cambiano il recapito');

  /* Un recapito sbagliato non entra. */
  for (const bad of ['http://example.org', 'sicurezza@example.org', 'mailto:nonvalido',
    'mailto:a@b.it\nContact: mailto:male@example.org', 'https://', 'x'.repeat(301)]) {
    const invalid = await request('POST', '/api/admin/security-contact', admin, { contact: bad });
    assert.equal(invalid.status, 400, 'recapito rifiutato: ' + bad.slice(0, 40));
    assert.match(invalid.body.error, /recapito non valido/);
  }
  current = await systemRow(admin);
  assert.equal(current.summary.configured, false, 'i recapiti sbagliati non sono entrati');
  assertNoContact((await securityTxt()).body);

  /* Recapito valido: entra nell'archivio e si pubblica con la scadenza. */
  const saved = await request('POST', '/api/admin/security-contact', admin, { contact: '  mailto:sicurezza@example.org  ' });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.securityContact.configured, true);
  assert.equal(saved.body.securityContact.contact, 'mailto:sicurezza@example.org');
  assert.equal(saved.body.securityContact.stored, 'mailto:sicurezza@example.org');
  assert.equal(saved.body.securityContact.source, 'archive');
  const savedFile = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  assert.equal(savedFile.securityContact, 'mailto:sicurezza@example.org', 'il recapito sta nell’archivio');
  current = await systemRow(admin);
  assert.equal(current.summary.source, 'archive');
  assert.equal(current.row.state, 'ok');
  assert.equal(current.row.value, 'mailto:sicurezza@example.org');
  const published = await securityTxt();
  assert.equal(published.status, 200);
  assert.match(published.body, /^Contact: mailto:sicurezza@example\.org$/m);
  assert.match(published.body, /^Expires: \d{4}-\d\d-\d\dT/m);
  assert.match(published.body, /^Policy: /m);

  /* Uno sbagliato dopo uno valido lascia quello buono. */
  const badLater = await request('POST', '/api/admin/security-contact', admin, { contact: 'javascript:alert(1)' });
  assert.equal(badLater.status, 400);
  current = await systemRow(admin);
  assert.equal(current.summary.contact, 'mailto:sicurezza@example.org');
  assert.match((await securityTxt()).body, /^Contact: mailto:sicurezza@example\.org$/m);

  /* Si può cambiare con un URL https. */
  const https = await request('POST', '/api/admin/security-contact', admin, { contact: 'https://example.org/security' });
  assert.equal(https.status, 200);
  assert.match((await securityTxt()).body, /^Contact: https:\/\/example\.org\/security$/m);

  /* Il recapito sopravvive al riavvio e vince sull'ambiente. */
  await stop();
  await start({ SECURITY_CONTACT: 'mailto:ambiente@example.org' });
  const adminAgain = await login('admin');
  current = await systemRow(adminAgain);
  assert.equal(current.summary.source, 'archive');
  assert.equal(current.summary.contact, 'https://example.org/security');
  assert.match((await securityTxt()).body, /^Contact: https:\/\/example\.org\/security$/m);

  /* Vuoto lo toglie: il file torna a dire che non è configurato. */
  const cleared = await request('POST', '/api/admin/security-contact', adminAgain, { contact: '' });
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.securityContact.configured, false);
  assert.equal(cleared.body.securityContact.source, 'none');
  current = await systemRow(adminAgain);
  assert.equal(current.row.state, 'spento');
  assert.equal(current.row.value, 'non configurato');
  assertNoContact((await securityTxt()).body);
});
