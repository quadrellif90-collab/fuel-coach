'use strict';

/* Carico automatico dalla seduta sincronizzata: le attività di oggi
   (Strava, Intervals.icu, Garmin e gli altri fornitori) dicono quanto è
   stata dura la giornata davvero. Regole dichiarate e prudenti:
   - si somma la durata delle attività di oggi; il TSS/carico Intervals
     (campo load) e le calorie correggono l'intensità;
   - il carico automatico può solo alzare quello pianificato, mai
     abbassarlo: una seduta leggera al mattino non cancella quella del
     pomeriggio che il coach ha previsto;
   - una gara dichiarata nel nome/tipo vale «gara». */

const LOADS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];

function rank(load) {
  const i = LOADS.indexOf(load);
  return i < 0 ? 0 : i;
}

function classifyDay(activities, date) {
  const rows = (Array.isArray(activities) ? activities : []).filter(function (a) {
    return a && String(a.date || '').slice(0, 10) === date && Number(a.duration) > 0;
  });
  if (!rows.length) return null;
  const minutes = rows.reduce(function (s, a) { return s + Number(a.duration || 0); }, 0);
  const tss = rows.reduce(function (s, a) { return s + (Number(a.load) || 0); }, 0);
  const calories = rows.reduce(function (s, a) { return s + (Number(a.calories) || 0); }, 0);
  const race = rows.some(function (a) {
    return /gara|race|competition/i.test(String(a.type || '') + ' ' + String(a.name || ''));
  });
  let load;
  if (race) load = 'gara';
  else if (minutes >= 180 || tss >= 180) load = 'molto';
  else if (minutes >= 105 || tss >= 105) load = 'intenso';
  else if (minutes >= 55 || tss >= 55) load = 'moderato';
  else if (minutes >= 20 || tss >= 20) load = 'leggero';
  else load = 'riposo';
  /* Intensità alta in poco tempo: calorie al minuto da seduta vera. */
  if (!race && minutes > 0 && calories / minutes >= 13 && rank(load) < rank('intenso')) {
    load = LOADS[rank(load) + 1];
  }
  return { load: load, minutes: Math.round(minutes), tss: Math.round(tss), calories: Math.round(calories), activities: rows.length };
}

/* Decisione: applica solo se la seduta vera supera il piano. */
function autoLoadDecision(currentLoad, classified) {
  if (!classified) return { apply: false, reason: 'nessuna attività di oggi' };
  if (rank(classified.load) <= rank(currentLoad)) {
    return { apply: false, reason: 'seduta entro il carico pianificato', load: classified.load };
  }
  return { apply: true, from: currentLoad, to: classified.load, classified: classified };
}

module.exports = { LOADS: LOADS, rank: rank, classifyDay: classifyDay, autoLoadDecision: autoLoadDecision };
