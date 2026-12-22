/* Fuel Coach — codici carboidrati per pasto sulle prossime 72 ore e
   disponibilità energetica di oggi. I codici derivano dai carichi di oggi,
   domani e dopodomani (piano settimanale + calendario): la cena prima di
   una giornata dura sale, il giorno di gara è carico. La disponibilità
   energetica usa la massa magra solo se registrata (test BIA), altrimenti
   è etichettata per kg di peso corporeo: mai stimata. Logica pura. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCCarbCodes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RANK = { riposo: 0, leggero: 1, moderato: 2, intenso: 3, molto: 4, gara: 5 };
  var CODES = ['basso', 'medio', 'alto', 'carico'];
  var MEALS = ['Colazione', 'Pranzo', 'Cena'];

  function rank(load) { return RANK[String(load || '')] == null ? 0 : RANK[String(load || '')]; }
  function code(level) { return CODES[Math.max(0, Math.min(3, level))]; }

  /* Codice di un pasto: base dal carico del giorno, la cena guarda anche
     domani (fuel for the work required), la colazione del giorno duro è
     già alta. */
  function mealCode(loadToday, loadTomorrow, meal) {
    var today = rank(loadToday), tomorrow = rank(loadTomorrow);
    if (loadToday === 'gara') return meal === 'Cena' ? 'alto' : 'carico';
    var level = today <= 1 ? 0 : today === 2 ? 1 : 2;
    if (meal === 'Cena') {
      if (loadTomorrow === 'gara') return 'carico';
      if (tomorrow >= 3) level = Math.max(level, 2);
      if (tomorrow <= 1 && today <= 1) level = 0;
    }
    if (meal === 'Colazione' && today >= 3) level = 2;
    return code(level);
  }

  /* loads: [oggi, domani, dopodomani]; restituisce codici di oggi e domani. */
  function codes72(loads) {
    var list = Array.isArray(loads) ? loads : [];
    var days = [0, 1].map(function (offset) {
      var load = String(list[offset] || 'riposo');
      var next = String(list[offset + 1] || 'riposo');
      return {
        offset: offset, load: load,
        meals: MEALS.map(function (meal) { return { meal: meal, code: mealCode(load, next, meal) }; })
      };
    });
    return { days: days, source: 'da piano settimanale e calendario' };
  }

  /* Disponibilità energetica: (introito - dispendio esercizio) / massa.
     Con massa magra registrata è la EA classica con fasce; senza, valore
     per kg di peso corporeo etichettato, senza fasce cliniche. */
  function energyAvailability(input) {
    input = input || {};
    var intake = Number(input.intakeKcal), exercise = Number(input.exerciseKcal) || 0;
    if (!isFinite(intake) || intake <= 0) return { available: false, reason: 'Registra i pasti di oggi per vedere la disponibilità energetica.' };
    var lean = Number(input.leanMassKg) || 0, weight = Number(input.weightKg) || 0;
    var mass = lean > 0 ? lean : weight;
    if (!mass) return { available: false, reason: 'Peso mancante: disponibilità energetica non calcolabile.' };
    var value = Math.round((intake - exercise) / mass * 10) / 10;
    var out = {
      available: true, value: value, intakeKcal: Math.round(intake), exerciseKcal: Math.round(exercise),
      basis: lean > 0 ? 'massa magra registrata' : 'peso corporeo (massa magra non registrata)',
      perKg: lean > 0 ? 'kcal/kg massa magra' : 'kcal/kg peso'
    };
    if (lean > 0) {
      out.band = value < 30 ? 'bassa' : value < 45 ? 'ridotta' : 'adeguata';
      out.note = out.band === 'adeguata'
        ? 'Nella fascia adeguata per sostenere allenamento e funzioni del corpo.'
        : 'Sotto la fascia adeguata: parlane con il coach, soprattutto se si ripete.';
    } else {
      out.band = null;
      out.note = 'Indicatore per kg di peso: le fasce cliniche valgono solo con la massa magra di un test BIA.';
    }
    return out;
  }

  return { codes72: codes72, mealCode: mealCode, energyAvailability: energyAvailability, MEALS: MEALS, CODES: CODES };
});
