'use strict';

/* Checklist di consegna di una nuova installazione: esiti chiari per ogni voce,
   passo da fare per quelle mancanti, monitoraggio con ricevuta e nessuna
   modifica all'archivio. */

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
const checklistBook = require('../delivery-checklist.js');

const root = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };

const NOW = Date.parse('2026-12-31T10:00:00Z');

function completeContext() {
  return {
    supabase: { url: true, key: true, configured: true, error: '' },
    crypto: { configured: true, source: 'env', error: '' },
    accounts: { admin: true, staff: 2 },
    backup: { lastBackupAt: NOW - 3600000, restoreAt: 0, restoreOk: false },
    monitoring: { probes: { healthz: 5, readyz: 2, opsz: 2, ping: 1, lastAt: NOW - 600000, lastPath: '/opsz' } },
    email: { configured: true, verified: true },
    channels: { configured: ['Telegram'], chosen: ['Telegram'] },
    version: { app: '5.210.0', package: '5.210.0', schema: 18, currentSchema: 18, archiveTooNew: null }
  };
}

function byId(result, id) {
  return result.items.find(function (item) { return item.id === id; });
}

test('la checklist sta nel pannello Sistema e il modulo è collegato', function () {
  const admin = read('extras-admin.js');
  const server = read('server.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  assert.match(admin, /function deliveryChecklistCard\(/);
  assert.match(admin, /Consegna nuova installazione/);
  assert.match(admin, /deliveryChecklistCard\(\)/);
  assert.match(admin, /Passo:/);
  assert.match(admin, /da fare/);
  assert.match(admin, /non configura servizi esterni, non invia messaggi e non modifica l’archivio/);
  assert.match(server, /deliveryChecklistBook\.build/);
  assert.match(server, /deliveryChecklistChannels/);
  assert.match(docker, /delivery-checklist\.js/);
  assert.ok(pkg.scripts.check.includes('delivery-checklist.js'));
});

test('tutte le voci in ordine: otto controlli con esito ok e nessun passo', function () {
  const ctx = completeContext();
  const before = JSON.stringify(ctx);
  const result = checklistBook.build(ctx, { now: NOW });
  assert.equal(result.total, 8);
  assert.equal(result.ok, 8);
  assert.equal(result.missingCount, 0);
  assert.equal(result.ready, true);
  assert.deepEqual(result.items.map(function (row) { return row.id; }), [
    'supabase', 'crypto', 'accounts', 'backup', 'monitoring', 'email', 'channels', 'version'
  ]);
  result.items.forEach(function (row) {
    assert.equal(row.status, 'ok', row.id + ': ' + row.value + ' ' + row.detail);
    assert.equal(row.ok, true);
    assert.equal(row.step, '', 'una voce in ordine non ha un passo da fare');
    assert.ok(row.label.length > 0);
  });
  assert.match(result.summary, /Tutte le 8 voci sono in ordine/);
  assert.match(byId(result, 'supabase').detail, /SUPABASE_URL e SUPABASE_SERVICE_KEY presenti/);
  assert.match(byId(result, 'crypto').detail, /FC_SECRET_KEY presente/);
  assert.match(byId(result, 'accounts').detail, /Amministratore: presente.*Account staff attivi: 2/);
  assert.match(byId(result, 'backup').detail, /ultima copia .*UTC/);
  assert.match(byId(result, 'monitoring').detail, /\/opsz 2/);
  assert.match(byId(result, 'email').value, /verificata/);
  assert.match(byId(result, 'channels').value, /Telegram/);
  assert.match(byId(result, 'version').detail, /Versione in esecuzione: 5\.210\.0/);
  assert.equal(JSON.stringify(ctx), before, 'la checklist non modifica il contesto');
});

test('voci mancanti: ogni voce dice cosa manca e il passo da fare', function () {
  const result = checklistBook.build({
    supabase: { url: false, key: false, configured: false, error: '' },
    crypto: { configured: false, source: '', error: 'FC_SECRET_KEY non impostata' },
    accounts: { admin: false, staff: 0 },
    backup: {},
    monitoring: { probes: {} },
    email: { configured: false, verified: false },
    channels: {},
    version: { app: '5.210.0', package: '5.209.0', schema: 17, currentSchema: 18, archiveTooNew: null }
  }, { now: NOW });
  assert.equal(result.ready, false);
  assert.equal(result.missingCount, 7);
  assert.equal(byId(result, 'email').status, 'ok', 'l’email non configurata è dichiarata facoltativa');
  assert.match(byId(result, 'email').value, /facoltativa/);
  assert.match(byId(result, 'email').detail, /dichiarata facoltativa/);
  for (const id of ['supabase', 'crypto', 'accounts', 'backup', 'monitoring', 'channels', 'version']) {
    const row = byId(result, id);
    assert.equal(row.status, 'missing', id);
    assert.equal(row.ok, false);
    assert.ok(row.step.length > 20, id + ': manca il passo da fare');
    assert.ok(row.value.length > 0, id + ': manca l’esito');
  }
  assert.match(byId(result, 'supabase').step, /SUPABASE_URL/);
  assert.match(byId(result, 'crypto').step, /FC_SECRET_KEY/);
  assert.match(byId(result, 'accounts').step, /amministratore/i);
  assert.match(byId(result, 'accounts').step, /account staff/);
  assert.match(byId(result, 'backup').step, /Backup|ripristino/);
  assert.match(byId(result, 'monitoring').step, /monitoraggio esterno/);
  assert.match(byId(result, 'channels').step, /Canali/);
  assert.match(byId(result, 'version').step, /package\.json/);
  assert.match(byId(result, 'version').step, /schema dell’archivio/);
  assert.match(result.summary, /1 di 8 voci in ordine/);
  assert.match(result.summary, /7 da completare/);
});

test('backup, ripristino, monitoraggio, email e versione seguono le soglie dichiarate', function () {
  const ctx = completeContext();

  /* Una prova di ripristino recente e riuscita basta, senza copia. */
  const restoreOnly = checklistBook.build(Object.assign({}, ctx, {
    backup: { lastBackupAt: 0, restoreAt: NOW - 3600000, restoreOk: true }
  }), { now: NOW });
  assert.equal(byId(restoreOnly, 'backup').status, 'ok');
  assert.match(byId(restoreOnly, 'backup').value, /prova di ripristino recente/);

  /* Copia vecchia e prova fallita: voce mancante. */
  const stale = checklistBook.build(Object.assign({}, ctx, {
    backup: { lastBackupAt: NOW - 50 * 3600000, restoreAt: NOW - 3600000, restoreOk: false }
  }), { now: NOW });
  assert.equal(byId(stale, 'backup').status, 'missing');
  assert.match(byId(stale, 'backup').detail, /non riuscita/);

  /* Solo /healthz non basta come ricevuta di monitoraggio. */
  const healthOnly = checklistBook.build(Object.assign({}, ctx, {
    monitoring: { probes: { healthz: 9, readyz: 0, opsz: 0, ping: 0, lastAt: NOW - 60000, lastPath: '/healthz' } }
  }), { now: NOW });
  assert.equal(byId(healthOnly, 'monitoring').status, 'missing');
  assert.match(byId(healthOnly, 'monitoring').value, /nessuna ricevuta/);

  /* Ricevuta di /opsz vecchia oltre la soglia: da verificare. */
  const oldProbe = checklistBook.build(Object.assign({}, ctx, {
    monitoring: { probes: { healthz: 0, readyz: 0, opsz: 3, ping: 0, lastAt: NOW - 3 * 3600000, lastPath: '/opsz' } }
  }), { now: NOW });
  assert.equal(byId(oldProbe, 'monitoring').status, 'missing');
  assert.match(byId(oldProbe, 'monitoring').value, /ricevuta vecchia/);
  assert.match(byId(oldProbe, 'monitoring').step, /120 minuti/);

  /* Email configurata ma non verificata: resta facoltativa. */
  const unverifiedEmail = checklistBook.build(Object.assign({}, ctx, {
    email: { configured: true, verified: false }
  }), { now: NOW });
  assert.equal(byId(unverifiedEmail, 'email').status, 'ok');
  assert.match(byId(unverifiedEmail, 'email').value, /facoltativa/);
  assert.match(byId(unverifiedEmail, 'email').detail, /non verificato/);

  /* Chiave derivata: presente, ma è meglio una chiave dedicata. */
  const derived = checklistBook.build(Object.assign({}, ctx, {
    crypto: { configured: true, source: 'derived', error: '' }
  }), { now: NOW });
  assert.equal(byId(derived, 'crypto').status, 'ok');
  assert.match(byId(derived, 'crypto').value, /derivata/);
  assert.match(byId(derived, 'crypto').detail, /FC_SECRET_KEY/);

  /* Canali configurati sul server ma non ancora scelti da nessuno. */
  const configuredOnly = checklistBook.build(Object.assign({}, ctx, {
    channels: { configured: ['Telegram', 'WhatsApp'], chosen: [] }
  }), { now: NOW });
  assert.equal(byId(configuredOnly, 'channels').status, 'ok');
  assert.match(byId(configuredOnly, 'channels').value, /configurati: Telegram, WhatsApp/);

  /* Archivio più nuovo del codice. */
  const future = checklistBook.build(Object.assign({}, ctx, {
    version: { app: '5.210.0', package: '5.210.0', schema: 18, currentSchema: 18, archiveTooNew: { archive: 19, server: 18 } }
  }), { now: NOW });
  assert.equal(byId(future, 'version').status, 'missing');
  assert.match(byId(future, 'version').step, /archivio è più nuovo del codice/);
});

test('HTTP: la checklist è nel Sistema dell’amministratore, legge le ricevute e non tocca l’archivio', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-delivery-checklist-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const env = {
    PATH: process.env.PATH,
    DATA_DIR: dir,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: '',
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: ''
  };
  let child = null;
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    const base = 'http://127.0.0.1:' + port;
    let up = false;
    for (let i = 0; i < 300; i += 1) {
      try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
      if (child.exitCode !== null) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    assert.ok(up, 'il server non è partito');
    return base;
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    child = null;
  }
  t.after(async function () {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const base = await start();
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: Object.assign(
        { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
        token ? { Authorization: 'Bearer ' + token } : {}
      ),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed, text: text };
  }
  async function login(user, pass) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, 'login ' + user + ': ' + result.text.slice(0, 160));
    return result.body.token;
  }

  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  assert.equal((await request('GET', '/api/admin/system')).status, 401);
  assert.equal((await request('GET', '/api/admin/system', coach)).status, 403);

  const first = await request('GET', '/api/admin/system', admin);
  assert.equal(first.status, 200);
  const checklist = first.body.deliveryChecklist;
  assert.ok(checklist && Array.isArray(checklist.items), 'manca deliveryChecklist in Sistema');
  assert.equal(checklist.total, 8);
  assert.equal(checklist.items.length, 8);
  const initial = {};
  checklist.items.forEach(function (row) { initial[row.id] = row; });
  assert.equal(initial.supabase.status, 'missing');
  assert.match(initial.supabase.step, /SUPABASE_URL/);
  assert.equal(initial.crypto.status, 'missing');
  assert.match(initial.crypto.step, /FC_SECRET_KEY/);
  assert.equal(initial.accounts.status, 'ok', 'amministratore e coach creati');
  assert.match(initial.email.value, /facoltativa/);
  assert.equal(initial.channels.status, 'missing');
  assert.match(initial.channels.step, /Canali/);
  assert.equal(initial.version.status, 'ok');
  assert.match(initial.version.detail, new RegExp('Versione in esecuzione: ' + JSON.parse(read('package.json')).version.replace(/\./g, '\\.')));
  assert.equal(initial.monitoring.status, 'missing', 'solo /healthz non è una ricevuta di monitoraggio');
  assert.match(initial.monitoring.step, /monitoraggio esterno/);

  /* Una chiamata a /opsz lascia la ricevuta (anche se la sonda risponde 503
     perché manca il backup): il monitoraggio diventa in ordine. */
  const probe = await request('GET', '/opsz');
  assert.ok(probe.status === 200 || probe.status === 503, 'stato della sonda: ' + probe.status);
  const afterProbe = await request('GET', '/api/admin/system', admin);
  assert.equal(afterProbe.status, 200);
  const monitorAfter = afterProbe.body.deliveryChecklist.items.find(function (row) { return row.id === 'monitoring'; });
  assert.equal(monitorAfter.status, 'ok');
  assert.match(monitorAfter.value, /ricevuta recente/);
  assert.match(monitorAfter.detail, /\/opsz 1/);

  /* La lettura del Sistema non cambia l'archivio e non scrive nel registro. */
  const archivePath = path.join(dir, 'state.json');
  await new Promise(function (resolve) { setTimeout(resolve, 300); });
  const beforeFile = fs.readFileSync(archivePath, 'utf8');
  const auditBefore = await request('GET', '/api/admin/audit?limit=1', admin);
  assert.equal((await request('GET', '/api/admin/system', admin)).status, 200);
  await new Promise(function (resolve) { setTimeout(resolve, 200); });
  assert.equal(fs.readFileSync(archivePath, 'utf8'), beforeFile, 'il file dell’archivio non cambia');
  const auditAfter = await request('GET', '/api/admin/audit?limit=1', admin);
  assert.equal(auditAfter.body.total, auditBefore.body.total, 'il registro non cresce');
});
