'use strict';

/* Rapporto operativo mensile del cliente: solo aggregati d'uso, stato di
   backup e ripristino, notifiche, incidenti e supporto. Nessun valore
   individuale di peso, sonno o referti, nessun nome, email o destinatario.
   Logica pura: legge l'oggetto passato, non lo modifica, non scrive né invia
   nulla. */

const readiness = require('./readiness.js');
const pdfWriter = require('./report.js');

const MONTH_RE = /^(\d{4})-(\d{2})$/;
const MONTH_NAMES = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'
];
const BACKUP_RECENT_HOURS = Math.round(readiness.OPS_WINDOWS.backupRecentMs / 3600000);
const BACKUP_MAX_HOURS = Math.round(readiness.OPS_WINDOWS.backupMaxAgeMs / 3600000);
const MAX_NOTE = 200;
const PRODUCT_TIMEZONE = 'Europe/Rome';
let zoneFormat = null;

function monthBounds(month) {
  const match = MONTH_RE.exec(String(month == null ? '' : month).trim());
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  if (index < 0 || index > 11 || year < 2000 || year > 2100) return null;
  const start = new Date(Date.UTC(year, index, 1));
  const end = new Date(Date.UTC(year, index + 1, 0));
  const next = new Date(Date.UTC(year, index + 1, 1));
  return {
    month: match[1] + '-' + match[2],
    year: year,
    monthIndex: index,
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    nextStart: next.toISOString().slice(0, 10),
    label: MONTH_NAMES[index] + ' ' + match[1]
  };
}

function monthLabel(month) {
  const bounds = monthBounds(month);
  return bounds ? bounds.label : String(month == null ? '' : month);
}

/* Spostamento del fuso di Roma in millisecondi: serve a delimitare il mese
   sugli istanti (proposte, consegne, incidenti, supporto) con lo stesso
   calendario delle date dell'app. */
function zoneOffset(at) {
  try {
    if (!zoneFormat) {
      zoneFormat = new Intl.DateTimeFormat('en-US', {
        timeZone: PRODUCT_TIMEZONE, hour12: false,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    }
    const parts = zoneFormat.formatToParts(new Date(at));
    const map = {};
    parts.forEach(function (part) {
      if (part && part.type && part.type !== 'literal') map[part.type] = part.value;
    });
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day),
      hour, Number(map.minute), Number(map.second));
    return Number.isFinite(asUtc) ? asUtc - at : null;
  } catch (e) { return null; }
}

function midnightAt(dateText) {
  const wall = Date.parse(String(dateText) + 'T00:00:00Z');
  if (!Number.isFinite(wall)) return NaN;
  const first = zoneOffset(wall);
  if (first === null) return wall;
  let at = wall - first;
  const second = zoneOffset(at);
  if (second !== null && second !== first) at = wall - second;
  return at;
}

function timestampRange(bounds) {
  const from = midnightAt(bounds.start);
  const next = midnightAt(bounds.nextStart);
  return {
    from: Number.isFinite(from) ? from : Date.parse(bounds.start + 'T00:00:00Z'),
    to: Number.isFinite(next) ? next - 1 : Date.parse(bounds.end + 'T23:59:59.999Z')
  };
}

function dayOf(value) {
  const text = String(value == null ? '' : value).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function inDateRange(value, bounds) {
  const date = dayOf(value);
  return !!date && date >= bounds.start && date <= bounds.end;
}

function inTimestampRange(value, range) {
  const at = Number(value);
  return Number.isFinite(at) && at > 0 && at >= range.from && at <= range.to;
}

function isoTime(at) {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return '—';
  return new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function cleanNote(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NOTE);
}

function row(key, label, value, note) {
  return {
    key: key,
    label: label,
    value: value == null ? 'nessun dato nel mese' : String(value),
    note: cleanNote(note)
  };
}

function backupState(ops, now) {
  const last = Number(ops.lastBackupAt) || 0;
  if (!last) {
    return { at: 0, ageHours: null, recent: false, stale: false, text: 'nessuna copia registrata' };
  }
  const ageMs = Math.max(0, now - last);
  const ageHours = Math.round(ageMs / 3600000);
  const recent = ageMs <= readiness.OPS_WINDOWS.backupRecentMs;
  const stale = ageMs > readiness.OPS_WINDOWS.backupMaxAgeMs;
  const stateText = recent
    ? 'entro ' + BACKUP_RECENT_HOURS + ' ore'
    : (stale ? 'oltre ' + BACKUP_MAX_HOURS + ' ore' : 'tra ' + BACKUP_RECENT_HOURS + ' e ' + BACKUP_MAX_HOURS + ' ore');
  return {
    at: last,
    ageHours: ageHours,
    recent: recent,
    stale: stale,
    text: isoTime(last) + ' (' + ageHours + ' ore fa, ' + stateText + ')'
  };
}

function restoreState(ops) {
  const drill = ops.restoreDrill && typeof ops.restoreDrill === 'object' && !Array.isArray(ops.restoreDrill)
    ? ops.restoreDrill : null;
  const error = ops.restoreDrillError && typeof ops.restoreDrillError === 'object' && !Array.isArray(ops.restoreDrillError)
    ? ops.restoreDrillError : null;
  const drillAt = drill ? (Number(drill.at) || Number(ops.restoreDrillAt) || 0) : 0;
  const checks = drill && Array.isArray(drill.checks) ? drill.checks.filter(Boolean) : [];
  const passed = checks.filter(function (check) { return check && check.ok === true; }).length;
  const errorAt = error ? Number(error.at) || 0 : 0;
  const currentError = error && (!drillAt || errorAt >= drillAt) ? error : null;
  let text = 'nessuna prova di ripristino registrata';
  if (drill) {
    text = (drill.ok === true ? 'riuscita' : 'non riuscita') +
      (drillAt ? ' il ' + isoTime(drillAt) : '') +
      (checks.length ? ' · controlli superati ' + passed + '/' + checks.length : '');
  }
  return {
    present: !!drill,
    ok: drill ? drill.ok === true : false,
    at: drillAt,
    checksPassed: passed,
    checksTotal: checks.length,
    text: text,
    error: currentError ? {
      at: errorAt,
      message: cleanNote(currentError.message || '')
    } : null
  };
}

/* Costruisce il rapporto del mese scelto. Non modifica l'archivio: legge solo
   gli array e produce conteggi aggregati. */
function build(state, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const bounds = monthBounds(opts.month);
  if (!bounds) return { error: 'mese non valido: usa AAAA-MM' };
  const now = Number(opts.now) > 0 ? Number(opts.now) : Date.now();
  const range = timestampRange(bounds);
  const source = state && typeof state === 'object' ? state : {};
  const athletes = Array.isArray(source.athletes) ? source.athletes : [];

  let activeAthletes = 0;
  let meals = 0;
  let checkins = 0;
  const adherence = { high: 0, medium: 0, low: 0, count: 0, score: 0, average: null };

  athletes.forEach(function (athlete) {
    if (!athlete || typeof athlete !== 'object') return;
    let active = false;
    const foodRows = Array.isArray(athlete.foodLog) ? athlete.foodLog : [];
    const mealCount = foodRows.filter(function (entry) {
      return entry && typeof entry === 'object' && inDateRange(entry.date, bounds);
    }).length;
    if (mealCount) { meals += mealCount; active = true; }
    const logRows = Array.isArray(athlete.log) ? athlete.log : [];
    logRows.forEach(function (entry) {
      if (!entry || typeof entry !== 'object' || !inDateRange(entry.date, bounds)) return;
      const author = entry.author == null ? '' : String(entry.author);
      if (author === 'upload' || author === 'coach') return;
      checkins += 1;
      active = true;
      const level = entry.adherence;
      if (level === 'high' || level === 'medium' || level === 'low') {
        adherence[level] += 1;
        adherence.count += 1;
        adherence.score += level === 'high' ? 3 : (level === 'medium' ? 2 : 1);
      }
    });
    const activityRows = Array.isArray(athlete.activities) ? athlete.activities : [];
    const hasActivity = activityRows.some(function (entry) {
      return entry && typeof entry === 'object' && inDateRange(entry.date || entry.startDate, bounds);
    });
    if (hasActivity) active = true;
    if (active) activeAthletes += 1;
  });
  if (adherence.count) {
    adherence.average = Math.round(adherence.score / (adherence.count * 3) * 100);
  }

  let proposalsAccepted = 0;
  let proposalsRejected = 0;
  const proposals = Array.isArray(source.aiProposals) ? source.aiProposals : [];
  proposals.forEach(function (item) {
    if (!item || typeof item !== 'object' || !inTimestampRange(item.decidedAt, range)) return;
    const status = String(item.status || '');
    if (status === 'approvata' || status === 'approved') proposalsAccepted += 1;
    else if (status === 'rifiutata' || status === 'rejected') proposalsRejected += 1;
  });

  let deliveriesOk = 0;
  let deliveriesFailed = 0;
  const deliveryLog = Array.isArray(source.deliveryLog) ? source.deliveryLog : [];
  deliveryLog.forEach(function (item) {
    if (!item || typeof item !== 'object' || !inTimestampRange(item.at, range)) return;
    if (item.ok === true) deliveriesOk += 1;
    else if (item.ok === false) deliveriesFailed += 1;
  });
  const deliveriesTotal = deliveriesOk + deliveriesFailed;

  let supportAccesses = 0;
  const supportRequests = source.support && Array.isArray(source.support.requests)
    ? source.support.requests : [];
  supportRequests.forEach(function (item) {
    if (item && typeof item === 'object' && inTimestampRange(item.createdAt, range)) supportAccesses += 1;
  });

  let auditEntries = 0;
  let failedOperations = 0;
  let clientErrors = 0;
  const audit = Array.isArray(source.audit) ? source.audit : [];
  audit.forEach(function (item) {
    if (!item || typeof item !== 'object' || !inTimestampRange(item.at, range)) return;
    auditEntries += 1;
    if (String(item.action || '') === 'client-error') clientErrors += 1;
    else if (item.ok === false) failedOperations += 1;
  });
  const incidents = failedOperations + clientErrors;

  const ops = source.ops && typeof source.ops === 'object' && !Array.isArray(source.ops) ? source.ops : {};
  const backup = backupState(ops, now);
  const restore = restoreState(ops);

  const missing = [];
  const sections = [];
  const hasUsageData = activeAthletes > 0 || meals > 0 || checkins > 0;
  const usageRows = [];
  if (!activeAthletes) missing.push('Nessun atleta attivo nel mese');
  usageRows.push(row('activeAthletes', 'Atleti attivi',
    activeAthletes ? activeAthletes : null,
    'almeno una voce tra diario, check-in o attività nel mese'));
  if (!meals) missing.push('Nessun pasto registrato nel mese');
  usageRows.push(row('meals', 'Pasti registrati', meals ? meals : null,
    meals ? '' : 'nessun pasto registrato nel mese'));
  if (!checkins) missing.push('Nessun check-in registrato nel mese');
  usageRows.push(row('checkins', 'Check-in registrati', checkins ? checkins : null,
    checkins ? '' : 'nessun check-in registrato nel mese'));
  if (!proposalsAccepted && !proposalsRejected) missing.push('Nessuna proposta accettata o rifiutata nel mese');
  usageRows.push(row('proposalsAccepted', 'Proposte accettate',
    proposalsAccepted || proposalsRejected ? proposalsAccepted : null,
    proposalsAccepted || proposalsRejected ? '' : 'nessuna proposta decisa nel mese'));
  usageRows.push(row('proposalsRejected', 'Proposte rifiutate',
    proposalsAccepted || proposalsRejected ? proposalsRejected : null,
    proposalsAccepted || proposalsRejected ? '' : 'nessuna proposta decisa nel mese'));
  sections.push({ key: 'usage', title: 'Dati d\'uso', rows: usageRows });

  const healthRows = [];
  if (adherence.average == null) missing.push('Nessun check-in con aderenza nel mese: aderenza media non calcolata');
  healthRows.push(row('adherenceAverage', 'Aderenza media al piano',
    adherence.average == null ? null : adherence.average + '%',
    adherence.average == null
      ? 'nessun check-in con aderenza nel mese'
      : 'su ' + adherence.count + ' check-in: alta ' + adherence.high +
        ', media ' + adherence.medium + ', bassa ' + adherence.low));
  sections.push({
    key: 'health',
    title: 'Aggregati di salute (nessun valore individuale)',
    rows: healthRows
  });

  const deliveryRows = [];
  if (!deliveriesTotal) missing.push('Nessuna consegna notifiche registrata nel mese');
  const deliveryNote = deliveriesTotal
    ? 'totale ' + deliveriesTotal + ' nel mese · il registro conserva le ultime 300 voci'
    : 'nessuna consegna notifiche registrata nel mese';
  deliveryRows.push(row('deliveriesOk', 'Consegne notifiche riuscite',
    deliveriesTotal ? deliveriesOk : null, deliveryNote));
  deliveryRows.push(row('deliveriesFailed', 'Consegne notifiche non riuscite',
    deliveriesTotal ? deliveriesFailed : null, deliveryNote));
  sections.push({
    key: 'deliveries',
    title: 'Consegne notifiche per esito',
    rows: deliveryRows
  });

  const backupRows = [];
  if (!backup.at) missing.push('Nessuna copia di sicurezza registrata');
  backupRows.push(row('lastBackup', 'Ultima copia di sicurezza',
    backup.at ? backup.text : 'nessuna copia registrata',
    'stato letto al momento della generazione; la generazione non esegue copie'));
  if (!restore.present) missing.push('Nessuna prova di ripristino registrata');
  if (restore.present && !restore.ok) missing.push('Prova di ripristino non riuscita');
  backupRows.push(row('restoreDrill', 'Prova di ripristino',
    restore.present ? restore.text : 'nessuna prova di ripristino registrata',
    restore.present ? 'stato letto al momento della generazione; nessuna modifica all’archivio' : ''));
  if (restore.error) {
    missing.push('Errore nell’ultima prova di ripristino');
    backupRows.push(row('restoreError', 'Ultimo errore della prova di ripristino',
      (restore.error.at ? isoTime(restore.error.at) : 'data non registrata') +
        (restore.error.message ? ' · ' + restore.error.message : ''),
      ''));
  }
  sections.push({
    key: 'backup',
    title: 'Stato di backup e ripristino',
    rows: backupRows
  });

  const opsRows = [];
  if (!auditEntries) {
    missing.push('Nessun dato sugli incidenti: registro operazioni senza voci nel mese');
    opsRows.push(row('incidents', 'Incidenti registrati', null,
      'nessun dato nel mese: registro operazioni senza voci'));
  } else {
    if (!incidents) missing.push('Nessun incidente registrato nel mese');
    opsRows.push(row('incidents', 'Incidenti registrati', incidents,
      'operazioni fallite: ' + failedOperations + ' · errori del client: ' + clientErrors));
  }
  if (!supportAccesses) missing.push('Nessuna richiesta di assistenza (accesso di supporto) nel mese');
  opsRows.push(row('supportAccesses', 'Accessi di supporto',
    supportAccesses ? supportAccesses : null,
    'richieste di assistenza ricevute nel mese'));
  sections.push({
    key: 'incidentsSupport',
    title: 'Incidenti e supporto',
    rows: opsRows
  });

  return {
    month: bounds.month,
    monthLabel: bounds.label,
    generatedAt: now,
    version: String(opts.version || ''),
    hasUsageData: hasUsageData,
    counts: {
      activeAthletes: activeAthletes,
      meals: meals,
      checkins: checkins,
      adherenceAverage: adherence.average,
      adherenceHigh: adherence.high,
      adherenceMedium: adherence.medium,
      adherenceLow: adherence.low,
      proposalsAccepted: proposalsAccepted,
      proposalsRejected: proposalsRejected,
      deliveriesOk: deliveriesOk,
      deliveriesFailed: deliveriesFailed,
      deliveriesTotal: deliveriesTotal,
      incidents: incidents,
      failedOperations: failedOperations,
      clientErrors: clientErrors,
      auditEntries: auditEntries,
      supportAccesses: supportAccesses
    },
    backup: backup,
    restore: restore,
    sections: sections,
    missing: missing,
    notes: [
      'Dati d\'uso e aggregati di salute sono separati: nessun valore individuale di peso, sonno o referti.',
      'Sola lettura: la generazione non modifica l\'archivio e non invia nulla.',
      'Nessun nome, email o destinatario compare nel rapporto.'
    ]
  };
}

function text(report) {
  if (!report || typeof report !== 'object') return 'Rapporto operativo non disponibile.\n';
  if (report.error) return 'Rapporto operativo non disponibile: ' + report.error + '\n';
  const lines = [];
  lines.push('Fuel Coach — Rapporto operativo mensile');
  lines.push('Mese: ' + report.monthLabel + ' (' + report.month + ')');
  lines.push('Generato il: ' + isoTime(report.generatedAt) +
    (report.version ? ' · versione ' + report.version : ''));
  lines.push('');
  if (!report.hasUsageData) {
    lines.push('Nessun dato d\'uso nel mese scelto: il rapporto dice cosa manca e non inventa numeri.');
    lines.push('');
  }
  (report.sections || []).forEach(function (section) {
    lines.push(section.title);
    (section.rows || []).forEach(function (item) {
      const value = item.value == null || item.value === '' ? 'nessun dato nel mese' : item.value;
      lines.push('- ' + item.label + ': ' + value + (item.note ? ' (' + item.note + ')' : ''));
    });
    lines.push('');
  });
  lines.push('Cosa manca nel mese');
  if (Array.isArray(report.missing) && report.missing.length) {
    report.missing.forEach(function (item) { lines.push('- ' + item); });
  } else {
    lines.push('- Niente: tutte le voci del rapporto hanno dati nel mese.');
  }
  lines.push('');
  (report.notes || []).forEach(function (note) { lines.push('Nota: ' + note); });
  return lines.join('\n') + '\n';
}

function pdf(report) {
  if (!report || typeof report !== 'object' || report.error) {
    return pdfWriter.buildPdf({
      title: 'Fuel Coach — Rapporto operativo mensile',
      subtitle: 'Rapporto operativo non disponibile' +
        (report && report.error ? ': ' + report.error : '.'),
      meta: [],
      sections: [],
      footer: 'Fuel Coach · rapporto operativo mensile'
    });
  }
  const doc = {
    title: 'Fuel Coach — Rapporto operativo mensile',
    subtitle: 'Mese: ' + report.monthLabel + ' (' + report.month + ')',
    meta: [
      'Generato il: ' + isoTime(report.generatedAt) +
        (report.version ? ' · versione ' + report.version : ''),
      'Sola lettura: la generazione non modifica l\'archivio e non invia nulla.'
    ],
    sections: [],
    footer: 'Fuel Coach · rapporto operativo mensile · solo aggregati, nessun dato individuale'
  };
  if (!report.hasUsageData) {
    doc.meta.push('Nessun dato d\'uso nel mese scelto: il rapporto dice cosa manca e non inventa numeri.');
  }
  (report.sections || []).forEach(function (section) {
    doc.sections.push({
      heading: section.title,
      rows: (section.rows || []).map(function (item) {
        const value = item.value == null || item.value === '' ? 'nessun dato nel mese' : item.value;
        return [item.label, value + (item.note ? ' (' + item.note + ')' : '')];
      })
    });
  });
  doc.sections.push({
    heading: 'Cosa manca nel mese',
    rows: Array.isArray(report.missing) && report.missing.length
      ? report.missing.map(function (item) { return ['Manca', item]; })
      : [['Cosa manca', 'Niente: tutte le voci del rapporto hanno dati nel mese.']]
  });
  doc.sections.push({
    heading: 'Note',
    rows: (report.notes || []).map(function (note) { return ['Nota', note]; })
  });
  return pdfWriter.buildPdf(doc);
}

module.exports = {
  monthBounds: monthBounds,
  monthLabel: monthLabel,
  build: build,
  text: text,
  pdf: pdf
};
