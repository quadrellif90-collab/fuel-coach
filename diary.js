'use strict';

/* Diario alimentare: pasti canonici, ricalcolo delle dosi e migrazione delle
   voci importate da USDA. Logica pura, testabile senza server. */

const MEALS = [
  'Colazione',
  'Spuntino mattina',
  'Pranzo',
  'Spuntino pomeriggio',
  'Cena',
  'Spuntino sera'
];

/* I nomi usati dalle versioni precedenti (e dalle importazioni CSV). */
const LEGACY = {
  'colazione': 'Colazione',
  'spuntino': 'Spuntino mattina',
  'pranzo': 'Pranzo',
  'merenda': 'Spuntino pomeriggio',
  'cena': 'Cena',
  'durante': 'Spuntino pomeriggio',
  'post attività': 'Spuntino pomeriggio',
  'altro': 'Spuntino pomeriggio',
  'pasto': 'Spuntino pomeriggio'
};

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function round1(value) {
  return Math.round(num(value) * 10) / 10;
}

/* Pasto canonico: accetta il nome esatto (anche con maiuscole diverse) o uno
   dei nomi storici. Con `fallback` restituisce quello, altrimenti ''. */
function normalizeMeal(value, fallback) {
  const raw = String(value || '').trim();
  if (raw) {
    const exact = MEALS.find(function (meal) { return meal.toLowerCase() === raw.toLowerCase(); });
    if (exact) return exact;
    const mapped = LEGACY[raw.toLowerCase()];
    if (mapped) return mapped;
  }
  return fallback || '';
}

function isCanonicalMeal(value) {
  return MEALS.indexOf(value) >= 0;
}

/* Valori per 100 g: dall'alimento in libreria se c'è, altrimenti ricavati dai
   valori salvati nella voce (che si riferiscono alla grammatura precedente). */
function perHundred(entry, food) {
  if (food) {
    return {
      kcal: num(food.kcal),
      p: num(food.p),
      c: num(food.c),
      fat: num(food.fat),
      fiber: food.fiber == null ? null : num(food.fiber),
      sugar: food.sugar == null ? null : num(food.sugar),
      sodium: food.sodium == null ? null : num(food.sodium)
    };
  }
  const old = num(entry && entry.grams);
  if (old <= 0) return null;
  const k = 100 / old;
  return {
    kcal: num(entry.kcal) * k,
    p: num(entry.p) * k,
    c: num(entry.c) * k,
    fat: num(entry.fat) * k,
    fiber: entry.fiber == null ? null : num(entry.fiber) * k,
    sugar: entry.sugar == null ? null : num(entry.sugar) * k,
    sodium: entry.sodium == null ? null : num(entry.sodium) * k
  };
}

/* Ricalcola la voce per una nuova grammatura. `entry` resta la voce originale
   (i suoi valori si riferiscono alla sua grammatura); `newGrams` è la quantità
   desiderata: senza, si tiene quella corrente. Restituisce una copia, non
   modifica l'originale; null se la grammatura non è valida. */
function recompute(entry, food, newGrams) {
  if (!entry) return null;
  const target = newGrams == null ? num(entry.grams) : num(newGrams);
  if (target <= 0) return null;
  const base = perHundred(entry, food);
  if (!base) return null;
  const factor = target / 100;
  const out = Object.assign({}, entry, {
    grams: Math.round(target * 10) / 10,
    kcal: Math.round(base.kcal * factor),
    p: round1(base.p * factor),
    c: round1(base.c * factor),
    fat: round1(base.fat * factor)
  });
  if (base.fiber != null) out.fiber = round1(base.fiber * factor);
  if (base.sugar != null) out.sugar = round1(base.sugar * factor);
  if (base.sodium != null) out.sodium = Math.round(base.sodium * factor);
  return out;
}

function totalsOf(entries) {
  const totals = { kcal: 0, p: 0, c: 0, fat: 0 };
  (Array.isArray(entries) ? entries : []).forEach(function (entry) {
    totals.kcal += num(entry && entry.kcal);
    totals.p += num(entry && entry.p);
    totals.c += num(entry && entry.c);
    totals.fat += num(entry && entry.fat);
  });
  totals.p = round1(totals.p);
  totals.c = round1(totals.c);
  totals.fat = round1(totals.fat);
  totals.kcal = Math.round(totals.kcal);
  return totals;
}

/* Raggruppa per pasto nell'ordine canonico, con i subtotali di ogni pasto. */
function groupByMeal(logs) {
  const list = Array.isArray(logs) ? logs : [];
  const groups = MEALS.map(function (meal) {
    const entries = list.filter(function (entry) {
      return normalizeMeal(entry && entry.meal, MEALS[MEALS.length - 1]) === meal;
    });
    return { meal: meal, entries: entries, totals: totalsOf(entries) };
  });
  return { groups: groups, totals: totalsOf(list), count: list.length, meals: MEALS };
}

/* Nome confrontabile: minuscole, senza accenti né punteggiatura. */
function normalizeName(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(function (word) { return word.length > 1; });
}

/* Somiglianza 0..1 tra due nomi: parole in comune sul totale delle parole. */
function nameScore(a, b) {
  const left = normalizeName(a);
  const right = normalizeName(b);
  if (!left.length || !right.length) return 0;
  let shared = 0;
  left.forEach(function (word) {
    if (right.indexOf(word) >= 0) shared += 1;
  });
  return shared / Math.max(left.length, right.length);
}

/* Alimento locale più simile a una voce importata. `ambiguous` è vero quando
   il migliore non è chiaro o ce n'è un secondo a pari merito. */
function mapToLocal(entry, foods) {
  const list = Array.isArray(foods) ? foods : [];
  const name = String((entry && (entry.foodName || entry.name)) || '');
  if (!name || !list.length) return { food: null, score: 0, ambiguous: true };
  let best = null;
  let bestScore = 0;
  let tie = false;
  list.forEach(function (food) {
    if (!food || !food.name) return;
    const score = nameScore(name, food.name);
    if (score > bestScore) {
      best = food;
      bestScore = score;
      tie = false;
    } else if (score === bestScore && score > 0) {
      tie = true;
    }
  });
  const ambiguous = !best || bestScore < 0.6 || tie;
  return { food: ambiguous ? null : best, score: Math.round(bestScore * 100) / 100, ambiguous: ambiguous };
}

function isUsdaEntry(entry) {
  return !!(entry && /usda/i.test(String(entry.source || '')));
}

/* Migrazione reversibile delle voci di diario importate da USDA.
   - verso: prova a mapparle su un alimento locale; quelle ambigue vengono
     marcate `review` e mantengono i dati originali;
   - `previous` conserva la copia esatta per tornare indietro. */
function migrateUsdaEntries(state, foods, options) {
  const opts = options || {};
  const report = { processed: 0, mapped: 0, review: 0, restored: 0 };
  if (!state || !Array.isArray(state.athletes)) return report;
  state.athletes.forEach(function (athlete) {
    if (!athlete || !Array.isArray(athlete.foodLog)) return;
    athlete.foodLog.forEach(function (entry) {
      if (!entry) return;
      if (opts.reverse) {
        if (!entry.migratedFromUsda || !entry.previous) return;
        const previous = entry.previous;
        Object.keys(entry).forEach(function (key) { delete entry[key]; });
        Object.assign(entry, previous);
        report.restored += 1;
        return;
      }
      if (!isUsdaEntry(entry) || entry.migratedFromUsda) return;
      report.processed += 1;
      const match = mapToLocal(entry, foods);
      if (!match.food) {
        entry.review = true;
        entry.reviewReason = 'Voce importata da USDA: alimento equivalente non trovato, dati originali conservati';
        report.review += 1;
        return;
      }
      entry.previous = JSON.parse(JSON.stringify(entry));
      entry.foodId = match.food.id;
      entry.foodName = match.food.name;
      entry.source = 'migrato da USDA';
      entry.migratedFromUsda = true;
      entry.review = false;
      delete entry.reviewReason;
      delete entry.external;
      const recalculated = recompute(entry, match.food);
      if (recalculated) Object.assign(entry, recalculated);
      report.mapped += 1;
    });
  });
  return report;
}

/* Commento del coach su un singolo pasto: resta attaccato a quella voce e non
   tocca le altre. Una nota vuota toglie il commento, non il pasto. La voce
   originale non viene modificata: torna una copia dell'elenco. */
function attachCoachNote(entries, options) {
  const opts = options || {};
  const id = String(opts.id || '');
  const text = String(opts.note == null ? '' : opts.note).trim().slice(0, 500);
  const list = Array.isArray(entries) ? entries : [];
  const found = list.filter(function (entry) { return entry && entry.id === id; })[0];
  if (!found) return { error: 'pasto non trovato' };
  return {
    entries: list.map(function (entry) {
      if (!entry || entry.id !== id) return entry;
      const next = Object.assign({}, entry);
      if (!text) {
        delete next.coachNote;
        return next;
      }
      next.coachNote = { text: text, by: String(opts.by || 'coach'), at: Number(opts.at) || 0 };
      return next;
    })
  };
}

/* Diario del mese in CSV: una riga per voce, con data, pasto, alimento,
   grammi, calorie, proteine, carboidrati e grassi. Si prendono solo le voci
   del mese scelto (AAAA-MM), ordinate per data; l'archivio non si tocca e
   senza voci nel mese il file porta la sola intestazione (count zero). */
const CSV_HEADERS = ['data', 'pasto', 'alimento', 'grammi', 'calorie', 'proteine', 'carboidrati', 'grassi'];

function csvCell(value) {
  const text = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
  const guarded = /^[=+\-@]/.test(text) ? "'" + text : text;
  return '"' + guarded.replace(/"/g, '""') + '"';
}

function exportCsv(entries, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const month = String(opts.month || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { error: 'scegli il mese da esportare (AAAA-MM)' };
  const list = (Array.isArray(entries) ? entries : []).filter(function (entry) {
    if (!entry) return false;
    const date = String(entry.date || '').slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(date) && date.slice(0, 7) === month;
  }).slice().sort(function (a, b) {
    return String(a.date || '').slice(0, 10).localeCompare(String(b.date || '').slice(0, 10));
  });
  const lines = [CSV_HEADERS.join(',')];
  list.forEach(function (entry) {
    const grams = entry.grams == null || entry.grams === '' ? '' : String(round1(entry.grams));
    lines.push([
      csvCell(String(entry.date || '').slice(0, 10)),
      csvCell(entry.meal),
      csvCell(String(entry.foodName || entry.name || '').slice(0, 200)),
      grams,
      String(Math.round(num(entry.kcal))),
      String(round1(entry.p)),
      String(round1(entry.c)),
      String(round1(entry.fat))
    ].join(','));
  });
  return { csv: lines.join('\n') + '\n', count: list.length, month: month };
}

module.exports = {
  MEALS,
  LEGACY,
  CSV_HEADERS,
  exportCsv,
  normalizeMeal,
  isCanonicalMeal,
  recompute,
  totalsOf,
  groupByMeal,
  normalizeName,
  nameScore,
  mapToLocal,
  isUsdaEntry,
  attachCoachNote,
  migrateUsdaEntries
};
