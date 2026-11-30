'use strict';

/* Adattamento del fabbisogno ai dati veri: confronta quello che l'atleta ha
   mangiato con quello che è successo al peso. Il risultato è una PROPOSTA per
   il coach, mai un cambio automatico del piano: la responsabilità resta sua.
   Logica pura, testabile senza server. */

const KCAL_PER_KG = 7700;

function day(v) {
  const text = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function daysBetween(from, to) {
  const a = Date.parse(from + 'T12:00:00Z');
  const b = Date.parse(to + 'T12:00:00Z');
  if (!isFinite(a) || !isFinite(b)) return null;
  return Math.round((b - a) / 86400000);
}

function addDays(date, delta) {
  const at = Date.parse(date + 'T12:00:00Z');
  if (!isFinite(at)) return '';
  return new Date(at + delta * 86400000).toISOString().slice(0, 10);
}

function kcalOf(row, foods) {
  if (!row) return 0;
  if (Number.isFinite(Number(row.kcal)) && Number(row.kcal) > 0) return Number(row.kcal);
  const food = (foods || []).find(function (f) { return f && f.id === row.foodId; });
  if (!food || !Number.isFinite(Number(food.kcal))) return 0;
  const grams = Number(row.grams);
  if (!Number.isFinite(grams) || grams <= 0) return 0;
  return Number(food.kcal) * grams / 100;
}

/* Pendenza in kg a settimana, con minimi quadrati sui pesi degli ultimi
   giorni: un solo giorno storto non deve spostare il piano. */
function weightTrend(log, today, windowDays) {
  const span = Number(windowDays) || 28;
  const points = (log || []).map(function (row) {
    const date = day(row && row.date);
    const weight = Number(row && row.weight);
    if (!date || !Number.isFinite(weight) || weight <= 0) return null;
    const age = daysBetween(date, today);
    if (age == null || age < 0 || age > span) return null;
    return { x: -age, y: weight };
  }).filter(Boolean).sort(function (a, b) { return a.x - b.x; });
  if (points.length < 2) return { points: points.length, slopePerWeek: null, first: null, last: null };
  const n = points.length;
  const meanX = points.reduce(function (s, p) { return s + p.x; }, 0) / n;
  const meanY = points.reduce(function (s, p) { return s + p.y; }, 0) / n;
  let num = 0;
  let den = 0;
  points.forEach(function (p) {
    num += (p.x - meanX) * (p.y - meanY);
    den += (p.x - meanX) * (p.x - meanX);
  });
  const slopePerDay = den ? num / den : 0;
  return {
    points: n,
    slopePerWeek: Math.round(slopePerDay * 7 * 100) / 100,
    first: points[0],
    last: points[points.length - 1],
    spanDays: points[points.length - 1].x - points[0].x
  };
}

function intakeAverage(foodLog, foods, today, windowDays) {
  const span = Number(windowDays) || 14;
  const byDay = {};
  (foodLog || []).forEach(function (row) {
    const date = day(row && row.date);
    if (!date) return;
    const age = daysBetween(date, today);
    if (age == null || age < 0 || age >= span) return;
    const kcal = kcalOf(row, foods);
    if (!kcal) return;
    byDay[date] = (byDay[date] || 0) + kcal;
  });
  const dates = Object.keys(byDay);
  /* Un diario compilato a metà non è la media dell'introito: sotto le 900 kcal
     il giorno è considerato incompleto e non entra nella stima. */
  const full = dates.filter(function (d) { return byDay[d] >= 900; });
  const mean = full.length ? full.reduce(function (s, d) { return s + byDay[d]; }, 0) / full.length : null;
  return { days: full.length, loggedDays: dates.length, meanKcal: mean == null ? null : Math.round(mean) };
}

function propose(options) {
  const opts = options || {};
  const athlete = opts.athlete || {};
  const today = day(opts.today);
  const foods = opts.foods || [];
  const base = Number(athlete.base) || 0;
  if (!today) return { available: false, reason: 'data non valida' };
  if (!base) return { available: false, reason: 'fabbisogno base non impostato' };

  const trend = weightTrend(athlete.log, today, 28);
  const intake = intakeAverage(athlete.foodLog, foods, today, 14);
  const checks = [];
  const need = function (ok, label) { checks.push({ label: label, ok: !!ok }); return ok; };
  const enoughWeights = need(trend.points >= 4 && trend.spanDays >= 10, 'almeno 4 pesate in 10 giorni');
  const enoughDiary = need(intake.days >= 7, 'almeno 7 giorni di diario completi');
  const hasIntake = need(intake.meanKcal != null, 'introito medio calcolabile');
  if (!enoughWeights || !enoughDiary || !hasIntake) {
    return {
      available: false,
      reason: 'servono più dati: ' + checks.filter(function (c) { return !c.ok; }).map(function (c) { return c.label; }).join(', '),
      checks: checks,
      trend: trend,
      intake: intake
    };
  }

  /* Fabbisogno stimato: introito medio meno l'energia che il corpo ha messo da
     parte (o preso) con la variazione di peso. */
  const weekly = trend.slopePerWeek;
  const storageDelta = weekly * KCAL_PER_KG / 7;
  const estimate = Math.round((intake.meanKcal - storageDelta) / 10) * 10;
  let delta = estimate - base;
  const capped = Math.abs(delta) > 300;
  if (capped) delta = delta > 0 ? 300 : -300;
  const proposed = base + delta;

  return {
    available: true,
    today: today,
    estimate: estimate,
    proposedBase: proposed,
    delta: delta,
    capped: capped,
    trend: trend,
    intake: intake,
    checks: checks,
    confidence: intake.days >= 10 && trend.points >= 6 ? 'buona' : 'discreta',
    note: 'Stima indicativa: peso e diario dipendono da come vengono registrati. La decisione e la responsabilità restano del coach.'
  };
}

module.exports = { propose: propose, kcalOf: kcalOf, weightTrend: weightTrend, intakeAverage: intakeAverage, KCAL_PER_KG: KCAL_PER_KG, addDays: addDays };
