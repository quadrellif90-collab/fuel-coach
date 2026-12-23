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

/* Avviso di check-in mancante: chi non ne fa uno da sette giorni riceve un
   invito, una volta ogni sette giorni, solo con il consenso ai dati di salute.
   L'attesa parte dall'ultimo check-in: dopo un check-in riparte da capo. */
const CHECKIN_GAP_DAYS = 7;

function isCheckin(row) {
  return !!(row && String(row.author || '') !== 'upload' && String(row.author || '') !== 'activity');
}

function lastCheckinDay(athlete) {
  return lastDay(rowsOf(athlete, 'log').filter(function (row) {
    return isCheckin(row) && /^\d{4}-\d{2}-\d{2}$/.test(dayOf(row));
  }));
}

function checkinGap(options) {
  const opts = options || {};
  const athlete = opts.athlete;
  const today = String(opts.today || '');
  const consent = opts.consent === true;
  const sent = opts.sent && typeof opts.sent === 'object' ? opts.sent : {};
  if (!athlete || !consent) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (athlete.paused === true || athlete.archived === true) return null;
  const latest = lastCheckinDay(athlete);
  if (!latest) return null;
  const gap = daysBetween(latest, today);
  if (gap == null || gap < CHECKIN_GAP_DAYS) return null;
  const recent = Object.keys(sent).some(function (key) {
    if (key.indexOf('gap:') !== 0) return false;
    const age = daysBetween(key.slice(4), today);
    return age != null && age >= 0 && age < CHECKIN_GAP_DAYS;
  });
  if (recent) return null;
  return {
    key: 'gap:' + today,
    kind: 'checkin-missing',
    lastCheckin: latest,
    days: gap,
    text: 'Non fai un check-in da ' + gap + ' giorni: apri il check-in e registra peso, sonno ed energia.'
  };
}

/* Promemoria di idratazione la sera: all'ora scelta nel Profilo, se l'atleta
   è ancora sotto l'obiettivo di idratazione del giorno, riceve un avviso in
   app (e Web Push se lo ha attivato). Si manda una volta al giorno; non
   arriva se l'obiettivo è già raggiunto né a chi ha spento gli avvisi. */
const HYDRATION_TIME = '20:00';

function isTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || ''));
}

function normalizeHydration(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: source.enabled !== false,
    time: isTime(source.time) ? String(source.time) : HYDRATION_TIME
  };
}

function hydrationConfig(athlete) {
  return normalizeHydration(athlete && athlete.hydrationReminder);
}

function cleanHydration(body) {
  const source = body && typeof body === 'object' ? body : {};
  if (!isTime(source.time)) return { error: 'scegli l’ora del promemoria (HH:MM)' };
  if (source.enabled !== undefined && typeof source.enabled !== 'boolean') return { error: 'enabled deve essere vero o falso' };
  return { value: { enabled: source.enabled !== false, time: String(source.time) } };
}

function litresText(ml) {
  return (Math.max(0, Number(ml) || 0) / 1000).toFixed(1).replace('.', ',');
}

function hydrationReminder(options) {
  const opts = options || {};
  const athlete = opts.athlete;
  const today = String(opts.today || '');
  if (!athlete) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (athlete.paused === true || athlete.archived === true) return null;
  const config = hydrationConfig(athlete);
  if (!config.enabled) return null;
  const hour = Number(opts.hour);
  const minute = Number(opts.minute);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const nowMinutes = hour * 60 + (Number.isInteger(minute) && minute >= 0 && minute <= 59 ? minute : 0);
  const chosen = Number(config.time.slice(0, 2)) * 60 + Number(config.time.slice(3, 5));
  if (nowMinutes < chosen) return null;
  const goal = Number(opts.goalMl);
  if (!isFinite(goal) || goal <= 0) return null;
  const gotRaw = Number(opts.gotMl);
  const got = isFinite(gotRaw) && gotRaw > 0 ? gotRaw : 0;
  if (got >= goal) return null;
  const sent = opts.sent && typeof opts.sent === 'object' ? opts.sent : {};
  const key = 'hydration:' + today;
  if (sent[key]) return null;
  return {
    key: key,
    kind: 'hydration',
    goalMl: goal,
    gotMl: Math.round(got),
    text: 'Sei a ' + litresText(got) + ' L su ' + litresText(goal) + ' L di oggi: apri il Diario e registra cosa bevi.'
  };
}

module.exports = {
  DEFAULTS: DEFAULTS,
  WEIGHT_HOUR: WEIGHT_HOUR,
  CHECKIN_GAP_DAYS: CHECKIN_GAP_DAYS,
  HYDRATION_TIME: HYDRATION_TIME,
  normalizeConfig: normalizeConfig,
  normalizeHydration: normalizeHydration,
  hydrationConfig: hydrationConfig,
  cleanHydration: cleanHydration,
  hydrationReminder: hydrationReminder,
  quietDays: quietDays,
  plan: plan,
  lastCheckinDay: lastCheckinDay,
  checkinGap: checkinGap
};
