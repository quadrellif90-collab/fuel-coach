'use strict';

/* Portabilità e cancellazione: l'atleta esporta i propri dati e può chiedere
   che vengano rimossi. La logica sta qui, pura, per poterla provare senza
   server. Nessuna password o impronta di sessione esce nell'esportazione. */

const crypto = require('crypto');

const EXPORT_FORMAT = 'fuel-coach-export';
const HEALTH_CONSENT = 'health-data';
const HEALTH_CONSENT_VERSION = '2026-11';

function copy(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function count(value) {
  return Array.isArray(value) ? value.length : 0;
}

/* Esportazione leggibile: tutto ciò che riguarda quell'atleta, senza
   credenziali e senza sessioni. */
function athleteExport(state, athlete, options) {
  const opts = options || {};
  const source = athlete && typeof athlete === 'object' ? athlete : {};
  const data = copy(source) || {};
  delete data.password;
  const messages = (Array.isArray(source.notes) ? source.notes : []).slice();
  const consent = activeConsent(state, source, opts.now || Date.now());
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date(Number(opts.now) || Date.now()).toISOString(),
    athlete: data.id || '',
    profile: data,
    messages: messages,
    consent: consent,
    note: 'File personale: contiene dati su peso, salute e alimentazione. Conservalo in un posto sicuro.'
  };
}

/* Consenso ai dati sanitari: si tiene lo storico, l'ultimo vale. Vive
   sull'atleta (viaggia con i suoi dati) e in una copia per il pannello. */
function recordConsent(state, options) {
  const opts = options || {};
  const at = Number(opts.at) || Date.now();
  const athlete = opts.athlete && typeof opts.athlete === 'object' ? opts.athlete : null;
  const row = {
    id: 'cs_' + crypto.randomBytes(4).toString('hex'),
    subject: String(opts.subject || (athlete && athlete.id) || ''),
    kind: HEALTH_CONSENT,
    version: String(opts.version || HEALTH_CONSENT_VERSION),
    granted: opts.granted !== false,
    at: at,
    ip: String(opts.ip || '').slice(0, 60)
  };
  if (athlete) {
    if (!Array.isArray(athlete.consents)) athlete.consents = [];
    athlete.consents.push(row);
    if (athlete.consents.length > 50) athlete.consents = athlete.consents.slice(-50);
  }
  if (!Array.isArray(state.consents)) state.consents = [];
  state.consents.push(row);
  if (state.consents.length > 2000) state.consents = state.consents.slice(-2000);
  return row;
}

function activeConsent(state, subject, now) {
  const id = subject && typeof subject === 'object' ? String(subject.id || '') : String(subject || '');
  const athlete = subject && typeof subject === 'object' ? subject : (state.athletes || []).find(function (a) { return a.id === id; });
  const source = athlete && Array.isArray(athlete.consents) ? athlete.consents : (Array.isArray(state && state.consents) ? state.consents : []);
  const rows = source.filter(function (row) {
    return row && (id ? row.subject === id : true) && row.kind === HEALTH_CONSENT;
  }).sort(function (a, b) { return Number(a.at || 0) - Number(b.at || 0); });
  const last = rows[rows.length - 1];
  if (!last) return { kind: HEALTH_CONSENT, granted: null, version: '', at: null, rows: rows.length };
  return { kind: HEALTH_CONSENT, granted: !!last.granted, version: last.version || '', at: last.at || null, rows: rows.length, current: last.version === HEALTH_CONSENT_VERSION };
}

/* Cosa sparisce con l'atleta: si contano le righe per la ricevuta, così
   l'atleta riceve un riscontro verificabile e non una promessa. */
function collectDeletion(state, athleteId) {
  const id = String(athleteId || '');
  const athlete = (state.athletes || []).find(function (a) { return a.id === id; }) || null;
  if (!athlete) return null;
  const counts = {
    checkins: count(athlete.log),
    diary: count(athlete.foodLog),
    activities: count(athlete.activities),
    metrics: count(athlete.metrics),
    messages: count(athlete.notes),
    attachments: count(athlete.attachments),
    tests: count(athlete.athleteTests),
    recipes: count(athlete.recipes)
  };
  return { athlete: athlete, counts: counts };
}

/* Rimuove l'atleta e i riferimenti sparsi. Restituisce la ricevuta da
   conservare (senza dati sanitari, solo conteggi) e gli allegati da
   cancellare dal disco, che il server smaltisce a parte. */
function removeAthlete(state, athleteId, options) {
  const opts = options || {};
  const id = String(athleteId || '');
  const found = collectDeletion(state, id);
  if (!found) return null;
  const athlete = found.athlete;
  state.athletes = (state.athletes || []).filter(function (a) { return a.id !== id; });
  if (state.auth && typeof state.auth === 'object') delete state.auth[id];
  if (Array.isArray(state.invites)) state.invites = state.invites.filter(function (invite) { return !invite || invite.athleteId !== id; });
  if (Array.isArray(state.notifications)) state.notifications = state.notifications.filter(function (n) { return !n || n.to !== id; });
  if (Array.isArray(state.groups)) {
    state.groups.forEach(function (group) {
      if (group && Array.isArray(group.ids)) group.ids = group.ids.filter(function (athleteId) { return athleteId !== id; });
    });
  }
  if (state.calendar && Array.isArray(state.calendar.events)) {
    state.calendar.events.forEach(function (event) {
      if (event && Array.isArray(event.athleteIds)) event.athleteIds = event.athleteIds.filter(function (athleteId) { return athleteId !== id; });
    });
  }
  if (state.comms && Array.isArray(state.comms.items)) {
    state.comms.items.forEach(function (item) {
      const targets = item && item.targets;
      if (targets && Array.isArray(targets.ids)) targets.ids = targets.ids.filter(function (athleteId) { return athleteId !== id; });
    });
  }
  const at = Number(opts.at) || Date.now();
  const receipt = {
    id: 'del_' + crypto.randomBytes(6).toString('hex'),
    athleteId: id,
    name: String(athlete.name || '').slice(0, 100),
    at: at,
    by: String(opts.by || 'atleta'),
    counts: found.counts,
    note: 'Dati rimossi su richiesta. La ricevuta non contiene dati sanitari.'
  };
  if (!Array.isArray(state.deletions)) state.deletions = [];
  state.deletions.push(receipt);
  if (state.deletions.length > 500) state.deletions = state.deletions.slice(-500);
  return { receipt: receipt, attachments: Array.isArray(athlete.attachments) ? athlete.attachments : [] };
}

module.exports = {
  EXPORT_FORMAT: EXPORT_FORMAT,
  HEALTH_CONSENT: HEALTH_CONSENT,
  HEALTH_CONSENT_VERSION: HEALTH_CONSENT_VERSION,
  athleteExport: athleteExport,
  recordConsent: recordConsent,
  activeConsent: activeConsent,
  collectDeletion: collectDeletion,
  removeAthlete: removeAthlete
};
