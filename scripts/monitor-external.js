'use strict';

/* Monitoraggio esterno: un runner GitHub indipendente da Render e Supabase
   controlla le sonde pubbliche e confronta la versione live con quella del
   repository. Non legge dati personali e non usa segreti obbligatori; un
   controllo rosso esce con codice 1 e lascia il riepilogo nel run. */

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_SITE = 'https://fuel-coach.onrender.com';

function packageVersion(root) {
  try {
    const file = path.join(root || process.cwd(), 'package.json');
    return String(JSON.parse(fs.readFileSync(file, 'utf8')).version || '');
  } catch (e) {
    return '';
  }
}

async function fetchJson(fetchImpl, url) {
  try {
    const options = { headers: { Accept: 'application/json' } };
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) options.signal = AbortSignal.timeout(30000);
    const response = await fetchImpl(url, options);
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    return { ok: !!response.ok, status: Number(response.status) || 0, body: body };
  } catch (e) {
    return { ok: false, status: 0, body: null, error: (e && e.message) || 'rete non raggiungibile' };
  }
}

async function checkMonitor(options) {
  const opts = options || {};
  const site = String(opts.siteUrl || DEFAULT_SITE).replace(/\/+$/, '');
  const fetchImpl = opts.fetchImpl || fetch;
  const expectedVersion = String(opts.expectedVersion !== undefined
    ? opts.expectedVersion
    : packageVersion(opts.root || process.cwd())).trim();
  const checks = [];

  function add(name, ok, detail) {
    checks.push({ name: name, ok: !!ok, detail: String(detail || '') });
  }

  const health = await fetchJson(fetchImpl, site + '/healthz');
  const healthBody = health.body && typeof health.body === 'object' ? health.body : {};
  const healthOk = health.ok && healthBody.ok === true && healthBody.ready === true;
  add('healthz', healthOk, healthOk
    ? 'ok · versione ' + String(healthBody.version || 'assente')
    : (health.error || 'HTTP ' + health.status + ' · pronto=' + String(healthBody.ready)));

  const ready = await fetchJson(fetchImpl, site + '/readyz');
  const readyBody = ready.body && typeof ready.body === 'object' ? ready.body : {};
  const readyOk = ready.ok && readyBody.ok === true && readyBody.ready === true;
  add('readyz', readyOk, readyOk
    ? 'archivio pronto'
    : (ready.error || 'HTTP ' + ready.status + ' · pronto=' + String(readyBody.ready)));

  const ops = await fetchJson(fetchImpl, site + '/opsz');
  const opsBody = ops.body && typeof ops.body === 'object' ? ops.body : {};
  const opsOk = ops.ok && opsBody.ok === true && opsBody.ready === true &&
    opsBody.cron === true && opsBody.backup === true && opsBody.backupRecent === true;
  add('opsz', opsOk, ops.error || (
    'ok=' + String(opsBody.ok) +
    ' · cron=' + String(opsBody.cron) +
    ' · backup=' + String(opsBody.backup) +
    ' · backupRecent=' + String(opsBody.backupRecent) +
    (opsBody.backupHours !== undefined && opsBody.backupHours !== null
      ? ' · backup ' + String(opsBody.backupHours) + ' h'
      : ' · backup mai fatto')
  ));

  if (opsBody.memory && opsBody.memory.over === true) {
    add('memoria', false, 'RSS ' + opsBody.memory.rssMb + ' MB · heap ' + opsBody.memory.heapUsedMb +
      ' MB oltre ' + opsBody.memory.thresholdMb + ' MB');
  } else {
    add('memoria', true, opsBody.memory
      ? 'RSS ' + opsBody.memory.rssMb + ' MB · heap ' + opsBody.memory.heapUsedMb + ' MB'
      : 'non dichiarata');
  }

  const liveVersion = String(healthBody.version || '');
  if (expectedVersion) {
    const versionOk = healthOk && liveVersion === expectedVersion;
    add('versione live', versionOk, versionOk
      ? liveVersion
      : 'live ' + (liveVersion || 'assente') + ' · attesa ' + expectedVersion +
        ' (deploy non allineato o build fallita)');
  } else {
    add('versione live', false, 'versione attesa non leggibile dal repository');
  }

  return {
    ok: checks.every(function (check) { return check.ok; }),
    site: site,
    checks: checks,
    version: liveVersion,
    backupHours: opsBody.backupHours === undefined ? null : opsBody.backupHours,
    memory: opsBody.memory && typeof opsBody.memory === 'object' ? opsBody.memory : null
  };
}

function formatSummary(result) {
  const lines = [
    '## Monitoraggio esterno Fuel Coach',
    '',
    'Sito: ' + String(result.site || DEFAULT_SITE),
    ''
  ];
  (result.checks || []).forEach(function (check) {
    lines.push('- ' + (check.ok ? 'OK' : 'ERRORE') + ' · ' + check.name + ' · ' + check.detail);
  });
  lines.push('', result.ok ? 'Tutti i controlli sono verdi.' : 'Alcuni controlli sono falliti.');
  return lines.join('\n') + '\n';
}

async function main(env) {
  const source = env || process.env;
  const result = await checkMonitor({
    siteUrl: String(source.SITE_URL || DEFAULT_SITE),
    expectedVersion: source.EXPECTED_VERSION,
    fetchImpl: fetch,
    root: process.cwd()
  });
  const summary = formatSummary(result);
  process.stdout.write(summary);
  if (source.GITHUB_STEP_SUMMARY) {
    try { fs.appendFileSync(source.GITHUB_STEP_SUMMARY, summary); } catch (e) { /* il riepilogo non ferma il controllo */ }
  }
  if (!result.ok) {
    result.checks.filter(function (check) { return !check.ok; }).forEach(function (check) {
      console.error('::error::' + check.name + ': ' + check.detail);
    });
    return 1;
  }
  return 0;
}

if (require.main === module) {
  main().then(function (code) { process.exitCode = code; }).catch(function (e) {
    console.error('::error::' + ((e && e.message) || 'monitoraggio non riuscito'));
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_SITE,
  packageVersion,
  checkMonitor,
  formatSummary
};
