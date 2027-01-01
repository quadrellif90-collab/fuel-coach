'use strict';

/* Fuel Coach — i conti del giorno, calcolati da soli.
   Ogni mattina (e a ogni apertura della scheda) l'app deve sapere, per **ogni**
   atleta, senza che nessuno prema un pulsante: carico del giorno, schema del
   giorno, fabbisogno che ne segue, quanto è stato registrato, acqua, peso,
   minuti degli ultimi sette giorni e **cosa manca**. Sono i numeri che il coach
   e il nutrizionista guardano per primi, e sono gli stessi che l'atleta vede
   nella sua giornata.
   Logica pura: riceve archivio e data, non tocca niente e non legge l'orologio.
   Nessuna stima presentata come certezza: quando un dato manca, `missing` lo
   dice invece di riempire il vuoto con un numero plausibile. */

const diary = require('./diary.js');
const nutrition = require('./nutrition.js');
const operationalDay = require('./operational-day.js');

const HORIZON_DAYS = 7;

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function round(value, digits) {
  const factor = Math.pow(10, digits == null ? 0 : digits);
  return Math.round(num(value) * factor) / factor;
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

/* Lunedì = 0, domenica = 6: la stessa numerazione del piano alimentare. */
function weekdayIndex(today) {
  if (!isDate(today)) return null;
  const date = new Date(String(today) + 'T00:00:00Z');
  if (Number.isNaN(date.getTime())) return null;
  return (date.getUTCDay() + 6) % 7;
}

function addDays(today, days) {
  if (!isDate(today)) return '';
  const date = new Date(String(today) + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
}

/* Valori di uno schema: grammatura / 100 × valori dell'alimento. Gli alimenti
   che non esistono più non entrano nella somma e si contano in `unknown`. */
function schemeMacros(scheme, foods) {
  const byId = {};
  (Array.isArray(foods) ? foods : []).forEach(function (food) { if (food && food.id) byId[food.id] = food; });
  const totals = { kcal: 0, p: 0, c: 0, fat: 0 };
  const unknown = [];
  let items = 0;
  (scheme && Array.isArray(scheme.meals) ? scheme.meals : []).forEach(function (meal) {
    (meal && Array.isArray(meal.items) ? meal.items : []).forEach(function (item) {
      const grams = num(item && item.grams);
      if (grams <= 0) return;
      const food = byId[String((item && item.foodId) || '')];
      if (!food) { unknown.push(String((item && item.foodId) || '')); return; }
      items += 1;
      const factor = grams / 100;
      totals.kcal += num(food.kcal) * factor;
      totals.p += num(food.p) * factor;
      totals.c += num(food.c) * factor;
      totals.fat += num(food.fat) * factor;
    });
  });
  return {
    kcal: Math.round(totals.kcal),
    p: round(totals.p, 1),
    c: round(totals.c, 1),
    fat: round(totals.fat, 1),
    items: items,
    unknown: unknown
  };
}

function hydrationMl(athlete, date) {
  return Math.round((Array.isArray(athlete && athlete.hydration) ? athlete.hydration : [])
    .filter(function (row) { return row && row.date === date; })
    .reduce(function (total, row) { return total + num(row.amount); }, 0));
}

/* Ultimo peso e differenza con la misura più vecchia di almeno sette giorni:
   una variazione calcolata su due pesate consecutive è rumore, non tendenza. */
function weightTrend(athlete, today) {
  const rows = (Array.isArray(athlete && athlete.log) ? athlete.log : [])
    .filter(function (row) { return row && isDate(row.date) && row.date <= today && num(row.weight) > 0; })
    .slice()
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  if (!rows.length) return { last: 0, date: '', delta: null, days: 0 };
  const last = rows[rows.length - 1];
  const older = rows.filter(function (row) { return row.date <= addDays(today, -HORIZON_DAYS); }).pop();
  return {
    last: round(num(last.weight), 1),
    date: last.date,
    delta: older ? round(num(last.weight) - num(older.weight), 1) : null,
    days: older ? Math.round((Date.parse(last.date + 'T00:00:00Z') - Date.parse(older.date + 'T00:00:00Z')) / 86400000) : 0
  };
}

/* Minuti degli ultimi sette giorni: `minutes`, `durationMin` o `duration/60`,
   secondo cosa scrive il servizio collegato. */
function trainingMinutes(athlete, today) {
  const from = addDays(today, -(HORIZON_DAYS - 1));
  return Math.round((Array.isArray(athlete && athlete.activities) ? athlete.activities : [])
    .filter(function (row) { return row && isDate(row.date) && row.date >= from && row.date <= today; })
    .reduce(function (total, row) {
      if (num(row.minutes) > 0) return total + num(row.minutes);
      if (num(row.durationMin) > 0) return total + num(row.durationMin);
      if (num(row.duration) > 0) return total + num(row.duration) / 60;
      return total;
    }, 0));
}

/* HRV: l'ultimo valore contro la media dei sette giorni e dei ventotto.
   La soglia è dichiarata (3 ms o l'8% della media) e non è una diagnosi: dice
   solo se vale la pena guardare, non cosa fare. Sotto tre misure in una
   settimana il dato è «pochi dati», non «normale». */
function hrvBaseline(entries, today) {
  const empty = { state: 'dato mancante', last: null, date: '', mean7: null, mean28: null, delta: null, days: 0 };
  if (!isDate(today)) return empty;
  const rows = (Array.isArray(entries) ? entries : [])
    .filter(function (row) { return row && isDate(row.date) && row.date <= today && num(row.hrv) > 0; })
    .map(function (row) { return { date: String(row.date), hrv: num(row.hrv) }; })
    .sort(function (a, b) { return a.date.localeCompare(b.date); });
  if (!rows.length) return empty;
  const from7 = addDays(today, -6);
  const from28 = addDays(today, -27);
  const mean = function (from) {
    const slice = rows.filter(function (row) { return row.date >= from; });
    if (!slice.length) return null;
    return round(slice.reduce(function (total, row) { return total + row.hrv; }, 0) / slice.length, 1);
  };
  const last = rows[rows.length - 1];
  const mean7 = mean(from7);
  const mean28 = mean(from28);
  const days = rows.filter(function (row) { return row.date >= from7; }).length;
  const delta = mean7 === null ? null : round(last.hrv - mean7, 1);
  let state = 'da guardare';
  if (days < 3) state = 'pochi dati';
  else if (delta !== null && Math.abs(delta) <= Math.max(3, mean7 * 0.08)) state = 'normale';
  return { state: state, last: last.hrv, date: last.date, mean7: mean7, mean28: mean28, delta: delta, days: days };
}

/* Aderenza con il punto in cui si è rotta: per ogni giorno degli ultimi
   `days` dice quante calorie mancano allo schema e quali pasti sono rimasti
   vuoti. Non è una percentuale: è l'elenco di dove guardare, e un giorno senza
   schema non entra nel conto invece di risultare «perfetto». */
function adherenceBreak(athlete, state, options) {
  const opts = options || {};
  const today = String(opts.today || '');
  if (!isDate(today)) return { error: 'data non valida' };
  if (!athlete || !athlete.id) return { error: 'atleta non trovato' };
  const span = Number(opts.days) > 0 ? Math.min(14, Math.round(Number(opts.days))) : 7;
  const schemes = Array.isArray(state && state.schemes) ? state.schemes : [];
  const presets = state && state.nutritionPresets ? state.nutritionPresets : {};
  const foods = Array.isArray(state && state.foods) ? state.foods : [];
  const week = nutrition.effectiveWeek(athlete, schemes, presets);
  const days = [];
  let missingKcal = 0;
  let planned = 0;
  for (let step = span - 1; step >= 0; step -= 1) {
    const date = addDays(today, -step);
    const index = weekdayIndex(date);
    const scheme = schemes.find(function (row) { return row && row.id === week[index]; }) || null;
    if (!scheme) continue;
    const target = schemeMacros(scheme, foods).kcal;
    const entries = (Array.isArray(athlete.foodLog) ? athlete.foodLog : []).filter(function (row) { return row && row.date === date; });
    const logged = diary.totalsOf(entries).kcal;
    const emptyMeals = (scheme.meals || []).filter(function (meal) {
      const name = String((meal && meal.name) || '');
      if (!name) return false;
      return !entries.some(function (entry) { return diary.normalizeMeal(entry && entry.meal) === name; });
    }).map(function (meal) { return String(meal.name); });
    planned += 1;
    missingKcal += Math.max(0, target - logged);
    days.push({
      date: date,
      scheme: String(scheme.name || scheme.id),
      targetKcal: target,
      loggedKcal: logged,
      missingKcal: Math.max(0, target - logged),
      emptyMeals: emptyMeals
    });
  }
  const worst = days.slice().sort(function (a, b) { return b.missingKcal - a.missingKcal; }).slice(0, 3);
  return {
    days: days,
    plannedDays: planned,
    missingKcal: Math.round(missingKcal),
    averageMissingKcal: planned ? Math.round(missingKcal / planned) : 0,
    worst: worst,
    state: planned ? 'calcolata' : 'dato mancante'
  };
}

/* Formula unica di idratazione (D-01 chiusa in 5.208.0): stessa
   operational-day.hydrationGoal che vede l'atleta, con obiettivo del giorno
   dal carico quando non è passato esplicitamente. */
function fluidTarget(athlete, load, targetKcal) {
  const base = num(athlete && athlete.base);
  const mult = operationalDay.LOAD_MULT[load] || 1;
  return operationalDay.hydrationGoal({
    weight: num(athlete && athlete.weight),
    base: base,
    targetKcal: num(targetKcal) || (base ? Math.round(base * mult) : 0)
  });
}

/* La scheda del giorno di un atleta. Non solleva eccezioni su archivi
   incompleti: un campo che manca diventa 0 o una riga in `missing`. */
function brief(state, athlete, options) {
  const opts = options || {};
  const today = String(opts.today || '');
  if (!isDate(today)) return { error: 'data non valida' };
  if (!athlete || !athlete.id) return { error: 'atleta non trovato' };
  const index = weekdayIndex(today);
  const schemes = Array.isArray(state && state.schemes) ? state.schemes : [];
  const presets = state && state.nutritionPresets ? state.nutritionPresets : {};
  const week = nutrition.effectiveWeek(athlete, schemes, presets);
  const loads = nutrition.dayLoads(athlete, schemes);
  const schemeId = week[index] || '';
  const scheme = schemes.find(function (row) { return row && row.id === schemeId; }) || null;
  const macros = schemeMacros(scheme, state && state.foods);
  const loggedEntries = (Array.isArray(athlete.foodLog) ? athlete.foodLog : []).filter(function (row) { return row && row.date === today; });
  const loggedTotals = diary.totalsOf(loggedEntries);
  const water = hydrationMl(athlete, today);
  const weight = weightTrend(athlete, today);
  const minutes = trainingMinutes(athlete, today);
  const load = loads[index];
  const missing = [];
  if (!scheme) missing.push('nessuno schema per oggi');
  if (!loggedEntries.length) missing.push('nessun pasto registrato oggi');
  if (!water) missing.push('nessuna acqua registrata oggi');
  if (!weight.last || weight.date < addDays(today, -(HORIZON_DAYS - 1))) missing.push('nessun peso negli ultimi sette giorni');
  const checks = 4;
  return {
    date: today,
    athleteId: athlete.id,
    name: String(athlete.name || ''),
    load: load,
    schemeId: schemeId,
    schemeName: scheme ? String(scheme.name || '') : '',
    targets: {
      kcal: macros.kcal,
      p: macros.p,
      c: macros.c,
      fat: macros.fat,
      fluidMl: fluidTarget(athlete, load)
    },
    schemeTotals: { items: macros.items, unknown: macros.unknown.length },
    logged: {
      meals: diary.groupByMeal(loggedEntries).groups.filter(function (group) { return group.entries.length; }).length,
      entries: loggedEntries.length,
      kcal: loggedTotals.kcal,
      p: loggedTotals.p,
      c: loggedTotals.c,
      fat: loggedTotals.fat
    },
    hydration: { ml: water, targetMl: fluidTarget(athlete, load) },
    weight: weight,
    hrv: hrvBaseline(athlete.log, today),
    trainingMinutes7: minutes,
    missing: missing,
    completeness: { done: Math.max(0, checks - missing.length), total: checks }
  };
}

/* Tutti gli atleti in una volta: è ciò che serve al coach per sapere chi ha
   bisogno di qualcosa oggi, senza aprire una scheda per volta. */
function snapshot(state, today) {
  const rows = (Array.isArray(state && state.athletes) ? state.athletes : [])
    .filter(function (athlete) { return athlete && athlete.id; })
    .map(function (athlete) { return brief(state, athlete, { today: today }); })
    .filter(function (row) { return !row.error; });
  return {
    date: String(today || ''),
    rows: rows,
    attention: rows.filter(function (row) { return row.missing.length > 0; }).length,
    total: rows.length
  };
}

module.exports = {
  HORIZON_DAYS: HORIZON_DAYS,
  isDate: isDate,
  weekdayIndex: weekdayIndex,
  addDays: addDays,
  schemeMacros: schemeMacros,
  weightTrend: weightTrend,
  hrvBaseline: hrvBaseline,
  adherenceBreak: adherenceBreak,
  trainingMinutes: trainingMinutes,
  fluidTarget: fluidTarget,
  brief: brief,
  snapshot: snapshot
};
