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

/* Il menù ideale applicato a un giorno, alla settimana o al mese, e chi lo
   sceglie (la persona) o lo fa scegliere all'assistente.
   - giorno: quel giorno, dieta fissata (non segue più il carico da sola);
   - settimana: i sette giorni, dieta fissata;
   - mese: i sette giorni **e** il predefinito del carico del menù, così la dieta
     continua a seguire le indicazioni del coach nei giorni che verranno.
   Restituisce i valori da salvare, non tocca l'atleta: la rotta decide. */
function applyMenu(athlete, schemes, presets, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const schemeId = String(opts.schemeId || '');
  const scheme = schemeOf(schemes, schemeId);
  if (!scheme) return { error: 'il menù scelto non esiste' };
  const scope = String(opts.scope || 'giorno');
  if (['giorno', 'settimana', 'mese'].indexOf(scope) < 0) return { error: 'scegli giorno, settimana o mese' };
  const current = Array.isArray(athlete && athlete.week) ? athlete.week : [];
  const week = Array.from({ length: DAYS }, function (_, index) { return String(current[index] || ''); });
  let day = null;
  if (scope === 'giorno') {
    day = Number(opts.day);
    if (!Number.isInteger(day) || day < 0 || day >= DAYS) return { error: 'giorno non valido' };
    week[day] = schemeId;
  } else {
    for (let index = 0; index < DAYS; index += 1) week[index] = schemeId;
  }
  const nextPresets = normalizePresets(presets, schemes);
  let presetChanged = false;
  if (scope === 'mese') {
    /* Per il mese il menù deve dire a quale carico appartiene: è quel carico a
       farlo tornare, giorno per giorno, senza riassegnarlo a mano. */
    const load = isLoad(scheme.load) ? String(scheme.load) : '';
    if (!load) return { error: 'il menù non dice il carico: non può valere per il mese' };
    if (nextPresets[load] !== schemeId) {
      nextPresets[load] = schemeId;
      presetChanged = true;
    }
  }
  return {
    scope: scope,
    schemeId: schemeId,
    day: day,
    week: week,
    presets: nextPresets,
    presetChanged: presetChanged,
    /* Giorno e settimana sono una dieta fissata; il mese segue il carico. */
    mode: scope === 'mese' ? 'auto' : 'manuale'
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
      /* Il reparto è `category` negli alimenti importati e `cat` in quelli
         della libreria locale: senza entrambi, la lista della spesa finiva tutta
         sotto «Altro» invece che per reparto. */
      category: String(food.category || food.cat || 'Altro'),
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


/* Lista della spesa aggregata del gruppo (chef/buffet): somma le liste dei
   membri, settimana intera o un solo giorno. Gli allergeni dichiarati dai
   membri restano elencati a parte: chi cucina deve vederli, non dedurli. */
function groupShoppingList(athletes, schemes, foods, options) {
  const opts = options || {};
  const index = Number.isInteger(opts.index) && opts.index >= 0 && opts.index <= 6 ? opts.index : null;
  const totals = {};
  const allergens = {};
  let members = 0;
  (Array.isArray(athletes) ? athletes : []).forEach(function (athlete) {
    if (!athlete) return;
    members += 1;
    normalizeAllergens(athlete.allergens).forEach(function (name) {
      if (!allergens[name]) allergens[name] = [];
      allergens[name].push(String(athlete.name || athlete.id || ''));
    });
    const week = effectiveWeek(athlete, schemes, opts.presets);
    const ids = index === null ? week : [week[index]];
    ids.forEach(function (id) {
      const scheme = schemeOf(schemes, id);
      if (!scheme) return;
      (scheme.meals || []).forEach(function (meal) {
        (meal && meal.items || []).forEach(function (item) {
          const foodId = String((item && item.foodId) || '');
          const grams = Number(item && item.grams) || 0;
          if (!foodId || grams <= 0) return;
          totals[foodId] = (totals[foodId] || 0) + grams;
        });
      });
    });
  });
  const byId = {};
  (Array.isArray(foods) ? foods : []).forEach(function (f) { if (f && f.id) byId[f.id] = f; });
  const unknown = [];
  const items = Object.keys(totals).map(function (foodId) {
    const food = byId[foodId];
    if (!food) { unknown.push(foodId); return null; }
    return {
      foodId: foodId,
      name: String(food.name || foodId),
      category: String(food.category || food.cat || 'Altro'),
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
  return { items: items, groups: groups, members: members, index: index, allergens: allergens, unknown: unknown };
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

/* Allergeni: gli stessi nomi che usano le etichette e Open Food Facts. Non
   sono una diagnosi e non sostituiscono l'etichetta: l'app dice cosa risulta
   dichiarato, e quando un alimento non dichiara niente lo dice invece di
   rassicurare. */
const ALLERGENS = ['glutine', 'lattosio', 'uova', 'pesce', 'crostacei', 'frutta a guscio', 'soia', 'sedano', 'senape', 'sesamo'];

function normalizeAllergens(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  list.forEach(function (value) {
    const wanted = String(value || '').trim().toLowerCase().slice(0, 40);
    if (!wanted || out.indexOf(wanted) >= 0) return;
    out.push(wanted);
  });
  return out.slice(0, 20);
}

/* Conflitti fra ciò che l'atleta dichiara e ciò che uno schema contiene.
   `unknown` elenca gli alimenti che non dichiarano allergeni: sono quelli su
   cui l'app non può dire niente, e vanno guardati sull'etichetta. */
function allergenConflicts(scheme, foods, allergens) {
  const wanted = normalizeAllergens(allergens);
  const byId = {};
  (Array.isArray(foods) ? foods : []).forEach(function (food) { if (food && food.id) byId[food.id] = food; });
  const rows = [];
  const unknown = [];
  (scheme && Array.isArray(scheme.meals) ? scheme.meals : []).forEach(function (meal) {
    (meal && Array.isArray(meal.items) ? meal.items : []).forEach(function (item) {
      const food = byId[String((item && item.foodId) || '')];
      if (!food) return;
      const declared = String(food.allergens || '').toLowerCase();
      if (!declared) {
        const name = String(food.name || food.id);
        if (unknown.indexOf(name) < 0) unknown.push(name);
        return;
      }
      wanted.forEach(function (allergen) {
        if (declared.indexOf(allergen) < 0) return;
        rows.push({ meal: String(meal.name || ''), foodId: food.id, name: String(food.name || food.id), allergen: allergen });
      });
    });
  });
  return { rows: rows, allergens: wanted, unknown: unknown.slice(0, 40) };
}

/* Baratto alimentare: lo stesso ruolo nutrizionale, non lo stesso cibo.
   Si confrontano le calorie per 100 g dentro la stessa categoria e si propone la
   grammatura che tiene le calorie, arrotondata a 5 g. Un alimento senza valori
   utilizzabili non si propone: meglio nessuna alternativa di una sbagliata. */
function equivalents(food, foods, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const source = food && typeof food === 'object' ? food : {};
  const kcal = Number(source.kcal);
  if (!isFinite(kcal) || kcal <= 0) return { error: 'l’alimento di partenza non ha calorie utilizzabili', items: [] };
  const grams = Number(opts.grams) > 0 ? Number(opts.grams) : 100;
  const sameCategory = opts.sameCategory !== false;
  const limit = Number(opts.limit) > 0 ? Math.min(20, Number(opts.limit)) : 8;
  const items = (Array.isArray(foods) ? foods : []).filter(function (row) {
    if (!row || !row.id || row.id === source.id) return false;
    if (sameCategory && source.category && row.category && String(row.category) !== String(source.category)) return false;
    const value = Number(row.kcal);
    return isFinite(value) && value > 0;
  }).map(function (row) {
    const perHundred = Number(row.kcal);
    const target = Math.max(5, Math.min(2000, Math.round((kcal * grams / perHundred) / 5) * 5));
    return {
      id: String(row.id),
      name: String(row.name || row.id),
      category: String(row.category || ''),
      grams: target,
      kcal: Math.round(perHundred * target / 100)
    };
  }).sort(function (a, b) {
    return Math.abs(a.grams - grams) - Math.abs(b.grams - grams);
  }).slice(0, limit);
  return {
    items: items,
    from: { id: String(source.id || ''), name: String(source.name || ''), grams: grams, kcal: Math.round(kcal * grams / 100) }
  };
}

// Il carico resta settimanale. La revisione vale solo per la prossima data di quel giorno.
function nextReviewDate(today, index) {
  const date = new Date(today + 'T12:00:00Z');
  const current = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() + (index - current + 7) % 7);
  return date.toISOString().slice(0, 10);
}

function queueReview(rows, athlete, change, existingPlan, today, index, at) {
  const date = nextReviewDate(today, index);
  const old = rows.find(row => row.athleteId === athlete.id && row.date === date);
  const before = old && old.status !== 'approved' ? old.before : { load: change.before, schemeId: old && old.approvedAt ? old.schemeId : existingPlan };
  const entry = {
    athleteId: athlete.id, date, index, status: 'pending', version: (old ? old.version : 0) + 1,
    before, proposed: { load: change.after, schemeId: change.schemeAfter }, updatedAt: at
  };
  if (old && old.approvedAt) Object.assign(entry, { schemeId: old.schemeId, note: old.note, approvedAt: old.approvedAt });
  return rows.filter(row => row !== old && Date.parse(row.date) >= Date.parse(today) - 90 * 86400000).concat(entry);
}

function transitionReview(row, body, schemes, by, at) {
  if (!row || row.version !== body.version || row.status === 'approved') return { error: 'La revisione è cambiata. Ricarica Inbox.' };
  if (body.action === 'take' && row.status === 'pending') {
    return { row: { ...row, status: 'reviewing', by, updatedAt: at, version: row.version + 1 } };
  }
  if (row.status !== 'reviewing' || row.by !== by) return { error: 'Prendi in carico la revisione prima di approvarla.' };
  if (body.action !== 'approve' || !schemeOf(schemes, body.schemeId)) return { error: 'Scegli uno schema disponibile.' };
  return { row: { ...row, status: 'approved', approvedAt: at, schemeId: body.schemeId, note: String(body.note || '').trim().slice(0, 500), updatedAt: at, version: row.version + 1 } };
}


/* Periodizzazione carboidrati: g/kg dal carico, proteine 20% del fabbisogno,
   grassi a residuo con pavimento 0,5 g/kg. Se i carboidrati richiesti non
   stanno nel fabbisogno vengono limitati e dichiarato (mai grassi negativi,
   D-04); peso o fabbisogno mancanti sono dichiarati, mai sostituiti da
   default silenziosi 70 kg / 2500 kcal (D-05). */
const CARB_PER_KG = { riposo: 3, leggero: 4, moderato: 5, intenso: 6, molto: 7, gara: 8 };
function carbPeriodizationMacros(athlete, load) {
  if (!isLoad(load)) return { error: 'carico non valido' };
  const weight = Number(athlete && athlete.weight) || 0;
  const baseKcal = Number(athlete && athlete.base) || 0;
  if (!weight || !baseKcal) {
    return { available: false, reason: !weight ? 'peso mancante' : 'fabbisogno base mancante' };
  }
  const method = athlete.carbPeriodization && athlete.carbPeriodization.method;
  let carbPerKg = CARB_PER_KG[load];
  if (method === 'conservative') carbPerKg = Math.round(carbPerKg * 0.85);
  else if (method === 'aggressive') carbPerKg = Math.round(carbPerKg * 1.15);
  const protein = Math.round(baseKcal * 0.20 / 4);
  const fatFloor = Math.round(weight * 0.5);
  const wantedCarbs = Math.round(carbPerKg * weight);
  const maxCarbs = Math.max(0, Math.floor((baseKcal - protein * 4 - fatFloor * 9) / 4));
  const carbs = Math.min(wantedCarbs, maxCarbs);
  const fat = Math.max(fatFloor, Math.round((baseKcal - carbs * 4 - protein * 4) / 9));
  return {
    available: true, load: load, method: method || 'moderate', weight: weight,
    carbPerKg: carbPerKg, carbs: carbs, protein: protein, fat: fat, kcal: baseKcal,
    capped: carbs < wantedCarbs,
    note: carbs < wantedCarbs
      ? 'Carboidrati limitati a ' + carbs + ' g: ' + wantedCarbs + ' g non stanno in ' + baseKcal + ' kcal con proteine e grassi minimi. Alza il fabbisogno o riduci il metodo.'
      : ''
  };
}

module.exports = {
  LOADS: LOADS,
  MODES: MODES,
  DAYS: DAYS,
  ALLERGENS: ALLERGENS,
  isLoad: isLoad,
  isMode: isMode,
  normalizePresets: normalizePresets,
  normalizeAllergens: normalizeAllergens,
  allergenConflicts: allergenConflicts,
  equivalents: equivalents,
  dayLoads: dayLoads,
  effectiveWeek: effectiveWeek,
  changeLoad: changeLoad,
  queueReview: queueReview,
  transitionReview: transitionReview,
  applyMenu: applyMenu,
  shoppingList: shoppingList,
  groupShoppingList: groupShoppingList,
  shoppingText: shoppingText,
  carbPeriodizationMacros: carbPeriodizationMacros
};
