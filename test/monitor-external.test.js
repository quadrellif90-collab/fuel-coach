'use strict';

/* Il monitoraggio esterno: controlli puri su risposte finte, più le regole
   statiche del workflow schedulato. Nessun accesso a rete o dati personali. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const monitor = require('../scripts/monitor-external.js');

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status: status,
    text: async function () { return body === undefined ? '' : JSON.stringify(body); }
  };
}

function siteFetch(overrides) {
  const opts = overrides || {};
  return async function (url) {
    const pathname = new URL(url).pathname;
    if (opts.throwOn && opts.throwOn === pathname) throw new Error('rete assente');
    if (opts.status && opts.status[pathname]) return response(opts.status[pathname], opts.body && opts.body[pathname]);
    if (pathname === '/healthz') return response(200, { ok: true, ready: true, version: opts.version || '5.166.0' });
    if (pathname === '/readyz') return response(200, { ok: true, ready: true });
    if (pathname === '/opsz') {
      return response(200, {
        ok: true, ready: true, cron: true, backup: true, backupRecent: true, backupHours: 2,
        memory: { rssMb: 100, heapUsedMb: 13, thresholdMb: 256, over: false }
      });
    }
    return response(404, {});
  };
}

test('tutti i controlli verdi: disponibilità, cron, backup e versione allineata', async function () {
  const result = await monitor.checkMonitor({
    siteUrl: 'https://example.test/',
    expectedVersion: '5.166.0',
    fetchImpl: siteFetch()
  });
  assert.equal(result.ok, true);
  const names = result.checks.map(function (check) { return check.name; });
  ['healthz', 'readyz', 'opsz', 'memoria', 'versione live'].forEach(function (name) {
    assert.ok(names.indexOf(name) >= 0, 'manca il controllo ' + name);
  });
  assert.equal(result.backupHours, 2);
  const summary = monitor.formatSummary(result);
  assert.match(summary, /Tutti i controlli sono verdi/);
  assert.match(summary, /versione live · 5\.166\.0/);
  assert.match(summary, /backup 2 h/);
});

test('servizio giù o sonda in errore: il monitoraggio diventa rosso con il motivo', async function () {
  const down = await monitor.checkMonitor({ expectedVersion: '5.166.0', fetchImpl: siteFetch({ throwOn: '/healthz' }) });
  assert.equal(down.ok, false);
  const health = down.checks.filter(function (check) { return check.name === 'healthz'; })[0];
  assert.equal(health.ok, false);
  assert.match(health.detail, /rete assente/);
  assert.match(monitor.formatSummary(down), /Alcuni controlli sono falliti/);

  const notReady = await monitor.checkMonitor({
    expectedVersion: '5.166.0',
    fetchImpl: siteFetch({ status: { '/readyz': 503 }, body: { '/readyz': { ok: false, ready: false } } })
  });
  assert.equal(notReady.ok, false);
  const ready = notReady.checks.filter(function (check) { return check.name === 'readyz'; })[0];
  assert.match(ready.detail, /503/);
});

test('cron fermo o backup vecchio: il controllo opsz lo dice', async function () {
  const stale = await monitor.checkMonitor({
    expectedVersion: '5.166.0',
    fetchImpl: async function (url) {
      const pathname = new URL(url).pathname;
      if (pathname === '/healthz') return response(200, { ok: true, ready: true, version: '5.166.0' });
      if (pathname === '/readyz') return response(200, { ok: true, ready: true });
      return response(503, {
        ok: false, ready: true, cron: false, backup: true, backupRecent: false, backupHours: 50,
        memory: { rssMb: 100, heapUsedMb: 13, thresholdMb: 256, over: false }
      });
    }
  });
  assert.equal(stale.ok, false);
  const ops = stale.checks.filter(function (check) { return check.name === 'opsz'; })[0];
  assert.equal(ops.ok, false);
  assert.match(ops.detail, /cron=false/);
  assert.match(ops.detail, /backupRecent=false/);
  assert.match(ops.detail, /backup 50 h/);
});

test('versione live diversa da quella del repository: possibile deploy fallito', async function () {
  const old = await monitor.checkMonitor({
    expectedVersion: '5.167.0',
    fetchImpl: siteFetch({ version: '5.166.0' })
  });
  assert.equal(old.ok, false);
  const version = old.checks.filter(function (check) { return check.name === 'versione live'; })[0];
  assert.equal(version.ok, false);
  assert.match(version.detail, /live 5\.166\.0/);
  assert.match(version.detail, /attesa 5\.167\.0/);

  const none = await monitor.checkMonitor({ expectedVersion: '', fetchImpl: siteFetch() });
  assert.equal(none.ok, false);
});

test('memoria oltre la soglia: il monitoraggio lo segnala senza dati personali', async function () {
  const result = await monitor.checkMonitor({
    expectedVersion: '5.166.0',
    fetchImpl: async function (url) {
      const pathname = new URL(url).pathname;
      if (pathname === '/healthz') return response(200, { ok: true, ready: true, version: '5.166.0' });
      if (pathname === '/readyz') return response(200, { ok: true, ready: true });
      return response(200, {
        ok: true, ready: true, cron: true, backup: true, backupRecent: true, backupHours: 1,
        memory: { rssMb: 300, heapUsedMb: 140, thresholdMb: 256, over: true }
      });
    }
  });
  assert.equal(result.ok, false);
  const memory = result.checks.filter(function (check) { return check.name === 'memoria'; })[0];
  assert.equal(memory.ok, false);
  assert.match(memory.detail, /RSS 300 MB/);
  assert.doesNotMatch(monitor.formatSummary(result), /password|token|@/i);
});

test('la versione attesa si legge dal repository', function () {
  const root = path.join(__dirname, '..');
  const expected = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
  assert.equal(monitor.packageVersion(root), expected);
  assert.equal(monitor.packageVersion('/cartella-che-non-esiste'), '');
});

test('il workflow esterno è schedulato, autonomo e senza segreti obbligatori', function () {
  const root = path.join(__dirname, '..');
  const workflow = fs.readFileSync(path.join(root, '.github/workflows/monitor-external.yml'), 'utf8');
  assert.match(workflow, /schedule:/);
  assert.match(workflow, /cron: '\*\/15 \* \* \* \*'/);
  assert.match(workflow, /node scripts\/monitor-external\.js/);
  assert.doesNotMatch(workflow, /SUPABASE_SERVICE_KEY|ADMIN_PASSWORD|BACKUP_TOKEN/);
  assert.doesNotMatch(workflow, /::error::Configura/, 'senza segreti il monitoraggio deve funzionare lo stesso');
  const backup = fs.readFileSync(path.join(root, '.github/workflows/backup.yml'), 'utf8');
  assert.match(backup, /schedule:/);
  assert.match(backup, /cron: '17 2 \* \* \*'/);
  assert.match(backup, /retention-days: 30/);
  assert.match(backup, /backup-artifact\.js encrypt/);
  assert.match(backup, /sha256sum -c/);
  assert.match(backup, /backup-artifact\.js decrypt/);
});
