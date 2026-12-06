'use strict';

/* Dispendio energetico adattivo: quanto si consuma davvero, ricavato dai pasti
   registrati e dal peso dei check-in, settimana per settimana. È il calcolo che
   rende utile il diario: il fabbisogno non è un numero scelto a mano, è quello
   che i dati dicono.
   Regola: si contano solo i giorni con pasti registrati (un giorno vuoto non è
   zero calorie, è un giorno senza dato), e il peso deve avere almeno due misure
   distanti cinque giorni. Il **sodio** e i grammi per chilo non si ricavano da
   qui: restano dove sono. Logica pura: nessun accesso all'archivio, così
   `test/expenditure.test.js` la prova. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCExpenditure = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KCAL_PER_KG = 7700;
  const MIN_DAYS = 7;
  const GOOD_DAYS = 21;
  const MIN_WEIGHT_GAP_DAYS = 5;
  const MAX_WEIGHT_CHANGE_KG = 3;

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  function dayOf(value) {
    const text = String(value || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
  }

  function daysBetween(from, to) {
    const a = Date.parse(from + 'T00:00:00Z');
    const b = Date.parse(to + 'T00:00:00Z');
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
    return Math.round((b - a) / 86400000);
  }

  /** Media giornaliera delle calorie sui giorni che hanno almeno un pasto.
   * @param {Array} foodLog voci `{date, kcal}` del diario
   * @param {string[]} dates i giorni del periodo da considerare
   * @returns {{kcal: number, days: number}} media e giorni con dato
   */
  function averageIntake(foodLog, dates) {
    const wanted = new Set(dates);
    const byDay = new Map();
    (Array.isArray(foodLog) ? foodLog : []).forEach(function (entry) {
      const date = dayOf(entry && entry.date);
      if (!date || !wanted.has(date)) return;
      const kcal = num(entry && entry.kcal);
      if (!(kcal > 0)) return;
      byDay.set(date, (byDay.get(date) || 0) + kcal);
    });
    if (!byDay.size) return { kcal: 0, days: 0 };
    let total = 0;
    byDay.forEach(function (value) { total += value; });
    return { kcal: total / byDay.size, days: byDay.size };
  }

  /** Il peso più vecchio e il più recente del periodo.
   * @param {Array} log misure `{date, weight}` dei check-in
   * @param {string[]} dates i giorni del periodo
   * @returns {object|null} `{from, to, fromKg, toKg, days, changeKg}` o null
   */
  function weightTrend(log, dates) {
    const wanted = new Set(dates);
    const rows = (Array.isArray(log) ? log : []).map(function (entry) {
      const date = dayOf(entry && entry.date);
      const weight = num(entry && entry.weight);
      return date && wanted.has(date) && weight > 20 && weight < 250 ? { date: date, weight: weight } : null;
    }).filter(Boolean).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (rows.length < 2) return null;
    const first = rows[0];
    const last = rows[rows.length - 1];
    const days = daysBetween(first.date, last.date);
    if (days < MIN_WEIGHT_GAP_DAYS) return null;
    return {
      from: first.date,
      to: last.date,
      fromKg: first.weight,
      toKg: last.weight,
      days: days,
      changeKg: Math.round((last.weight - first.weight) * 10) / 10
    };
  }

  /** Stima del dispendio giornaliero dalla media dei pasti e dal peso.
   * @param {Array} foodLog voci `{date, kcal}` del diario
   * @param {Array} log misure `{date, weight}` dei check-in
   * @param {object} [options] `{from, to}`: giorno iniziale e finale (AAAA-MM-GG)
   * @returns {object} `{ok, perDay, intake, days, changeKg, trendKgWeek, confidence}` o `{error}`
   */
  function estimate(foodLog, log, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const to = dayOf(opts.to);
    const from = dayOf(opts.from);
    if (!to || !from) return { error: 'serve il periodo: dal giorno e al giorno' };
    const span = daysBetween(from, to);
    if (!(span >= MIN_DAYS - 1 && span <= 120)) return { error: 'il periodo va da 7 a 120 giorni' };

    const dates = [];
    for (let i = 0; i <= span; i += 1) {
      const at = new Date(Date.parse(from + 'T00:00:00Z') + i * 86400000);
      dates.push(at.toISOString().slice(0, 10));
    }

    const intake = averageIntake(foodLog, dates);
    if (intake.days < MIN_DAYS) {
      return { error: 'servono almeno ' + MIN_DAYS + ' giorni con i pasti registrati (ne hai ' + intake.days + ')' };
    }
    if (!(intake.kcal >= 800 && intake.kcal <= 7000)) {
      return { error: 'la media dei pasti non è plausibile (' + Math.round(intake.kcal) + ' kcal al giorno): controlla le registrazioni' };
    }

    const trend = weightTrend(log, dates);
    if (!trend) {
      return { error: 'servono due pesi distanti almeno ' + MIN_WEIGHT_GAP_DAYS + ' giorni nel periodo' };
    }
    if (Math.abs(trend.changeKg) > MAX_WEIGHT_CHANGE_KG) {
      return { error: 'il peso è cambiato di ' + trend.changeKg + ' kg in ' + trend.days + ' giorni: troppo per una stima, controlla le misure' };
    }

    /* Perdere peso significa spendere più di quanto si mangia: il segno del
       cambiamento entra con il segno opposto. */
    const perDay = intake.kcal - (trend.changeKg * KCAL_PER_KG) / trend.days;
    if (!(perDay >= 800 && perDay <= 7000)) {
      return { error: 'la stima esce dal campo plausibile (' + Math.round(perDay) + ' kcal): controlla pesi e pasti' };
    }

    return {
      ok: true,
      perDay: Math.round(perDay / 10) * 10,
      intake: Math.round(intake.kcal),
      days: intake.days,
      from: trend.from,
      to: trend.to,
      changeKg: trend.changeKg,
      trendKgWeek: Math.round((trend.changeKg / trend.days) * 7 * 100) / 100,
      confidence: intake.days >= GOOD_DAYS ? 'buona' : 'media'
    };
  }

  return { KCAL_PER_KG, MIN_DAYS, GOOD_DAYS, MIN_WEIGHT_GAP_DAYS, MAX_WEIGHT_CHANGE_KG, estimate, averageIntake, weightTrend };
});
