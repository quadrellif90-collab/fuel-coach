'use strict';

/* Prova di ripristino: prende una copia e dice se è davvero ripristinabile,
   senza sostituire l'archivio in uso. Serve a trasformare «il backup c'è» in
   «il backup è stato aperto, migrato e verificato». Logica pura: nessun accesso
   a disco o di rete, così è provabile con i test. */

const { CURRENT_SCHEMA_VERSION, migrateState } = require('./migrations.js');
const fieldcrypto = require('./fieldcrypto.js');

const MAX_AGE_HOURS = 40;

/* Le voci del controllo vivono qui, una volta: la prova salvata nell'archivio
   porta le misure, non le parole, e il pannello rilegge l'etichetta dal codice.
   Così una prova vecchia non mostra più una frase che il codice non usa. */
const LABELS = {
  format: 'Formato dell’archivio riconosciuto',
  migration: 'La copia si apre con questa versione del server',
  identifiers: 'Atleti con identificativo e nome',
  catalog: 'Alimenti e schemi presenti',
  crypto: 'Dati sanitari cifrati nella copia',
  logins: 'Credenziali degli atleti presenti',
  sessions: 'La copia non porta sessioni attive',
  freshness: 'La copia è aggiornata come l’archivio in uso',
  age: 'Copia recente (entro ' + MAX_AGE_HOURS + ' ore)'
};

function labelOf(id) {
  return LABELS[String(id || '')] || '';
}

function count(value) {
  return Array.isArray(value) ? value.length : 0;
}

function dayOf(value) {
  const text = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function latestAthleteDay(athletes) {
  let latest = '';
  (athletes || []).forEach(function (athlete) {
    const log = Array.isArray(athlete && athlete.log) ? athlete.log : [];
    const food = Array.isArray(athlete && athlete.foodLog) ? athlete.foodLog : [];
    log.concat(food).forEach(function (row) {
      const day = dayOf(row && row.date);
      if (day > latest) latest = day;
    });
  });
  return latest;
}

/* Controlli bloccanti: senza questi la copia non si può caricare.
   Gli altri sono avvisi: la copia si carica, ma va guardata prima. */
function inspect(options) {
  const opts = options || {};
  /* I campi sanitari nell'archivio sono sigillati: la prova di ripristino li
     apre con la chiave dell'ambiente, altrimenti direbbe «copia valida» su dati
     che poi non si leggono. Se la chiave non apre un campo, la copia si carica
     lo stesso ma il controllo lo dichiara. */
  const opened = opts.env ? fieldcrypto.openState(opts.snapshot, opts.env) : { state: opts.snapshot, stats: { opened: 0, failed: 0 } };
  const snapshot = opened.state;
  const live = opts.live || null;
  const now = Number(opts.now) || Date.now();
  const startedAt = Date.now();
  const checks = [];
  function add(id, label, ok, detail, blocking) {
    checks.push({ id: id, label: label, ok: !!ok, blocking: !!blocking, detail: String(detail || '') });
  }

  const shaped = !!snapshot && typeof snapshot === 'object' &&
    Array.isArray(snapshot.athletes) && Array.isArray(snapshot.foods) && Array.isArray(snapshot.schemes);
  add('format', LABELS.format, shaped, shaped ? '' : 'mancano atleti, alimenti o schemi', true);
  if (!shaped) {
    return { at: now, ok: false, checks: checks, counts: {}, schemaVersion: null, ms: Date.now() - startedAt };
  }

  let migrated = null;
  let migrationError = '';
  try {
    migrated = migrateState(JSON.parse(JSON.stringify(snapshot)));
  } catch (e) {
    migrationError = String((e && e.message) || e);
  }
  add(
    'migration',
    LABELS.migration,
    !!migrated,
    migrated ? 'schema ' + Number(snapshot.schemaVersion || 0) + ' → ' + CURRENT_SCHEMA_VERSION : migrationError,
    true
  );

  const athletes = Array.isArray(migrated && migrated.athletes) ? migrated.athletes : [];
  const ids = athletes.map(function (a) { return String((a && a.id) || ''); });
  const duplicateIds = ids.filter(function (id, index) { return id && ids.indexOf(id) !== index; });
  const unnamed = athletes.filter(function (a) { return !String((a && a.id) || '').trim() || !String((a && a.name) || '').trim(); });
  add('identifiers', LABELS.identifiers, !duplicateIds.length && !unnamed.length,
    duplicateIds.length ? duplicateIds.length + ' identificativi duplicati' : (unnamed.length ? unnamed.length + ' schede senza id o nome' : athletes.length + ' atleti'),
    true);
  add('catalog', LABELS.catalog, count(migrated.foods) > 0 && count(migrated.schemes) > 0,
    count(migrated.foods) + ' alimenti, ' + count(migrated.schemes) + ' schemi', false);

  /* Se la prova gira con la chiave dell'ambiente, si dice quanti campi clinici
     si sono aperti davvero: una copia che si carica ma perde gli esami non è
     una copia riuscita, e chi legge il referto deve saperlo. */
  if (opts.env) {
    add('crypto', LABELS.crypto, opened.stats.failed === 0,
      opened.stats.failed
        ? opened.stats.failed + ' campi non si aprono con questa chiave: si ripristinano senza'
        : (opened.stats.opened ? opened.stats.opened + ' campi aperti con la chiave dell’ambiente' : 'nessun campo cifrato nella copia'),
      false);
  }

  const auth = (migrated && migrated.auth && typeof migrated.auth === 'object') ? migrated.auth : {};
  const withoutLogin = ids.filter(function (id) { return !auth[id] || !auth[id].user || !auth[id].password; });
  add('logins', LABELS.logins, withoutLogin.length === 0,
    withoutLogin.length ? withoutLogin.length + ' atleti senza credenziali (password da reimpostare)' : 'tutte le credenziali ci sono',
    false);

  const leaked = Array.isArray(snapshot.sessions) && snapshot.sessions.length > 0;
  /* La voce dice la condizione, il dettaglio dice cosa si è trovato: «Nessuna
     sessione attiva» con sotto «la copia contiene sessioni» si leggeva come una
     contraddizione. */
  add('sessions', LABELS.sessions, !leaked,
    leaked ? snapshot.sessions.length + ' ' + (snapshot.sessions.length === 1 ? 'sessione' : 'sessioni') + ': si scartano al ripristino' : 'nessuna', false);

  const latestDay = latestAthleteDay(athletes);
  const reference = live ? latestAthleteDay(live.athletes) : '';
  add('freshness', LABELS.freshness, !!latestDay && (!reference || latestDay >= reference),
    latestDay ? 'ultima registrazione ' + latestDay + (reference ? ' · in uso ' + reference : '') : 'la copia non ha registrazioni degli atleti', false);

  const ageHours = live && Number(live.ops && live.ops.lastBackupAt)
    ? Math.round((now - Number(live.ops.lastBackupAt)) / 3600000)
    : null;
  add('age', LABELS.age, ageHours != null && ageHours <= MAX_AGE_HOURS,
    ageHours == null ? 'età non registrata' : ageHours + ' ore', false);

  const counts = {
    athletes: athletes.length,
    foods: count(migrated.foods),
    schemes: count(migrated.schemes),
    recipes: count(migrated.recipes),
    activities: athletes.reduce(function (sum, a) { return sum + count(a && a.activities); }, 0)
  };
  const ok = checks.every(function (c) { return c.ok || !c.blocking; });
  return {
    at: now,
    ok: ok,
    checks: checks,
    counts: counts,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    latestDay: latestDay,
    ms: Date.now() - startedAt
  };
}

module.exports = { inspect: inspect, MAX_AGE_HOURS: MAX_AGE_HOURS, LABELS: LABELS, labelOf: labelOf, latestAthleteDay: latestAthleteDay };
