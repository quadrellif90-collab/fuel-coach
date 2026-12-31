'use strict';

/* Fuel Coach — monitoraggio esterno del servizio.
   Logica pura e indipendente dall'infrastruttura primaria: legge solo le rotte
   pubbliche /healthz, /readyz e /opsz (e, se autorizzato, l'ultima esecuzione
   del workflow di backup su GitHub) e produce avvisi leggibili per disponibilità,
   lavoro periodico fermo, backup mancante/corrotto/vecchio, deploy non
   allineato e riavvio inatteso. Non usa dati personali né segreti nei messaggi
   e non modifica nulla nell'archivio. Le soglie di base sono quelle dichiarate
   in readiness.js; restano configurabili per il monitor esterno. */

const { OPS_WINDOWS } = require('./readiness.js');

const DEFAULTS = Object.freeze({
  timeoutMs: 10000,
  workStaleMinutes: Math.round(OPS_WINDOWS.workMs / 60000),
  backupWarnHours: Math.round(OPS_WINDOWS.backupRecentMs / 3600000),
  backupMaxHours: Math.round(OPS_WINDOWS.backupMaxAgeMs / 3600000),
  restartMinUptimeMinutes: 10,
  restartWindowHours: 6,
  repeatAlertHours: 12,
  deployGraceMinutes: 15,
  backupWorkflowLookbackHours: 36,
  requireFreshBackupWorkflow: false
});

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function numOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function parseTime(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : 0;
}
function boundedNumber(value, fallback, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  if (min != null && n < min) return min;
  if (max != null && n > max) return max;
  return n;
}
function configOf(options) {
  const opts = isObject(options) ? options : {};
  return {
    timeoutMs: boundedNumber(opts.timeoutMs, DEFAULTS.timeoutMs, 500, 60000),
    workStaleMinutes: boundedNumber(opts.workStaleMinutes, DEFAULTS.workStaleMinutes, 1, 1440),
    backupWarnHours: boundedNumber(opts.backupWarnHours, DEFAULTS.backupWarnHours, 1, 720),
    backupMaxHours: boundedNumber(opts.backupMaxHours, DEFAULTS.backupMaxHours, 1, 1440),
    restartMinUptimeMinutes: boundedNumber(opts.restartMinUptimeMinutes, DEFAULTS.restartMinUptimeMinutes, 1, 1440),
    restartWindowHours: boundedNumber(opts.restartWindowHours, DEFAULTS.restartWindowHours, 1, 168),
    repeatAlertHours: boundedNumber(opts.repeatAlertHours, DEFAULTS.repeatAlertHours, 1, 168),
    deployGraceMinutes: boundedNumber(opts.deployGraceMinutes, DEFAULTS.deployGraceMinutes, 0, 240),
    backupWorkflowLookbackHours: boundedNumber(opts.backupWorkflowLookbackHours, DEFAULTS.backupWorkflowLookbackHours, 1, 720),
    requireFreshBackupWorkflow: opts.requireFreshBackupWorkflow === true
  };
}
function normalizeSite(value) {
  const raw = String(value == null ? '' : value).trim();
  if (!raw) return '';
  let url;
  try { url = new URL(raw); } catch (e) { return ''; }
  if (url.username || url.password) return '';
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) return '';
  return url.origin;
}
function errorClass(error) {
  if (!error) return 'errore';
  const name = String(error.name || '');
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout';
  const code = String(error.code || '');
  if (/TIMEOUT/i.test(code)) return 'timeout';
  return 'rete';
}
function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
    try { return AbortSignal.timeout(ms); } catch (e) { return undefined; }
  }
  return undefined;
}
function readTextCapped(response, limit) {
  if (!response || typeof response.text !== 'function') return Promise.resolve('');
  return response.text().then(function (text) {
    return String(text == null ? '' : text).slice(0, limit || 32768);
  }).catch(function () { return ''; });
}

/* Una richiesta HTTP pubblica: nessun cookie, nessuna credenziale, risposta
   limitata e letta come JSON. Errori classificati senza riportare il corpo. */
async function fetchEndpoint(url, options) {
  const opts = isObject(options) ? options : {};
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const started = Date.now();
  if (!fetchImpl) return { status: 0, ok: false, validJson: false, body: null, error: 'fetch non disponibile', ms: 0 };
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'User-Agent': 'Fuel-Coach-Monitor/1' },
      redirect: 'manual',
      signal: timeoutSignal(opts.timeoutMs || DEFAULTS.timeoutMs)
    });
    const text = await readTextCapped(response, 32768);
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    const status = Number(response && response.status) || 0;
    return {
      status: status,
      ok: status >= 200 && status < 300,
      validJson: body !== null && typeof body === 'object',
      body: body,
      error: '',
      ms: Date.now() - started
    };
  } catch (error) {
    return { status: 0, ok: false, validJson: false, body: null, error: errorClass(error), ms: Date.now() - started };
  }
}

async function fetchGithubWorkflow(options) {
  const opts = isObject(options) ? options : {};
  const repo = String(opts.repo || '').trim();
  const token = String(opts.token || '').trim();
  const workflow = String(opts.workflow || 'backup.yml').trim() || 'backup.yml';
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!repo || !token || !fetchImpl) return { ok: false, error: 'configurazione GitHub mancante' };
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return { ok: false, error: 'repository non valido' };
  const url = 'https://api.github.com/repos/' + repo + '/actions/workflows/' +
    encodeURIComponent(workflow) + '/runs?per_page=1';
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Fuel-Coach-Monitor/1',
        Authorization: 'Bearer ' + token
      },
      redirect: 'manual',
      signal: timeoutSignal(opts.timeoutMs || DEFAULTS.timeoutMs)
    });
    if (!response || !response.ok) return { ok: false, error: 'HTTP ' + (Number(response && response.status) || 0) };
    const text = await readTextCapped(response, 32768);
    let body = null;
    try { body = JSON.parse(text); } catch (e) { body = null; }
    if (!isObject(body) || !Array.isArray(body.workflow_runs)) return { ok: false, error: 'risposta GitHub non valida' };
    const run = body.workflow_runs[0];
    return {
      ok: true,
      run: run ? {
        runId: run.id == null ? '' : String(run.id),
        status: String(run.status || ''),
        conclusion: String(run.conclusion || ''),
        event: String(run.event || ''),
        createdAt: String(run.created_at || ''),
        updatedAt: String(run.updated_at || '')
      } : null
    };
  } catch (error) {
    return { ok: false, error: errorClass(error) };
  }
}

/* Raccoglie le risposte pubbliche senza decidere: la valutazione è in
   `evaluate`, così ogni scenario di guasto si prova senza rete. */
async function collectSnapshot(options) {
  const opts = isObject(options) ? options : {};
  const cfg = configOf(opts);
  const site = normalizeSite(opts.siteUrl || opts.site);
  if (!site) throw new Error('indirizzo del sito non valido: serve https:// (oppure http:// su 127.0.0.1)');
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const request = { fetchImpl: fetchImpl, timeoutMs: cfg.timeoutMs };
  const [healthz, readyz, opsz] = await Promise.all([
    fetchEndpoint(site + '/healthz', request),
    fetchEndpoint(site + '/readyz', request),
    fetchEndpoint(site + '/opsz', request)
  ]);
  let github = null;
  if (opts.checkBackupWorkflow || (opts.githubRepository && opts.githubToken)) {
    github = await fetchGithubWorkflow({
      repo: opts.githubRepository,
      token: opts.githubToken,
      workflow: opts.backupWorkflow || 'backup.yml',
      fetchImpl: fetchImpl,
      timeoutMs: cfg.timeoutMs
    });
  }
  return {
    at: Number(opts.now) || Date.now(),
    site: site,
    healthz: healthz,
    readyz: readyz,
    opsz: opsz,
    github: github
  };
}

function describeFailure(response) {
  if (!response) return 'nessuna risposta';
  if (!response.status) return 'nessuna risposta (' + (response.error || 'rete') + ')';
  return 'HTTP ' + response.status + (response.validJson ? '' : ' · risposta non JSON');
}

function evaluate(snapshot, options) {
  const snap = isObject(snapshot) ? snapshot : {};
  const opts = isObject(options) ? options : {};
  const cfg = configOf(opts);
  const now = Number(opts.now) || Number(snap.at) || Date.now();
  const health = snap.healthz || { status: 0 };
  const ready = snap.readyz || { status: 0 };
  const ops = snap.opsz || { status: 0 };
  const alerts = [];
  const byCode = {};
  function add(code, severity, title, detail, action) {
    if (byCode[code]) {
      const existing = byCode[code];
      if (severity === 'critical') existing.severity = 'critical';
      return;
    }
    const row = {
      code: code,
      severity: severity === 'critical' ? 'critical' : 'warning',
      title: String(title || ''),
      detail: String(detail || '').slice(0, 400),
      action: String(action || '').slice(0, 400)
    };
    byCode[code] = row;
    alerts.push(row);
  }

  const healthOk = health.status === 200 && health.validJson && isObject(health.body) && health.body.ok === true;
  if (!healthOk) {
    add('availability-down', 'critical', 'Servizio non raggiungibile',
      '/healthz: ' + describeFailure(health),
      'Verifica il servizio su Render e i log; riavvia il servizio o ripeti il deploy se necessario.');
  }
  const readyOk = ready.status === 200 && ready.validJson && isObject(ready.body) &&
    ready.body.ok === true && ready.body.ready === true;
  if (!readyOk && healthOk) {
    add('not-ready', 'critical', 'Servizio vivo ma non pronto',
      '/readyz: ' + describeFailure(ready) + (ready.body && ready.body.ready === false ? ' · ready:false' : ''),
      'Controlla l’archivio e il collegamento Supabase, poi i log di avvio.');
  }

  const opsBody = ops.validJson && isObject(ops.body) && (ops.status === 200 || ops.status === 503) ? ops.body : null;
  if (!opsBody) {
    if (healthOk) {
      add('opsz-unavailable', 'critical', 'Sonda operativa non disponibile',
        '/opsz: ' + describeFailure(ops),
        'Controlla la rotta /opsz e i log del servizio.');
    }
  } else {
    if (opsBody.ready === false) {
      add('not-ready', 'critical', 'Servizio vivo ma non pronto',
        '/opsz: ready:false' + (ops.status === 503 ? ' (HTTP 503)' : ''),
        'Controlla l’archivio e il collegamento Supabase, poi i log di avvio.');
    }
    const workMinutes = numOrNull(opsBody.workMinutes);
    const workStale = opsBody.cron !== true || workMinutes == null || workMinutes > cfg.workStaleMinutes;
    if (workStale) {
      const why = opsBody.cron !== true
        ? 'cron non attivo'
        : (workMinutes == null ? 'nessun giro del lavoro periodico registrato' : 'ultimo giro ' + workMinutes + ' minuti fa (soglia ' + cfg.workStaleMinutes + ')');
      add('cron-stuck', 'critical', 'Lavoro periodico fermo o non eseguito',
        why + (numOrNull(opsBody.uptimeMinutes) != null ? ' · uptime ' + opsBody.uptimeMinutes + ' minuti' : ''),
        'Controlla il lavoro periodico e i log; verifica che /readyz o /api/ping vengano interrogati.');
    }
    const backupHours = numOrNull(opsBody.backupHours);
    if (backupHours == null) {
      add('backup-missing', 'critical', 'Backup fuori sede mancante',
        'nessuna ricevuta di backup registrata in /opsz (backupHours: null)',
        'Esegui il backup e controlla la ricevuta; verifica il workflow Backup dati.');
    } else if (opsBody.backup !== true || backupHours > cfg.backupMaxHours) {
      add('backup-too-old', 'critical', 'Backup fuori sede troppo vecchio',
        'ultimo backup ' + backupHours + ' ore fa (limite ' + cfg.backupMaxHours + ' ore)',
        'Controlla il backup giornaliero e il workflow Backup dati; registra una nuova ricevuta.');
    } else if (opsBody.backupRecent !== true || backupHours > cfg.backupWarnHours) {
      add('backup-old', 'warning', 'Backup fuori sede non recente',
        'ultimo backup ' + backupHours + ' ore fa (soglia ' + cfg.backupWarnHours + ' ore)',
        'Controlla il workflow Backup dati e la ricevuta dell’ultima copia.');
    }
    if (!alerts.length && (ops.status !== 200 || opsBody.ok !== true)) {
      add('service-unhealthy', 'critical', 'Sonda operativa in allarme',
        '/opsz: HTTP ' + ops.status + ' · ok:' + String(opsBody.ok),
        'Apri /opsz e controlla cron, backup e archivio.');
    }
  }

  const observedVersion = healthOk && isObject(health.body) && health.body.version
    ? String(health.body.version) : '';
  const expectedVersion = String(opts.expectedVersion == null ? '' : opts.expectedVersion).trim();
  if (expectedVersion && observedVersion && observedVersion !== expectedVersion) {
    const sinceMs = parseTime(opts.expectedSince);
    const graceMs = cfg.deployGraceMinutes * 60000;
    const withinGrace = sinceMs > 0 && now >= sinceMs && now - sinceMs < graceMs;
    if (!withinGrace) {
      add('deploy-failed', 'critical', 'Deploy non riuscito o non ancora completato',
        'versione live ' + observedVersion + ' · versione attesa ' + expectedVersion,
        'Controlla il deploy su Render e i log della build; se il deploy è in corso, l’avviso si chiude al prossimo controllo.');
    }
  }

  const facts = {
    site: String(snap.site || ''),
    checkedAt: new Date(now).toISOString(),
    healthStatus: health.status,
    readyStatus: ready.status,
    opsStatus: ops.status,
    version: observedVersion,
    expectedVersion: expectedVersion,
    uptimeMinutes: opsBody ? numOrNull(opsBody.uptimeMinutes) : null,
    workMinutes: opsBody ? numOrNull(opsBody.workMinutes) : null,
    backupHours: opsBody ? numOrNull(opsBody.backupHours) : null,
    backup: opsBody ? opsBody.backup === true : false,
    backupRecent: opsBody ? opsBody.backupRecent === true : false,
    cron: opsBody ? opsBody.cron === true : false,
    ready: opsBody ? opsBody.ready === true : false,
    probes: opsBody && isObject(opsBody.probes) ? {
      healthz: Number(opsBody.probes.healthz) || 0,
      readyz: Number(opsBody.probes.readyz) || 0,
      opsz: Number(opsBody.probes.opsz) || 0,
      ping: Number(opsBody.probes.ping) || 0
    } : null,
    workflow: snap.github && snap.github.ok && snap.github.run ? {
      runId: snap.github.run.runId,
      status: snap.github.run.status,
      conclusion: snap.github.run.conclusion,
      updatedAt: snap.github.run.updatedAt
    } : (snap.github && !snap.github.ok ? { error: snap.github.error || 'non verificabile' } : null)
  };

  /* Riavvio senza deploy: uptime più basso della volta prima con la stessa
     versione. Un servizio che era giù e torna su non è un riavvio inatteso. */
  const previous = isObject(opts.previous) ? opts.previous : null;
  const prevUptime = previous ? numOrNull(previous.uptimeMinutes) : null;
  const prevVersion = previous ? String(previous.versionSeen || '') : '';
  const previousDown = previous && Array.isArray(previous.alertCodes) &&
    (previous.alertCodes.indexOf('availability-down') >= 0 || previous.alertCodes.indexOf('not-ready') >= 0);
  if (previous && prevVersion && observedVersion && prevVersion === observedVersion &&
      prevUptime != null && facts.uptimeMinutes != null && facts.uptimeMinutes < prevUptime - 1 &&
      prevUptime >= cfg.restartMinUptimeMinutes && !previousDown) {
    const prevAt = parseTime(previous.checkedAt);
    const recent = !prevAt || now >= prevAt && now - prevAt <= cfg.restartWindowHours * 3600000;
    if (recent) {
      add('restart-unexpected', 'warning', 'Servizio ripartito senza deploy',
        'uptime sceso da ' + prevUptime + ' a ' + facts.uptimeMinutes + ' minuti, versione ' + observedVersion + ' invariata',
        'Controlla un riavvio o una sospensione Render; se era un deploy, attendi l’allineamento della versione.');
    }
  }

  const github = snap.github;
  if (github && isObject(github)) {
    if (!github.ok) {
      if (opts.checkBackupWorkflow || cfg.requireFreshBackupWorkflow) {
        add('backup-workflow-unchecked', 'warning', 'Backup indipendente non verificabile',
          'lettura del workflow GitHub non riuscita (' + (github.error || 'errore') + ')',
          'Controlla il token del workflow e il permesso actions: read.');
      }
    } else if (github.run && isObject(github.run)) {
      const run = github.run;
      const updatedMs = parseTime(run.updatedAt || run.createdAt);
      const conclusion = String(run.conclusion || '').toLowerCase();
      const failed = ['failure', 'timed_out', 'cancelled', 'startup_failure', 'action_required'].indexOf(conclusion) >= 0;
      const ageMs = updatedMs > 0 ? now - updatedMs : Infinity;
      const lookback = cfg.backupWorkflowLookbackHours * 3600000;
      if (failed && ageMs <= lookback) {
        add('backup-workflow-failed', 'critical', 'Backup indipendente fallito',
          'run ' + (run.runId || 'n/d') + ' · ' + conclusion + (updatedMs ? ' · ' + new Date(updatedMs).toISOString() : ''),
          'Apri Actions → Backup dati, rileggi il log e rilancia il backup.');
      } else if (cfg.requireFreshBackupWorkflow) {
        if (conclusion !== 'success' || !(updatedMs > 0) || ageMs > lookback) {
          add('backup-workflow-old', 'critical', 'Backup indipendente mancante o vecchio',
            conclusion === 'success' && updatedMs > 0
              ? 'ultimo successo ' + Math.round(ageMs / 3600000) + ' ore fa (soglia ' + cfg.backupWorkflowLookbackHours + ')'
              : 'nessun successo recente (' + (conclusion || run.status || 'nessuna esecuzione') + ')',
            'Avvia Actions → Backup dati o riattiva la pianificazione del workflow.');
        }
      }
    } else if (cfg.requireFreshBackupWorkflow) {
      add('backup-workflow-missing', 'critical', 'Backup indipendente mancante',
        'nessuna esecuzione trovata per ' + String(opts.backupWorkflow || 'backup.yml'),
        'Avvia Actions → Backup dati e controlla il workflow.');
    }
  }

  alerts.sort(function (a, b) {
    if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
    return a.code.localeCompare(b.code);
  });
  return {
    ok: alerts.length === 0,
    checkedAt: new Date(now).toISOString(),
    site: facts.site,
    alerts: alerts,
    facts: facts
  };
}

/* Decide se una notifica va mandata adesso: un avviso nuovo o cambiato parte
   subito, lo stesso avviso si ripete solo dopo la finestra di silenzio, e il
   rientro manda una sola notifica di recupero. */
function planNotification(report, previousState, options) {
  const opts = isObject(options) ? options : {};
  const cfg = configOf(opts);
  const now = Number(opts.now) || parseTime(report && report.checkedAt) || Date.now();
  const previous = isObject(previousState) ? previousState : null;
  const prevCodes = previous && Array.isArray(previous.alertCodes) ? previous.alertCodes.slice().sort() : [];
  const alerts = report && Array.isArray(report.alerts) ? report.alerts : [];
  const codes = alerts.map(function (row) { return row.code; }).sort();
  const sentCodes = previous && Array.isArray(previous.lastNotifiedCodes) ? previous.lastNotifiedCodes.slice().sort() : [];
  const lastAt = Number(previous && previous.lastNotifiedAt) || 0;
  if (report && report.ok) {
    if (prevCodes.length) {
      return { send: true, kind: 'recovery', reason: 'recovered', codes: [] };
    }
    return { send: false, kind: 'none', reason: 'healthy', codes: [] };
  }
  const changed = codes.join(',') !== prevCodes.join(',');
  const notSentYet = codes.join(',') !== sentCodes.join(',');
  if (!previous || !prevCodes.length || changed || notSentYet) {
    return {
      send: true,
      kind: prevCodes.length ? 'alert-changed' : 'alert',
      reason: !previous || !prevCodes.length ? 'first-alert' : (changed ? 'changed-alert' : 'retry-notice'),
      codes: codes
    };
  }
  if (!lastAt || now - lastAt >= cfg.repeatAlertHours * 3600000) {
    return { send: true, kind: 'reminder', reason: 'repeat', codes: codes };
  }
  return { send: false, kind: 'none', reason: 'suppressed', codes: codes };
}

function nextState(report, previousState, decision, options) {
  const opts = isObject(options) ? options : {};
  const now = Number(opts.now) || parseTime(report && report.checkedAt) || Date.now();
  const previous = isObject(previousState) ? previousState : {};
  const delivered = opts.delivered !== false;
  const facts = report && isObject(report.facts) ? report.facts : {};
  const codes = report && Array.isArray(report.alerts) ? report.alerts.map(function (row) { return row.code; }).sort() : [];
  const sentNow = !!(decision && decision.send && delivered);
  return {
    version: 1,
    checkedAt: new Date(now).toISOString(),
    ok: !!(report && report.ok),
    alertCodes: codes,
    lastNotifiedAt: sentNow ? now : (Number(previous.lastNotifiedAt) || 0),
    lastNotifiedCodes: sentNow ? codes : (Array.isArray(previous.lastNotifiedCodes) ? previous.lastNotifiedCodes.slice() : []),
    lastKind: sentNow ? String(decision.kind || '') : String(previous.lastKind || ''),
    uptimeMinutes: facts.healthStatus === 200 && numOrNull(facts.uptimeMinutes) != null ? Number(facts.uptimeMinutes) : null,
    versionSeen: String(facts.version || '')
  };
}

function notificationPayload(report, decision) {
  const facts = report && isObject(report.facts) ? report.facts : {};
  return {
    kind: decision && decision.kind ? String(decision.kind) : 'none',
    site: String(report && report.site || ''),
    checkedAt: String(report && report.checkedAt || ''),
    ok: !!(report && report.ok),
    alerts: (report && Array.isArray(report.alerts) ? report.alerts : []).map(function (row) {
      return { code: row.code, severity: row.severity, title: row.title, detail: row.detail, action: row.action };
    }),
    facts: {
      version: facts.version || '',
      expectedVersion: facts.expectedVersion || '',
      uptimeMinutes: facts.uptimeMinutes,
      workMinutes: facts.workMinutes,
      backupHours: facts.backupHours,
      backup: facts.backup === true,
      backupRecent: facts.backupRecent === true,
      cron: facts.cron === true,
      ready: facts.ready === true,
      workflow: facts.workflow || null
    }
  };
}

function formatMessage(report, decision) {
  const lines = ['Fuel Coach · monitor esterno'];
  if (report && report.site) lines.push('Sito: ' + report.site);
  if (report && report.checkedAt) lines.push('Controllo: ' + report.checkedAt);
  if (report && report.ok) {
    lines.push('Stato: OK — nessun avviso');
    if (decision && decision.kind === 'recovery') lines.push('Recupero: gli avvisi precedenti sono rientrati.');
    return lines.join('\n');
  }
  const alerts = report && Array.isArray(report.alerts) ? report.alerts : [];
  const critical = alerts.filter(function (row) { return row.severity === 'critical'; }).length;
  const warning = alerts.length - critical;
  lines.push('Stato: ' + alerts.length + (alerts.length === 1 ? ' avviso' : ' avvisi') +
    ' (' + critical + ' critici, ' + warning + ' attenzione)');
  if (decision && decision.kind === 'reminder') lines.push('Promemoria: gli avvisi sono ancora attivi.');
  alerts.forEach(function (row) {
    lines.push('[' + (row.severity === 'critical' ? 'CRITICO' : 'ATTENZIONE') + '] ' + row.code + ' — ' + row.title);
    if (row.detail) lines.push('Dettaglio: ' + row.detail);
    if (row.action) lines.push('Azione: ' + row.action);
  });
  return lines.join('\n');
}

/* Consegna la notifica sui canali configurati (webhook JSON o Telegram). Nessun
   segreto finisce nel messaggio o nel risultato; se non c'è un canale, il
   chiamante può comunque far fallire il job del monitor. */
async function notify(report, decision, options) {
  const opts = isObject(options) ? options : {};
  const result = { attempted: false, sent: false, channels: [] };
  if (!decision || !decision.send) return result;
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return result;
  const message = formatMessage(report, decision);
  const payload = notificationPayload(report, decision);
  const timeout = opts.timeoutMs || DEFAULTS.timeoutMs;
  if (opts.webhookUrl) {
    result.attempted = true;
    try {
      const response = await fetchImpl(String(opts.webhookUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': 'Fuel-Coach-Monitor/1' },
        body: JSON.stringify(payload),
        signal: timeoutSignal(timeout)
      });
      const ok = !!(response && response.ok);
      result.channels.push({ name: 'webhook', ok: ok });
      if (ok) result.sent = true;
    } catch (error) {
      result.channels.push({ name: 'webhook', ok: false, error: errorClass(error) });
    }
  }
  if (opts.telegramToken && opts.telegramChatId) {
    result.attempted = true;
    try {
      const response = await fetchImpl('https://api.telegram.org/bot' + encodeURIComponent(String(opts.telegramToken)) + '/sendMessage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: String(opts.telegramChatId),
          text: message.slice(0, 3900),
          disable_web_page_preview: true
        }),
        signal: timeoutSignal(timeout)
      });
      const ok = !!(response && response.ok);
      result.channels.push({ name: 'telegram', ok: ok });
      if (ok) result.sent = true;
    } catch (error) {
      result.channels.push({ name: 'telegram', ok: false, error: errorClass(error) });
    }
  }
  return result;
}

module.exports = {
  DEFAULTS: DEFAULTS,
  normalizeSite: normalizeSite,
  fetchEndpoint: fetchEndpoint,
  collectSnapshot: collectSnapshot,
  evaluate: evaluate,
  planNotification: planNotification,
  nextState: nextState,
  notificationPayload: notificationPayload,
  formatMessage: formatMessage,
  notify: notify
};
