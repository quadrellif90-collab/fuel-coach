'use strict';

/* Prove del monitor esterno: logica pura con risposte finte, deduplica,
   contenuto delle notifiche, riga di comando contro un server locale e
   collegamenti statici. Nessun accesso a Internet e nessun dato reale. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawn } = require('node:child_process');
const monitor = require('../monitor.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const pkg = JSON.parse(read('package.json'));
const T = Date.parse('2026-12-31T10:00:00.000Z');
const VERSION = '5.200.0';

function okHealth(version) {
  return { status: 200, ok: true, validJson: true, body: { ok: true, ready: true, version: version || VERSION }, error: '', ms: 4 };
}
function okReady() {
  return { status: 200, ok: true, validJson: true, body: { ok: true, ready: true }, error: '', ms: 4 };
}
function okOps(extra) {
  return {
    status: 200, ok: true, validJson: true, error: '', ms: 4,
    body: Object.assign({
      ok: true, ready: true, cron: true, workMinutes: 3,
      backupHours: 5, backup: true, backupRecent: true, uptimeMinutes: 120,
      probes: { healthz: 10, readyz: 10, opsz: 10, ping: 1 }
    }, extra || {})
  };
}
function snapshot() {
  return {
    at: T,
    site: 'https://fuel-coach.onrender.com',
    healthz: okHealth(),
    readyz: okReady(),
    opsz: okOps(),
    github: null
  };
}
function evalOpts(extra) {
  return Object.assign({ now: T, expectedVersion: VERSION, expectedSince: '' }, extra || {});
}
function codes(report) {
  return report.alerts.map(function (row) { return row.code; });
}
function alertOf(report, code) {
  return report.alerts.filter(function (row) { return row.code === code; })[0];
}
function jsonResponse(status, body) {
  return {
    status: status,
    ok: status >= 200 && status < 300,
    text: async function () { return JSON.stringify(body); }
  };
}
function textResponse(status, text) {
  return {
    status: status,
    ok: status >= 200 && status < 300,
    text: async function () { return text; }
  };
}
function healthyFetch(overrides) {
  const map = overrides || {};
  return async function (url, options) {
    if (url.indexOf('api.github.com') >= 0) {
      if (typeof map.github === 'function') return map.github(url, options);
      if (map.github !== undefined) return map.github;
      return jsonResponse(200, { workflow_runs: [] });
    }
    const pathname = new URL(url).pathname;
    if (pathname === '/healthz') return jsonResponse(200, okHealth().body);
    if (pathname === '/readyz') return jsonResponse(200, okReady().body);
    if (pathname === '/opsz') return jsonResponse(200, okOps().body);
    return jsonResponse(404, { error: 'not found' });
  };
}

test('il modulo esporta le funzioni attese e le soglie vengono da readiness.js', function () {
  ['normalizeSite', 'fetchEndpoint', 'collectSnapshot', 'evaluate', 'planNotification', 'nextState', 'notificationPayload', 'formatMessage', 'notify'].forEach(function (name) {
    assert.equal(typeof monitor[name], 'function', 'manca ' + name);
  });
  assert.equal(monitor.DEFAULTS.workStaleMinutes, 25);
  assert.equal(monitor.DEFAULTS.backupWarnHours, 36);
  assert.equal(monitor.DEFAULTS.backupMaxHours, 72);
  assert.equal(monitor.DEFAULTS.deployGraceMinutes, 15);
  assert.equal(monitor.DEFAULTS.repeatAlertHours, 12);
});

test('normalizeSite accetta solo https (o http su loopback) e rifiuta credenziali', function () {
  assert.equal(monitor.normalizeSite('https://fuel-coach.onrender.com/healthz?x=1'), 'https://fuel-coach.onrender.com');
  assert.equal(monitor.normalizeSite('http://127.0.0.1:8080/x'), 'http://127.0.0.1:8080');
  assert.equal(monitor.normalizeSite('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(monitor.normalizeSite('http://example.com'), '');
  assert.equal(monitor.normalizeSite('https://user:pass@example.com'), '');
  assert.equal(monitor.normalizeSite('ftp://example.com'), '');
  assert.equal(monitor.normalizeSite(''), '');
  assert.equal(monitor.normalizeSite('non un indirizzo'), '');
});

test('servizio sano: nessun avviso e fatti operativi leggibili', function () {
  const report = monitor.evaluate(snapshot(), evalOpts());
  assert.equal(report.ok, true);
  assert.deepEqual(report.alerts, []);
  assert.equal(report.checkedAt, new Date(T).toISOString());
  assert.equal(report.site, 'https://fuel-coach.onrender.com');
  assert.equal(report.facts.version, VERSION);
  assert.equal(report.facts.uptimeMinutes, 120);
  assert.equal(report.facts.workMinutes, 3);
  assert.equal(report.facts.backupHours, 5);
  assert.equal(report.facts.backup, true);
  assert.equal(report.facts.backupRecent, true);
  assert.equal(report.facts.cron, true);
  assert.equal(report.facts.ready, true);
});

test('disponibilità giù: HTTP 503, timeout, errore di rete e risposta non JSON', function () {
  const down = snapshot();
  down.healthz = textResponse(503, 'This service has been suspended');
  down.healthz.validJson = false;
  down.healthz.body = null;
  down.healthz.error = '';
  down.readyz = textResponse(503, 'sospeso');
  down.readyz.validJson = false;
  down.readyz.body = null;
  down.readyz.error = '';
  down.opsz = textResponse(503, 'sospeso');
  down.opsz.validJson = false;
  down.opsz.body = null;
  down.opsz.error = '';
  let report = monitor.evaluate(down, evalOpts());
  assert.equal(report.ok, false);
  assert.ok(codes(report).includes('availability-down'));
  assert.equal(alertOf(report, 'availability-down').severity, 'critical');
  assert.match(alertOf(report, 'availability-down').detail, /HTTP 503/);
  assert.equal(codes(report).includes('not-ready'), false, 'senza /healthz non si aggiunge not-ready');
  assert.equal(report.facts.healthStatus, 503);

  const timeout = snapshot();
  timeout.healthz = { status: 0, ok: false, validJson: false, body: null, error: 'timeout', ms: 10000 };
  report = monitor.evaluate(timeout, evalOpts());
  assert.match(alertOf(report, 'availability-down').detail, /nessuna risposta \(timeout\)/);

  const net = snapshot();
  net.healthz = { status: 0, ok: false, validJson: false, body: null, error: 'rete', ms: 10 };
  report = monitor.evaluate(net, evalOpts());
  assert.match(alertOf(report, 'availability-down').detail, /nessuna risposta \(rete\)/);

  const notJson = snapshot();
  notJson.healthz = textResponse(200, '<html>proxy</html>');
  notJson.healthz.validJson = false;
  notJson.healthz.body = null;
  notJson.healthz.error = '';
  report = monitor.evaluate(notJson, evalOpts());
  assert.match(alertOf(report, 'availability-down').detail, /HTTP 200 · risposta non JSON/);
});

test('servizio vivo ma non pronto e sonda operativa non disponibile o in allarme', function () {
  const notReady = snapshot();
  notReady.readyz = { status: 503, ok: false, validJson: true, body: { ok: false, ready: false }, error: '', ms: 4 };
  notReady.opsz = okOps({ ready: false });
  let report = monitor.evaluate(notReady, evalOpts());
  assert.ok(codes(report).includes('not-ready'));
  assert.equal(codes(report).filter(function (code) { return code === 'not-ready'; }).length, 1, 'un solo avviso anche se /readyz e /opsz sono d’accordo');
  assert.match(alertOf(report, 'not-ready').detail, /ready:false/);

  const opsDown = snapshot();
  opsDown.opsz = textResponse(500, 'errore');
  opsDown.opsz.validJson = false;
  opsDown.opsz.body = null;
  opsDown.opsz.error = '';
  report = monitor.evaluate(opsDown, evalOpts());
  assert.ok(codes(report).includes('opsz-unavailable'));
  assert.equal(alertOf(report, 'opsz-unavailable').severity, 'critical');

  const unhealthy = snapshot();
  unhealthy.opsz = { status: 503, ok: false, validJson: true, body: okOps().body, error: '', ms: 4 };
  unhealthy.opsz.body = Object.assign({}, okOps().body, { ok: false });
  report = monitor.evaluate(unhealthy, evalOpts());
  assert.ok(codes(report).includes('service-unhealthy'));
  assert.equal(alertOf(report, 'service-unhealthy').severity, 'critical');

  const opsNotJson = snapshot();
  opsNotJson.opsz = textResponse(503, 'sospeso');
  opsNotJson.opsz.validJson = false;
  opsNotJson.opsz.body = null;
  opsNotJson.opsz.error = '';
  report = monitor.evaluate(opsNotJson, evalOpts());
  assert.ok(codes(report).includes('opsz-unavailable'));
});

test('lavoro periodico fermo: cron falso, workMinutes oltre soglia o assente, soglia configurabile', function () {
  let snap = snapshot();
  snap.opsz = okOps({ cron: false });
  let report = monitor.evaluate(snap, evalOpts());
  assert.ok(codes(report).includes('cron-stuck'));
  assert.equal(alertOf(report, 'cron-stuck').severity, 'critical');
  assert.match(alertOf(report, 'cron-stuck').detail, /cron non attivo/);

  snap = snapshot();
  snap.opsz = okOps({ workMinutes: 40 });
  report = monitor.evaluate(snap, evalOpts());
  assert.match(alertOf(report, 'cron-stuck').detail, /ultimo giro 40 minuti fa \(soglia 25\)/);

  snap = snapshot();
  snap.opsz = okOps({ workMinutes: 40 });
  report = monitor.evaluate(snap, evalOpts({ workStaleMinutes: 60 }));
  assert.equal(codes(report).includes('cron-stuck'), false);

  snap = snapshot();
  snap.opsz = okOps({ workMinutes: null });
  report = monitor.evaluate(snap, evalOpts());
  assert.match(alertOf(report, 'cron-stuck').detail, /nessun giro del lavoro periodico registrato/);

  snap = snapshot();
  snap.opsz = okOps({ workMinutes: 10 });
  report = monitor.evaluate(snap, evalOpts());
  assert.equal(report.ok, true);
});

test('backup mancante, troppo vecchio e non recente con soglie modificabili', function () {
  let snap = snapshot();
  snap.opsz = okOps({ backupHours: null, backup: false, backupRecent: false });
  let report = monitor.evaluate(snap, evalOpts());
  assert.ok(codes(report).includes('backup-missing'));
  assert.equal(alertOf(report, 'backup-missing').severity, 'critical');

  snap = snapshot();
  snap.opsz = okOps({ backupHours: 80, backup: false, backupRecent: false });
  report = monitor.evaluate(snap, evalOpts());
  assert.ok(codes(report).includes('backup-too-old'));
  assert.match(alertOf(report, 'backup-too-old').detail, /limite 72 ore/);

  snap = snapshot();
  snap.opsz = okOps({ backupHours: 40, backup: true, backupRecent: false });
  report = monitor.evaluate(snap, evalOpts());
  assert.ok(codes(report).includes('backup-old'));
  assert.equal(alertOf(report, 'backup-old').severity, 'warning');
  assert.match(alertOf(report, 'backup-old').detail, /soglia 36 ore/);

  snap = snapshot();
  snap.opsz = okOps({ backupHours: 80, backup: true, backupRecent: true });
  report = monitor.evaluate(snap, evalOpts());
  assert.ok(codes(report).includes('backup-too-old'));

  snap = snapshot();
  snap.opsz = okOps({ backupHours: 80, backup: true, backupRecent: true });
  report = monitor.evaluate(snap, evalOpts({ backupWarnHours: 100, backupMaxHours: 120 }));
  assert.equal(codes(report).includes('backup-too-old'), false);
  assert.equal(codes(report).includes('backup-old'), false);
});

test('deploy non allineato: versione diversa, tolleranza dal commit e versione uguale', function () {
  let snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  let report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION, expectedSince: new Date(T - 2 * 3600 * 1000).toISOString() }));
  assert.ok(codes(report).includes('deploy-failed'));
  assert.equal(alertOf(report, 'deploy-failed').severity, 'critical');
  assert.match(alertOf(report, 'deploy-failed').detail, /versione live 5\.199\.0 · versione attesa 5\.200\.0/);

  snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION, expectedSince: new Date(T - 5 * 60 * 1000).toISOString() }));
  assert.equal(codes(report).includes('deploy-failed'), false, 'entro la finestra di tolleranza non è un avviso');

  snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION, expectedSince: new Date(T - 20 * 60 * 1000).toISOString(), deployGraceMinutes: 30 }));
  assert.equal(codes(report).includes('deploy-failed'), false);

  snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION, expectedSince: new Date(T + 3600 * 1000).toISOString() }));
  assert.ok(codes(report).includes('deploy-failed'), 'commit nel futuro: fuori dalla finestra');

  snap = snapshot();
  report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION }));
  assert.equal(codes(report).includes('deploy-failed'), false);
});

test('riavvio inatteso con la stessa versione, cambio versione, dopo un’assenza e finestra', function () {
  const previous = {
    versionSeen: VERSION, uptimeMinutes: 120, alertCodes: [],
    checkedAt: new Date(T - 3600 * 1000).toISOString()
  };
  let snap = snapshot();
  snap.opsz = okOps({ uptimeMinutes: 10 });
  let report = monitor.evaluate(snap, evalOpts({ previous: previous }));
  assert.ok(codes(report).includes('restart-unexpected'));
  assert.equal(alertOf(report, 'restart-unexpected').severity, 'warning');
  assert.match(alertOf(report, 'restart-unexpected').detail, /da 120 a 10 minuti/);

  snap = snapshot();
  snap.opsz = okOps({ uptimeMinutes: 130 });
  report = monitor.evaluate(snap, evalOpts({ previous: previous }));
  assert.equal(codes(report).includes('restart-unexpected'), false);

  snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  snap.opsz = okOps({ uptimeMinutes: 10 });
  report = monitor.evaluate(snap, evalOpts({ expectedVersion: '5.199.0', previous: previous }));
  assert.equal(codes(report).includes('restart-unexpected'), false, 'versione diversa: è un deploy, non un riavvio');

  snap = snapshot();
  snap.opsz = okOps({ uptimeMinutes: 10 });
  report = monitor.evaluate(snap, evalOpts({ previous: Object.assign({}, previous, { alertCodes: ['availability-down'] }) }));
  assert.equal(codes(report).includes('restart-unexpected'), false, 'dopo un’assenza segnalata non è inatteso');

  snap = snapshot();
  snap.opsz = okOps({ uptimeMinutes: 10 });
  report = monitor.evaluate(snap, evalOpts({ previous: Object.assign({}, previous, { checkedAt: new Date(T - 7 * 3600 * 1000).toISOString() }) }));
  assert.equal(codes(report).includes('restart-unexpected'), false, 'fuori dalla finestra di 6 ore');

  snap = snapshot();
  snap.opsz = okOps({ uptimeMinutes: 1 });
  report = monitor.evaluate(snap, evalOpts({ previous: Object.assign({}, previous, { uptimeMinutes: 5 }) }));
  assert.equal(codes(report).includes('restart-unexpected'), false, 'prima dei 10 minuti di uptime non è un riavvio');
});

test('workflow di backup: fallito, vecchio, mancante, non verificabile e successo recente', function () {
  const failureRecent = snapshot();
  failureRecent.github = { ok: true, run: { runId: '11', status: 'completed', conclusion: 'failure', updatedAt: new Date(T - 2 * 3600 * 1000).toISOString() } };
  let report = monitor.evaluate(failureRecent, evalOpts({ checkBackupWorkflow: true }));
  assert.ok(codes(report).includes('backup-workflow-failed'));
  assert.equal(alertOf(report, 'backup-workflow-failed').severity, 'critical');
  assert.match(alertOf(report, 'backup-workflow-failed').detail, /run 11 · failure/);

  const failureOld = snapshot();
  failureOld.github = { ok: true, run: { runId: '12', status: 'completed', conclusion: 'timed_out', updatedAt: new Date(T - 40 * 3600 * 1000).toISOString() } };
  report = monitor.evaluate(failureOld, evalOpts({ checkBackupWorkflow: true }));
  assert.equal(codes(report).includes('backup-workflow-failed'), false, 'oltre la finestra di 36 ore non conta come fallimento recente');
  report = monitor.evaluate(failureOld, evalOpts({ checkBackupWorkflow: true, requireFreshBackupWorkflow: true }));
  assert.ok(codes(report).includes('backup-workflow-old'));

  const successOld = snapshot();
  successOld.github = { ok: true, run: { runId: '13', status: 'completed', conclusion: 'success', updatedAt: new Date(T - 40 * 3600 * 1000).toISOString() } };
  report = monitor.evaluate(successOld, evalOpts({ checkBackupWorkflow: true, requireFreshBackupWorkflow: true }));
  assert.ok(codes(report).includes('backup-workflow-old'));

  const successRecent = snapshot();
  successRecent.github = { ok: true, run: { runId: '14', status: 'completed', conclusion: 'success', updatedAt: new Date(T - 2 * 3600 * 1000).toISOString() } };
  report = monitor.evaluate(successRecent, evalOpts({ checkBackupWorkflow: true, requireFreshBackupWorkflow: true }));
  assert.equal(report.ok, true);

  const noRun = snapshot();
  noRun.github = { ok: true, run: null };
  report = monitor.evaluate(noRun, evalOpts({ checkBackupWorkflow: true, requireFreshBackupWorkflow: true }));
  assert.ok(codes(report).includes('backup-workflow-missing'));

  const unchecked = snapshot();
  unchecked.github = { ok: false, error: 'HTTP 500' };
  report = monitor.evaluate(unchecked, evalOpts({ checkBackupWorkflow: true }));
  assert.ok(codes(report).includes('backup-workflow-unchecked'));
  assert.equal(alertOf(report, 'backup-workflow-unchecked').severity, 'warning');
  report = monitor.evaluate(unchecked, evalOpts({ checkBackupWorkflow: false, requireFreshBackupWorkflow: false }));
  assert.equal(codes(report).includes('backup-workflow-unchecked'), false);
});

test('gli avvisi critici precedono quelli di attenzione e mantengono l’ordine per codice', function () {
  const snap = snapshot();
  snap.healthz = okHealth('5.199.0');
  snap.opsz = okOps({ backupHours: 40, backup: true, backupRecent: false });
  const report = monitor.evaluate(snap, evalOpts({ expectedVersion: VERSION, expectedSince: new Date(T - 2 * 3600 * 1000).toISOString() }));
  assert.ok(report.alerts.length >= 2);
  assert.equal(report.alerts[0].severity, 'critical');
  const warnings = report.alerts.filter(function (row) { return row.severity === 'warning'; }).map(function (row) { return row.code; });
  assert.deepEqual(warnings, warnings.slice().sort());
});

test('deduplica, promemoria, avviso cambiato, recupero e stato aggiornato solo a consegna riuscita', function () {
  const down = snapshot();
  down.healthz = textResponse(503, 'sospeso');
  down.healthz.validJson = false;
  down.healthz.body = null;
  down.healthz.error = '';
  const alertReport = monitor.evaluate(down, evalOpts());
  const healthyReport = monitor.evaluate(snapshot(), evalOpts());

  const first = monitor.planNotification(alertReport, null, { now: T, repeatAlertHours: 12 });
  assert.equal(first.send, true);
  assert.equal(first.kind, 'alert');
  assert.deepEqual(first.codes, ['availability-down']);

  const stateOne = monitor.nextState(alertReport, null, first, { now: T, delivered: true });
  assert.equal(stateOne.lastNotifiedAt, T);
  assert.deepEqual(stateOne.lastNotifiedCodes, ['availability-down']);
  assert.deepEqual(stateOne.alertCodes, ['availability-down']);
  assert.equal(stateOne.uptimeMinutes, null, 'con /healthz giù non si conserva un uptime');
  assert.equal(stateOne.versionSeen, '');

  const suppressed = monitor.planNotification(alertReport, stateOne, { now: T + 3600 * 1000, repeatAlertHours: 12 });
  assert.equal(suppressed.send, false);
  assert.equal(suppressed.reason, 'suppressed');

  const reminder = monitor.planNotification(alertReport, stateOne, { now: T + 12 * 3600 * 1000, repeatAlertHours: 12 });
  assert.equal(reminder.send, true);
  assert.equal(reminder.kind, 'reminder');
  assert.equal(reminder.reason, 'repeat');

  const changed = monitor.planNotification({
    ok: false, checkedAt: new Date(T).toISOString(),
    alerts: [{ code: 'backup-old', severity: 'warning', title: 'x', detail: 'y', action: 'z' }]
  }, stateOne, { now: T + 3600 * 1000, repeatAlertHours: 12 });
  assert.equal(changed.send, true);
  assert.equal(changed.kind, 'alert-changed');
  assert.equal(changed.reason, 'changed-alert');
  assert.deepEqual(changed.codes, ['backup-old']);

  const recovery = monitor.planNotification(healthyReport, stateOne, { now: T + 2 * 3600 * 1000, repeatAlertHours: 12 });
  assert.equal(recovery.send, true);
  assert.equal(recovery.kind, 'recovery');
  const recoveredState = monitor.nextState(healthyReport, stateOne, recovery, { now: T + 2 * 3600 * 1000, delivered: true });
  assert.equal(recoveredState.ok, true);
  assert.deepEqual(recoveredState.alertCodes, []);
  assert.equal(recoveredState.lastNotifiedAt, T + 2 * 3600 * 1000);
  assert.equal(recoveredState.uptimeMinutes, 120);
  assert.equal(recoveredState.versionSeen, VERSION);
  const quiet = monitor.planNotification(healthyReport, recoveredState, { now: T + 3 * 3600 * 1000, repeatAlertHours: 12 });
  assert.equal(quiet.send, false);
  assert.equal(quiet.reason, 'healthy');

  const failedState = monitor.nextState(alertReport, null, first, { now: T, delivered: false });
  assert.equal(failedState.lastNotifiedAt, 0);
  assert.deepEqual(failedState.lastNotifiedCodes, []);
  const retry = monitor.planNotification(alertReport, failedState, { now: T + 60 * 1000, repeatAlertHours: 12 });
  assert.equal(retry.send, true);
  assert.equal(retry.reason, 'retry-notice');

  assert.equal(monitor.planNotification(healthyReport, null, { now: T }).send, false);
});

test('messaggio e payload: comprensibili, senza segreti né dati personali', function () {
  const down = snapshot();
  down.healthz = textResponse(503, 'This service has been suspended');
  down.healthz.validJson = false;
  down.healthz.body = null;
  down.healthz.error = '';
  down.readyz = textResponse(503, 'sospeso');
  down.readyz.validJson = false;
  down.readyz.body = null;
  down.readyz.error = '';
  down.opsz = textResponse(503, 'sospeso');
  down.opsz.validJson = false;
  down.opsz.body = null;
  down.opsz.error = '';
  const report = monitor.evaluate(down, evalOpts());
  const message = monitor.formatMessage(report, { send: true, kind: 'alert' });
  assert.match(message, /^Fuel Coach · monitor esterno/);
  assert.match(message, /Sito: https:\/\/fuel-coach\.onrender\.com/);
  assert.match(message, /Stato: 1 avviso \(1 critici, 0 attenzione\)/);
  assert.match(message, /\[CRITICO\] availability-down — Servizio non raggiungibile/);
  assert.match(message, /Dettaglio: \/healthz: HTTP 503/);
  assert.match(message, /Azione: Verifica il servizio su Render/);
  assert.equal(/token|password|secret|@/i.test(message), false);

  const payload = monitor.notificationPayload(report, { send: true, kind: 'alert' });
  assert.equal(payload.kind, 'alert');
  assert.equal(payload.ok, false);
  assert.equal(payload.site, 'https://fuel-coach.onrender.com');
  assert.equal(payload.alerts[0].code, 'availability-down');
  assert.deepEqual(Object.keys(payload.alerts[0]).sort(), ['action', 'code', 'detail', 'severity', 'title']);
  assert.equal(JSON.stringify(payload).includes('This service has been suspended'), false, 'il corpo grezzo della risposta non entra nel payload');

  const healthy = monitor.evaluate(snapshot(), evalOpts());
  assert.match(monitor.formatMessage(healthy, { send: false, kind: 'none' }), /Stato: OK — nessun avviso/);
  assert.match(monitor.formatMessage(healthy, { send: true, kind: 'recovery' }), /Recupero: gli avvisi precedenti sono rientrati\./);
  assert.match(monitor.formatMessage(report, { send: true, kind: 'reminder' }), /Promemoria: gli avvisi sono ancora attivi\./);
});

test('fetchEndpoint: richiesta pubblica senza cookie, errori classificati e risposta limitata', async function () {
  let seen = null;
  const okFetch = async function (url, options) {
    seen = { url: url, options: options };
    return jsonResponse(200, { ok: true, version: VERSION });
  };
  const good = await monitor.fetchEndpoint('https://fuel-coach.onrender.com/healthz', { fetchImpl: okFetch, timeoutMs: 1000 });
  assert.equal(good.status, 200);
  assert.equal(good.ok, true);
  assert.equal(good.validJson, true);
  assert.equal(good.body.version, VERSION);
  assert.equal(good.error, '');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.redirect, 'manual');
  assert.equal(seen.options.headers.Accept, 'application/json');
  assert.equal(seen.options.headers.Cookie, undefined);
  assert.ok(seen.options.signal, 'deve avere un tempo massimo');

  const suspended = await monitor.fetchEndpoint('https://fuel-coach.onrender.com/healthz', {
    fetchImpl: async function () { return textResponse(503, 'This service has been suspended'); },
    timeoutMs: 1000
  });
  assert.equal(suspended.status, 503);
  assert.equal(suspended.ok, false);
  assert.equal(suspended.validJson, false);
  assert.equal(suspended.body, null);
  assert.equal(suspended.error, '');

  const timeout = await monitor.fetchEndpoint('https://fuel-coach.onrender.com/healthz', {
    fetchImpl: async function () { const err = new Error('tempo scaduto'); err.name = 'TimeoutError'; throw err; },
    timeoutMs: 1000
  });
  assert.equal(timeout.status, 0);
  assert.equal(timeout.ok, false);
  assert.equal(timeout.error, 'timeout');

  const network = await monitor.fetchEndpoint('https://fuel-coach.onrender.com/healthz', {
    fetchImpl: async function () { const err = new Error('rete'); err.code = 'ECONNRESET'; throw err; },
    timeoutMs: 1000
  });
  assert.equal(network.status, 0);
  assert.equal(network.error, 'rete');

  const bigBody = JSON.stringify({ ok: true, padding: 'x'.repeat(40000) });
  const capped = await monitor.fetchEndpoint('https://fuel-coach.onrender.com/healthz', {
    fetchImpl: async function () { return textResponse(200, bigBody); },
    timeoutMs: 1000
  });
  assert.equal(capped.status, 200);
  assert.equal(capped.validJson, false, 'oltre 32 KB la risposta viene tagliata e non è più JSON valido');
  assert.equal(capped.body, null);
});

test('collectSnapshot: legge le tre sonde, accetta loopback e rifiuta indirizzi non validi', async function () {
  const urls = [];
  const fake = async function (url, options) {
    urls.push(url);
    return healthyFetch()(url, options);
  };
  const snap = await monitor.collectSnapshot({ site: 'http://127.0.0.1:9999/base', fetchImpl: fake, timeoutMs: 500, now: T });
  assert.equal(snap.site, 'http://127.0.0.1:9999');
  assert.equal(snap.at, T);
  assert.deepEqual(urls.map(function (url) { return new URL(url).pathname; }).sort(), ['/healthz', '/opsz', '/readyz']);
  assert.equal(snap.healthz.body.version, VERSION);
  assert.equal(snap.github, null);

  await assert.rejects(function () {
    return monitor.collectSnapshot({ site: 'http://example.com', fetchImpl: fake });
  }, /indirizzo del sito non valido/);

  const githubCalls = [];
  const githubFetch = async function (url, options) {
    githubCalls.push({ url: url, options: options });
    if (url.indexOf('api.github.com') >= 0) {
      return jsonResponse(200, {
        workflow_runs: [{
          id: 9, status: 'completed', conclusion: 'success', event: 'workflow_dispatch',
          created_at: '2026-12-31T08:00:00Z', updated_at: '2026-12-31T08:05:00Z'
        }]
      });
    }
    return healthyFetch()(url, options);
  };
  const withGithub = await monitor.collectSnapshot({
    site: 'https://fuel-coach.onrender.com', fetchImpl: githubFetch, now: T,
    checkBackupWorkflow: true, githubRepository: 'owner/repo', githubToken: 'ghs_test_token_value'
  });
  assert.equal(withGithub.github.ok, true);
  assert.equal(withGithub.github.run.runId, '9');
  assert.equal(withGithub.github.run.conclusion, 'success');
  const apiCall = githubCalls.filter(function (call) { return call.url.indexOf('api.github.com') >= 0; })[0];
  assert.match(apiCall.url, /\/repos\/owner\/repo\/actions\/workflows\/backup\.yml\/runs\?per_page=1$/);
  assert.equal(apiCall.options.headers.Authorization, 'Bearer ghs_test_token_value');
  assert.equal(JSON.stringify(withGithub).includes('ghs_test_token_value'), false, 'il token non entra nello snapshot');

  const githubError = await monitor.collectSnapshot({
    site: 'https://fuel-coach.onrender.com', fetchImpl: githubFetch, now: T,
    checkBackupWorkflow: true, githubRepository: 'owner/repo', githubToken: 'ghs_test_token_value'
  });
  assert.equal(githubError.github.ok, true, 'la funzione di prova risponde 200');
  const errorFetch = async function (url, options) {
    if (url.indexOf('api.github.com') >= 0) return textResponse(500, 'errore');
    return healthyFetch()(url, options);
  };
  const failedGithub = await monitor.collectSnapshot({
    site: 'https://fuel-coach.onrender.com', fetchImpl: errorFetch, now: T,
    checkBackupWorkflow: true, githubRepository: 'owner/repo', githubToken: 'x'
  });
  assert.equal(failedGithub.github.ok, false);
  assert.equal(failedGithub.github.error, 'HTTP 500');

  const badRepo = await monitor.collectSnapshot({
    site: 'https://fuel-coach.onrender.com', fetchImpl: errorFetch, now: T,
    checkBackupWorkflow: true, githubRepository: 'non valido', githubToken: 'x'
  });
  assert.equal(badRepo.github.ok, false);
  assert.match(badRepo.github.error, /repository non valido/);

  const noToken = await monitor.collectSnapshot({
    site: 'https://fuel-coach.onrender.com', fetchImpl: errorFetch, now: T,
    checkBackupWorkflow: true, githubRepository: 'owner/repo', githubToken: ''
  });
  assert.equal(noToken.github.ok, false);
  assert.match(noToken.github.error, /configurazione GitHub mancante/);
});

test('notify: webhook JSON e Telegram, errore di consegna e nessun invio senza decisione', async function () {
  const down = snapshot();
  down.healthz = textResponse(503, 'sospeso');
  down.healthz.validJson = false;
  down.healthz.body = null;
  down.healthz.error = '';
  const report = monitor.evaluate(down, evalOpts());
  const decision = { send: true, kind: 'alert', reason: 'first-alert', codes: ['availability-down'] };

  const calls = [];
  const okFetch = async function (url, options) {
    calls.push({ url: url, options: options });
    return jsonResponse(200, {});
  };
  const delivered = await monitor.notify(report, decision, {
    webhookUrl: 'https://hooks.example.test/monitor',
    telegramToken: '12345:test-token',
    telegramChatId: '42',
    fetchImpl: okFetch,
    timeoutMs: 1000
  });
  assert.equal(delivered.attempted, true);
  assert.equal(delivered.sent, true);
  assert.deepEqual(delivered.channels.map(function (c) { return c.name; }), ['webhook', 'telegram']);
  const webhookCall = calls.filter(function (call) { return call.url === 'https://hooks.example.test/monitor'; })[0];
  const body = JSON.parse(webhookCall.options.body);
  assert.equal(body.kind, 'alert');
  assert.equal(body.alerts[0].code, 'availability-down');
  assert.equal(JSON.stringify(body).includes('12345:test-token'), false, 'il token Telegram non entra nel payload del webhook');
  const telegramCall = calls.filter(function (call) { return call.url.indexOf('api.telegram.org') >= 0; })[0];
  assert.match(telegramCall.url, /\/sendMessage$/);
  const telegramBody = JSON.parse(telegramCall.options.body);
  assert.equal(telegramBody.chat_id, '42');
  assert.match(telegramBody.text, /Fuel Coach · monitor esterno/);
  assert.equal(JSON.stringify(telegramBody).includes('12345:test-token'), false);

  const failed = await monitor.notify(report, decision, {
    webhookUrl: 'https://hooks.example.test/monitor',
    fetchImpl: async function () { return textResponse(500, 'errore'); },
    timeoutMs: 1000
  });
  assert.equal(failed.attempted, true);
  assert.equal(failed.sent, false);
  assert.equal(failed.channels[0].ok, false);

  const partial = await monitor.notify(report, decision, {
    webhookUrl: 'https://hooks.example.test/monitor',
    telegramToken: '12345:test-token',
    telegramChatId: '42',
    fetchImpl: async function (url) {
      if (url.indexOf('api.telegram.org') >= 0) throw new Error('giù');
      return jsonResponse(200, {});
    },
    timeoutMs: 1000
  });
  assert.equal(partial.sent, true);
  assert.equal(partial.channels[0].ok, true);
  assert.equal(partial.channels[1].ok, false);

  let unused = false;
  const skipped = await monitor.notify(report, { send: false, kind: 'none' }, {
    webhookUrl: 'https://hooks.example.test/monitor',
    fetchImpl: async function () { unused = true; return jsonResponse(200, {}); }
  });
  assert.equal(skipped.attempted, false);
  assert.equal(unused, false);

  const noChannel = await monitor.notify(report, decision, { fetchImpl: okFetch });
  assert.equal(noChannel.attempted, false);
  assert.equal(noChannel.sent, false);
});

test('riga di comando: avviso con notifica locale, deduplica, recupero, soglie, stato 0600 e uscite', async function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-monitor-cli-'));
  const stateFile = path.join(dir, 'monitor-state.json');
  const summaryFile = path.join(dir, 'summary.md');
  let mode = 'down';
  const hooks = [];
  const server = http.createServer(function (req, res) {
    const chunks = [];
    req.on('data', function (chunk) { chunks.push(chunk); });
    req.on('end', function () {
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      if (pathname === '/hook') {
        hooks.push(Buffer.concat(chunks).toString('utf8'));
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{}');
        return;
      }
      if (pathname === '/healthz') {
        if (mode === 'down') {
          res.writeHead(503, { 'Content-Type': 'text/plain' });
          res.end('This service has been suspended');
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ready: true, version: pkg.version }));
        }
        return;
      }
      if (pathname === '/readyz') {
        if (mode === 'down') {
          res.writeHead(503, { 'Content-Type': 'text/plain' });
          res.end('This service has been suspended');
        } else {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ready: true }));
        }
        return;
      }
      if (pathname === '/opsz') {
        if (mode === 'down') {
          res.writeHead(503, { 'Content-Type': 'text/plain' });
          res.end('This service has been suspended');
        } else {
          const ops = {
            ok: true, ready: true, cron: true,
            workMinutes: mode === 'slow-work' ? 40 : 2,
            backupHours: mode === 'backup-old' ? 40 : 2,
            backup: true,
            backupRecent: mode !== 'backup-old',
            uptimeMinutes: 100,
            probes: { healthz: 5, readyz: 5, opsz: 5, ping: 1 }
          };
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(ops));
        }
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{}');
    });
  });
  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  const site = 'http://127.0.0.1:' + port;
  const baseEnv = {
    PATH: process.env.PATH || '',
    HOME: process.env.HOME || os.tmpdir(),
    MONITOR_WEBHOOK_URL: site + '/hook',
    GITHUB_STEP_SUMMARY: summaryFile
  };
  function runCli(args, extraEnv) {
    return new Promise(function (resolve, reject) {
      const child = spawn(process.execPath, ['scripts/monitor-external.js'].concat(args), {
        cwd: root,
        env: Object.assign({}, baseEnv, extraEnv || {})
      });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(function () {
        child.kill('SIGKILL');
        reject(new Error('monitor-external.js non termina entro 20 secondi'));
      }, 20000);
      child.stdout.on('data', function (chunk) { stdout += chunk.toString('utf8'); });
      child.stderr.on('data', function (chunk) { stderr += chunk.toString('utf8'); });
      child.on('error', function (error) { clearTimeout(timer); reject(error); });
      child.on('close', function (status, signal) {
        clearTimeout(timer);
        resolve({ status: status, signal: signal, stdout: stdout, stderr: stderr });
      });
    });
  }
  try {
    let result = await runCli(['--site', site, '--state-file', stateFile, '--expected-since', new Date().toISOString()]);
    assert.equal(result.status, 2, result.stderr + result.stdout);
    assert.match(result.stdout, /\[CRITICO\] availability-down — Servizio non raggiungibile/);
    assert.match(result.stdout, /notifica inviata \(webhook\)/);
    assert.equal(result.stdout.includes(site + '/hook'), false, 'l’indirizzo del webhook non si stampa');
    assert.equal(hooks.length, 1);
    const first = JSON.parse(hooks[0]);
    assert.equal(first.ok, false);
    assert.equal(first.alerts[0].code, 'availability-down');
    assert.equal(JSON.stringify(first).includes(site + '/hook'), false);
    assert.ok(fs.existsSync(stateFile));
    const stateOne = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.deepEqual(stateOne.alertCodes, ['availability-down']);
    assert.ok(stateOne.lastNotifiedAt > 0);
    if (process.platform !== 'win32') assert.equal(fs.statSync(stateFile).mode & 0o777, 0o600);
    const summary = fs.readFileSync(summaryFile, 'utf8');
    assert.match(summary, /## Monitor esterno Fuel Coach — AVVISI/);
    assert.match(summary, /availability-down/);
    assert.match(summary, /Nessun dato personale né segreto/);

    result = await runCli(['--site', site, '--state-file', stateFile]);
    assert.equal(result.status, 2);
    assert.equal(hooks.length, 1, 'lo stesso avviso non si ripete dentro la finestra');
    assert.match(result.stdout, /notifica non necessaria/);
    const stateTwo = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.equal(stateTwo.lastNotifiedAt, stateOne.lastNotifiedAt);

    mode = 'healthy';
    result = await runCli(['--site', site, '--state-file', stateFile]);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(hooks.length, 2);
    const recovery = JSON.parse(hooks[1]);
    assert.equal(recovery.kind, 'recovery');
    assert.equal(recovery.ok, true);
    assert.deepEqual(recovery.alerts, []);
    assert.match(result.stdout, /Stato: OK — nessun avviso/);
    assert.match(result.stdout, /Recupero: gli avvisi precedenti sono rientrati\./);
    const stateThree = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.equal(stateThree.ok, true);
    assert.deepEqual(stateThree.alertCodes, []);

    mode = 'slow-work';
    result = await runCli(['--site', site, '--json', '--no-notify']);
    assert.equal(result.status, 2);
    const parsedAlert = JSON.parse(result.stdout);
    assert.equal(parsedAlert.ok, false);
    assert.ok(parsedAlert.alerts.some(function (row) { return row.code === 'cron-stuck'; }));
    assert.equal(parsedAlert.notification.sent, false);
    assert.equal(parsedAlert.notification.attempted, false);
    result = await runCli(['--site', site, '--json', '--no-notify', '--work-stale-minutes', '60']);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const parsedOk = JSON.parse(result.stdout);
    assert.equal(parsedOk.ok, true);
    assert.deepEqual(parsedOk.alerts, []);

    mode = 'backup-old';
    result = await runCli(['--site', site, '--json', '--no-notify']);
    assert.equal(result.status, 2);
    const parsedBackup = JSON.parse(result.stdout);
    const backupAlert = parsedBackup.alerts.filter(function (row) { return row.code === 'backup-old'; })[0];
    assert.ok(backupAlert);
    assert.equal(backupAlert.severity, 'warning');

    result = await runCli(['--site', 'http://example.com', '--no-notify']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /indirizzo del sito non valido/);
    result = await runCli(['--opzione-sconosciuta']);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /opzione sconosciuta/);
    result = await runCli(['--help']);
    assert.equal(result.status, 0);
    assert.match(result.stdout, /Monitor esterno Fuel Coach/);
  } finally {
    await new Promise(function (resolve) { server.close(resolve); });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('statico: modulo, script, workflow, documento, versione e collegamenti', function () {
  const docker = read('Dockerfile');
  const workflow = read('.github/workflows/monitor.yml');
  const doc = read('Docs/MONITORAGGIO-ESTERNO.md');
  const check = pkg.scripts.check;

  assert.ok(check.includes('monitor.js'), 'monitor.js manca dal controllo sintassi');
  assert.ok(check.includes('scripts/monitor-external.js'), 'lo script del monitor manca dal controllo sintassi');
  assert.match(docker, /monitor\.js/, 'monitor.js deve entrare nell’immagine Docker');
  assert.match(read('monitor.js'), /function evaluate\(/);
  assert.match(read('scripts/monitor-external.js'), /monitor\.collectSnapshot\(/);
  assert.match(read('scripts/monitor-external.js'), /monitor\.notify\(/);
  assert.match(read('scripts/monitor-external.js'), /GITHUB_STEP_SUMMARY/);

  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /scripts\/monitor-external\.js/);
  assert.match(workflow, /contents: read/);
  assert.match(workflow, /actions: read/);
  assert.match(workflow, /MONITOR_WEBHOOK_URL/);
  assert.match(workflow, /MONITOR_TELEGRAM_TOKEN/);
  assert.match(workflow, /--state-file monitor-state\.json/);
  assert.match(workflow, /--check-backup-workflow/);
  assert.match(workflow, /actions\/cache\/restore@v4/);
  assert.match(workflow, /actions\/cache\/save@v4/);
  assert.match(workflow, /GITHUB_STEP_SUMMARY|monitor-external/);

  ['/healthz', '/readyz', '/opsz', 'workMinutes', 'backupHours', 'M1-03', 'Render', 'UptimeRobot',
    'GitHub Actions', 'nessun dato personale', 'nessun segreto', 'soglie', 'configurazione', 'limiti',
    'proposta', 'requisiti', 'approvazione', 'in attesa', 'nessun account', 'availability-down', 'not-ready',
    'opsz-unavailable', 'cron-stuck', 'backup-missing', 'backup-too-old', 'backup-old', 'service-unhealthy',
    'deploy-failed', 'restart-unexpected', 'backup-workflow-failed', 'backup-workflow-old',
    'backup-workflow-missing', 'backup-workflow-unchecked', '17,47'
  ].forEach(function (needle) {
    assert.ok(doc.includes(needle), 'nel documento manca: ' + needle);
  });

  assert.match(read('README.md'), /MONITORAGGIO-ESTERNO\.md/);
  assert.match(read('README.md'), /monitor esterno/i);
  assert.match(read('PRIVACY.md'), /monitoraggio esterno/i);
  assert.match(read('Docs/ADMIN.md'), /MONITORAGGIO-ESTERNO\.md/);
  assert.match(read('Docs/RUNBOOK.md'), /MONITORAGGIO-ESTERNO\.md/);
  assert.match(read('roadmap.js'), /M1-03', manual: '[^']*(repository|attivazione|scheduler)/);
  assert.match(read('audit/STATE.md'), /MONITORAGGIO-ESTERNO/);

  const version = pkg.version;
  const esc = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + esc));
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(esc));
  assert.match(read('audit/STATE.md'), new RegExp(esc));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(esc));
  assert.match(read('WORKLOG.md'), new RegExp(esc));
  assert.equal(JSON.parse(read('openapi.json')).info.version, version);
  assert.match(read('server.js'), new RegExp("let APP_VERSION = '" + esc + "'"));
  assert.match(read('sw.js'), new RegExp("CACHE_NAME = 'fuel-coach-v" + esc + "'"));
  const stale = [...read('index.html').matchAll(/\?v=([0-9][^"]*)"/g)]
    .map(function (match) { return match[1]; })
    .filter(function (value) { return value !== version; });
  assert.deepEqual(stale, [], 'script con versione vecchia: ' + stale.join(', '));
});
