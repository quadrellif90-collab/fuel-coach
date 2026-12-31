'use strict';

/* Fuel Coach — monitor esterno da riga di comando.
   Legge le sonde pubbliche (/healthz, /readyz, /opsz) e, se richiesto,
   l'ultima esecuzione del workflow di backup su GitHub; valuta gli avvisi con
   monitor.js, manda la notifica sui canali configurati, conserva lo stato per
   non ripetere lo stesso avviso e scrive il riepilogo del job.
   Nessun dato personale e nessun segreto esce nei messaggi o nel file di stato.
   Uscita: 0 tutto bene, 2 avvisi presenti o notifica non consegnata,
   1 configurazione o errore interno. */

const fs = require('node:fs');
const path = require('node:path');
const monitor = require('../monitor.js');

const DEFAULT_SITE = 'https://fuel-coach.onrender.com';
const GITHUB_DEFAULT_TOKEN_ENV = 'GITHUB_TOKEN';
const TRUTHY = /^(1|true|yes|si|sì|on)$/i;

const HELP = [
  'Monitor esterno Fuel Coach',
  '',
  'Uso: node scripts/monitor-external.js [opzioni]',
  '',
  'Opzioni:',
  '  --site <url>                          indirizzo pubblico (predefinito ' + DEFAULT_SITE + ')',
  '  --expected-version <versione>         versione attesa su /healthz (predefinita: package.json)',
  '  --expected-since <data ISO>           istante del commit atteso (finestra di tolleranza del deploy)',
  '  --work-stale-minutes <n>               minuti oltre i quali il lavoro periodico è fermo (25)',
  '  --backup-warn-hours <n>               ore oltre le quali il backup non è recente (36)',
  '  --backup-max-hours <n>                ore oltre le quali il backup è troppo vecchio (72)',
  '  --timeout-ms <n>                      tempo massimo per ogni richiesta (10000)',
  '  --restart-window-hours <n>            finestra in cui un riavvio è segnalato (6)',
  '  --repeat-alert-hours <n>              ore fra due promemoria dello stesso avviso (12)',
  '  --deploy-grace-minutes <n>            tolleranza dopo il commit prima di segnalare il deploy (15)',
  '  --backup-workflow-lookback-hours <n>  ore entro cui un workflow di backup fallito conta (36)',
  '  --state-file <percorso>               file JSON di stato per deduplica e recupero',
  '  --github-repo <owner/repo>            repository GitHub da controllare (predefinito GITHUB_REPOSITORY)',
  '  --github-token-env <nome>             variabile d\'ambiente del token (predefinita GITHUB_TOKEN)',
  '  --backup-workflow <file>              workflow di backup (predefinito backup.yml)',
  '  --check-backup-workflow               controlla l\'ultima esecuzione del workflow di backup',
  '  --require-fresh-backup-workflow       richiede un successo recente del workflow di backup',
  '  --no-notify                           calcola gli avvisi senza inviare notifiche',
  '  --json                                scrive il risultato in JSON invece del testo',
  '  --help                                mostra questa guida',
  '',
  'Variabili d\'ambiente:',
  '  MONITOR_SITE_URL, SITE_URL, MONITOR_EXPECTED_VERSION, MONITOR_EXPECTED_SINCE,',
  '  MONITOR_WORK_STALE_MINUTES, MONITOR_BACKUP_WARN_HOURS, MONITOR_BACKUP_MAX_HOURS,',
  '  MONITOR_TIMEOUT_MS, MONITOR_RESTART_WINDOW_HOURS, MONITOR_REPEAT_ALERT_HOURS,',
  '  MONITOR_DEPLOY_GRACE_MINUTES, MONITOR_BACKUP_WORKFLOW_LOOKBACK_HOURS,',
  '  MONITOR_CHECK_BACKUP_WORKFLOW, MONITOR_REQUIRE_BACKUP_WORKFLOW, MONITOR_BACKUP_WORKFLOW,',
  '  MONITOR_STATE_FILE, GITHUB_REPOSITORY, GITHUB_STEP_SUMMARY,',
  '  MONITOR_WEBHOOK_URL, MONITOR_TELEGRAM_TOKEN, MONITOR_TELEGRAM_CHAT_ID.',
  '',
  'Uscita: 0 nessun avviso, 2 avvisi o notifica fallita, 1 configurazione o errore interno.'
].join('\n');

const VALUE_FLAGS = {
  site: 'site',
  'expected-version': 'expectedVersion',
  'expected-since': 'expectedSince',
  'work-stale-minutes': 'workStaleMinutes',
  'backup-warn-hours': 'backupWarnHours',
  'backup-max-hours': 'backupMaxHours',
  'timeout-ms': 'timeoutMs',
  'restart-window-hours': 'restartWindowHours',
  'repeat-alert-hours': 'repeatAlertHours',
  'deploy-grace-minutes': 'deployGraceMinutes',
  'backup-workflow-lookback-hours': 'backupWorkflowLookbackHours',
  'state-file': 'stateFile',
  'github-repo': 'githubRepo',
  'github-token-env': 'githubTokenEnv',
  'backup-workflow': 'backupWorkflow'
};
const BOOLEAN_FLAGS = {
  'check-backup-workflow': 'checkBackupWorkflow',
  'require-fresh-backup-workflow': 'requireFreshBackupWorkflow',
  'no-notify': 'noNotify',
  json: 'json',
  help: 'help'
};

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function envFlag(name) {
  return TRUTHY.test(String(process.env[name] == null ? '' : process.env[name]).trim());
}
function envValue(name) {
  const value = process.env[name];
  return value == null ? '' : String(value).trim();
}
function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv : [];
  const out = { values: {}, flags: {} };
  for (let i = 0; i < args.length; i += 1) {
    const raw = String(args[i]);
    if (raw === '-h') { out.flags.help = true; continue; }
    if (raw.slice(0, 2) !== '--') throw new Error('argomento non riconosciuto: ' + raw);
    const eq = raw.indexOf('=');
    const name = eq > 0 ? raw.slice(2, eq) : raw.slice(2);
    if (Object.prototype.hasOwnProperty.call(BOOLEAN_FLAGS, name)) {
      if (eq > 0) throw new Error('--' + name + ' non accetta un valore');
      out.flags[BOOLEAN_FLAGS[name]] = true;
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(VALUE_FLAGS, name)) {
      throw new Error('opzione sconosciuta: --' + name);
    }
    let value;
    if (eq > 0) value = raw.slice(eq + 1);
    else {
      if (i + 1 >= args.length) throw new Error('valore mancante per --' + name);
      value = String(args[i + 1]);
      if (value.slice(0, 2) === '--') throw new Error('valore mancante per --' + name);
      i += 1;
    }
    out.values[VALUE_FLAGS[name]] = value;
  }
  return out;
}
function numberOption(values, flag, envName) {
  const raw = values[flag] != null ? values[flag] : envValue(envName);
  if (raw === '') return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) throw new Error('valore non valido per --' + flag.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }));
  return n;
}
function packageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return String(pkg && pkg.version ? pkg.version : '');
  } catch (e) {
    return '';
  }
}
function buildConfig(parsed) {
  const values = parsed.values;
  const flags = parsed.flags;
  const siteRaw = values.site || envValue('MONITOR_SITE_URL') || envValue('SITE_URL') || DEFAULT_SITE;
  const site = monitor.normalizeSite(siteRaw);
  if (!site) throw new Error('indirizzo del sito non valido: serve https:// (oppure http:// su 127.0.0.1)');
  const options = {
    site: site,
    expectedVersion: values.expectedVersion || envValue('MONITOR_EXPECTED_VERSION') || packageVersion(),
    expectedSince: values.expectedSince || envValue('MONITOR_EXPECTED_SINCE') || ''
  };
  const numeric = [
    ['workStaleMinutes', 'MONITOR_WORK_STALE_MINUTES'],
    ['backupWarnHours', 'MONITOR_BACKUP_WARN_HOURS'],
    ['backupMaxHours', 'MONITOR_BACKUP_MAX_HOURS'],
    ['timeoutMs', 'MONITOR_TIMEOUT_MS'],
    ['restartWindowHours', 'MONITOR_RESTART_WINDOW_HOURS'],
    ['repeatAlertHours', 'MONITOR_REPEAT_ALERT_HOURS'],
    ['deployGraceMinutes', 'MONITOR_DEPLOY_GRACE_MINUTES'],
    ['backupWorkflowLookbackHours', 'MONITOR_BACKUP_WORKFLOW_LOOKBACK_HOURS']
  ];
  numeric.forEach(function (pair) {
    const parsedValue = numberOption(values, pair[0], pair[1]);
    if (parsedValue !== undefined) options[pair[0]] = parsedValue;
  });
  options.timeoutMs = options.timeoutMs || monitor.DEFAULTS.timeoutMs;
  options.checkBackupWorkflow = !!(flags.checkBackupWorkflow || envFlag('MONITOR_CHECK_BACKUP_WORKFLOW'));
  options.requireFreshBackupWorkflow = !!(flags.requireFreshBackupWorkflow || envFlag('MONITOR_REQUIRE_BACKUP_WORKFLOW'));
  options.backupWorkflow = values.backupWorkflow || envValue('MONITOR_BACKUP_WORKFLOW') || 'backup.yml';
  options.stateFile = values.stateFile || envValue('MONITOR_STATE_FILE') || '';
  options.githubRepo = values.githubRepo || envValue('GITHUB_REPOSITORY') || '';
  const tokenEnv = values.githubTokenEnv || GITHUB_DEFAULT_TOKEN_ENV;
  options.githubToken = envValue(tokenEnv);
  options.noNotify = !!flags.noNotify;
  options.json = !!flags.json;
  options.webhookUrl = envValue('MONITOR_WEBHOOK_URL');
  options.telegramToken = envValue('MONITOR_TELEGRAM_TOKEN');
  options.telegramChatId = envValue('MONITOR_TELEGRAM_CHAT_ID');
  return options;
}
function readState(file) {
  if (!file) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isObject(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}
function writeState(file, state) {
  if (!file) return { written: false, reason: 'nessun file di stato' };
  try {
    fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    const temp = file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
    try { fs.chmodSync(temp, 0o600); } catch (e) { /* modalità non supportata */ }
    fs.renameSync(temp, file);
    return { written: true, reason: '' };
  } catch (e) {
    return { written: false, reason: 'scrittura non riuscita' };
  }
}
function channelsConfigured(config) {
  return !!(config.webhookUrl || (config.telegramToken && config.telegramChatId));
}
function notificationLine(config, decision, delivery, noNotify) {
  if (!decision || !decision.send) return 'notifica non necessaria (nessun avviso nuovo)';
  if (noNotify) return 'notifica non inviata (--no-notify)';
  if (!channelsConfigured(config)) return 'notifica non inviata (nessun canale configurato: il job fallisce come segnale)';
  if (!delivery.attempted) return 'notifica non tentata';
  if (delivery.sent) {
    return 'notifica inviata (' + delivery.channels.map(function (c) { return c.name; }).join(', ') + ')';
  }
  return 'notifica non consegnata (' + delivery.channels.map(function (c) {
    return c.name + ': ' + (c.ok ? 'ok' : (c.error || 'errore'));
  }).join(', ') + ')';
}
function markdownCell(value) {
  return String(value == null ? '' : value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}
function stepSummary(report, decision, config, delivery, stateResult, exitCode) {
  const lines = [];
  lines.push('## Monitor esterno Fuel Coach — ' + (report.ok ? 'OK' : 'AVVISI'));
  lines.push('');
  lines.push('- Controllo: ' + report.checkedAt);
  lines.push('- Sito: ' + report.site);
  lines.push('- Versione live: ' + (report.facts.version || 'non disponibile') + ' · attesa: ' + (report.facts.expectedVersion || 'n/d'));
  lines.push('- Lavoro periodico: ' + (report.facts.workMinutes == null ? 'n/d' : report.facts.workMinutes + ' min') +
    ' · backup: ' + (report.facts.backupHours == null ? 'n/d' : report.facts.backupHours + ' ore') +
    ' · uptime: ' + (report.facts.uptimeMinutes == null ? 'n/d' : report.facts.uptimeMinutes + ' min'));
  lines.push('- ' + notificationLine(config, decision, delivery, config.noNotify));
  if (config.stateFile) lines.push('- Stato salvato: ' + (stateResult.written ? 'sì' : 'no (' + stateResult.reason + ')'));
  lines.push('');
  if (report.alerts.length) {
    lines.push('| Gravità | Codice | Titolo | Dettaglio | Azione |');
    lines.push('| --- | --- | --- | --- | --- |');
    report.alerts.forEach(function (row) {
      lines.push('| ' + (row.severity === 'critical' ? 'CRITICO' : 'ATTENZIONE') + ' | `' + row.code + '` | ' +
        markdownCell(row.title) + ' | ' + markdownCell(row.detail) + ' | ' + markdownCell(row.action) + ' |');
    });
  } else {
    lines.push('Nessun avviso.');
  }
  lines.push('');
  lines.push('Esito: codice ' + exitCode + '. Nessun dato personale né segreto nel messaggio.');
  return lines.join('\n') + '\n';
}
function appendStepSummary(text) {
  const file = envValue('GITHUB_STEP_SUMMARY');
  if (!file) return;
  try { fs.appendFileSync(file, text, 'utf8'); } catch (e) { /* riepilogo non scrivibile */ }
}
function humanText(report, decision, config, delivery, stateResult, exitCode) {
  const lines = [monitor.formatMessage(report, decision), '', notificationLine(config, decision, delivery, config.noNotify)];
  if (config.stateFile) lines.push('Stato salvato: ' + (stateResult.written ? 'sì' : 'no (' + stateResult.reason + ')'));
  lines.push('Esito: ' + exitCode);
  return lines.join('\n') + '\n';
}

async function run(argv) {
  const parsed = parseArgs(argv);
  if (parsed.flags.help) {
    process.stdout.write(HELP + '\n');
    return 0;
  }
  const config = buildConfig(parsed);
  const previous = readState(config.stateFile);
  const snapshot = await monitor.collectSnapshot({
    site: config.site,
    timeoutMs: config.timeoutMs,
    checkBackupWorkflow: config.checkBackupWorkflow,
    githubRepository: config.checkBackupWorkflow ? config.githubRepo : '',
    githubToken: config.checkBackupWorkflow ? config.githubToken : '',
    backupWorkflow: config.backupWorkflow
  });
  const report = monitor.evaluate(snapshot, {
    now: snapshot.at,
    expectedVersion: config.expectedVersion,
    expectedSince: config.expectedSince,
    workStaleMinutes: config.workStaleMinutes,
    backupWarnHours: config.backupWarnHours,
    backupMaxHours: config.backupMaxHours,
    restartWindowHours: config.restartWindowHours,
    repeatAlertHours: config.repeatAlertHours,
    deployGraceMinutes: config.deployGraceMinutes,
    backupWorkflowLookbackHours: config.backupWorkflowLookbackHours,
    requireFreshBackupWorkflow: config.requireFreshBackupWorkflow,
    checkBackupWorkflow: config.checkBackupWorkflow,
    backupWorkflow: config.backupWorkflow,
    previous: previous
  });
  const decision = monitor.planNotification(report, previous, {
    now: snapshot.at,
    repeatAlertHours: config.repeatAlertHours
  });
  let delivery = { attempted: false, sent: false, channels: [] };
  if (decision.send && !config.noNotify && channelsConfigured(config)) {
    delivery = await monitor.notify(report, decision, {
      webhookUrl: config.webhookUrl,
      telegramToken: config.telegramToken,
      telegramChatId: config.telegramChatId,
      timeoutMs: config.timeoutMs
    });
  }
  const state = monitor.nextState(report, previous, decision, {
    now: snapshot.at,
    delivered: !!delivery.sent
  });
  const stateResult = writeState(config.stateFile, state);
  let exitCode = report.ok ? 0 : 2;
  if (delivery.attempted && !delivery.sent) exitCode = 2;
  const summary = stepSummary(report, decision, config, delivery, stateResult, exitCode);
  appendStepSummary(summary);
  if (config.json) {
    process.stdout.write(JSON.stringify({
      ok: report.ok,
      checkedAt: report.checkedAt,
      site: report.site,
      alerts: report.alerts,
      facts: report.facts,
      decision: decision,
      notification: {
        configured: channelsConfigured(config),
        attempted: delivery.attempted,
        sent: delivery.sent,
        channels: delivery.channels
      },
      stateFile: { path: config.stateFile || '', written: stateResult.written },
      exitCode: exitCode
    }, null, 2) + '\n');
  } else {
    process.stdout.write(humanText(report, decision, config, delivery, stateResult, exitCode));
  }
  return exitCode;
}

if (require.main === module) {
  run(process.argv.slice(2)).then(function (code) {
    process.exitCode = code;
  }).catch(function (error) {
    process.stderr.write('error: ' + (error && error.message ? error.message : String(error)) + '\n');
    process.exitCode = 1;
  });
}

module.exports = {
  HELP: HELP,
  parseArgs: parseArgs,
  buildConfig: buildConfig,
  readState: readState,
  writeState: writeState,
  run: run
};
