'use strict';

/* Promemoria che tengono vivo il diario: check-in serale e peso settimanale.
   La decisione è pura (data, preferenze, config) e il server si limita a
   consegnarla sui canali già configurati. Niente promemoria a chi è fermo da
   settimane: quello è lavoro del coach, non di un timer. */

const DEFAULTS = Object.freeze({ enabled: true, checkinHour: 20, weeklyWeight: true, dormantAfterDays: 21 });
const WEIGHT_HOUR = 9;

function dayOf(row) {
  return String((row && row.date) || '').slice(0, 10);
}

function rowsOf(athlete, key) {
  return athlete && Array.isArray(athlete[key]) ? athlete[key] : [];
}

function hasDay(rows, day) {
  return rows.some(function (row) { return dayOf(row) === day; });
}

function daysBetween(from, to) {
  const a = Date.parse(from + 'T12:00:00Z');
  const b = Date.parse(to + 'T12:00:00Z');
  if (!isFinite(a) || !isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function lastDay(rows) {
  let latest = '';
  rows.forEach(function (row) {
    const day = dayOf(row);
    if (day > latest) latest = day;
  });
  return latest;
}

function normalizeConfig(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const hour = Number(source.checkinHour);
  return {
    enabled: source.enabled !== false,
    checkinHour: Number.isInteger(hour) && hour >= 6 && hour <= 23 ? hour : DEFAULTS.checkinHour,
    weeklyWeight: source.weeklyWeight !== false,
    dormantAfterDays: Number.isInteger(Number(source.dormantAfterDays))
      ? Math.min(90, Math.max(7, Number(source.dormantAfterDays)))
      : DEFAULTS.dormantAfterDays
  };
}

/* Quanti giorni sono passati dall'ultimo segno di vita: check-in, diario o
   attività. Serve a non scrivere a chi ha già smesso. */
function quietDays(athlete, today) {
  const rows = rowsOf(athlete, 'log').concat(rowsOf(athlete, 'foodLog')).concat(rowsOf(athlete, 'activities'));
  const latest = lastDay(rows);
  if (!latest) return null;
  return daysBetween(latest, today);
}

function plan(options) {
  const opts = options || {};
  const athlete = opts.athlete;
  const today = String(opts.today || '');
  const hour = Number(opts.hour);
  const weekday = Number(opts.weekday);
  const sent = opts.sent && typeof opts.sent === 'object' ? opts.sent : {};
  const config = normalizeConfig(opts.config);
  if (!athlete || !config.enabled) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (athlete.paused === true || athlete.archived === true) return null;

  const quiet = quietDays(athlete, today);
  /* Mai visto: niente solleciti automatici. Fermo da troppo: lo riprende il
     coach con un messaggio, non un promemoria. */
  if (quiet == null || quiet > config.dormantAfterDays) return null;

  if (Number.isInteger(hour) && hour === config.checkinHour && !hasDay(rowsOf(athlete, 'log'), today)) {
    const key = 'checkin:' + today;
    if (sent[key]) return null;
    return {
      kind: 'checkin',
      key: key,
      title: 'Check-in di oggi',
      text: 'Come va oggi? Due tap su Fuel Coach e il coach vede peso, energia e sonno.'
    };
  }

  if (config.weeklyWeight && Number.isInteger(weekday) && weekday === 1 && hour === WEIGHT_HOUR) {
    const weights = rowsOf(athlete, 'log').filter(function (row) { return row && Number(row.weight) > 0; });
    const latest = lastDay(weights);
    const age = latest ? daysBetween(latest, today) : null;
    if (age != null && age < 7) return null;
    const key = 'weight:' + today;
    if (sent[key]) return null;
    return {
      kind: 'weight',
      key: key,
      title: 'Peso della settimana',
      text: 'È lunedì: registra il peso del mattino, così l’andamento resta leggibile.'
    };
  }
  return null;
}

module.exports = { DEFAULTS: DEFAULTS, WEIGHT_HOUR: WEIGHT_HOUR, normalizeConfig: normalizeConfig, quietDays: quietDays, plan: plan };
