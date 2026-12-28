'use strict';

/* Fuel Coach — l'intelligenza artificiale come **assistente**, non come autore.
   Regola del prodotto: propone solo nel proprio ambito (il nutrizionista la
   nutrizione, il coach l'allenamento) e **niente entra nel piano senza che la
   persona lo approvi**. Approvare è l'unico modo per applicare una proposta: la
   funzione `applyProposal` è chiamata solo dalla rotta di approvazione.
   Seconda regola: l'AI non inventa dati. Usa solo gli alimenti che esistono
   nella libreria (`foodId` noti) e i giorni 0–6; tutto il resto si scarta e si
   conta in `unknown`, così una proposta con un alimento inventato non passa mai
   per buona.
   Logica pura: niente rete, niente orologio, niente archivio. La chiamata al
   fornitore vive in `routes/ai.js`, che riceve qui i messaggi già composti. */

const diary = require('./diary.js');
const nutrition = require('./nutrition.js');
const coachingBook = require('./coaching.js');

const PROMPT_VERSION = 'ai-1';
const DOMAINS = ['nutrition', 'training'];
const DAYS = 7;
const MAX_MEALS = 6;
const MAX_ITEMS = 12;
const MAX_NEW_FOODS = 10;
const MAX_SESSIONS = 7;
const MAX_SAVED = 40;
const SPORTS = ['ciclismo', 'corsa', 'nuoto', 'palestra', 'altro'];
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';

/* Configurazione dal fornitore: compatibile con qualunque servizio che parla
   `/chat/completions` (OpenAI, Groq, OpenRouter, un server locale). La chiave
   arriva dall'account collegato (routes/ai.js) o dalla persona; senza, l'AI è
   spenta e l'app lo dice: non è un errore da nascondere. */
function config(env) {
  const source = env || {};
  const key = String(source.AI_API_KEY || '').trim();
  const baseUrl = (String(source.AI_BASE_URL || '').trim() || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const model = (String(source.AI_MODEL || '').trim() || DEFAULT_MODEL).slice(0, 80);
  return { configured: !!key, key: key, baseUrl: baseUrl, model: model };
}

/* Chi propone cosa, per ruolo. L'amministratore del sito copre entrambi gli
   ambiti; l'atleta propone **solo il proprio allenamento** (può già cambiarlo da
   sé): la dieta resta del nutrizionista, che non è lui. */
function domainsFor(role) {
  if (role === 'admin' || role === 'nutricoach') return DOMAINS.slice();
  if (role === 'coach') return ['training'];
  if (role === 'nutrizionista') return ['nutrition'];
  if (role === 'atleta') return ['training'];
  return [];
}

function allowed(role, domain) {
  return domainsFor(role).indexOf(String(domain || '')) >= 0;
}

/* Contesto compatto e chiuso: solo ciò che il modello può nominare. */
function buildContext(state, athlete, domain) {
  const foods = (Array.isArray(state && state.foods) ? state.foods : [])
    .filter(function (food) { return food && food.id && food.name; })
    .map(function (food) {
      return {
        id: String(food.id),
        name: String(food.name),
        category: String(food.category || ''),
        kcal: Number(food.kcal) || 0,
        p: Number(food.p) || 0,
        c: Number(food.c) || 0,
        fat: Number(food.fat) || 0,
        allergens: String(food.allergens || '')
      };
    });
  const schemes = (Array.isArray(state && state.schemes) ? state.schemes : [])
    .filter(function (scheme) { return scheme && scheme.id; })
    .map(function (scheme) {
      return { id: String(scheme.id), name: String(scheme.name || ''), load: String(scheme.load || '') };
    });
  return {
    domain: String(domain || ''),
    foods: foods,
    foodIds: foods.map(function (food) { return food.id; }),
    schemes: schemes,
    loads: nutrition.LOADS.slice(),
    /* Allergeni dichiarati dall'atleta: l'assistente non deve proporre un
       alimento che li contiene, e quelli che li contengono si scartano. */
    allergens: nutrition.normalizeAllergens(athlete && athlete.allergens),
    /* Memoria del coach per questo atleta: entra solo nel contesto delle
       proposte AI, non cambia piano, diario o check-in. */
    coachMemory: coachingBook.memoryLines(athlete),
    sports: SPORTS.slice(),
    meals: diary.MEALS.slice(),
    athlete: athlete && athlete.id ? {
      id: String(athlete.id),
      name: String(athlete.name || ''),
      goal: String(athlete.goal || ''),
      weight: Number(athlete.weight) || 0
    } : null
  };
}

/* ---------------- stima di un pasto da foto o descrizione ---------------- */
/* Il pasto non è un piano: l'assistente propone voci con alimento, grammi,
   macro e confidenza, e l'atleta le corregge e conferma prima di salvarle nel
   diario. Nessun pasto entra senza la conferma; qui la logica pura: messaggi
   per il fornitore (anche con un'immagine) e normalizzazione difensiva. */
const MEAL_PROMPT_VERSION = 'meal-1';
const MEAL_MAX_ITEMS = 12;
const MEAL_MAX_GRAMS = 2000;
const MEAL_MAX_IMAGE_CHARS = 3000000;
/* Lettura di una seduta: una lettura breve e tre domande su come è andata,
   ognuna legata a un campo del check-in. Non cambia piano o carichi. */
const SESSION_PROMPT_VERSION = 'session-1';
const SESSION_FIELDS = ['energy', 'sleepHours', 'adherence', 'soreness', 'restingHr', 'hrv', 'note'];
const SESSION_MAX_READING = 800;
const SESSION_MAX_QUESTION = 200;
const SESSION_QUESTION_COUNT = 3;

function buildMealContext(athlete) {
  return {
    athlete: athlete && athlete.id ? {
      name: String(athlete.name || ''),
      goal: String(athlete.goal || ''),
      weight: Number(athlete.weight) || 0
    } : null,
    allergens: nutrition.normalizeAllergens(athlete && athlete.allergens),
    meals: diary.MEALS.slice()
  };
}

function buildMealMessages(input) {
  const data = input || {};
  const ctx = data.context || {};
  const brief = String(data.text || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const image = String(data.image || '').trim();
  const rules = [
    'Sei un assistente che stima i valori nutrizionali di un pasto da una foto (piatto, etichetta o menu) o da una descrizione.',
    'Proponi, non decidi: l’atleta corregge e conferma le voci prima di salvarle nel diario; nessun pasto entra senza la sua conferma.',
    'Rispondi esclusivamente con un oggetto JSON valido: nessun testo prima o dopo, nessun commento, nessun blocco di codice.',
    'Per ogni alimento scrivi name, grams (porzione intera), kcal, p, c, fat (valori dell’intera porzione) e confidence da 0 a 1, più bassa quando la foto o la descrizione sono incerte.',
    'Non inventare un alimento che non riconosci: ometti la voce e dillo nella nota. Se un dato manca, scegli un valore prudente e spiegalo nella nota.',
    'Niente consigli medici, diagnosi o integrazione farmacologica.'
  ].join(' ');
  const lines = [];
  lines.push('Ambito: stima nutrizionale di un pasto per il diario dell’atleta.');
  if (ctx.athlete) {
    lines.push('Atleta: ' + ctx.athlete.name +
      (ctx.athlete.weight ? ' · ' + ctx.athlete.weight + ' kg' : '') +
      (ctx.athlete.goal ? ' · obiettivo ' + ctx.athlete.goal : ''));
  }
  lines.push('Pasti ammessi: ' + (ctx.meals || []).join(', ') + '.');
  if (Array.isArray(ctx.allergens) && ctx.allergens.length) {
    lines.push('Allergeni dichiarati dall’atleta: ' + ctx.allergens.join(', ') + ' — segnalali nella nota se una voce li contiene.');
  }
  lines.push('Descrizione dell’atleta: ' + (brief || 'nessuna descrizione: usa la foto'));
  lines.push('Schema JSON da restituire: { "items": [ { "name": "nome alimento", "grams": 120, "kcal": 350, "p": 8, "c": 78, "fat": 1, "confidence": 0.6 } ], "note": "cosa è incerto o manca, in una riga" }');
  const content = image
    ? [{ type: 'text', text: lines.join('\n') }, { type: 'image_url', image_url: { url: image } }]
    : lines.join('\n');
  return [
    { role: 'system', content: rules },
    { role: 'user', content: content }
  ];
}

function mealNum(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

function mealGrams(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MEAL_MAX_GRAMS, Math.max(1, Math.round(n)));
}

function mealConfidence(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;
}

function cleanMealMacros(row) {
  const kcal = mealNum(row && row.kcal, 0, 5000);
  const p = mealNum(row && (row.p !== undefined ? row.p : row.protein), 0, 500);
  const c = mealNum(row && (row.c !== undefined ? row.c : row.carbs), 0, 500);
  const fat = mealNum(row && (row.fat !== undefined ? row.fat : row.fats), 0, 500);
  if (p === null && c === null && fat === null && kcal === null) return null;
  const protein = p || 0;
  const carbs = c || 0;
  const fats = fat || 0;
  if (!(protein + carbs + fats > 0) && !(kcal > 0)) return null;
  let calories = kcal === null || kcal <= 0 ? protein * 4 + carbs * 4 + fats * 9 : kcal;
  if (!(calories > 0)) calories = protein * 4 + carbs * 4 + fats * 9;
  return {
    kcal: Math.round(Math.min(5000, Math.max(0, calories))),
    p: round1(protein),
    c: round1(carbs),
    fat: round1(fats)
  };
}

/* Propone voci con alimento, grammi, macro dell'intera porzione e confidenza.
   I valori assenti o fuori scala si scartano (si contano in unknown): nessun
   valore inventato e nessuna voce senza alimento e grammi. */
function parseMealEstimate(value) {
  const parsed = jsonOf(value);
  const raw = Array.isArray(parsed) ? { items: parsed } : parsed;
  if (!raw || typeof raw !== 'object') return { error: 'la risposta non è un JSON valido' };
  const unknown = [];
  const items = [];
  (Array.isArray(raw.items) ? raw.items : []).slice(0, MEAL_MAX_ITEMS).forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    const name = text(row.name || row.foodName || row.food, 80);
    if (name.length < 2) return;
    const gramsPortion = mealGrams(row.grams);
    if (!gramsPortion) return;
    const macros = cleanMealMacros(row);
    if (!macros) { unknown.push(name); return; }
    if (items.some(function (item) { return normName(item.name) === normName(name); })) return;
    items.push({
      name: name,
      grams: gramsPortion,
      kcal: macros.kcal,
      p: macros.p,
      c: macros.c,
      fat: macros.fat,
      confidence: mealConfidence(row.confidence),
      per100: {
        kcal: round1(macros.kcal / gramsPortion * 100),
        p: round1(macros.p / gramsPortion * 100),
        c: round1(macros.c / gramsPortion * 100),
        fat: round1(macros.fat / gramsPortion * 100)
      }
    });
  });
  if (!items.length) return { error: 'la risposta non contiene voci con alimento, grammi e valori stimati' };
  return {
    value: { items: items, note: text(raw.note, 400) },
    unknown: unknown.slice(0, 20)
  };
}

/* ---------------- ricetta da una foto ---------------- */
/* Da una foto di una ricetta o di un piatto l'assistente propone una bozza:
   nome, ingredienti con grammature, procedimento e stima nutrizionale. Non è
   una ricetta pronta: chi legge corregge e conferma, i valori sono stimati e
   restano marcati da verificare. La foto non si conserva sul server. */
const RECIPE_PROMPT_VERSION = 'recipe-1';
const RECIPE_MAX_INGREDIENTS = 20;
const RECIPE_MAX_STEPS = 30;
const RECIPE_MAX_STEP_CHARS = 300;
const RECIPE_MAX_SERVINGS = 20;

function buildRecipeMessages(input) {
  const data = input || {};
  const image = String(data.image || '').trim();
  const rules = [
    'Sei un assistente che ricava una bozza di ricetta da una foto: una pagina di ricetta, un piatto finito o gli ingredienti sul piano di lavoro.',
    'Proponi, non decidi: chi legge corregge nome, ingredienti, grammature, procedimento e valori nutrizionali prima di salvare la ricetta; nulla entra nel ricettario senza la sua conferma e i valori sono stime da verificare.',
    'Rispondi esclusivamente con un oggetto JSON valido: nessun testo prima o dopo, nessun commento, nessun blocco di codice.',
    'Scrivi name (nome della ricetta), servings (porzioni, numero intero da 1 a 20), ingredients (array di { name, grams, kcal, p, c, fat, confidence }), instructions (array di passi in ordine), note (cosa è incerto o manca, in una riga).',
    'Per ogni ingrediente grams è il peso della quantità indicata nella foto (o la stima prudente se la foto mostra un piatto finito); kcal, p, c, fat sono i valori dell’intera quantità in grams, non per 100 g; confidence è da 0 a 1, più bassa quando la foto è incerta.',
    'Non inventare un ingrediente che non riconosci: ometti la voce e dillo nella nota. Se un valore manca, scegli una stima prudente e spiegalo nella nota.',
    'Niente consigli medici, diagnosi o integrazione farmacologica.'
  ].join(' ');
  const lines = [];
  lines.push('Ambito: bozza di ricetta da una foto, con ingredienti e stima nutrizionale da verificare.');
  lines.push('La foto è la fonte: ricava la ricetta da quello che si vede.');
  lines.push('Schema JSON da restituire: { "name": "nome ricetta", "servings": 2, "ingredients": [ { "name": "nome alimento", "grams": 120, "kcal": 350, "p": 8, "c": 78, "fat": 1, "confidence": 0.6 } ], "instructions": ["passo 1", "passo 2"], "note": "cosa è incerto o manca, in una riga" }');
  const content = image
    ? [{ type: 'text', text: lines.join('\n') }, { type: 'image_url', image_url: { url: image } }]
    : lines.join('\n');
  return [
    { role: 'system', content: rules },
    { role: 'user', content: content }
  ];
}

function recipeServings(value) {
  if (value === null || value === undefined || value === '') return null;
  let n = Number(value);
  if (!Number.isFinite(n)) {
    const found = /(\d+(?:[.,]\d+)?)/.exec(String(value));
    n = found ? Number(found[1].replace(',', '.')) : NaN;
  }
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(RECIPE_MAX_SERVINGS, Math.max(1, Math.round(n)));
}

function recipeSteps(value) {
  const raw = Array.isArray(value) ? value : String(value == null ? '' : value).split(/\r?\n/);
  const steps = [];
  raw.forEach(function (step) {
    if (steps.length >= RECIPE_MAX_STEPS) return;
    const line = text(step && typeof step === 'object' ? (step.text || step.name || '') : step, RECIPE_MAX_STEP_CHARS);
    if (line.length < 2) return;
    steps.push(line);
  });
  return steps;
}

/* Normalizza la bozza proposta: nome, porzioni, ingredienti con grammi e
   macro dell'intera quantità, procedimento e totale. Le voci senza macro
   restano nella ricetta (con i valori vuoti) e si contano in unknown: nessun
   valore si inventa. */
function parseRecipeProposal(value) {
  const parsed = jsonOf(value);
  if (!parsed || typeof parsed !== 'object') return { error: 'la risposta non è un JSON valido' };
  const name = text(parsed.name || parsed.title, 120);
  if (name.length < 2) return { error: 'la risposta non contiene il nome della ricetta' };
  const unknown = [];
  const ingredients = [];
  (Array.isArray(parsed.ingredients) ? parsed.ingredients : []).slice(0, RECIPE_MAX_INGREDIENTS).forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    const label = text(row.name || row.foodName || row.food, 80);
    if (label.length < 2) return;
    const gramsPortion = mealGrams(row.grams);
    if (!gramsPortion) return;
    if (ingredients.some(function (item) { return normName(item.name) === normName(label); })) return;
    const macros = cleanMealMacros(row);
    const entry = {
      name: label,
      grams: gramsPortion,
      kcal: null,
      p: null,
      c: null,
      fat: null,
      confidence: mealConfidence(row.confidence),
      per100: null
    };
    if (macros) {
      entry.kcal = macros.kcal;
      entry.p = macros.p;
      entry.c = macros.c;
      entry.fat = macros.fat;
      entry.per100 = {
        kcal: round1(macros.kcal / gramsPortion * 100),
        p: round1(macros.p / gramsPortion * 100),
        c: round1(macros.c / gramsPortion * 100),
        fat: round1(macros.fat / gramsPortion * 100)
      };
    } else {
      unknown.push(label);
    }
    ingredients.push(entry);
  });
  if (!ingredients.length) return { error: 'la risposta non contiene ingredienti con nome e grammature' };
  const steps = recipeSteps(parsed.instructions != null ? parsed.instructions : parsed.steps);
  if (!steps.length) return { error: 'la risposta non contiene il procedimento' };
  const servings = recipeServings(parsed.servings != null ? parsed.servings : parsed.recipeYield);
  const totals = ingredients.reduce(function (sum, row) {
    if (row.kcal === null && row.p === null && row.c === null && row.fat === null) return sum;
    sum.kcal += row.kcal || 0;
    sum.p += row.p || 0;
    sum.c += row.c || 0;
    sum.fat += row.fat || 0;
    return sum;
  }, { kcal: 0, p: 0, c: 0, fat: 0 });
  const divisor = servings || 1;
  return {
    value: {
      name: name,
      servings: servings,
      ingredients: ingredients,
      instructions: steps.join('\n'),
      steps: steps,
      note: text(parsed.note, 400),
      nutrition: {
        kcal: Math.round(totals.kcal),
        p: round1(totals.p),
        c: round1(totals.c),
        fat: round1(totals.fat),
        perServing: {
          kcal: Math.round(totals.kcal / divisor),
          p: round1(totals.p / divisor),
          c: round1(totals.c / divisor),
          fat: round1(totals.fat / divisor)
        },
        estimated: true,
        incomplete: unknown.length > 0
      },
      estimated: true
    },
    unknown: unknown.slice(0, 20)
  };
}

/* ---------------- lettura della seduta e tre domande ---------------- */
/* L'assistente legge i numeri di una seduta già importata e propone una
   lettura breve e tre domande su come è andata, ognuna legata a un campo del
   check-in (energia, sonno, aderenza, dolori, FC a riposo, HRV o nota). La
   lettura non modifica piano, carichi o diario; le risposte diventano check-in
   solo dopo la conferma dell'atleta. Logica pura: il fornitore si chiama in
   routes/ai.js e qui arrivano i messaggi già composti. */
function sessionNumber(value, digits) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const f = Math.pow(10, digits == null ? 1 : digits);
  return Math.round(n * f) / f;
}

function sessionChannelStats(samples, key, min) {
  const values = samples && Array.isArray(samples[key]) ? samples[key] : [];
  let sum = 0;
  let count = 0;
  let max = null;
  values.forEach(function (value) {
    if (value === null || value === undefined || value === '') return;
    const n = Number(value);
    if (!Number.isFinite(n) || (min != null && n < min)) return;
    sum += n;
    count += 1;
    if (max === null || n > max) max = n;
  });
  if (!count) return null;
  return { avg: sum / count, max: max };
}

function buildSessionContext(activity) {
  const act = activity && typeof activity === 'object' ? activity : {};
  const laps = (Array.isArray(act.laps) ? act.laps : []).slice(0, 20).map(function (lap) {
    if (!lap || typeof lap !== 'object') return null;
    return {
      minutes: sessionNumber(lap.minutes, 1),
      distanceKm: sessionNumber(lap.distanceKm, 2),
      avgHr: sessionNumber(lap.avgHr, 0),
      avgPower: sessionNumber(lap.avgPower, 0)
    };
  }).filter(function (lap) { return lap && (lap.minutes !== null || lap.distanceKm !== null); });
  const samples = act.samples && typeof act.samples === 'object' ? act.samples : null;
  const hr = sessionChannelStats(samples, 'hr', 1);
  const power = sessionChannelStats(samples, 'power', 1);
  const speed = sessionChannelStats(samples, 'speed', 0);
  const distance = sessionChannelStats(samples, 'distance', 0);
  return {
    sport: text(act.sport || act.type, 40),
    date: String(act.date || act.startDate || '').slice(0, 10),
    durationMinutes: sessionNumber(act.duration, 0),
    distanceKm: sessionNumber(act.distance, 2),
    elevationM: sessionNumber(act.elevation, 0),
    avgHr: sessionNumber(act.avgHr, 0),
    maxHr: sessionNumber(act.maxHr, 0),
    avgPower: sessionNumber(act.avgPower || act.averagePower, 0),
    calories: sessionNumber(act.calories, 0),
    laps: laps,
    trace: samples ? {
      points: Array.isArray(samples.t) ? samples.t.length : 0,
      avgHr: hr ? Math.round(hr.avg) : null,
      maxHr: hr ? Math.round(hr.max) : null,
      avgPower: power ? Math.round(power.avg) : null,
      maxSpeedKmh: speed ? Math.round(speed.max * 10) / 10 : null,
      distanceKm: distance ? Math.round(distance.max * 100) / 100 : null
    } : null
  };
}

function buildSessionMessages(input) {
  const data = input || {};
  const ctx = data.context && typeof data.context === 'object' ? data.context : {};
  const rules = [
    'Sei un assistente esperto di allenamento per ciclismo e corsa che legge una seduta già svolta.',
    'Scrivi una lettura breve (al massimo tre frasi) basata solo sui numeri presenti: durata, distanza, frequenza cardiaca, potenza, giri e traccia. Non inventare valori che mancano e non fare diagnosi o consigli medici.',
    'La lettura non cambia il piano, i carichi o l’alimentazione: non proporre modifiche al piano; servirà all’atleta per compilare il check-in.',
    'Poi formula esattamente tre domande brevi in italiano su come è andata la seduta (per esempio sonno, energia, dolori muscolari, aderenza al piano, recupero). Ogni domanda deve indicare uno solo di questi campi del check-in: energy, sleepHours, adherence, soreness, restingHr, hrv, note.',
    'Rispondi esclusivamente con un oggetto JSON valido: nessun testo prima o dopo, nessun commento, nessun blocco di codice.',
    'Schema JSON da restituire: { "reading": "lettura breve in italiano", "questions": [ { "field": "energy", "question": "domanda su come è andata" }, { "field": "sleepHours", "question": "altra domanda" }, { "field": "note", "question": "terza domanda" } ] }'
  ].join(' ');
  const lines = [];
  lines.push('Seduta da leggere:');
  const sport = ctx.sport ? 'sport ' + ctx.sport : '';
  const date = ctx.date ? 'data ' + ctx.date : '';
  lines.push('- ' + ([sport, date].filter(Boolean).join(' · ') || 'seduta senza sport né data') + '.');
  const numbers = [];
  if (ctx.durationMinutes != null) numbers.push('durata ' + ctx.durationMinutes + ' min');
  if (ctx.distanceKm != null) numbers.push('distanza ' + ctx.distanceKm + ' km');
  if (ctx.elevationM != null) numbers.push('dislivello ' + ctx.elevationM + ' m');
  if (ctx.avgHr != null) numbers.push('FC media ' + ctx.avgHr + ' bpm');
  if (ctx.maxHr != null) numbers.push('FC massima ' + ctx.maxHr + ' bpm');
  if (ctx.avgPower != null) numbers.push('potenza media ' + ctx.avgPower + ' W');
  if (ctx.calories != null) numbers.push('calorie ' + ctx.calories + ' kcal');
  lines.push('- Numeri: ' + (numbers.length ? numbers.join(' · ') : 'nessun valore numerico disponibile') + '.');
  if (Array.isArray(ctx.laps) && ctx.laps.length) {
    lines.push('- Giri (' + ctx.laps.length + '): ' + ctx.laps.map(function (lap, index) {
      const parts = [];
      if (lap.minutes !== null) parts.push(lap.minutes + ' min');
      if (lap.distanceKm !== null) parts.push(lap.distanceKm + ' km');
      if (lap.avgHr !== null) parts.push('FC ' + lap.avgHr);
      if (lap.avgPower !== null) parts.push(lap.avgPower + ' W');
      return (index + 1) + ') ' + (parts.join(' ') || '—');
    }).join('; ') + '.');
  } else {
    lines.push('- Giri: non presenti nel file.');
  }
  if (ctx.trace) {
    const tr = ctx.trace;
    const parts = [];
    if (tr.points) parts.push(tr.points + ' punti');
    if (tr.avgHr != null) parts.push('FC media traccia ' + tr.avgHr + ' bpm');
    if (tr.maxHr != null) parts.push('FC massima traccia ' + tr.maxHr + ' bpm');
    if (tr.avgPower != null) parts.push('potenza media traccia ' + tr.avgPower + ' W');
    if (tr.maxSpeedKmh != null) parts.push('velocità massima ' + tr.maxSpeedKmh + ' km/h');
    lines.push('- Traccia: ' + (parts.join(' · ') || 'presente senza valori') + '.');
  } else {
    lines.push('- Traccia: non presente.');
  }
  lines.push('Campi ammessi per le domande: ' + SESSION_FIELDS.join(', ') + '.');
  return [
    { role: 'system', content: rules },
    { role: 'user', content: lines.join('\n') }
  ];
}

/* Normalizza la risposta del fornitore: una lettura breve (massimo 800
   caratteri) e esattamente tre domande, ognuna con testo e campo del check-in.
   Una risposta sbagliata non passa per buona: si restituisce un errore. */
function parseSessionReading(value) {
  const raw = jsonOf(value);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'la risposta non è un JSON valido' };
  const reading = text(raw.reading, SESSION_MAX_READING);
  if (reading.length < 5) return { error: 'manca la lettura della seduta' };
  const source = Array.isArray(raw.questions) ? raw.questions : [];
  if (source.length < SESSION_QUESTION_COUNT) return { error: 'servono tre domande su come è andata la seduta' };
  const questions = [];
  source.slice(0, SESSION_QUESTION_COUNT).forEach(function (row) {
    const item = row && typeof row === 'object' ? row : { question: row };
    const question = text(item.question || item.q || item.text, SESSION_MAX_QUESTION);
    if (!question) return;
    const field = SESSION_FIELDS.indexOf(String(item.field || '')) >= 0 ? String(item.field) : 'note';
    questions.push({ field: field, question: question });
  });
  if (questions.length !== SESSION_QUESTION_COUNT) return { error: 'servono tre domande su come è andata la seduta' };
  return { value: { reading: reading, questions: questions } };
}

function schemaOf(domain) {
  if (domain === 'nutrition') {
    return '{ "title": "nome breve del piano", "load": "riposo|leggero|moderato|intenso|molto|gara", ' +
      '"meals": [ { "name": "uno dei pasti ammessi", "items": [ { "foodId": "identificativo dell\'elenco oppure new:<chiave>", "grams": 120 } ] } ], ' +
      '"newFoods": [ { "key": "riso", "name": "Riso basmati", "category": "Cereali", "unit": "g", "kcal": 350, "p": 8, "c": 78, "fat": 1 } ], ' +
      '"assignDay": 0, "asPreset": false, "note": "perché, in una o due righe" }';
  }
  return '{ "title": "nome breve della settimana", "sessions": [ { "day": 0, "title": "seduta", "sport": "ciclismo", ' +
    '"minutes": 90, "load": "moderato", "note": "obiettivo della seduta" } ], "note": "perché, in una o due righe" }';
}

/* Messaggi per il fornitore: regole prima, dati poi, schema in fondo. Il testo
   è deterministico (nessuna data, nessun ordine casuale) così un test può
   controllarlo. */
function buildMessages(input) {
  const data = input || {};
  const domain = String(data.domain || '');
  const ctx = data.context || {};
  const who = domain === 'nutrition' ? 'nutrizionista o nutricoach' : 'coach o nutricoach';
  const rules = [
    'Sei un assistente esperto di nutrizione sportiva e allenamento per ciclismo e corsa.',
    'Proponi, non decidi: una persona (' + who + ') legge la proposta e la approva o la rifiuta, e solo la sua approvazione la applica.',
    'Rispondi esclusivamente con un oggetto JSON valido: nessun testo prima o dopo, nessun commento, nessun blocco di codice.',
    'Usa solo gli identificativi presenti negli elenchi: non inventare alimenti, schemi, giorni o sport.',
    'Puoi proporre alimenti nuovi (newFoods) con i valori per 100 g, ma entrano nella libreria solo dopo l\'approvazione: preferisci quelli esistenti e dichiara valori che conosci.',
    'Per citare un alimento nuovo dentro un pasto usa "new:<chiave>", dove <chiave> è la chiave del newFoods.',
    'Se un dato manca, scegli un valore prudente e spiegalo nella nota.',
    'Niente consigli medici, diagnosi o integrazione farmacologica.'
  ].join(' ');
  const lines = [];
  lines.push('Ambito: ' + (domain === 'nutrition' ? 'nutrizione' : 'allenamento') + '. Chi approva: ' + who + '.');
  if (ctx.athlete) {
    lines.push('Atleta: ' + ctx.athlete.name +
      (ctx.athlete.weight ? ' · ' + ctx.athlete.weight + ' kg' : '') +
      (ctx.athlete.goal ? ' · obiettivo ' + ctx.athlete.goal : ''));
  }
  if (Array.isArray(ctx.coachMemory) && ctx.coachMemory.length) {
    lines.push('Memoria del coach per questo atleta (tienine conto nella proposta):');
    ctx.coachMemory.forEach(function (row) {
      lines.push('- ' + row.label + ': ' + row.text);
    });
  }
  lines.push('Richiesta: ' + (String(data.brief || '').trim().slice(0, 600) || 'proponi una settimana equilibrata'));
  lines.push('Giorni: 0 = lunedì, 6 = domenica.');
  if (domain === 'nutrition') {
    lines.push('Pasti ammessi: ' + (ctx.meals || []).join(', ') + '.');
    if (Array.isArray(ctx.allergens) && ctx.allergens.length) {
      lines.push('Allergeni dichiarati dall\'atleta: ' + ctx.allergens.join(', ') + ' — non proporre alimenti che li contengono.');
    }
    lines.push('Carichi ammessi: ' + (ctx.loads || []).join(', ') + '.');
    lines.push('Alimenti disponibili (id · nome · kcal per 100 g · proteine · carboidrati · grassi):');
    (ctx.foods || []).slice(0, 120).forEach(function (food) {
      lines.push('- ' + food.id + ' · ' + food.name + ' · ' + food.kcal + ' kcal · P ' + food.p + ' · C ' + food.c + ' · G ' + food.fat);
    });
  } else {
    lines.push('Sport ammessi: ' + (ctx.sports || []).join(', ') + '.');
    lines.push('Carichi ammessi: ' + (ctx.loads || []).join(', ') + '.');
  }
  lines.push('Schema JSON da restituire: ' + schemaOf(domain));
  return [
    { role: 'system', content: rules },
    { role: 'user', content: lines.join('\n') }
  ];
}

function text(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max || 200);
}

/* Grammatura proposta: fra 5 e 500 g, a passi di 5. Zero significa "non
   valida" e la voce si scarta. */
function grams(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(500, Math.max(5, Math.round(n / 5) * 5));
}

function dayIndex(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n < DAYS ? n : null;
}

function load(value) {
  const wanted = String(value || '');
  return nutrition.LOADS.indexOf(wanted) >= 0 ? wanted : '';
}

/* Estrae il primo oggetto JSON, anche se il fornitore lo ha avvolto in un
   blocco di codice o in una frase. */
function jsonOf(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(candidate.slice(start, end + 1)); } catch (e) { return null; }
}

function round1(value) {
  return Math.round(Number(value) * 10) / 10 || 0;
}

function normName(value) {
  return diary.normalizeName(value).join(' ');
}

/* Se l'alimento proposto è lo stesso che è già in libreria, non si duplica:
   si usa quello che c'è. Solo un nome identico (o quasi) vale, per non
   fondere due alimenti diversi in uno. */
function matchExistingFood(foods, name) {
  const wanted = normName(name);
  if (!wanted) return null;
  let best = null;
  let bestScore = 0;
  (Array.isArray(foods) ? foods : []).forEach(function (food) {
    if (!food || !food.name) return;
    if (normName(food.name) === wanted) { best = food; bestScore = 1; return; }
    if (bestScore >= 1) return;
    const score = diary.nameScore(name, food.name);
    if (score > bestScore) { bestScore = score; best = food; }
  });
  return bestScore >= 0.9 ? best : null;
}

function keyOf(value, fallback) {
  const key = String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return key || String(fallback || '');
}

/* Allergene dichiarato che compare nell'alimento: '' se non c'è conflitto. */
function conflictOf(food, allergens) {
  const declared = String((food && food.allergens) || '').toLowerCase();
  if (!declared) return '';
  const wanted = Array.isArray(allergens) ? allergens : [];
  for (let index = 0; index < wanted.length; index += 1) {
    if (declared.indexOf(wanted[index]) >= 0) return wanted[index];
  }
  return '';
}

function macro(value) {  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(100, n);
}

/* Valori di un alimento nuovo: si accettano solo numeri sensati; se le calorie
   mancano o sono fuori scala si calcolano dai macro (4/4/9). Un alimento con
   tutti i macro a zero non serve a nessuno e si scarta. */
function cleanMacros(row) {
  const p = macro(row && row.p);
  const c = macro(row && row.c);
  const fat = macro(row && row.fat);
  if (p === null && c === null && fat === null) return null;
  const protein = p || 0;
  const carbs = c || 0;
  const fats = fat || 0;
  if (protein + carbs + fats <= 0) return null;
  let kcal = Number(row && row.kcal);
  if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 900) kcal = protein * 4 + carbs * 4 + fats * 9;
  return {
    kcal: Math.round(Math.min(900, Math.max(0, kcal))),
    p: round1(protein),
    c: round1(carbs),
    fat: round1(fats)
  };
}

function cleanNutrition(raw, ctx, report) {
  const wanted = load(raw && raw.load);
  /* Alimenti nuovi: l'AI può proporli, ma restano nella proposta finché la
     persona non li approva. Un nome che esiste già non si duplica, un alimento
     senza valori utilizzabili non entra, e le calorie incoerenti si ricalcolano
     invece di essere prese per buone. */
  const foods = [];
  const byKey = {};
  (Array.isArray(raw && raw.newFoods) ? raw.newFoods : []).slice(0, MAX_NEW_FOODS).forEach(function (row) {
    const name = text(row && row.name, 80);
    if (name.length < 2) return;
    const key = keyOf((row && row.key) || name, 'f' + (foods.length + 1));
    if (byKey[key]) return;
    const existing = matchExistingFood(ctx.foods, name);
    if (existing) {
      byKey[key] = { foodId: String(existing.id) };
      if (report.mapped) report.mapped.push(name);
      return;
    }
    const macros = cleanMacros(row);
    if (!macros) {
      if (report.unknown) report.unknown.push(name);
      return;
    }
    const food = {
      key: key,
      name: name,
      category: text(row && row.category, 40) || 'Altro',
      unit: String(row && row.unit) === 'ml' ? 'ml' : 'g',
      kcal: macros.kcal,
      p: macros.p,
      c: macros.c,
      fat: macros.fat
    };
    byKey[key] = { food: food };
    foods.push(food);
  });
  /* Un alimento si cita con l'identificativo della libreria, con `new:<chiave>`
     (uno di quelli proposti) oppure per nome: in tutti i casi deve esistere
     qualcosa, altrimenti la voce si scarta e si conta. */
  const resolve = function (item) {
    const given = String((item && item.foodId) || '');
    if ((ctx.foodIds || []).indexOf(given) >= 0) return given;
    const key = given.indexOf('new:') === 0 ? keyOf(given.slice(4), '') : '';
    if (key && byKey[key]) {
      const hit = byKey[key];
      return hit.foodId ? hit.foodId : 'new:' + hit.food.key;
    }
    const byName = String((item && item.foodName) || '');
    if (byName) {
      const proposed = foods.find(function (food) { return normName(food.name) === normName(byName); });
      if (proposed) return 'new:' + proposed.key;
      const existing = matchExistingFood(ctx.foods, byName);
      if (existing) return String(existing.id);
    }
    return '';
  };
  const meals = [];
  (Array.isArray(raw && raw.meals) ? raw.meals : []).slice(0, MAX_MEALS).forEach(function (entry) {
    const name = diary.normalizeMeal(entry && entry.name);
    if (!name) return;
    if (meals.some(function (meal) { return meal.name === name; })) return;
    const items = [];
    (Array.isArray(entry && entry.items) ? entry.items : []).slice(0, MAX_ITEMS).forEach(function (item) {
      const foodId = resolve(item);
      const amount = grams(item && item.grams);
      if (!amount) return;
      if (!foodId) {
        if (report.unknown) report.unknown.push(String((item && item.foodId) || (item && item.foodName) || '(vuoto)'));
        return;
      }
      if (items.some(function (row) { return row.foodId === foodId; })) return;
      /* Un alimento che contiene un allergene dichiarato dall'atleta non entra
         nella proposta: si scarta e si dice quale, invece di proporlo. */
      if (foodId.indexOf('new:') !== 0) {
        const libraryFood = (ctx.foods || []).find(function (food) { return food && food.id === foodId; }) || null;
        const clash = conflictOf(libraryFood, ctx.allergens);
        if (clash) {
          if (report.allergens) report.allergens.push(String((libraryFood && libraryFood.name) || foodId) + ' (' + clash + ')');
          return;
        }
      }
      items.push({ foodId: foodId, grams: amount });
    });
    if (items.length) meals.push({ name: name, items: items });
  });
  if (!meals.length) {
    return { error: 'la proposta non contiene alimenti riconoscibili: nessun alimento inventato senza valori viene accettato' };
  }
  return {
    value: {
      kind: 'nutrition',
      title: text(raw && raw.title, 120) || 'Proposta di piano',
      load: wanted || 'moderato',
      meals: meals,
      foods: foods,
      assignDay: dayIndex(raw && raw.assignDay),
      asPreset: !!(raw && raw.asPreset === true && wanted),
      note: text(raw && raw.note, 600)
    }
  };
}

function cleanTraining(raw, ctx, report) {
  const sessions = [];
  (Array.isArray(raw && raw.sessions) ? raw.sessions : []).slice(0, MAX_SESSIONS).forEach(function (row) {
    const day = dayIndex(row && row.day);
    if (day === null) return;
    if (sessions.some(function (session) { return session.day === day; })) return;
    const minutes = Math.round(Number(row.minutes) || 0);
    if (minutes < 10) return;
    const sport = String((row && row.sport) || '');
    sessions.push({
      day: day,
      title: text(row && row.title, 120) || 'Seduta',
      sport: (ctx.sports || []).indexOf(sport) >= 0 ? sport : 'altro',
      minutes: Math.min(600, minutes),
      load: load(row && row.load) || 'moderato',
      note: text(row && row.note, 400)
    });
  });
  if (!sessions.length) return { error: 'la proposta non contiene sedute con un giorno valido' };
  sessions.sort(function (a, b) { return a.day - b.day; });
  void report;
  return {
    value: {
      kind: 'training',
      title: text(raw && raw.title, 120) || 'Proposta di settimana',
      sessions: sessions,
      note: text(raw && raw.note, 600)
    }
  };
}

/* Proposta normalizzata oppure errore. `options.context` è il contesto chiuso
   di `buildContext`: è la difesa contro gli identificativi inventati. */
function parseProposal(value, options) {
  const opts = options || {};
  const domain = String(opts.domain || '');
  if (DOMAINS.indexOf(domain) < 0) return { error: 'ambito non valido' };
  const ctx = opts.context || {};
  const raw = jsonOf(value);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'la risposta non è un JSON valido' };
  const report = { unknown: [], mapped: [], allergens: [] };
  const cleaned = domain === 'nutrition' ? cleanNutrition(raw, ctx, report) : cleanTraining(raw, ctx, report);
  if (cleaned.error) return cleaned;
  return {
    value: cleaned.value,
    unknown: report.unknown.slice(0, 20),
    mapped: report.mapped.slice(0, 20),
    allergens: report.allergens.slice(0, 20)
  };
}

/* ---------------- conflitti di una proposta ---------------- */
/* Una proposta può scontrarsi con ciò che si sa già dell'atleta: memoria del
   coach, allergeni dichiarati, una gara con piano approvato, malattia o
   infortunio, una giornata speciale. Ogni conflitto dice che cosa cambia; non
   applica e non blocca niente da solo: l'approvazione resta manuale e chiede
   una conferma esplicita. */
const CONFLICT_LIMIT = 12;
const SPECIAL_DAY_TYPES = {
  malattia: 'Malattia', infortunio: 'Infortunio', ferie: 'Ferie', viaggio: 'Viaggio',
  riposo: 'Riposo', nota: 'Nota', speciale: 'Giornata speciale'
};
const CONFLICT_TITLES = {
  allergens: 'Allergeni',
  'coach-memory': 'Memoria del coach',
  race: 'Gara approvata',
  'illness-injury': 'Malattia o infortunio',
  'special-day': 'Giornata speciale'
};
const WEEKDAY_NAMES = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
const MEMORY_STOPWORDS = ['della', 'delle', 'degli', 'dello', 'dopo', 'prima', 'ogni', 'giorno', 'giorni',
  'settimana', 'colazione', 'pranzo', 'cena', 'spuntino', 'pasto', 'pasti', 'alimento', 'alimenti',
  'evitare', 'preferisce', 'niente', 'poco', 'molto', 'senza', 'cotto', 'cotta', 'crudo', 'cruda',
  'fresco', 'fresca', 'altro', 'altra', 'anche', 'come', 'sono', 'essere', 'avere', 'fare', 'bene'];

function isoDateOnly(value) {
  const raw = String(value || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
}

function conflictWords(value) {
  return diary.normalizeName(value).filter(function (word) {
    return word.length >= 4 && MEMORY_STOPWORDS.indexOf(word) < 0;
  });
}

function textWithWords(textValue, words) {
  if (!words.length) return '';
  const present = diary.normalizeName(textValue);
  for (let i = 0; i < words.length; i += 1) {
    if (present.indexOf(words[i]) >= 0) return words[i];
  }
  return '';
}

function raceLabelOf(race) {
  const version = Math.round(Number(race && race.version) || 0);
  return version > 0 ? ' (piano v' + version + ')' : '';
}

function describeTrainingSessions(sessions, today) {
  const list = Array.isArray(sessions) ? sessions : [];
  const labels = list.slice(0, 3).map(function (session) {
    const date = today ? dateForDay(today, session.day) : '';
    const when = date || WEEKDAY_NAMES[session.day] || ('giorno ' + (Number(session.day) + 1));
    return '«' + text(session.title, 60) + '» ' + when + ' ' + session.minutes + ' min (' + (session.load || 'moderato') + ')';
  });
  return list.length + (list.length === 1 ? ' seduta' : ' sedute') + ': ' + labels.join('; ') + (list.length > 3 ? '; …' : '');
}

/* Giornate speciali e periodi segnati per l'atleta: si leggono da
   `athlete.specialDays` o da `state.specialDays`, e dagli eventi del
   calendario segnati come speciali o con un tipo speciale. */
function specialPeriodsOf(athlete, state) {
  const out = [];
  const athleteId = String(athlete && athlete.id || '');
  const add = function (row) {
    if (!row || typeof row !== 'object') return;
    const start = isoDateOnly(row.from || row.startDate || row.date);
    if (!start) return;
    const endRaw = isoDateOnly(row.to || row.endDate);
    const end = endRaw && endRaw >= start ? endRaw : start;
    const rawType = String(row.type || row.kind || '').toLowerCase();
    const known = SPECIAL_DAY_TYPES[rawType] ? rawType : 'speciale';
    const label = SPECIAL_DAY_TYPES[rawType] || text(row.label || row.title || '', 60) || 'Giornata speciale';
    const note = text(row.note || row.notes || row.label || row.title || '', 160);
    out.push({ type: known, label: label, start: start, end: end, note: note });
  };
  (Array.isArray(athlete && athlete.specialDays) ? athlete.specialDays : []).forEach(add);
  (Array.isArray(state && state.specialDays) ? state.specialDays : []).forEach(function (row) {
    if (!row || typeof row !== 'object') return;
    const ids = Array.isArray(row.athleteIds) ? row.athleteIds : (row.athleteId ? [row.athleteId] : []);
    if (ids.length && ids.indexOf(athleteId) < 0) return;
    add(row);
  });
  const events = state && state.calendar && Array.isArray(state.calendar.events) ? state.calendar.events : [];
  events.forEach(function (event) {
    if (!event || event.cancelled) return;
    const type = String(event.type || '').toLowerCase();
    const special = event.special === true || !!SPECIAL_DAY_TYPES[type] || /speciale/i.test(type);
    if (!special) return;
    const ids = Array.isArray(event.athleteIds) ? event.athleteIds : [];
    if (ids.length && ids.indexOf(athleteId) < 0) return;
    add({ type: type, startDate: event.startDate, endDate: event.endDate, note: event.title || event.notes || '' });
  });
  return out;
}

function proposalFoodRows(proposal, state) {
  const foodsById = {};
  (Array.isArray(state && state.foods) ? state.foods : []).forEach(function (food) {
    if (food && food.id) foodsById[String(food.id)] = food;
  });
  const newFoods = {};
  (Array.isArray(proposal && proposal.foods) ? proposal.foods : []).forEach(function (food) {
    if (food && food.key) newFoods[String(food.key)] = food;
  });
  const rows = [];
  (Array.isArray(proposal && proposal.meals) ? proposal.meals : []).forEach(function (meal) {
    (Array.isArray(meal && meal.items) ? meal.items : []).forEach(function (item) {
      const id = String(item && item.foodId || '');
      let food = null;
      if (id.indexOf('new:') === 0) {
        const fresh = newFoods[id.slice(4)];
        if (fresh) food = { name: String(fresh.name || ''), category: String(fresh.category || ''), allergens: '' };
      } else if (foodsById[id]) {
        const library = foodsById[id];
        food = { name: String(library.name || ''), category: String(library.category || ''), allergens: String(library.allergens || '') };
      }
      if (!food || !food.name) return;
      rows.push({ meal: String(meal.name || ''), grams: item.grams, food: food });
    });
  });
  return rows;
}

function proposalConflicts(proposal, state, athlete, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const today = isoDateOnly(opts.today);
  const out = [];
  const seen = {};
  const add = function (type, detail) {
    if (out.length >= CONFLICT_LIMIT) return;
    const title = CONFLICT_TITLES[type] || 'Conflitto';
    const body = text(detail, 400);
    if (!body) return;
    const key = type + '|' + body;
    if (seen[key]) return;
    seen[key] = true;
    out.push({ type: type, title: title, detail: body });
  };
  if (!proposal || typeof proposal !== 'object' || !athlete) return out;
  const kind = String(proposal.kind || '');
  const sessions = Array.isArray(proposal.sessions) ? proposal.sessions : [];
  const foods = kind === 'nutrition' ? proposalFoodRows(proposal, state) : [];

  /* 1. Allergeni dichiarati: un alimento della proposta che li contiene, e
        quelli che l'assistente aveva proposto ma sono stati tolti perché
        contengono un allergene dichiarato. */
  if (kind === 'nutrition') {
    const allergens = nutrition.normalizeAllergens(athlete.allergens);
    if (allergens.length) {
      foods.forEach(function (row) {
        const clash = conflictOf({ allergens: row.food.allergens }, allergens);
        if (!clash) return;
        add('allergens', '«' + row.food.name + '» contiene ' + clash + ', tra gli allergeni dichiarati dall’atleta: la proposta lo mette in ' + row.meal + ' (' + row.grams + ' g).');
      });
    }
    (Array.isArray(opts.excludedAllergens) ? opts.excludedAllergens : []).forEach(function (entry) {
      add('allergens', 'L’assistente aveva proposto «' + text(entry, 120) + '»: contiene un allergene dichiarato dall’atleta ed è stato tolto dalla proposta.');
    });
  }

  /* 2. Memoria del coach: alimenti da evitare, preferenze, vincoli, decisioni
        e infortuni annotati dallo staff. */
  const memory = coachingBook.memoryOf(athlete);
  if (kind === 'nutrition' && foods.length) {
    foods.forEach(function (row) {
      const words = conflictWords([row.food.name, row.food.category, row.food.allergens].filter(Boolean).join(' '));
      if (!words.length) return;
      coachingBook.MEMORY_FIELDS.forEach(function (field) {
        const value = memory[field.key];
        if (!value) return;
        const hit = textWithWords(value, words);
        if (!hit) return;
        add('coach-memory', '«' + row.food.name + '» (' + row.meal + ', ' + row.grams + ' g) tocca la memoria del coach — ' + field.label + ': «' + text(value, 140) + '».');
      });
    });
  } else if (kind === 'training' && sessions.length) {
    const sessionWords = conflictWords(sessions.map(function (session) {
      return String(session.title || '') + ' ' + String(session.sport || '');
    }).join(' '));
    coachingBook.MEMORY_FIELDS.forEach(function (field) {
      const value = memory[field.key];
      if (!value) return;
      if (field.key === 'injuries') {
        add('coach-memory', 'La memoria del coach segnala un infortunio: «' + text(value, 140) + '». La proposta aggiunge ' + describeTrainingSessions(sessions, today) + '.');
        return;
      }
      const hit = textWithWords(value, sessionWords);
      if (!hit) return;
      add('coach-memory', 'La memoria del coach — ' + field.label + ': «' + text(value, 140) + '» cita «' + hit + '», presente nelle sedute proposte (' + describeTrainingSessions(sessions, today) + ').');
    });
  }

  /* 3. Gara con piano approvato: seduta nello stesso giorno, oppure carico
        diverso da «gara» nel giorno della gara. */
  const races = (Array.isArray(athlete.raceStrategies) ? athlete.raceStrategies : [])
    .filter(function (race) { return race && race.status === 'approved' && isoDateOnly(race.date); });
  if (races.length && today) {
    if (kind === 'training') {
      sessions.forEach(function (session) {
        const date = dateForDay(today, session.day);
        if (!date) return;
        const race = races.find(function (row) { return isoDateOnly(row.date) === date; });
        if (!race) return;
        add('race', 'Il ' + date + ' è il giorno della gara approvata «' + text(race.title, 80) + '»' + raceLabelOf(race) +
          ': la proposta aggiunge la seduta «' + text(session.title, 60) + '» (' + session.minutes + ' min, carico ' + (session.load || 'moderato') + ') nello stesso giorno.');
      });
    } else if (proposal.assignDay !== null && proposal.assignDay !== undefined) {
      const date = dateForDay(today, proposal.assignDay);
      const race = date ? races.find(function (row) { return isoDateOnly(row.date) === date; }) : null;
      if (race && String(proposal.load || '') !== 'gara') {
        add('race', 'Il ' + date + ' è il giorno della gara approvata «' + text(race.title, 80) + '»' + raceLabelOf(race) +
          ': la proposta assegna il carico «' + (proposal.load || 'moderato') + '» invece del giorno gara.');
      }
    }
  }

  /* 4. Malattia o infortunio: infortuni attivi dell'atleta e periodi segnati
        come malattia o infortunio che coprono un giorno della proposta. */
  const injuries = (Array.isArray(athlete.injuries) ? athlete.injuries : []).filter(function (injury) {
    return injury && String(injury.status || 'attivo') !== 'risolto' && isoDateOnly(injury.startDate);
  });
  const injuryName = function (injury) {
    return text([injury.region, injury.diagnosis].filter(Boolean).join(' – ') || 'infortunio', 100);
  };
  if (kind === 'training' && injuries.length) {
    injuries.slice(0, 3).forEach(function (injury) {
      const start = isoDateOnly(injury.startDate);
      const end = isoDateOnly(injury.returnDate);
      add('illness-injury', 'Infortunio attivo: ' + injuryName(injury) + ' (dal ' + start + (end ? ' al ' + end : '') +
        '). La proposta aggiunge ' + describeTrainingSessions(sessions, today) + '.');
    });
  } else if (kind === 'nutrition' && injuries.length && proposal.assignDay !== null && proposal.assignDay !== undefined) {
    const date = today ? dateForDay(today, proposal.assignDay) : '';
    if (date) injuries.slice(0, 3).forEach(function (injury) {
      const start = isoDateOnly(injury.startDate);
      const end = isoDateOnly(injury.returnDate);
      if (date < start || (end && date > end)) return;
      add('illness-injury', 'Il ' + date + ' cade nel periodo dell’infortunio «' + injuryName(injury) + '» (dal ' + start +
        '): la proposta assegna il carico «' + (proposal.load || 'moderato') + '».');
    });
  }

  /* 5. Giornate speciali (viaggio, ferie, riposo, nota, malattia o
        infortunio segnati): se coprono un giorno toccato dalla proposta. */
  const periods = specialPeriodsOf(athlete, state);
  if (periods.length) {
    const hits = [];
    if (kind === 'training') {
      sessions.forEach(function (session) {
        const date = today ? dateForDay(today, session.day) : '';
        if (!date) return;
        periods.forEach(function (period) {
          if (date < period.start || date > period.end) return;
          hits.push({ period: period, date: date, what: 'la seduta «' + text(session.title, 60) + '» (' + session.minutes + ' min)' });
        });
      });
    } else if (proposal.assignDay !== null && proposal.assignDay !== undefined) {
      const date = today ? dateForDay(today, proposal.assignDay) : '';
      if (date) periods.forEach(function (period) {
        if (date < period.start || date > period.end) return;
        hits.push({ period: period, date: date, what: 'il carico «' + (proposal.load || 'moderato') + '» (schema «' + text(proposal.title, 60) + '»)' });
      });
    }
    hits.forEach(function (hit) {
      const ill = hit.period.type === 'malattia' || hit.period.type === 'infortunio';
      const label = hit.period.label;
      const note = hit.period.note && hit.period.note.toLowerCase() !== label.toLowerCase()
        ? ' («' + hit.period.note + '»)' : '';
      if (ill) {
        add('illness-injury', 'Il ' + hit.date + ' è segnato come ' + label.toLowerCase() + note + ': la proposta vi mette ' + hit.what + '.');
      } else {
        add('special-day', 'Il ' + hit.date + ' è una giornata speciale — ' + label + note + ': la proposta vi mette ' + hit.what + '.');
      }
    });
  }
  return out;
}

/* Riga leggibile per la scheda: dice cosa contiene la proposta, non la loda. */
function summary(proposal) {
  if (!proposal || DOMAINS.indexOf(proposal.kind) < 0) return '';
  if (proposal.kind === 'nutrition') {
    const items = proposal.meals.reduce(function (total, meal) { return total + meal.items.length; }, 0);
    const parts = [proposal.meals.length + ' pasti', items + ' alimenti', 'carico ' + proposal.load];
    if (Array.isArray(proposal.foods) && proposal.foods.length) parts.push('+' + proposal.foods.length + ' alimenti nuovi');
    if (proposal.assignDay !== null && proposal.assignDay !== undefined) parts.push('giorno ' + (Number(proposal.assignDay) + 1));
    if (proposal.asPreset) parts.push('predefinito del carico');
    return parts.join(' · ');
  }
  const minutes = proposal.sessions.reduce(function (total, session) { return total + session.minutes; }, 0);
  return proposal.sessions.length + ' sedute · ' + minutes + ' minuti';
}

/* Data della settimana corrente per un giorno 0–6. Se il giorno è già passato
   si propone la settimana dopo: un piano non si scrive nel passato. */
function weekStart(today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ''))) return '';
  const base = new Date(String(today) + 'T00:00:00Z');
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCDate(base.getUTCDate() - ((base.getUTCDay() + 6) % 7));
  return base.toISOString().slice(0, 10);
}

function dateForDay(today, day) {
  const start = weekStart(today);
  if (!start) return '';
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + (Number(day) || 0));
  let iso = date.toISOString().slice(0, 10);
  if (iso < String(today)) {
    date.setUTCDate(date.getUTCDate() + 7);
    iso = date.toISOString().slice(0, 10);
  }
  return iso;
}

function defaultId(prefix) {
  return String(prefix || 'row') + '_' + Math.random().toString(16).slice(2, 14);
}

/* L'unico punto in cui una proposta diventa piano. Mutazione dei dati e
   descrizione di ciò che è stato scritto: il chiamante salva, e se il salvataggio
   non riesce riporta l'archivio com'era (la rotta lo fa con una copia).
   - nutrizione: uno schema nuovo, assegnato a un giorno se richiesto, e
     predefinito del carico se la proposta lo chiede;
   - allenamento: un evento per seduta nella settimana corrente (o la prossima,
     per i giorni già passati) e il carico del giorno aggiornato, così la dieta
     automatica segue. */
function applyProposal(state, proposal, options) {
  const opts = options || {};
  const athleteId = String(opts.athleteId || '');
  const athlete = (Array.isArray(state && state.athletes) ? state.athletes : [])
    .find(function (row) { return row && row.id === athleteId; }) || null;
  if (!athlete) return { error: 'atleta non trovato' };
  if (!proposal || DOMAINS.indexOf(String(proposal.kind || '')) < 0) return { error: 'proposta non valida' };
  const maker = typeof opts.idFor === 'function' ? opts.idFor : defaultId;
  const stamp = Number(opts.at) || 0;
  const by = String(opts.by || '');

  if (proposal.kind === 'nutrition') {
    if (!Array.isArray(state.schemes)) state.schemes = [];
    /* «Modificare» e «creare» sono la stessa strada: se la persona ha scelto
       uno schema esistente, i pasti della proposta lo riscrivono (stesso id,
       così i giorni che lo usano restano agganciati); altrimenti nasce uno
       schema nuovo. */
    const replaceId = String(opts.replaceSchemeId || '');
    const target = replaceId
      ? state.schemes.find(function (scheme) { return scheme && scheme.id === replaceId; }) || null
      : null;
    if (replaceId && !target) return { error: 'lo schema da modificare non esiste più: ricarica la scheda' };
    const schemeId = target ? target.id : maker('scheme');
    /* Alimenti nuovi: si controlla prima che resti qualcosa da applicare, poi
       si creano in libreria e i pasti puntano agli identificativi veri. Se non
       resta nessun alimento la proposta non si applica e l'archivio non cambia. */
    const providedFoods = Array.isArray(proposal.foods) ? proposal.foods : [];
    const wantedMeals = proposal.meals.map(function (meal) {
      return {
        name: meal.name,
        items: meal.items.map(function (item) {
          return { foodId: String(item.foodId || ''), grams: item.grams };
        }).filter(function (item) {
          return item.foodId && (item.foodId.indexOf('new:') !== 0 ||
            providedFoods.some(function (food) { return food.key === item.foodId.slice(4); }));
        })
      };
    }).filter(function (meal) { return meal.items.length; });
    if (!wantedMeals.length) return { error: 'la proposta non contiene alimenti applicabili' };
    if (!Array.isArray(state.foods)) state.foods = [];
    const createdFoods = [];
    const foodIdByKey = {};
    providedFoods.forEach(function (food) {
      const foodId = maker('food');
      state.foods.push({
        id: foodId,
        name: food.name,
        category: food.category || 'Altro',
        unit: food.unit === 'ml' ? 'ml' : 'g',
        kcal: food.kcal,
        p: food.p,
        c: food.c,
        fat: food.fat,
        source: 'ai',
        verified: false,
        createdAt: stamp,
        createdBy: by
      });
      foodIdByKey[food.key] = foodId;
      createdFoods.push({ id: foodId, name: food.name, kcal: food.kcal });
    });
    const meals = wantedMeals.map(function (meal) {
      return {
        name: meal.name,
        items: meal.items.map(function (item) {
          const resolved = item.foodId.indexOf('new:') === 0 ? foodIdByKey[item.foodId.slice(4)] : item.foodId;
          return resolved ? { foodId: resolved, grams: item.grams } : null;
        }).filter(Boolean)
      };
    }).filter(function (meal) { return meal.items.length; });
    if (!meals.length) return { error: 'la proposta non contiene alimenti applicabili' };
    const wantedLoad = load(proposal.load) || 'moderato';
    if (target) {
      target.meals = meals;
      target.load = wantedLoad;
      target.name = text(proposal.title, 120) || target.name || 'Piano modificato';
      target.updatedAt = stamp;
      target.updatedBy = by;
      target.source = target.source || 'ai';
    } else {
      state.schemes.push({
        id: schemeId,
        name: text(proposal.title, 120) || 'Piano proposto',
        load: wantedLoad,
        meals: meals,
        source: 'ai',
        createdAt: stamp,
        createdBy: by
      });
    }
    const day = dayIndex(proposal.assignDay);
    if (day !== null) {
      if (!Array.isArray(athlete.week)) athlete.week = [null, null, null, null, null, null, null];
      /* La dieta del giorno è nutrizione: si scrive. Il carico di quel giorno è
         allenamento e resta quello del coach: applicare una dieta non lo cambia. */
      athlete.week[day] = schemeId;
    }
    if (proposal.asPreset) {
      if (!state.nutritionPresets || typeof state.nutritionPresets !== 'object') state.nutritionPresets = {};
      state.nutritionPresets[wantedLoad] = schemeId;
    }
    return { kind: 'nutrition', athleteId: athlete.id, schemeId: schemeId, replaced: !!target, day: day, preset: !!proposal.asPreset, foods: createdFoods };
  }

  const today = String(opts.today || '');
  if (!weekStart(today)) return { error: 'data di oggi non disponibile' };
  if (!state.calendar || typeof state.calendar !== 'object') state.calendar = { events: [] };
  if (!Array.isArray(state.calendar.events)) state.calendar.events = [];
  const events = proposal.sessions.map(function (session) {
    const eventId = maker('ev');
    const date = dateForDay(today, session.day);
    state.calendar.events.push({
      id: eventId,
      title: session.title,
      type: 'allenamento',
      startDate: date,
      allDay: true,
      athleteIds: [athlete.id],
      minutes: session.minutes,
      load: session.load,
      note: session.note,
      source: 'ai',
      createdAt: stamp,
      createdBy: by
    });
    if (!Array.isArray(athlete.dayLoad)) athlete.dayLoad = [];
    athlete.dayLoad[session.day] = session.load;
    return { id: eventId, date: date, day: session.day };
  });
  return { kind: 'training', athleteId: athlete.id, events: events };
}

/* L'elenco che il client vede: niente chiavi, niente campi interni. */
function publicRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    athleteId: row.athleteId,
    status: row.status,
    createdAt: row.createdAt || null,
    decidedAt: row.decidedAt || null,
    summary: row.summary || '',
    unknown: Number(row.unknown) || 0,
    brief: row.brief || '',
    note: row.payload && row.payload.note ? row.payload.note : '',
    payload: row.payload || null,
    conflicts: Array.isArray(row.conflicts) ? row.conflicts.slice(0, 12) : [],
    source: row.source || null
  };
}

module.exports = {
  PROMPT_VERSION: PROMPT_VERSION,
  DOMAINS: DOMAINS,
  DAYS: DAYS,
  MAX_SAVED: MAX_SAVED,
  MAX_NEW_FOODS: MAX_NEW_FOODS,
  SPORTS: SPORTS,
  MEAL_PROMPT_VERSION: MEAL_PROMPT_VERSION,
  MEAL_MAX_ITEMS: MEAL_MAX_ITEMS,
  MEAL_MAX_GRAMS: MEAL_MAX_GRAMS,
  MEAL_MAX_IMAGE_CHARS: MEAL_MAX_IMAGE_CHARS,
  SESSION_PROMPT_VERSION: SESSION_PROMPT_VERSION,
  SESSION_FIELDS: SESSION_FIELDS,
  SESSION_MAX_READING: SESSION_MAX_READING,
  SESSION_MAX_QUESTION: SESSION_MAX_QUESTION,
  SESSION_QUESTION_COUNT: SESSION_QUESTION_COUNT,
  RECIPE_PROMPT_VERSION: RECIPE_PROMPT_VERSION,
  RECIPE_MAX_INGREDIENTS: RECIPE_MAX_INGREDIENTS,
  RECIPE_MAX_STEPS: RECIPE_MAX_STEPS,
  RECIPE_MAX_SERVINGS: RECIPE_MAX_SERVINGS,
  config: config,
  domainsFor: domainsFor,
  allowed: allowed,
  buildContext: buildContext,
  buildMessages: buildMessages,
  buildMealContext: buildMealContext,
  buildMealMessages: buildMealMessages,
  buildRecipeMessages: buildRecipeMessages,
  buildSessionContext: buildSessionContext,
  buildSessionMessages: buildSessionMessages,
  parseProposal: parseProposal,
  parseMealEstimate: parseMealEstimate,
  parseRecipeProposal: parseRecipeProposal,
  parseSessionReading: parseSessionReading,
  proposalConflicts: proposalConflicts,
  CONFLICT_LIMIT: CONFLICT_LIMIT,
  summary: summary,
  weekStart: weekStart,
  dateForDay: dateForDay,
  applyProposal: applyProposal,
  publicRow: publicRow
};
