/* Fuel Coach — piano fueling per seduta o gara: carboidrati, liquidi e
   sodio all'ora, scaletta ogni 20 minuti e unità dei prodotti dell'atleta.
   La tolleranza provata (fuelTrials) limita il piano: mai proporre in gara
   più di quanto l'atleta ha già tollerato in allenamento. Logica pura. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCFuelingPlan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }

  /* Carboidrati all'ora dalla durata: sotto l'ora servono solo se intensi,
     poi salgono con la durata; in gara si punta alla fascia alta. */
  function baseCarbsPerHour(minutes, load, race) {
    var hard = load === 'intenso' || load === 'molto' || load === 'gara' || race;
    if (minutes < 60) return hard ? 30 : 0;
    if (minutes < 90) return hard ? 60 : 45;
    if (minutes < 150) return hard ? 75 : 60;
    if (minutes < 240) return hard ? 90 : 75;
    return hard ? 100 : 90;
  }

  /* Il massimo tollerato nelle prove (fastidio <= 3/10, almeno 45 minuti). */
  function toleratedCarbsPerHour(trials) {
    var best = 0;
    (Array.isArray(trials) ? trials : []).forEach(function (t) {
      if (!t || t.symptoms == null || num(t.symptoms) > 3 || num(t.duration) < 45) return;
      best = Math.max(best, num(t.carbsPerHour));
    });
    return best || null;
  }

  function plan(input) {
    input = input || {};
    var minutes = Math.round(num(input.minutes));
    if (minutes < 20 || minutes > 900) return { error: 'durata tra 20 e 900 minuti' };
    var load = String(input.load || 'moderato');
    var race = !!input.race || load === 'gara';
    var notes = [];
    var carbs = baseCarbsPerHour(minutes, load, race);
    var tolerated = toleratedCarbsPerHour(input.trials);
    if (carbs > 0 && tolerated && carbs > tolerated) {
      notes.push('Limitato a ' + tolerated + ' g/h: è il massimo che hai tollerato nelle prove. Per salire, provalo prima in allenamento.');
      carbs = tolerated;
    }
    if (carbs > 0 && !tolerated) {
      notes.push('Nessuna prova di tolleranza registrata: parti da questa fascia in allenamento e registra come va prima di usarla in gara.');
    }
    var totalCarbs = Math.round(carbs * minutes / 60);
    /* Liquidi dal test del sudore se c'è (80% del tasso), altrimenti fascia. */
    var sweat = num(input.sweatRateMlPerHour);
    var fluid = sweat > 0 ? Math.max(400, Math.min(1000, Math.round(sweat * 0.8 / 50) * 50)) : null;
    if (!fluid) notes.push('Liquidi: fascia generica 500–750 ml/h finché non registri un test del sudore.');
    var sodium = minutes >= 90 ? (race || sweat >= 1000 ? 800 : 500) : null;
    if (sodium) notes.push('Sodio ' + sodium + ' mg/h: fascia prudente stimata, non da test del sudore con cerotto. Con sudorazione alta o problemi clinici va misurato.');
    /* Scaletta ogni 20 minuti dal minuto 20. */
    var steps = [];
    if (carbs > 0) {
      var per = Math.round(carbs / 3);
      for (var m = 20; m < minutes; m += 20) steps.push({ minute: m, carbs: per });
    }
    /* Unità dei prodotti dell'atleta per coprire il totale. */
    var products = (Array.isArray(input.products) ? input.products : [])
      .map(function (p) { return { name: String((p && p.name) || '').slice(0, 60), carbs: num(p && p.carbs) }; })
      .filter(function (p) { return p.name && p.carbs > 0; }).slice(0, 6);
    var units = products.map(function (p) {
      var count = totalCarbs > 0 ? Math.ceil(totalCarbs / p.carbs) : 0;
      return { name: p.name, carbsEach: p.carbs, count: count, totalCarbs: count * p.carbs };
    });
    var weight = num(input.weight);
    return {
      minutes: minutes, load: load, race: race,
      carbsPerHour: carbs, totalCarbs: totalCarbs, toleratedCarbsPerHour: tolerated,
      fluidPerHourMl: fluid, fluidRangeMl: fluid ? null : [500, 750],
      sodiumPerHourMg: sodium, steps: steps, units: units, notes: notes,
      pre: weight > 0 ? { carbsGrams: [Math.round(weight), Math.round(weight * 2)], text: '1–4 ore prima: ' + Math.round(weight) + '–' + Math.round(weight * 2) + ' g di carboidrati (1–2 g/kg), poveri di fibre e grassi.' } : null,
      post: weight > 0 ? { proteinGrams: Math.round(weight * 0.3), carbsGrams: Math.round(weight), text: 'Entro 2 ore: circa ' + Math.round(weight * 0.3) + ' g di proteine e ' + Math.round(weight) + ' g di carboidrati, più liquidi e sodio.' } : null
    };
  }

  return { plan: plan, baseCarbsPerHour: baseCarbsPerHour, toleratedCarbsPerHour: toleratedCarbsPerHour };
});
