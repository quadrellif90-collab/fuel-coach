'use strict';

/* Fuel Coach — nutrizione guidata dall'allenamento e lista della spesa.
   Regola del prodotto: il **nutrizionista** decide i predefiniti (per ogni carico
   della giornata quale schema vale) e la nutrizione; il **coach** decide il piano
   di allenamento; l'**atleta** può cambiare il proprio allenamento, e se il
   nutrizionista ha scelto «automatico» la sua alimentazione segue i predefiniti.
   Logica pura: nessun accesso all'archivio, così si prova senza server. */

const LOADS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
const DAYS = 7;
const MODES = ['auto', 'manuale'];

function isLoad(value) { return LOADS.indexOf(String(value || '')) >= 0; }
function isMode(value) { return MODES.indexOf(String(value || '')) >= 0; }

function schemeOf(schemes, id) {
  return (Array.isArray(schemes) ? schemes : []).find(function (s) { return s && s.id === id; }) || null;
}

/* Predefiniti: per ogni carico, lo schema scelto dal nutrizionista.
   Un identificativo che non esiste più viene ignorato invece di restare appeso. */
function normalizePresets(raw, schemes) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  LOADS.forEach(function (load) {
    const id = String(source[load] || '');
    out[load] = id && schemeOf(schemes, id) ? id : '';
  });
  return out;
}

/* Il carico di ogni giorno. Se non è mai stato impostato si ricava dallo schema
   assegnato (gli schemi hanno già un carico): così un archivio esistente
   continua a funzionare senza configurazione. */
function dayLoads(athlete, schemes) {
  const week = Array.isArray(athlete && athlete.week) ? athlete.week : [];
  const explicit = Array.isArray(athlete && athlete.dayLoad) ? athlete.dayLoad : [];
  return Array.from({ length: DAYS }, function (_, index) {
    if (isLoad(explicit[index])) return String(explicit[index]);
    const scheme = schemeOf(schemes, week[index]);
    return scheme && isLoad(scheme.load) ? String(scheme.load) : 'riposo';
  });
}

/* Settimana effettiva: in «automatico» lo schema di ogni giorno viene dal
   predefinito del carico; in «manuale» resta quello fissato dal nutrizionista. */
function effectiveWeek(athlete, schemes, presets) {
  const week = Array.isArray(athlete && athlete.week) ? athlete.week : [];
  const clean = normalizePresets(presets, schemes);
  const mode = isMode(athlete && athlete.nutritionMode) ? String(athlete.nutritionMode) : 'manuale';
  const loads = dayLoads(athlete, schemes);
  return Array.from({ length: DAYS }, function (_, index) {
    const fixed = String(week[index] || '');
    if (mode === 'manuale') return schemeOf(schemes, fixed) ? fixed : '';
    const wanted = clean[loads[index]];
    if (wise(wanted)) return wanted;
    return schemeOf(schemes, fixed) ? fixed : '';
  });
  function wise(id) { return !!(id && schemeOf(schemes, id)); }
}

/* Cambio di carico di un giorno: dice se è cambiato qualcosa e se è rilevante
   (cioè se cambia anche l'alimentazione). Non tocca l'atleta: restituisce i
   valori da salvare, così la rotta decide e il test può provarli. */
function changeLoad(athlete, schemes, presets, options) {
  const opts = options || {};
  const index = Number(opts.index);
  const load = String(opts.load || '');
  if (!Number.isInteger(index) || index < 0 || index >= DAYS) return { error: 'giorno non valido' };
  if (!isLoad(load)) return { error: 'carico non valido' };
  const loads = dayLoads(athlete, schemes);
  const before = loads[index];
  if (before === load) return { changed: false, significant: false, loads: loads, week: effectiveWeek(athlete, schemes, presets) };
  const next = loads.slice();
  next[index] = load;
  const beforeWeek = effectiveWeek(athlete, schemes, presets);
  const afterAthlete = Object.assign({}, athlete, { dayLoad: next });
  const afterWeek = effectiveWeek(afterAthlete, schemes, presets);
  return {
    changed: true,
    significant: beforeWeek[index] !== afterWeek[index] || before !== load,
    loads: next,
    week: afterWeek,
    before: before,
    after: load,
    schemeBefore: beforeWeek[index],
    schemeAfter: afterWeek[index]
  };
}

/* Lista della spesa: somma le grammature degli alimenti nella settimana
   effettiva (allenamento del coach + dieta del nutrizionista). Gli alimenti
   senza scheda nella libreria non si inventano: si contano a parte. */
function shoppingList(athlete, schemes, foods, options) {
  const opts = options || {};
  const presets = opts.presets;
  const week = effectiveWeek(athlete, schemes, presets);
  const byId = {};
  (Array.isArray(foods) ? foods : []).forEach(function (f) { if (f && f.id) byId[f.id] = f; });
  const totals = {};
  const unknown = [];
  let days = 0;
  week.forEach(function (id) {
    const scheme = schemeOf(schemes, id);
    if (!scheme) return;
    days += 1;
    (scheme.meals || []).forEach(function (meal) {
      (meal && meal.items || []).forEach(function (item) {
        const foodId = String((item && item.foodId) || '');
        if (!foodId) return;
        const grams = Number(item.grams) || 0;
        if (grams <= 0) return;
        if (!totals[foodId]) totals[foodId] = 0;
        totals[foodId] += grams;
      });
    });
  });
  const items = Object.keys(totals).map(function (foodId) {
    const food = byId[foodId];
    if (!food) { unknown.push(foodId); return null; }
    return {
      foodId: foodId,
      name: String(food.name || foodId),
      category: String(food.category || 'Altro'),
      grams: Math.round(totals[foodId]),
      unit: food.unit === 'ml' ? 'ml' : 'g'
    };
  }).filter(Boolean).sort(function (a, b) {
    if (a.category !== b.category) return String(a.category).localeCompare(String(b.category), 'it');
    return a.name.localeCompare(b.name, 'it');
  });
  const groups = {};
  items.forEach(function (item) {
    if (!groups[item.category]) groups[item.category] = [];
    groups[item.category].push(item);
  });
  return { items: items, groups: groups, days: days, unknown: unknown };
}

/* Testo della lista, per copiarla o stamparla: una riga per alimento, divisa
   per reparto del supermercato. */
function shoppingText(list) {
  const source = list && typeof list === 'object' ? list : {};
  const items = Array.isArray(source.items) ? source.items : [];
  if (!items.length) return 'Nessun alimento da comprare: nessun giorno di piano assegnato.';
  const lines = [];
  const categories = Object.keys(source.groups || {});
  categories.forEach(function (category) {
    lines.push(category.toUpperCase());
    (source.groups[category] || []).forEach(function (item) {
      lines.push('· ' + item.name + ' — ' + item.grams + ' ' + item.unit);
    });
    lines.push('');
  });
  return lines.join('\n').trim();
}

module.exports = {
  LOADS: LOADS,
  MODES: MODES,
  DAYS: DAYS,
  isLoad: isLoad,
  isMode: isMode,
  normalizePresets: normalizePresets,
  dayLoads: dayLoads,
  effectiveWeek: effectiveWeek,
  changeLoad: changeLoad,
  shoppingList: shoppingList,
  shoppingText: shoppingText
};
