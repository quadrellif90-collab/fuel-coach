'use strict';

/* Giorno operativo e pasti rimanenti adattivi (backlog 09–11, prima fetta).
   Logica pura condivisa da server e client: il server decide e conferma, il
   client mostra la stessa proposta senza ricalcolarla a modo suo.
   Regole tarate su simulazioni (atleti da 1800 a 3900 kcal, scarti da
   150 a 600 kcal, mattina e sera) e dichiarate:
   - soglia: scarto sotto il maggiore tra 100 kcal e il 4% dell'obiettivo
     giornaliero = rumore del diario, nessuna proposta;
   - tetto per pasto: principali 25%, spuntini 35%, pre/durante/post
     attività solo 15% (il carburante della seduta si protegge);
   - pavimento: principali mai sotto il maggiore tra 300 kcal e metà del
     pianificato, spuntini mai sotto 120 kcal; soffitto 150% principali,
     175% spuntini;
   - lo scarto che non entra nei pasti rimanenti resta esplicito come residuo,
     mai nascosto o inventato. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FCOperationalDay = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  var LOADS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
  var LOAD_MULT = { riposo: 0.85, leggero: 0.95, moderato: 1.08, intenso: 1.22, molto: 1.35, gara: 1.45 };
  var SLOTS = ['Colazione', 'Spuntino mattina', 'Pranzo', 'Spuntino pomeriggio', 'Cena', 'Spuntino sera'];
  /* Nomi pasto degli schemi e del diario storico → fascia canonica. */
  var SLOT_ALIASES = {
    'colazione': 'Colazione',
    'colazione extra': 'Spuntino mattina',
    'spuntino': 'Spuntino mattina',
    'spuntino mattina': 'Spuntino mattina',
    'pre attività': 'Spuntino mattina',
    'pre attivita': 'Spuntino mattina',
    'pranzo': 'Pranzo',
    'merenda': 'Spuntino pomeriggio',
    'spuntino pomeriggio': 'Spuntino pomeriggio',
    'durante': 'Spuntino pomeriggio',
    'post attività': 'Spuntino pomeriggio',
    'post attivita': 'Spuntino pomeriggio',
    'altro': 'Spuntino pomeriggio',
    'pasto': 'Spuntino pomeriggio',
    'cena': 'Cena',
    'spuntino sera': 'Spuntino sera',
    'pre nanna': 'Spuntino sera'
  };
  var RULES = {
    thresholdMinKcal: 100,
    thresholdTargetShare: 0.04,
    capMain: 0.25,
    capSnack: 0.35,
    capFueling: 0.15,
    floorMainKcal: 300,
    floorSnackKcal: 120,
    floorPlannedShare: 0.5,
    ceilingMain: 1.5,
    ceilingSnack: 1.75
  };
  function thresholdKcal(targetKcal) {
    return Math.max(RULES.thresholdMinKcal, Math.round(num(targetKcal) * RULES.thresholdTargetShare));
  }
  function mealKind(meal) {
    var name = String(meal && meal.name || '').toLowerCase();
    if (/^(pre|post|durante)/.test(name)) return 'fueling';
    if (['Colazione', 'Pranzo', 'Cena'].indexOf(meal && meal.slot) >= 0) return 'main';
    return 'snack';
  }

  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v) { var n = Number(v); return Number.isFinite(n) ? n : 0; }
  function round1(v) { return Math.round(num(v) * 10) / 10; }
  function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')); }
  function slotOf(name) {
    var raw = String(name || '').trim();
    if (SLOTS.indexOf(raw) >= 0) return raw;
    return SLOT_ALIASES[raw.toLowerCase()] || '';
  }
  function weekdayIndex(date) {
    var at = Date.parse(date + 'T12:00:00Z');
    if (!Number.isFinite(at)) return -1;
    return (new Date(at).getUTCDay() + 6) % 7;
  }
  function schemeOf(schemes, id) {
    return list(schemes).find(function (s) { return s && s.id === id; }) || null;
  }
  function dayLoad(athlete, schemes, index) {
    var explicit = list(athlete && athlete.dayLoad)[index];
    if (LOADS.indexOf(explicit) >= 0) return explicit;
    var scheme = schemeOf(schemes, list(athlete && athlete.week)[index]);
    return scheme && LOADS.indexOf(scheme.load) >= 0 ? scheme.load : 'riposo';
  }
  /* Stessa regola di nutrition.effectiveWeek: manuale = schema fissato,
     automatico = predefinito del carico scelto dal nutrizionista. */
  function effectiveSchemeId(athlete, schemes, presets, index) {
    var fixed = String(list(athlete && athlete.week)[index] || '');
    var mode = athlete && athlete.nutritionMode === 'auto' ? 'auto' : 'manuale';
    if (mode === 'manuale') return schemeOf(schemes, fixed) ? fixed : '';
    var wanted = String((presets || {})[dayLoad(athlete, schemes, index)] || '');
    if (wanted && schemeOf(schemes, wanted)) return wanted;
    return schemeOf(schemes, fixed) ? fixed : '';
  }
  function nutr(food, grams) {
    var k = num(grams) / 100;
    return { kcal: num(food && food.kcal) * k, p: num(food && food.p) * k, c: num(food && food.c) * k, fat: num(food && food.fat) * k };
  }
  function zero() { return { kcal: 0, p: 0, c: 0, fat: 0 }; }
  function add(into, n) { into.kcal += n.kcal; into.p += n.p; into.c += n.c; into.fat += n.fat; return into; }
  function clean(n) {
    return { kcal: Math.round(num(n.kcal)), p: round1(n.p), c: round1(n.c), fat: round1(n.fat) };
  }
  function roundGrams(g) { return g >= 20 ? Math.round(g / 5) * 5 : Math.max(1, Math.round(g)); }


  /* Verità unica kcal del giorno (M16-01): obiettivo e pasti pianificati
     hanno un solo calcolo e un'etichetta esplicita ovunque. Il fattore di
     scala delle grammature è limitato 0,6–1,6 e il limite è dichiarato
     (clamped), mai silenzioso: se scatta, i pianificati non raggiungono
     l'obiettivo e chi mostra i numeri deve dirlo. */
  function dayKcal(athlete, scheme, options) {
    var opts = options || {};
    var load = LOADS.indexOf(opts.load) >= 0 ? opts.load
      : (LOADS.indexOf(scheme && scheme.load) >= 0 ? scheme.load : 'moderato');
    var base = num(athlete && athlete.base);
    var adj = num(scheme && scheme.adj);
    var target = Math.round(base * LOAD_MULT[load] * (1 + adj / 100));
    var scal = num(opts.scalKcal), fix = num(opts.fixKcal);
    var hasPlan = opts.scalKcal != null || opts.fixKcal != null;
    var factorRaw = scal > 0 ? (target - fix) / scal : 1;
    var factor = Math.max(0.6, Math.min(1.6, factorRaw));
    var planned = hasPlan ? Math.round(fix + scal * factor) : null;
    return {
      available: base > 0, load: load, mult: LOAD_MULT[load], adj: adj, base: base,
      target: target, planned: planned,
      factor: Math.round(factor * 1000) / 1000,
      factorRaw: Math.round(factorRaw * 1000) / 1000,
      clamped: hasPlan && scal > 0 && factor !== factorRaw,
      clampMin: 0.6, clampMax: 1.6,
      diff: planned == null ? null : planned - target,
      labels: {
        target: 'obiettivo ' + target + ' kcal',
        planned: planned == null ? '' : 'pasti pianificati ' + planned + ' kcal',
        both: planned == null ? 'obiettivo ' + target + ' kcal'
          : 'pasti pianificati ' + planned + ' kcal · obiettivo ' + target + ' kcal'
      }
    };
  }

  /* Pasti pianificati del giorno, scalati sul fabbisogno come computeDay in
     app.js (fattore 0,6–1,6, sostituzioni dell'atleta rispettate). */
  function plannedMeals(athlete, scheme, foods) {
    var byId = {};
    list(foods).forEach(function (f) { if (f && f.id) byId[f.id] = f; });
    var scal = zero(), fix = zero();
    list(scheme && scheme.meals).forEach(function (meal) {
      list(meal && meal.items).forEach(function (item) {
        var food = byId[item && item.foodId];
        if (food) add(food.scale ? scal : fix, nutr(food, item.grams));
      });
    });
    var kcal = dayKcal(athlete, scheme, { scalKcal: scal.kcal, fixKcal: fix.kcal });
    var target = kcal.target;
    var factor = kcal.factor;
    var overrides = (athlete && athlete.overrides) || {};
    var meals = list(scheme && scheme.meals).map(function (meal) {
      var totals = zero();
      list(meal && meal.items).forEach(function (item) {
        var key = scheme.id + '|' + meal.id + '|' + item.id;
        var ov = overrides[key];
        var food = byId[ov ? ov.foodId : item.foodId];
        if (!food) return;
        var grams = ov ? num(ov.grams) : (food.scale ? roundGrams(num(item.grams) * factor) : num(item.grams));
        add(totals, nutr(food, grams));
      });
      return {
        id: String(meal.id || ''), name: String(meal.name || ''), slot: slotOf(meal.name),
        planned: clean(totals)
      };
    });
    var total = zero();
    meals.forEach(function (m) { add(total, m.planned); });
    return { target: target, factor: kcal.factor, clamped: kcal.clamped, kcal: kcal, meals: meals, plannedTotal: clean(total) };
  }

  /* Giorno operativo: una sola verità per data, carico, schema, obiettivo,
     pasti pianificati, diario registrato e origine di ogni numero. */
  function operationalDay(options) {
    var opts = options || {};
    var athlete = opts.athlete || {};
    var schemes = opts.schemes || [];
    var date = String(opts.date || '');
    if (!isDate(date)) return { available: false, reason: 'data non valida' };
    var index = weekdayIndex(date);
    var load = dayLoad(athlete, schemes, index);
    var schemeId = effectiveSchemeId(athlete, schemes, opts.presets, index);
    var scheme = schemeOf(schemes, schemeId);
    var entries = list(athlete.foodLog).filter(function (row) {
      return row && String(row.date || '').slice(0, 10) === date;
    });
    var loggedBySlot = {};
    var loggedTotal = zero();
    var unslotted = 0;
    entries.forEach(function (row) {
      var n = { kcal: num(row.kcal), p: num(row.p), c: num(row.c), fat: num(row.fat) };
      add(loggedTotal, n);
      var slot = slotOf(row.meal);
      if (!slot) { unslotted += 1; return; }
      if (!loggedBySlot[slot]) loggedBySlot[slot] = zero();
      add(loggedBySlot[slot], n);
    });
    var plan = scheme ? plannedMeals(athlete, scheme, opts.foods) : null;
    var lastLoggedSlot = -1;
    SLOTS.forEach(function (slot, i) { if (loggedBySlot[slot]) lastLoggedSlot = i; });
    var meals = plan ? plan.meals.map(function (meal) {
      var slotIndex = SLOTS.indexOf(meal.slot);
      var logged = meal.slot && loggedBySlot[meal.slot] ? clean(loggedBySlot[meal.slot]) : null;
      /* Consumato: fascia con diario, oppure fascia già passata rispetto
         all'ultima registrata (pasto saltato: conta come scarto). */
      var consumed = slotIndex >= 0 && lastLoggedSlot >= 0 && slotIndex <= lastLoggedSlot;
      return {
        id: meal.id, name: meal.name, slot: meal.slot, kind: mealKind(meal), planned: meal.planned,
        logged: logged, state: consumed ? 'consumato' : 'rimanente'
      };
    }) : [];
    var plannedConsumed = zero(), plannedRemaining = zero();
    meals.forEach(function (meal) {
      add(meal.state === 'consumato' ? plannedConsumed : plannedRemaining, meal.planned);
    });
    return {
      available: true,
      version: 1,
      date: date,
      weekdayIndex: index,
      timezone: 'Europe/Rome',
      load: load,
      mode: athlete.nutritionMode === 'auto' ? 'auto' : 'manuale',
      schemeId: schemeId || '',
      schemeName: scheme ? String(scheme.name || '') : '',
      schemeLoad: scheme && LOADS.indexOf(scheme.load) >= 0 ? scheme.load : '',
      /* Obiettivo del giorno dal carico vero di oggi: se la seduta cambia e
         la dieta è fissata (manuale), schema e obiettivo divergono e la
         proposta deve colmare proprio quella divergenza. */
      targetKcal: scheme ? dayKcal(athlete, scheme, { load: load }).target : 0,
      kcal: scheme ? Object.assign({}, plan.kcal, { target: dayKcal(athlete, scheme, { load: load }).target, load: load }) : null,
      schemeTargetKcal: plan ? plan.target : 0,
      sessionChange: list(athlete.sessionChanges).filter(function (row) {
        return row && String(row.date || '').slice(0, 10) === date;
      }).slice(-1)[0] || null,
      plannedTotal: plan ? plan.plannedTotal : clean(zero()),
      plannedConsumed: clean(plannedConsumed),
      plannedRemaining: clean(plannedRemaining),
      loggedTotal: clean(loggedTotal),
      loggedEntries: entries.length,
      unslottedEntries: unslotted,
      lastLoggedSlot: lastLoggedSlot >= 0 ? SLOTS[lastLoggedSlot] : '',
      meals: meals,
      origin: {
        scheme: scheme ? 'schema ' + (athlete.nutritionMode === 'auto' ? 'dal predefinito del carico' : 'fissato') : 'nessuno schema assegnato',
        diary: entries.length ? entries.length + ' voci di diario' : 'diario vuoto'
      }
    };
  }

  /* Proposta pasti rimanenti: ridistribuisce lo scarto già consumato sui
     pasti ancora da fare, in proporzione alle loro kcal, con tetti dichiarati. */
  function remainingMealsProposal(day) {
    if (!day || !day.available) return { available: false, reason: 'giorno operativo non disponibile' };
    if (!day.schemeId) return { available: false, reason: 'nessun piano assegnato a questo giorno' };
    /* Scarto totale rispetto all'obiettivo di oggi: diario già fatto più
       divergenza tra piano assegnato e obiettivo (seduta cambiata con dieta
       fissata). Senza diario conta solo la divergenza del piano: è il
       trigger del cambio seduta. */
    var diaryDeviation = day.loggedEntries ? Math.round(day.loggedTotal.kcal - day.plannedConsumed.kcal) : 0;
    var planDeviation = Math.round(day.plannedTotal.kcal - day.targetKcal);
    if (!day.loggedEntries && !day.sessionChange && Math.abs(planDeviation) < thresholdKcal(day.targetKcal)) {
      return { available: false, reason: 'registra prima un pasto: senza diario non c’è scarto da ridistribuire' };
    }
    var deviation = diaryDeviation + planDeviation;
    var remaining = day.meals.filter(function (meal) { return meal.state === 'rimanente' && meal.planned.kcal > 0; });
    var threshold = thresholdKcal(day.targetKcal);
    if (Math.abs(deviation) < threshold) {
      return { available: false, reason: 'sei in linea col piano (scarto ' + deviation + ' kcal, soglia ' + threshold + '): nessuna proposta', deviation: deviation, threshold: threshold };
    }
    if (!remaining.length) {
      return { available: false, reason: 'nessun pasto rimanente oggi: lo scarto di ' + deviation + ' kcal resta nel consuntivo', deviation: deviation, residual: deviation };
    }
    var wanted = -deviation;
    var plannedSum = remaining.reduce(function (s, m) { return s + m.planned.kcal; }, 0);
    var applied = 0;
    var rows = remaining.map(function (meal) {
      var kind = mealKind(meal);
      var share = plannedSum > 0 ? wanted * meal.planned.kcal / plannedSum : 0;
      var capShare = kind === 'fueling' ? RULES.capFueling : kind === 'main' ? RULES.capMain : RULES.capSnack;
      var cap = Math.floor(meal.planned.kcal * capShare);
      var delta = Math.max(-cap, Math.min(cap, Math.round(share / 10) * 10));
      var proposed = meal.planned.kcal + delta;
      var floor = Math.min(meal.planned.kcal, Math.max(
        kind === 'main' ? RULES.floorMainKcal : RULES.floorSnackKcal,
        Math.round(meal.planned.kcal * RULES.floorPlannedShare)));
      if (proposed < floor) { proposed = floor; delta = proposed - meal.planned.kcal; }
      var ceiling = Math.round(meal.planned.kcal * (kind === 'main' ? RULES.ceilingMain : RULES.ceilingSnack));
      if (proposed > ceiling) { proposed = ceiling; delta = proposed - meal.planned.kcal; }
      applied += delta;
      var ratio = meal.planned.kcal > 0 ? proposed / meal.planned.kcal : 1;
      return {
        id: meal.id, name: meal.name, slot: meal.slot, kind: kind,
        planned: meal.planned,
        proposed: clean({
          kcal: proposed,
          p: meal.planned.p * ratio, c: meal.planned.c * ratio, fat: meal.planned.fat * ratio
        }),
        deltaKcal: delta
      };
    });
    var residual = deviation + applied;
    /* Sotto 20 kcal è arrotondamento delle porzioni, non uno scarto vero. */
    var partial = Math.abs(residual) > 20;
    return {
      available: true,
      date: day.date,
      deviation: deviation,
      threshold: threshold,
      wanted: wanted,
      applied: applied,
      residual: residual,
      partial: partial,
      meals: rows,
      source: day.sessionChange ? 'sessione' : 'diario',
      sessionChange: day.sessionChange || null,
      diaryDeviation: diaryDeviation,
      planDeviation: planDeviation,
      reason: day.sessionChange
        ? 'Seduta di oggi cambiata da «' + day.sessionChange.from + '» a «' + day.sessionChange.to + '»: obiettivo ' +
          day.targetKcal + ' kcal contro ' + day.plannedTotal.kcal + ' pianificate. Proposta sui pasti rimanenti.'
        : deviation > 0
          ? 'Hai registrato ' + deviation + ' kcal in più del piano nei pasti già fatti: proposta di alleggerire i pasti rimanenti.'
          : 'Hai registrato ' + Math.abs(deviation) + ' kcal in meno del piano nei pasti già fatti: proposta di rinforzare i pasti rimanenti.',
      note: partial
        ? 'Lo scarto non entra tutto nei pasti rimanenti senza stravolgerli: ' + Math.abs(residual) + ' kcal restano fuori dalla proposta.'
        : 'La proposta riporta la giornata sull’obiettivo senza toccare il diario già registrato.'
    };
  }

  /* Obiettivo di idratazione del giorno: 33 ml per kg di peso (arrotondato a
     50 ml), più 100 ml per ogni 100 kcal oltre il fabbisogno base; resta fra
     2 e 4,5 litri. Senza peso si parte da 2,5 litri. */
  function hydrationGoal(options) {
    var opts = options && typeof options === 'object' ? options : {};
    var weight = num(opts.weight);
    var base = num(opts.base);
    var target = num(opts.targetKcal);
    var baseMl = weight > 0 ? Math.round(weight * 33 / 50) * 50 : 2500;
    var training = target && base ? Math.round((target - base) / 100) * 100 : 0;
    return Math.max(2000, Math.min(4500, baseMl + Math.max(0, training)));
  }

  return {
    LOADS: LOADS, LOAD_MULT: LOAD_MULT, SLOTS: SLOTS,
    RULES: RULES, thresholdKcal: thresholdKcal, mealKind: mealKind,
    slotOf: slotOf, weekdayIndex: weekdayIndex,
    operationalDay: operationalDay, remainingMealsProposal: remainingMealsProposal,
    hydrationGoal: hydrationGoal, dayKcal: dayKcal, plannedMeals: plannedMeals
  };
});
