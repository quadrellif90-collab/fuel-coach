'use strict';

/* Cifratura dei dati sanitari **a riposo**, campo per campo.

   L'archivio in memoria resta leggibile: il server calcola fabbisogni, radar e
   referti come sempre. Quando lo stato esce dal processo — verso Supabase, nel
   file locale, in una copia di sicurezza e quindi in un artefatto di backup —
   i campi clinici vengono sigillati con `secrets.seal` (AES-256-GCM) e la
   chiave resta nell'ambiente. Chi legge una copia senza `FC_SECRET_KEY` trova
   testo cifrato, non il referto di un atleta.

   Cosa si sigilla: il testo libero, i valori che identificano una persona o
   una condizione clinica e, dalla 5.202.0, anche le misure sanitarie e
   biometriche che prima restavano in chiaro (parametri e check-in, misure
   corporee, bioimpedenziometria e test di endurance, dati del ciclo importati
   dal dispositivo). Si sigillano campo per campo: gli identificativi, le date
   di creazione («at», «by», «source», «syncedAt»), i conteggi e i valori che
   il programma usa per collegare tra loro i record restano in chiaro.

   Restano fuori da questa cifratura il peso e la composizione corporea del
   profilo (`athlete.weight`, `height`, `bodyFat`), il diario alimentare, le
   note di coaching e gli altri dati non sanitari: sono un limite dichiarato,
   non una dimenticanza.

   Senza chiave non si finge niente: il campo resta com'è e `sealState` lo
   conta in `plain`, così il pannello può dire che la cifratura non è attiva. */

const vault = require('./secrets.js');

const PREFIX = 'sealed_';

/* Misure sanitarie e biometriche: prima restavano in chiaro. Valgono per le
   misure (`metrics`), per i check-in (`log`) e per l'alias legacy `biometrics`,
   che `routes/health.js` migra in `metrics` alla prima lettura. */
const MEASURE_FIELDS = [
  'date', 'note', 'weight', 'rhr', 'hrv', 'spo2', 'temp', 'bpSys', 'bpDia',
  'sleep', 'recovery', 'strain', 'bodyFat', 'leanMass', 'glucose',
  'bodyBattery', 'stress', 'hydration', 'sleepHours', 'restingHr', 'energy',
  'soreness', 'adherence'
];

const FIELDS = {
  bloodPanels: ['lab', 'note', 'values'],
  visits: ['doctor', 'place', 'outcome'],
  injuries: ['note'],
  attachments: ['name', 'date', 'note', 'lat', 'lon'],
  segments: ['name', 'points'],
  cycleLog: ['date', 'period', 'symptoms', 'temperature'],
  metrics: MEASURE_FIELDS,
  log: MEASURE_FIELDS,
  biometrics: MEASURE_FIELDS,
  bodyMeasures: ['date', 'site', 'label', 'value', 'unit', 'cm'],
  tests: [
    'kind', 'date', 'note', 'weight', 'fatPct', 'leanMass', 'fatMass',
    'muscleMass', 'bodyWater', 'ecwTbw', 'basalMetabolicRate', 'phaseAngle',
    'bmi', 'sport', 'protocol', 'vo2max', 'vo2maxRel', 'maxHr', 'restingHr',
    'thresholdHr', 'thresholdPower', 'ftp', 'map', 'cp', 'wPrime',
    'thresholdPace', 'vam', 'economy', 'steps'
  ]
};

/* Oggetti singoli dell'atleta (non elenchi): il ciclo mensile importato da
   Garmin è uno di questi e si sigilla come blocco unico. */
const OBJECTS = ['menstrualCycle'];

/**
 * Nome del campo cifrato che sostituisce quello in chiaro nell'archivio.
 * @param {string} field campo in chiaro (per esempio `note`)
 * @returns {string} nome del campo sigillato (`sealed_note`)
 */
function sealedKey(field) {
  return PREFIX + field;
}

/**
 * Dice se la cifratura è disponibile: chiave esplicita o derivata.
 * @param {object} [env] ambiente da leggere (per i test)
 * @returns {boolean} vero se una chiave c'è
 */
function keyAvailable(env) {
  return vault.available(env);
}

/**
 * Sigilla un valore qualsiasi come JSON cifrato.
 * @param {*} value valore da proteggere
 * @param {object} [env] ambiente con `FC_SECRET_KEY`
 * @returns {string} testo cifrato autosufficiente
 * @throws {Error} se la chiave manca
 */
function sealValue(value, env) {
  return vault.seal(JSON.stringify(value === undefined ? null : value), env);
}

/**
 * Copia dello stato da mettere nell'archivio, con i campi clinici sigillati.
 * Gli originali non vengono toccati: il server continua a lavorare in chiaro.
 * @param {object} stateObj archivio in memoria
 * @param {object} [env] ambiente con `FC_SECRET_KEY`
 * @returns {{state: object, stats: {sealed: number, plain: number}}} copia e conteggi
 */
function sealState(stateObj, env) {
  const stats = { sealed: 0, plain: 0 };
  if (!stateObj || typeof stateObj !== 'object' || !Array.isArray(stateObj.athletes)) {
    return { state: stateObj, stats: stats };
  }
  const out = Object.assign({}, stateObj);
  out.athletes = stateObj.athletes.map(function (athlete) {
    if (!athlete || typeof athlete !== 'object') return athlete;
    let copy = null;
    Object.keys(FIELDS).forEach(function (collection) {
      const list = athlete[collection];
      if (!Array.isArray(list) || !list.length) return;
      const rows = list.map(function (row) {
        if (!row || typeof row !== 'object') return row;
        let next = null;
        FIELDS[collection].forEach(function (field) {
          if (row[sealedKey(field)] !== undefined) { stats.sealed += 1; return; }
          const value = row[field];
          if (value === undefined || value === null || value === '') { stats.plain += 1; return; }
          let blob = '';
          try { blob = sealValue(value, env); } catch (e) { blob = ''; }
          if (!blob) { stats.plain += 1; return; }
          next = next || Object.assign({}, row);
          next[sealedKey(field)] = blob;
          delete next[field];
          stats.sealed += 1;
        });
        return next || row;
      });
      copy = copy || Object.assign({}, athlete);
      copy[collection] = rows;
    });
    OBJECTS.forEach(function (prop) {
      const key = sealedKey(prop);
      if (athlete[key] !== undefined) { stats.sealed += 1; return; }
      const value = athlete[prop];
      if (!value || typeof value !== 'object' || !Object.keys(value).length) return;
      let blob = '';
      try { blob = sealValue(value, env); } catch (e) { blob = ''; }
      if (!blob) { stats.plain += 1; return; }
      copy = copy || Object.assign({}, athlete);
      copy[key] = blob;
      delete copy[prop];
      stats.sealed += 1;
    });
    return copy || athlete;
  });
  return { state: out, stats: stats };
}

/**
 * Riporta in chiaro i campi sigillati di una copia appena letta. Un campo che
 * non si apre (chiave cambiata, dato manomesso) viene tolto e contato in
 * `failed`: meglio assente, che sbagliato.
 * @param {object} stateObj archivio letto da Supabase, dal file o da uno snapshot
 * @param {object} [env] ambiente con `FC_SECRET_KEY`
 * @returns {{state: object, stats: {opened: number, failed: number, missing: number}}} copia in chiaro e conteggi
 */
function openState(stateObj, env) {
  const stats = { opened: 0, failed: 0, missing: 0 };
  if (!stateObj || typeof stateObj !== 'object' || !Array.isArray(stateObj.athletes)) {
    return { state: stateObj, stats: stats };
  }
  const out = Object.assign({}, stateObj);
  out.athletes = stateObj.athletes.map(function (athlete) {
    if (!athlete || typeof athlete !== 'object') return athlete;
    let copy = null;
    Object.keys(FIELDS).forEach(function (collection) {
      const list = athlete[collection];
      if (!Array.isArray(list) || !list.length) return;
      const rows = list.map(function (row) {
        if (!row || typeof row !== 'object') return row;
        let next = null;
        FIELDS[collection].forEach(function (field) {
          const key = sealedKey(field);
          if (row[key] === undefined) return;
          next = next || Object.assign({}, row);
          delete next[key];
          const plain = vault.open(row[key], env);
          if (!plain) { stats.failed += 1; return; }
          try {
            next[field] = JSON.parse(plain);
            stats.opened += 1;
          } catch (e) {
            stats.failed += 1;
          }
        });
        return next || row;
      });
      copy = copy || Object.assign({}, athlete);
      copy[collection] = rows;
    });
    OBJECTS.forEach(function (prop) {
      const key = sealedKey(prop);
      if (athlete[key] === undefined) return;
      copy = copy || Object.assign({}, athlete);
      delete copy[key];
      const plain = vault.open(athlete[key], env);
      if (!plain) { stats.failed += 1; return; }
      try {
        copy[prop] = JSON.parse(plain);
        stats.opened += 1;
      } catch (e) {
        stats.failed += 1;
      }
    });
    return copy || athlete;
  });
  return { state: out, stats: stats };
}

/**
 * Quanti campi clinici sono sigillati in un archivio, senza decifrare niente:
 * serve al pannello per dire se la cifratura è davvero in uso.
 * @param {object} stateObj archivio (in memoria o letto)
 * @returns {{sealed: number, plain: number}} campi protetti e campi in chiaro
 */
function count(stateObj) {
  const out = { sealed: 0, plain: 0 };
  if (!stateObj || !Array.isArray(stateObj.athletes)) return out;
  stateObj.athletes.forEach(function (athlete) {
    if (!athlete || typeof athlete !== 'object') return;
    Object.keys(FIELDS).forEach(function (collection) {
      const list = athlete[collection];
      if (!Array.isArray(list)) return;
      list.forEach(function (row) {
        if (!row || typeof row !== 'object') return;
        FIELDS[collection].forEach(function (field) {
          if (row[sealedKey(field)] !== undefined) out.sealed += 1;
          else if (row[field] !== undefined && row[field] !== null && row[field] !== '') out.plain += 1;
        });
      });
    });
    OBJECTS.forEach(function (prop) {
      if (athlete[sealedKey(prop)] !== undefined) out.sealed += 1;
      else if (athlete[prop] && typeof athlete[prop] === 'object' && Object.keys(athlete[prop]).length) out.plain += 1;
    });
  });
  return out;
}

module.exports = {
  PREFIX,
  FIELDS,
  OBJECTS,
  sealedKey,
  keyAvailable,
  sealValue,
  sealState,
  openState,
  count
};
