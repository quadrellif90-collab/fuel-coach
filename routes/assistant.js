'use strict';

/* API/MCP per assistenti e partner e gestione degli accessi.
   - `/api/mcp` è il server MCP (JSON-RPC 2.0 su HTTP POST): si autentica con
     `Authorization: Bearer <token>` e vede solo i dati dell'atleta a cui
     l'accesso appartiene, dentro gli scope concessi.
   - Le letture rispondono subito; le scritture sono **richieste** che entrano
     nel diario, nelle ricette, nel piano o nel piano gara solo dopo la conferma
     dell'atleta nell'app. Ogni richiesta e ogni scrittura applicata porta nel registro il
     nome dell'accesso che l'ha chiesta.
   - L'atleta crea e revoca gli accessi da `/api/assistant/...`; il token
     completo si vede una sola volta, in archivio resta la sua impronta. */

const crypto = require('node:crypto');
const assistant = require('../assistant.js');
const mcpOAuth = require('../mcp-oauth.js');
const calendarBook = require('../calendar.js');
const cycleBook = require('../cycle.js');
const healthBook = require('../health.js');
const ingestBook = require('../ingest.js');
const idempotencyBook = require('../idempotency.js');
const nutritionBook = require('../nutrition.js');
const privacyBook = require('../privacy.js');
const productBook = require('../product.js');
const recipeBook = require('../recipes.js');

const PROTOCOL_VERSION = '2025-06-18';
const DAYS_FULL = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
const LOAD_LABELS = { riposo: 'Riposo', leggero: 'Leggero', moderato: 'Moderato', intenso: 'Intenso', molto: 'Molto', gara: 'Gara' };

function list(value) { return Array.isArray(value) ? value : []; }

function athleteOf(ctx, id) {
  const wanted = String(id || '');
  return list(ctx.state && ctx.state.athletes).find(function (a) {
    return a && String(a.id || '') === wanted;
  }) || null;
}

function visibleRecipesFor(athlete, state) {
  return list(state && state.recipes).filter(function (r) {
    if (!r) return false;
    if (r.visibility === 'private') return r.ownerId === athlete.id;
    return true;
  });
}

function dayIndexFor(date) {
  const parsed = new Date(String(date || '') + 'T12:00:00Z');
  if (isNaN(parsed.getTime())) return 0;
  return (parsed.getUTCDay() + 6) % 7;
}

function diaryEntryView(entry) {
  return {
    id: String(entry.id || ''),
    date: String(entry.date || ''),
    meal: String(entry.meal || ''),
    foodName: String(entry.foodName || ''),
    grams: entry.grams == null ? null : Number(entry.grams),
    kcal: Number(entry.kcal) || 0,
    p: Number(entry.p) || 0,
    c: Number(entry.c) || 0,
    fat: Number(entry.fat) || 0,
    source: String(entry.source || ''),
    loggedAt: Number(entry.loggedAt) || 0
  };
}

function recipeView(recipe) {
  return {
    id: String(recipe.id || ''),
    name: String(recipe.name || ''),
    meal: String(recipe.meal || ''),
    description: String(recipe.description || ''),
    ingredients: list(recipe.ingredients),
    instructions: String(recipe.instructions || ''),
    servings: Number(recipe.servings) || 1,
    macros: recipe.macros && typeof recipe.macros === 'object' ? recipe.macros : {},
    visibility: String(recipe.visibility || 'shared'),
    tags: list(recipe.tags)
  };
}

const RACE_FIELD_LABELS = {
  title: 'Titolo',
  date: 'Data',
  start: 'Partenza',
  before: 'Prima della partenza',
  recovery: 'Recupero',
  note: 'Indicazioni',
  nutritionNote: 'Nota nutrizionale',
  rows: 'Rifornimenti'
};

function raceRowsView(rows) {
  return list(rows).map(function (row) {
    return {
      minute: Number(row && row.minute) || 0,
      product: String(row && row.product || ''),
      carbs: Number(row && row.carbs) || 0,
      fluid: Number(row && row.fluid) || 0,
      place: String(row && row.place || '')
    };
  });
}

/* I valori del piano gara nella stessa forma del salvataggio pulito: due piani
   sono uguali se hanno gli stessi valori, non se hanno la stessa data di update. */
function raceValuesOf(plan) {
  const source = plan && typeof plan === 'object' ? plan : {};
  return {
    title: String(source.title || ''),
    date: String(source.date || ''),
    start: String(source.start || ''),
    rows: raceRowsView(source.rows),
    before: String(source.before || ''),
    recovery: String(source.recovery || ''),
    note: String(source.note || ''),
    nutritionNote: String(source.nutritionNote || ''),
    priority: productBook.racePriority(source.priority)
  };
}

function racePlanView(plan) {
  const source = plan && typeof plan === 'object' ? plan : {};
  const values = raceValuesOf(source);
  return {
    id: String(source.id || ''),
    title: values.title,
    date: values.date,
    start: values.start,
    rows: values.rows,
    before: values.before,
    recovery: values.recovery,
    note: values.note,
    nutritionNote: values.nutritionNote,
    priority: values.priority,
    version: Number(source.version) || 0,
    status: 'approved',
    approvedBy: String(source.approvedBy || ''),
    approvedAt: Number(source.approvedAt) || 0,
    updatedAt: Number(source.updatedAt) || 0
  };
}

/* Solo i piani approvati dell'atleta dell'accesso: le bozze e i piani di altri
   atleti restano fuori. Senza id né data si sceglie il prossimo in calendario
   (da oggi in avanti), altrimenti l'ultimo per data. */
function approvedRacePlansFor(athlete) {
  return list(athlete && athlete.raceStrategies).filter(function (row) {
    return row && row.id && row.status === 'approved';
  });
}

function pickApprovedRacePlan(athlete, input, today) {
  const source = input && typeof input === 'object' ? input : {};
  const rows = approvedRacePlansFor(athlete);
  const wantedId = String(source.id || '');
  if (wantedId) {
    return rows.find(function (row) { return String(row.id) === wantedId; }) || null;
  }
  const wantedDate = String(source.date || '');
  if (wantedDate) {
    return rows.filter(function (row) { return String(row.date || '') === wantedDate; })
      .sort(function (a, b) {
        return (Number(b.version) || 0) - (Number(a.version) || 0) ||
          (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
      })[0] || null;
  }
  const day = productBook.isDate(String(today || '')) ? String(today) : '';
  const upcoming = rows.filter(function (row) {
    return day && String(row.date || '') >= day;
  }).sort(function (a, b) {
    return String(a.date || '').localeCompare(String(b.date || '')) ||
      (Number(b.version) || 0) - (Number(a.version) || 0);
  });
  if (upcoming.length) return upcoming[0];
  return rows.slice().sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || '')) ||
      (Number(b.version) || 0) - (Number(a.version) || 0);
  })[0] || null;
}

function clipText(value, max) {
  const text = String(value == null ? '' : value);
  const limit = Number(max) > 0 ? Number(max) : 300;
  return text.length > limit ? text.slice(0, limit - 1) + '…' : text;
}

function raceRowsSummary(rows) {
  const items = raceRowsView(rows);
  if (!items.length) return 'nessun rifornimento';
  return items.map(function (row) {
    return '+' + row.minute + '′ ' + (row.product || 'Rifornimento');
  }).join(' · ');
}

/* Cosa cambia rispetto al piano approvato: solo i campi diversi, con il valore
   di prima e quello che la conferma applicherà. */
function racePlanChanges(previous, next) {
  const before = raceValuesOf(previous);
  const after = raceValuesOf(next);
  const changes = [];
  ['title', 'date', 'start', 'before', 'recovery', 'note', 'nutritionNote'].forEach(function (field) {
    if (before[field] === after[field]) return;
    changes.push({
      field: field,
      label: RACE_FIELD_LABELS[field],
      from: before[field] ? clipText(before[field], 300) : '—',
      to: after[field] ? clipText(after[field], 300) : '—'
    });
  });
  if (JSON.stringify(before.rows) !== JSON.stringify(after.rows)) {
    changes.push({
      field: 'rows',
      label: RACE_FIELD_LABELS.rows,
      from: clipText(raceRowsSummary(before.rows), 300),
      to: clipText(raceRowsSummary(after.rows), 300)
    });
  }
  return changes;
}

const IDEMPOTENCY_ARG = {
  type: 'string',
  maxLength: idempotencyBook.MAX_KEY_LENGTH,
  description: 'Chiave di idempotenza facoltativa (fino a ' + idempotencyBook.MAX_KEY_LENGTH + ' caratteri): un ritentativo con la stessa chiave non crea una seconda richiesta'
};

const TOOLS = [
  {
    name: 'get_plan',
    scope: 'plan:read',
    description: 'Legge il piano di allenamento e nutrizionale di oggi e della settimana dell’atleta: carico, schema e modalità. Non vede altri atleti.',
    inputSchema: {
      type: 'object',
      properties: {
        day: { type: 'integer', minimum: 0, maximum: 6, description: 'Giorno da leggere, 0 = lunedì (facoltativo; senza, oggi)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_diary',
    scope: 'diary:read',
    description: 'Legge il diario alimentare e l’idratazione dell’atleta per una data (AAAA-MM-GG, oggi se manca). Non vede altri atleti.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Data AAAA-MM-GG (facoltativa)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_calendar',
    scope: 'calendar:read',
    description: 'Legge gli eventi del calendario dell’atleta in un intervallo di date (oggi e i prossimi sette giorni se manca): titolo, tipo, data, ora, durata e se la seduta è segnata come fatta. Non vede gli eventi di altri atleti, gli allenamenti sincronizzati di altre persone né dati di salute.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Data iniziale AAAA-MM-GG (facoltativa; senza, oggi)' },
        to: { type: 'string', description: 'Data finale AAAA-MM-GG (facoltativa; senza, sette giorni dopo l’inizio)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_checkins',
    scope: 'checkin:read',
    description: 'Legge i check-in dell’atleta in un intervallo di date (gli ultimi quattordici giorni se manca): data, peso, sonno, energia, frequenza a riposo, HRV e dolori. Non vede i check-in di altri atleti, gli esami del sangue né le visite.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Data iniziale AAAA-MM-GG (facoltativa; senza, tredici giorni prima della data finale o di oggi)' },
        to: { type: 'string', description: 'Data finale AAAA-MM-GG (facoltativa; senza, oggi)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_activities',
    scope: 'activities:read',
    description: 'Legge le ultime attività dell’atleta in un intervallo di date (gli ultimi trenta giorni se manca): data, tipo, durata in minuti, carico e fonte. Non vede le attività di altri atleti, i file GPX né gli allegati, e non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Data iniziale AAAA-MM-GG (facoltativa; senza, ventinove giorni prima della data finale o di oggi)' },
        to: { type: 'string', description: 'Data finale AAAA-MM-GG (facoltativa; senza, oggi)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_tests',
    scope: 'tests:read',
    description: 'Legge i test dell’atleta (bioimpedenziometria e test di endurance) in un intervallo di date (gli ultimi centottanta giorni se manca): data, tipo e valori principali. Non vede i test di altri atleti, né referti, allegati o note, e non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Data iniziale AAAA-MM-GG (facoltativa; senza, centosettantanove giorni prima della data finale o di oggi)' },
        to: { type: 'string', description: 'Data finale AAAA-MM-GG (facoltativa; senza, oggi)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_shopping_list',
    scope: 'shopping:read',
    description: 'Legge la lista della spesa dell’atleta in una settimana (quella corrente se manca): nome, quantità, unità, reparto e se è già comprato. Non vede la lista di altri atleti, le note, i prezzi né i dati di salute, e non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        week: { type: 'string', description: 'Un giorno della settimana AAAA-MM-GG (facoltativa; senza, quella corrente)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'list_recipes',
    scope: 'recipes:read',
    description: 'Elenca le ricette visibili all’atleta: il catalogo condiviso e le sue ricette personali. Non vede le ricette private di altri atleti.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Testo da cercare nel nome (facoltativo)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_race_plan',
    scope: 'race:read',
    description: 'Legge il piano gara approvato dell’atleta: titolo, data, partenza, rifornimenti e indicazioni. Non vede i piani in bozza né quelli di altri atleti.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Identificativo del piano gara (facoltativo)' },
        date: { type: 'string', description: 'Data del piano gara AAAA-MM-GG (facoltativa)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'get_recovery',
    scope: 'recovery:read',
    description: 'Legge sonno, HRV, frequenza a riposo, prontezza e dati del ciclo dell’atleta in un intervallo di date (gli ultimi trenta giorni se manca). Richiede il consenso ai dati di salute dell’atleta: senza, risponde con un errore chiaro. Non vede i dati di altri atleti, le note, gli esami del sangue né le visite, e non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Data iniziale AAAA-MM-GG (facoltativa; senza, ventinove giorni prima della data finale o di oggi)' },
        to: { type: 'string', description: 'Data finale AAAA-MM-GG (facoltativa; senza, oggi)' }
      },
      additionalProperties: false
    }
  },
  {
    name: 'request_diary_entry',
    scope: 'diary:write',
    description: 'Chiede di aggiungere una voce al diario dell’atleta. La voce entra solo dopo la conferma nell’app: senza conferma non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'Data AAAA-MM-GG (oggi se manca)' },
        meal: { type: 'string', description: 'Colazione, Pranzo, Cena, Spuntino o Merenda' },
        foodName: { type: 'string', description: 'Nome dell’alimento' },
        grams: { type: 'number', description: 'Grammi (facoltativo)' },
        kcal: { type: 'number', description: 'Calorie della porzione' },
        p: { type: 'number', description: 'Proteine in grammi (facoltativo)' },
        c: { type: 'number', description: 'Carboidrati in grammi (facoltativo)' },
        fat: { type: 'number', description: 'Grassi in grammi (facoltativo)' },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      required: ['foodName', 'kcal'],
      additionalProperties: false
    }
  },
  {
    name: 'request_recipe',
    scope: 'recipes:write',
    description: 'Chiede di creare una ricetta personale dell’atleta. La ricetta entra solo dopo la conferma nell’app: senza conferma non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        meal: { type: 'string' },
        description: { type: 'string' },
        ingredients: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              foodId: { type: 'string' },
              name: { type: 'string' },
              grams: { type: 'number' },
              kcal: { type: 'number' },
              p: { type: 'number' },
              c: { type: 'number' },
              fat: { type: 'number' }
            }
          }
        },
        instructions: { type: 'string' },
        servings: { type: 'number' },
        prepMinutes: { type: 'number' },
        tags: { type: 'array', items: { type: 'string' } },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      required: ['name', 'ingredients'],
      additionalProperties: false
    }
  },
  {
    name: 'request_plan_change',
    scope: 'plan:write',
    description: 'Chiede di cambiare il carico di un giorno del piano dell’atleta. Il cambio entra solo dopo la conferma nell’app: senza conferma non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        day: { type: 'integer', minimum: 0, maximum: 6, description: 'Giorno della settimana, 0 = lunedì' },
        load: { type: 'string', enum: nutritionBook.LOADS, description: 'Carico del giorno' },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      required: ['day', 'load'],
      additionalProperties: false
    }
  },
  {
    name: 'request_race_change',
    scope: 'race:write',
    description: 'Chiede di modificare il piano gara approvato dell’atleta: titolo, data, partenza, rifornimenti o note. Il cambio entra solo dopo la conferma nell’app: senza conferma non scrive niente.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Identificativo del piano gara approvato da cambiare (facoltativo; senza, il prossimo approvato)' },
        title: { type: 'string', description: 'Nuovo titolo' },
        date: { type: 'string', description: 'Nuova data AAAA-MM-GG' },
        start: { type: 'string', description: 'Nuova ora di partenza HH:MM' },
        rows: {
          type: 'array',
          description: 'Nuovi rifornimenti in ordine di minuto',
          items: {
            type: 'object',
            properties: {
              minute: { type: 'number', description: 'Minuti dalla partenza' },
              product: { type: 'string', description: 'Prodotto' },
              carbs: { type: 'number', description: 'Carboidrati in grammi' },
              fluid: { type: 'number', description: 'Liquidi in ml' },
              place: { type: 'string', description: 'Dove si porta (facoltativo)' }
            },
            required: ['minute', 'product', 'carbs', 'fluid']
          }
        },
        before: { type: 'string', description: 'Prima della partenza' },
        recovery: { type: 'string', description: 'Recupero' },
        note: { type: 'string', description: 'Indicazioni concordate' },
        nutritionNote: { type: 'string', description: 'Nota nutrizionale' },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      additionalProperties: false
    }
  },
  {
    name: 'request_calendar_event',
    scope: 'calendar:write',
    description: 'Chiede di aggiungere al calendario dell’atleta una seduta o un impegno per quell’atleta: titolo, tipo, data, ora e durata in minuti. L’evento entra solo dopo la conferma nell’app: senza conferma il calendario non cambia.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Titolo della seduta o dell’impegno' },
        type: { type: 'string', enum: calendarBook.TYPES.map(function (t) { return t.key; }), description: 'Tipo di evento (facoltativo; senza, allenamento)' },
        date: { type: 'string', description: 'Data AAAA-MM-GG' },
        time: { type: 'string', description: 'Ora di inizio HH:MM (facoltativa; senza, 08:00)' },
        minutes: { type: 'number', description: 'Durata in minuti (facoltativa)' },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      required: ['title', 'date'],
      additionalProperties: false
    }
  },
  {
    name: 'request_calendar_done',
    scope: 'calendar:write',
    description: 'Chiede di segnare come fatta una seduta del calendario dell’atleta, per identificativo e data oppure per data, ora e titolo. La seduta si segna come fatta solo dopo la conferma nell’app: senza conferma resta da fare.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Identificativo dell’evento (facoltativo; con la data sceglie la seduta)' },
        date: { type: 'string', description: 'Data dell’occorrenza AAAA-MM-GG' },
        time: { type: 'string', description: 'Ora di inizio HH:MM (serve senza identificativo)' },
        title: { type: 'string', description: 'Titolo della seduta (serve senza identificativo)' },
        idempotencyKey: IDEMPOTENCY_ARG
      },
      required: ['date'],
      additionalProperties: false
    }
  },
  {
    name: 'list_requests',
    scope: '',
    description: 'Elenca le richieste di scrittura inviate con questo accesso e il loro esito (in attesa, confermata, rifiutata, ritirata).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }
  }
];

function toolsFor(access) {
  return TOOLS.filter(function (tool) {
    return !tool.scope || assistant.scopeAllows(access, tool.scope);
  }).map(function (tool) {
    return { name: tool.name, description: tool.description, inputSchema: tool.inputSchema };
  });
}

function toolByName(name) {
  return TOOLS.find(function (tool) { return tool.name === name; }) || null;
}

/* L'anteprima di una richiesta in attesa: sono esattamente i valori che la
   conferma applicherà. Per il piano il carico «prima» si legge dallo stato
   attuale dell'atleta, come fa la conferma. */
function previewOf(ctx, athlete, request) {
  if (!request) return null;
  const payload = request.payload && typeof request.payload === 'object' ? request.payload : {};
  if (request.kind === 'diary') {
    return {
      kind: 'diary',
      date: String(payload.date || ''),
      meal: String(payload.meal || ''),
      foodName: String(payload.foodName || ''),
      grams: payload.grams == null ? null : Number(payload.grams),
      kcal: Number(payload.kcal) || 0,
      p: Number(payload.p) || 0,
      c: Number(payload.c) || 0,
      fat: Number(payload.fat) || 0
    };
  }
  if (request.kind === 'recipe') {
    return {
      kind: 'recipe',
      name: String(payload.name || ''),
      meal: String(payload.meal || ''),
      servings: Number(payload.servings) || 1,
      ingredients: list(payload.ingredients).map(function (ing) {
        return {
          foodId: String(ing && ing.foodId || ''),
          name: String(ing && ing.name || ''),
          grams: Number(ing && ing.grams) || 0,
          kcal: Number(ing && ing.kcal) || 0,
          p: Number(ing && ing.p) || 0,
          c: Number(ing && ing.c) || 0,
          fat: Number(ing && ing.fat) || 0
        };
      })
    };
  }
  if (request.kind === 'plan') {
    const index = Number(payload.index);
    const loads = nutritionBook.dayLoads(athlete, ctx.state.schemes);
    return {
      kind: 'plan',
      index: index,
      day: DAYS_FULL[index] || '',
      from: loads[index] || 'riposo',
      to: String(payload.load || '')
    };
  }
  if (request.kind === 'race') {
    const before = raceValuesOf(payload.previous);
    const after = raceValuesOf(payload.plan);
    return {
      kind: 'race',
      raceId: String(payload.raceId || ''),
      title: after.title,
      date: after.date,
      start: after.start,
      rows: after.rows,
      version: Number(payload.version) || 0,
      changes: racePlanChanges(before, after)
    };
  }
  if (request.kind === 'calendar') {
    return {
      kind: 'calendar',
      title: String(payload.title || ''),
      type: String(payload.type || 'allenamento'),
      date: String(payload.date || ''),
      time: String(payload.time || ''),
      minutes: Number(payload.minutes) || 0
    };
  }
  if (request.kind === 'calendar-done') {
    return {
      kind: 'calendar-done',
      eventId: String(payload.eventId || ''),
      title: String(payload.title || ''),
      date: String(payload.date || ''),
      time: String(payload.time || '')
    };
  }
  return null;
}

function withPreview(ctx, athlete, request) {
  return Object.assign({}, request, { preview: previewOf(ctx, athlete, request) });
}

/* Tetti per accesso: chiamate MCP al minuto e al giorno (in memoria, senza
   toccare l'archivio) e richieste di scrittura in attesa (contate
   nell'archivio). Oltre un tetto la chiamata respinta non consuma niente e
   non tocca l'archivio; il tetto giornaliero si rinnova alla mezzanotte
   italiana. */
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = assistant.MCP_PER_MINUTE;
const PRODUCT_TIMEZONE = 'Europe/Rome';
const mcpHits = new Map();
let romeClockFormat = null;
let romeOffsetFormat = null;

function romeClock(at) {
  try {
    if (!romeClockFormat) {
      romeClockFormat = new Intl.DateTimeFormat('en-US', {
        timeZone: PRODUCT_TIMEZONE, hourCycle: 'h23',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    }
    const out = {};
    romeClockFormat.formatToParts(new Date(at)).forEach(function (part) {
      if (part && part.type !== 'literal') out[part.type] = part.value;
    });
    const clock = {
      year: Number(out.year), month: Number(out.month), day: Number(out.day),
      hour: Number(out.hour), minute: Number(out.minute), second: Number(out.second)
    };
    return Object.keys(clock).every(function (key) { return Number.isFinite(clock[key]); }) ? clock : null;
  } catch (e) { return null; }
}

function romeOffset(at) {
  try {
    if (!romeOffsetFormat) {
      romeOffsetFormat = new Intl.DateTimeFormat('en-US', {
        timeZone: PRODUCT_TIMEZONE, timeZoneName: 'shortOffset', hour: '2-digit'
      });
    }
    const parts = romeOffsetFormat.formatToParts(new Date(at));
    const zone = parts.find(function (part) { return part && part.type === 'timeZoneName'; });
    const match = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(String(zone && zone.value || ''));
    if (match) {
      const sign = match[1] === '-' ? -1 : 1;
      return sign * ((Number(match[2]) || 0) * 60 + (Number(match[3]) || 0)) * 60000;
    }
  } catch (e) { /* ripiego sotto */ }
  const clock = romeClock(at);
  if (!clock) return 0;
  const asUtc = Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);
  const diff = asUtc - Math.floor(Number(at) / 1000) * 1000;
  return Number.isFinite(diff) ? diff : 0;
}

/* Mezzanotte italiana: inizio del giorno per il tetto giornaliero e prossima
   mezzanotte per il Retry-After. */
function romeMidnight(at, days) {
  const clock = romeClock(at);
  if (!clock) return at + (Number(days) || 0) * 24 * 60 * 60 * 1000;
  const wall = Date.UTC(clock.year, clock.month - 1, clock.day + (Number(days) || 0), 0, 0, 0);
  const guess = wall - romeOffset(at);
  const adjusted = wall - romeOffset(guess);
  if (adjusted === guess) return guess;
  return wall - romeOffset(adjusted);
}

function romeDate(at) {
  const clock = romeClock(at);
  if (!clock) return new Date(at).toISOString().slice(0, 10);
  return clock.year + '-' + String(clock.month).padStart(2, '0') + '-' + String(clock.day).padStart(2, '0');
}

function minuteRows(rows, at) {
  return rows.filter(function (row) {
    return row && at - Number(row.at || 0) < RATE_WINDOW_MS;
  });
}

function rateRows(accessId, now) {
  const key = String(accessId || '');
  const dayStart = romeMidnight(now, 0);
  const rows = (mcpHits.get(key) || []).filter(function (row) {
    return row && Number(row.at || 0) >= dayStart;
  });
  if (rows.length) mcpHits.set(key, rows);
  else mcpHits.delete(key);
  return rows;
}

function dailyLimitFor(access) {
  const limit = assistant.cleanDailyLimit(access && typeof access === 'object' ? access.dailyLimit : undefined);
  return limit || assistant.DEFAULT_DAILY_LIMIT;
}

function rateStatus(access, now) {
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const key = String(access && access.id || '');
  const dailyLimit = dailyLimitFor(access);
  const rows = rateRows(key, at);
  const minute = minuteRows(rows, at);
  const used = minute.length;
  const remaining = Math.max(0, RATE_MAX - used);
  const retryAfter = remaining > 0 ? 0 : Math.max(1, Math.ceil((Number(minute[0] && minute[0].at || at) + RATE_WINDOW_MS - at) / 1000));
  const dailyUsed = rows.length;
  const dailyRemaining = Math.max(0, dailyLimit - dailyUsed);
  const dailyRetryAfter = dailyRemaining > 0 ? 0 : Math.max(1, Math.ceil((romeMidnight(at, 1) - at) / 1000));
  return {
    limit: RATE_MAX, used: used, remaining: remaining, retryAfter: retryAfter,
    dailyLimit: dailyLimit, dailyUsed: dailyUsed, dailyRemaining: dailyRemaining, dailyRetryAfter: dailyRetryAfter
  };
}

function rateTake(access, now) {
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const key = String(access && access.id || '');
  const dailyLimit = dailyLimitFor(access);
  const rows = rateRows(key, at);
  const minute = minuteRows(rows, at);
  if (minute.length >= RATE_MAX) {
    const retryAfter = Math.max(1, Math.ceil((Number(minute[0] && minute[0].at || at) + RATE_WINDOW_MS - at) / 1000));
    return { ok: false, cap: 'minute', limit: RATE_MAX, used: minute.length, remaining: 0, retryAfter: retryAfter };
  }
  if (rows.length >= dailyLimit) {
    const retryAfter = Math.max(1, Math.ceil((romeMidnight(at, 1) - at) / 1000));
    return { ok: false, cap: 'day', limit: dailyLimit, used: rows.length, remaining: 0, retryAfter: retryAfter };
  }
  const hit = { at: at, id: 'mh_' + crypto.randomBytes(4).toString('hex') };
  rows.push(hit);
  mcpHits.set(key, rows);
  if (mcpHits.size > 500) {
    const dayStart = romeMidnight(at, 0);
    mcpHits.forEach(function (list, key) {
      const fresh = list.filter(function (row) { return row && Number(row.at || 0) >= dayStart; });
      if (fresh.length) mcpHits.set(key, fresh);
      else mcpHits.delete(key);
    });
  }
  const used = minute.length + 1;
  return {
    ok: true, limit: RATE_MAX, used: used,
    remaining: Math.max(0, RATE_MAX - used), retryAfter: 0,
    dailyLimit: dailyLimit, dailyUsed: rows.length,
    dailyRemaining: Math.max(0, dailyLimit - rows.length), dailyRetryAfter: 0,
    hitId: hit.id, at: at
  };
}

function rateRollback(accessId, hitId) {
  if (!hitId) return;
  const key = String(accessId || '');
  const rows = (mcpHits.get(key) || []).filter(function (row) { return row && row.id !== hitId; });
  if (rows.length) mcpHits.set(key, rows);
  else mcpHits.delete(key);
}

function accessWithLimits(ctx, athlete, access) {
  const rate = rateStatus(access, Date.now());
  const pending = assistant.pendingCountForAccess(ctx.state, access.id);
  const pendingLimit = assistant.cleanPendingLimit(access.pendingLimit) || assistant.DEFAULT_PENDING_LIMIT;
  const outcomes = assistant.requestOutcomesForAccess(ctx.state, access.id);
  return Object.assign({}, access, {
    rateLimit: rate.limit,
    rateUsed: rate.used,
    rateRemaining: rate.remaining,
    rateRetryAfter: rate.retryAfter,
    dailyLimit: rate.dailyLimit,
    dailyUsed: rate.dailyUsed,
    dailyRemaining: rate.dailyRemaining,
    dailyRetryAfter: rate.dailyRetryAfter,
    pendingLimit: pendingLimit,
    pendingCount: pending,
    pendingRemaining: Math.max(0, pendingLimit - pending),
    outcomes: outcomes
  });
}

function accessesWithLimits(ctx, athlete) {
  return assistant.activeAccessesFor(ctx.state, athlete.id).map(function (row) {
    return accessWithLimits(ctx, athlete, row);
  });
}

async function commit(ctx, undo, entry) {
  const previousTime = ctx.state.updatedAt;
  const previousAudit = Array.isArray(ctx.state.audit) ? ctx.state.audit.slice() : null;
  const item = entry && typeof ctx.auditEntry === 'function' ? ctx.auditEntry(entry) : null;
  if (entry) ctx.state.updatedAt = Date.now();
  if (await ctx.save()) return true;
  if (undo) undo();
  if (previousAudit) ctx.state.audit = previousAudit;
  else delete ctx.state.audit;
  ctx.state.updatedAt = previousTime;
  return false;
}

/* Le scadenze si chiudono prima di leggere o decidere: un accesso scaduto
   non vale più e le sue richieste in attesa si chiudono come alla revoca;
   una richiesta in attesa scade dopo sette giorni. */
async function sweepExpired(ctx) {
  const now = Date.now();
  const swept = assistant.expireAccesses(ctx.state, now);
  if (!swept.changed) return true;
  ctx.state.updatedAt = now;
  return await ctx.save();
}

function noticeRequestText(access, preview) {
  const label = String(access && access.label || 'Assistente');
  let what = 'una modifica';
  if (preview && preview.kind === 'diary') {
    what = 'una voce nel diario: ' + [
      String(preview.foodName || 'Voce'),
      Math.round(Number(preview.kcal) || 0) + ' kcal',
      String(preview.meal || ''),
      String(preview.date || '')
    ].filter(Boolean).join(' · ');
  } else if (preview && preview.kind === 'recipe') {
    const ingredients = list(preview.ingredients).map(function (ing) {
      return String(ing && ing.name || '') + (Number(ing && ing.grams) ? ' ' + Number(ing.grams) + ' g' : '');
    }).filter(Boolean).join(', ').slice(0, 120);
    what = 'una ricetta: «' + String(preview.name || '') + '»' + (ingredients ? ' · ' + ingredients : '');
  } else if (preview && preview.kind === 'plan') {
    what = 'un cambio al piano: ' + String(preview.day || 'giorno') + ' · carico ' +
      (LOAD_LABELS[preview.from] || String(preview.from || 'riposo')) + ' → ' +
      (LOAD_LABELS[preview.to] || String(preview.to || ''));
  } else if (preview && preview.kind === 'race') {
    const changes = list(preview.changes).map(function (row) {
      return String(row.label || row.field || '') + ': ' + String(row.from || '—') + ' → ' + String(row.to || '—');
    }).join('; ').slice(0, 180);
    what = 'un cambio al piano gara: «' + String(preview.title || '') + '» · ' +
      String(preview.date || '') + (preview.start ? ' · ' + String(preview.start) : '') +
      (changes ? ' · ' + changes : '');
  } else if (preview && preview.kind === 'calendar') {
    what = 'una seduta nel calendario: «' + String(preview.title || '') + '» · ' +
      String(preview.date || '') + (preview.time ? ' alle ' + String(preview.time) : '') +
      (Number(preview.minutes) ? ' · ' + Number(preview.minutes) + ' min' : '');
  } else if (preview && preview.kind === 'calendar-done') {
    what = 'una seduta da segnare come fatta: «' + String(preview.title || '') + '» · ' +
      String(preview.date || '') + (preview.time ? ' alle ' + String(preview.time) : '');
  }
  return ('Accesso «' + label + '» chiede ' + what +
    '. Apri Diario → Assistenti esterni per confermare o rifiutare.').slice(0, 400);
}

/* Un avviso per richiesta: si crea una volta sola, con il nome dell'accesso e
   il riepilogo della modifica; un accesso revocato non ne manda di nuovi. */
function notifyAssistantRequest(ctx, athlete, access, request) {
  if (!athlete || !access || !request) return null;
  if (!assistant.isActive(access, Date.now())) return null;
  if (!Array.isArray(ctx.state.notifications)) ctx.state.notifications = [];
  const existing = ctx.state.notifications.find(function (row) {
    return row && row.to === athlete.id && row.kind === 'assistant' && row.meta &&
      String(row.meta.requestId || '') === String(request.id);
  });
  if (existing) return existing;
  const preview = previewOf(ctx, athlete, request);
  const text = noticeRequestText(access, preview);
  return ctx.notify(athlete.id, text, {
    kind: 'assistant',
    requestId: request.id,
    accessId: access.id,
    requester: String(access.label || ''),
    requestKind: request.kind
  });
}

function expiryNoticeText(access, expiresAt, now) {
  const label = String(access && access.label || 'Assistente');
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const days = Math.max(1, Math.ceil((Number(expiresAt) - at) / (24 * 60 * 60 * 1000)));
  const date = new Date(Number(expiresAt)).toLocaleDateString('it-IT');
  const iso = new Date(Number(expiresAt)).toISOString().slice(0, 10);
  return ('L’accesso «' + label + '» scade tra ' + days + ' giorni, il ' + date +
    ' (' + iso + '). Apri Diario → Accessi per assistenti per ruotarlo o crearne uno nuovo.').slice(0, 400);
}

/* Sette giorni prima della scadenza di un accesso nasce un avviso per l'atleta;
   lo stesso accesso non lo ripete e un accesso revocato o ruotato non lo manda. */
function runExpiryReminders(ctx, now) {
  const at = Number(now) > 0 ? Number(now) : Date.now();
  if (!ctx || !ctx.state) return { sent: 0, swept: false };
  if (!Array.isArray(ctx.state.notifications)) ctx.state.notifications = [];
  const swept = assistant.expireAccesses(ctx.state, at);
  const due = assistant.expiringAccesses(ctx.state, at);
  let sent = 0;
  due.forEach(function (row) {
    const existing = ctx.state.notifications.find(function (item) {
      return item && item.kind === 'assistant-expiry' && item.meta &&
        String(item.meta.accessId || '') === String(row.id);
    });
    if (existing) return;
    const athlete = athleteOf(ctx, row.athleteId);
    if (!athlete) return;
    const expiresAt = Number(row.expiresAt) || 0;
    const date = new Date(expiresAt).toISOString().slice(0, 10);
    const days = Math.max(1, Math.ceil((expiresAt - at) / (24 * 60 * 60 * 1000)));
    ctx.notify(athlete.id, expiryNoticeText(row, expiresAt, at), {
      kind: 'assistant-expiry',
      accessId: row.id,
      requester: String(row.label || ''),
      expiresAt: expiresAt,
      date: date,
      days: days
    });
    sent += 1;
  });
  return { sent: sent, swept: !!swept.changed };
}

function pausedNoticeText(access, pausedAt, now) {
  const label = String(access && access.label || 'Assistente');
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const days = Math.max(1, Math.floor((at - (Number(pausedAt) || at)) / (24 * 60 * 60 * 1000)));
  return ('L’accesso «' + label + '» è sospeso da ' + days +
    ' giorni. Apri Diario → Accessi per assistenti per riattivarlo o revocarlo.').slice(0, 400);
}

/* Un accesso sospeso da quattordici giorni fa nascere un avviso per l'atleta
   (in app e Web Push se attivo), una volta per sospensione: lo stesso accesso
   non lo ripete finché resta sospeso e un accesso riattivato, revocato o
   ruotato non manda altri avvisi. */
function runPausedReminders(ctx, now) {
  const at = Number(now) > 0 ? Number(now) : Date.now();
  if (!ctx || !ctx.state) return { sent: 0, swept: false };
  if (!Array.isArray(ctx.state.notifications)) ctx.state.notifications = [];
  const swept = assistant.expireAccesses(ctx.state, at);
  const due = assistant.pausedAccesses(ctx.state, at);
  let sent = 0;
  due.forEach(function (row) {
    const pausedAt = Number(row.pausedAt) || 0;
    const existing = ctx.state.notifications.find(function (item) {
      return item && item.kind === 'assistant-paused' && item.meta &&
        String(item.meta.accessId || '') === String(row.id) &&
        (!item.meta.pausedAt || Number(item.meta.pausedAt) === pausedAt);
    });
    if (existing) return;
    const athlete = athleteOf(ctx, row.athleteId);
    if (!athlete) return;
    ctx.notify(athlete.id, pausedNoticeText(row, pausedAt, at), {
      kind: 'assistant-paused',
      accessId: row.id,
      requester: String(row.label || ''),
      pausedAt: pausedAt,
      days: assistant.PAUSED_NOTICE_DAYS
    });
    sent += 1;
  });
  return { sent: sent, swept: !!swept.changed };
}

/* Testo dell'avviso di accesso rimasto senza uso: porta il nome dell'accesso,
   i giorni senza uso e l'ultimo uso (o che non è mai stato usato). */
function idleNoticeText(access, lastUsedAt, now) {
  const label = String(access && access.label || 'Assistente');
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const usedAt = Number(lastUsedAt) || 0;
  if (!usedAt) {
    const created = Number(access && access.createdAt) || at;
    const days = Math.max(1, Math.floor((at - created) / (24 * 60 * 60 * 1000)));
    return ('L’accesso «' + label + '» è attivo da ' + days +
      ' giorni e non è mai stato usato. Apri Diario → Accessi per assistenti per ruotarlo o revocarlo.').slice(0, 400);
  }
  const days = Math.max(1, Math.floor((at - usedAt) / (24 * 60 * 60 * 1000)));
  const clock = romeClock(usedAt);
  const when = romeDate(usedAt) + (clock
    ? ' alle ' + String(clock.hour).padStart(2, '0') + ':' + String(clock.minute).padStart(2, '0')
    : '');
  return ('L’accesso «' + label + '» non viene usato da ' + days +
    ' giorni: l’ultimo uso è del ' + when + '. Apri Diario → Accessi per assistenti per ruotarlo o revocarlo.').slice(0, 400);
}

/* Un accesso attivo senza uso da trenta giorni fa nascere un avviso per
   l'atleta (in app e Web Push se attivo), con il nome dell'accesso e l'ultimo
   uso. Lo stesso accesso non lo ripete per la stessa attesa (stesso ultimo
   uso, o stessa creazione se non è mai stato usato): usarlo di nuovo,
   revocarlo, ruotarlo o farlo scadere non lascia altri avvisi indietro e una
   nuova attesa dopo un uso riparte da capo. */
function runIdleReminders(ctx, now) {
  const at = Number(now) > 0 ? Number(now) : Date.now();
  if (!ctx || !ctx.state) return { sent: 0, swept: false };
  if (!Array.isArray(ctx.state.notifications)) ctx.state.notifications = [];
  const swept = assistant.expireAccesses(ctx.state, at);
  const due = assistant.idleAccesses(ctx.state, at);
  let sent = 0;
  due.forEach(function (row) {
    const lastUsedAt = Number(row.lastUsedAt) || 0;
    const idleSince = lastUsedAt || Number(row.createdAt) || 0;
    const existing = ctx.state.notifications.find(function (item) {
      return item && item.kind === 'assistant-idle' && item.meta &&
        String(item.meta.accessId || '') === String(row.id) &&
        (!item.meta.idleSince || Number(item.meta.idleSince) === idleSince);
    });
    if (existing) return;
    const athlete = athleteOf(ctx, row.athleteId);
    if (!athlete) return;
    ctx.notify(athlete.id, idleNoticeText(row, lastUsedAt, at), {
      kind: 'assistant-idle',
      accessId: row.id,
      requester: String(row.label || ''),
      lastUsedAt: lastUsedAt,
      idleSince: idleSince,
      days: assistant.IDLE_NOTICE_DAYS
    });
    sent += 1;
  });
  return { sent: sent, swept: !!swept.changed };
}

function dailyNoticeText(access, dailyUsed, dailyLimit, remaining) {
  const label = String(access && access.label || 'Assistente');
  return ('L’accesso «' + label + '» ha quasi finito il tetto giornaliero di chiamate MCP: ' +
    dailyUsed + ' su ' + dailyLimit + ' usate, ne restano ' + remaining +
    '. Apri Diario → Accessi per assistenti per vedere il tetto.').slice(0, 400);
}

/* Quando un accesso arriva al 90% del tetto giornaliero nasce un avviso per
   l'atleta (in app e Web Push se attivo): lo stesso accesso non lo ripete nello
   stesso giorno. Oltre il tetto non nasce un altro avviso. */
function notifyDailyThreshold(ctx, athlete, access, rate, now) {
  if (!ctx || !athlete || !access || !rate || !rate.ok) return null;
  const dailyLimit = Number(rate.dailyLimit) || assistant.DEFAULT_DAILY_LIMIT;
  const dailyUsed = Number(rate.dailyUsed) || 0;
  if (dailyUsed < assistant.dailyNoticeAt(dailyLimit)) return null;
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const date = romeDate(at);
  if (!Array.isArray(ctx.state.notifications)) ctx.state.notifications = [];
  const existing = ctx.state.notifications.find(function (row) {
    return row && row.kind === 'assistant-daily' && row.to === athlete.id && row.meta &&
      String(row.meta.accessId || '') === String(access.id || '') &&
      String(row.meta.date || '') === date;
  });
  if (existing) return null;
  const remaining = Math.max(0, dailyLimit - dailyUsed);
  return ctx.notify(athlete.id, dailyNoticeText(access, dailyUsed, dailyLimit, remaining), {
    kind: 'assistant-daily',
    accessId: String(access.id || ''),
    requester: String(access.label || ''),
    date: date,
    dailyLimit: dailyLimit,
    dailyUsed: dailyUsed,
    dailyRemaining: remaining
  });
}

function callErrorsNoticeText(access, count, tool) {
  const label = String(access && access.label || 'Assistente');
  return ('L’accesso «' + label + '» ha sbagliato ' + count + ' chiamate MCP oggi: l’ultimo errore è su «' +
    String(tool || 'strumento') + '». Apri Accessi per assistenti per vedere il registro.').slice(0, 400);
}

/* Quando un accesso somma tre chiamate MCP in errore nello stesso giorno
   italiano nasce un avviso per l'atleta (in app e Web Push se attivo) con il
   nome dell'accesso e lo strumento dell'ultimo errore. Lo stesso accesso non lo
   ripete nello stesso giorno; una chiamata respinta per il tetto non è un errore
   e non conta. */
function notifyCallErrors(ctx, athlete, access, now) {
  if (!ctx || !athlete || !access) return null;
  const at = Number(now) > 0 ? Number(now) : Date.now();
  const errors = assistant.errorCallsOn(access, romeMidnight(at, 0), romeMidnight(at, 1));
  if (errors.length !== assistant.ERROR_NOTICE_CALLS) return null;
  const last = errors[errors.length - 1] || {};
  const tool = String(last.tool || 'strumento');
  return ctx.notify(athlete.id, callErrorsNoticeText(access, errors.length, tool), {
    kind: 'assistant-errors',
    accessId: String(access.id || ''),
    requester: String(access.label || ''),
    date: romeDate(at),
    tool: tool,
    count: errors.length
  });
}

function writeAuditEntry(ctx, entry) {
  if (typeof ctx.auditEntry === 'function') return ctx.auditEntry(entry);
  if (typeof ctx.audit === 'function') { ctx.audit(entry.action, entry.target, entry.meta); return null; }
  return null;
}

async function requestWrite(ctx, athlete, access, kind, payload, idempotencyKey) {
  const key = String(idempotencyKey || '');
  const fingerprint = key ? idempotencyBook.fingerprint({ kind: kind, payload: payload }) : '';
  const requester = String(access.label || '');
  if (key) {
    const seen = idempotencyBook.lookup(ctx.state, {
      scope: 'mcp', ownerId: access.id, key: key, fingerprint: fingerprint, now: Date.now()
    });
    if (seen.status === 'conflict') {
      writeAuditEntry(ctx, {
        role: 'assistente',
        user: requester,
        action: 'assistant.request',
        target: athlete.id,
        ip: ctx.ip || '',
        ok: false,
        meta: { kind: kind, requester: requester, access: access.id, idempotency: key, outcome: 'conflict' }
      });
      return { error: 'chiave di idempotenza già usata con una richiesta diversa', code: 'idempotency-conflict' };
    }
    if (seen.status === 'matched') {
      const stored = seen.record.response && typeof seen.record.response === 'object'
        ? seen.record.response
        : { ok: true };
      writeAuditEntry(ctx, {
        role: 'assistente',
        user: requester,
        action: 'assistant.request',
        target: athlete.id,
        ip: ctx.ip || '',
        ok: true,
        meta: {
          kind: kind, requester: requester, access: access.id,
          request: stored.request && stored.request.id ? stored.request.id : '',
          idempotency: key, outcome: 'replayed'
        }
      });
      return { payload: stored };
    }
  }
  const beforeRequests = JSON.parse(JSON.stringify(ctx.state.assistantRequests || []));
  const beforeNotifications = Array.isArray(ctx.state.notifications) ? ctx.state.notifications.slice() : null;
  const beforeIdempotency = Array.isArray(ctx.state.idempotency) ? ctx.state.idempotency.slice() : null;
  const made = assistant.createRequest(ctx.state, access, kind, payload, Date.now());
  if (made.error) {
    return { error: made.error, status: made.status, retryAfter: made.retryAfter, code: made.code };
  }
  const notice = notifyAssistantRequest(ctx, athlete, access, made.request);
  const responsePayload = {
    ok: true,
    request: made.request,
    notified: !!notice,
    message: 'Richiesta registrata: la modifica entra solo dopo la conferma dell’atleta nell’app.'
  };
  if (key) {
    idempotencyBook.remember(ctx.state, {
      scope: 'mcp', ownerId: access.id, athleteId: athlete.id, key: key, fingerprint: fingerprint,
      outcome: 'ok', response: responsePayload, now: Date.now()
    });
  }
  const meta = { kind: kind, requester: requester, access: access.id, request: made.request.id, outcome: 'ok' };
  if (key) meta.idempotency = key;
  const saved = await commit(ctx, function () {
    ctx.state.assistantRequests = beforeRequests;
    if (beforeNotifications) ctx.state.notifications = beforeNotifications;
    else delete ctx.state.notifications;
    if (beforeIdempotency) ctx.state.idempotency = beforeIdempotency;
    else delete ctx.state.idempotency;
  }, {
    role: 'assistente',
    user: requester,
    action: 'assistant.request',
    target: athlete.id,
    ip: ctx.ip || '',
    ok: true,
    meta: meta
  });
  if (!saved) return { error: 'salvataggio non riuscito: richiesta non registrata, riprova' };
  return { payload: responsePayload };
}

async function callTool(ctx, athlete, access, name, args, idempotencyKey) {
  const input = args && typeof args === 'object' ? args : {};

  if (name === 'get_recovery') {
    /* Dati di salute: servono lo scope recovery:read (già verificato dal
       server MCP) e il consenso ai dati di salute dell'atleta. Senza
       consenso non si legge niente e l'errore lo dice. */
    const granted = typeof ctx.healthConsentFor === 'function'
      ? ctx.healthConsentFor(athlete.id) === true
      : (function () {
        const active = privacyBook.activeConsent(ctx.state || null, athlete);
        return active.granted === true && active.version === privacyBook.HEALTH_CONSENT_VERSION;
      })();
    if (!granted) {
      return {
        error: 'serve il consenso ai dati di salute dell’atleta per leggere recupero e prontezza',
        code: 'health-consent'
      };
    }
    const wantedFrom = input.from == null ? '' : String(input.from);
    const wantedTo = input.to == null ? '' : String(input.to);
    if (wantedFrom && !productBook.isDate(wantedFrom)) return { error: 'data iniziale non valida: usa AAAA-MM-GG' };
    if (wantedTo && !productBook.isDate(wantedTo)) return { error: 'data finale non valida: usa AAAA-MM-GG' };
    let from = wantedFrom;
    let to = wantedTo;
    if (!from) from = calendarBook.addDays(to || ctx.today, -29);
    if (!to) to = wantedFrom ? calendarBook.addDays(from, 29) : ctx.today;
    if (to < from) return { error: 'intervallo non valido: la data finale viene prima di quella iniziale' };
    const numberOrNull = function (value) {
      if (value == null || value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };
    const byDate = {};
    const rowFor = function (date) {
      if (!byDate[date]) byDate[date] = { date: date, sleep: null, hrv: null, restingHr: null };
      return byDate[date];
    };
    /* Prima le misure cliniche e sincronizzate (una misurazione dello stesso
       giorno prevale sul check-in), poi i check-in completano i campi che
       mancano. Restano solo sonno, HRV e frequenza a riposo. */
    list(athlete.metrics).forEach(function (metric) {
      if (!metric) return;
      const date = String(metric.date || '').slice(0, 10);
      if (!productBook.isDate(date) || date < from || date > to) return;
      const sleep = numberOrNull(metric.sleep);
      const hrv = numberOrNull(metric.hrv);
      const restingHr = numberOrNull(metric.rhr);
      if (sleep === null && hrv === null && restingHr === null) return;
      const row = rowFor(date);
      if (sleep !== null) row.sleep = sleep;
      if (hrv !== null) row.hrv = hrv;
      if (restingHr !== null) row.restingHr = restingHr;
    });
    list(athlete.log).forEach(function (entry) {
      if (!entry) return;
      const date = String(entry.date || '').slice(0, 10);
      if (!productBook.isDate(date) || date < from || date > to) return;
      const sleepRaw = entry.sleepHours != null && entry.sleepHours !== '' ? entry.sleepHours : entry.sleep;
      const restingRaw = entry.restingHr != null && entry.restingHr !== '' ? entry.restingHr : entry.rhr;
      const sleep = numberOrNull(sleepRaw);
      const hrv = numberOrNull(entry.hrv);
      const restingHr = numberOrNull(restingRaw);
      if (sleep === null && hrv === null && restingHr === null) return;
      const row = rowFor(date);
      if (row.sleep === null && sleep !== null) row.sleep = sleep;
      if (row.hrv === null && hrv !== null) row.hrv = hrv;
      if (row.restingHr === null && restingHr !== null) row.restingHr = restingHr;
    });
    const rows = Object.keys(byDate).sort().map(function (date) { return byDate[date]; });
    const referenceDay = to < ctx.today ? to : ctx.today;
    const readiness = healthBook.readiness(athlete.metrics, athlete.log, { today: referenceDay });
    const cycleRows = cycleBook.sortedEntries(athlete.cycleLog)
      .filter(function (entry) { return String(entry.date) >= from && String(entry.date) <= to; })
      .map(function (entry) {
        return {
          date: String(entry.date),
          period: entry.period === true,
          symptoms: list(entry.symptoms).map(function (symptom) { return String(symptom); }),
          temperature: numberOrNull(entry.temperature)
        };
      });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        from: from,
        to: to,
        count: rows.length,
        recovery: rows,
        readiness: readiness,
        cycle: {
          count: cycleRows.length,
          diary: cycleRows,
          summary: cycleBook.analysis(athlete.cycleLog, referenceDay)
        }
      }
    };
  }

  if (name === 'get_plan') {
    const presets = nutritionBook.normalizePresets(ctx.state.nutritionPresets, ctx.state.schemes);
    const loads = nutritionBook.dayLoads(athlete, ctx.state.schemes);
    const week = nutritionBook.effectiveWeek(athlete, ctx.state.schemes, presets);
    const names = {};
    list(ctx.state.schemes).forEach(function (scheme) {
      if (scheme && scheme.id) names[scheme.id] = String(scheme.name || '');
    });
    const todayIndex = dayIndexFor(ctx.today);
    const wanted = Number.isInteger(input.day) && input.day >= 0 && input.day <= 6 ? input.day : todayIndex;
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        dayIndex: wanted,
        mode: nutritionBook.isMode(athlete.nutritionMode) ? String(athlete.nutritionMode) : 'manuale',
        day: {
          index: wanted,
          dayName: DAYS_FULL[wanted],
          schemeId: week[wanted] || '',
          schemeName: names[week[wanted]] || '',
          load: loads[wanted]
        },
        week: week.map(function (schemeId, index) {
          return { index: index, schemeId: schemeId || '', schemeName: schemeId ? (names[schemeId] || '') : '', load: loads[index] };
        })
      }
    };
  }

  if (name === 'get_diary') {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || '')) ? String(input.date) : ctx.today;
    const entries = list(athlete.foodLog)
      .filter(function (entry) { return entry && entry.date === date; })
      .slice(-500)
      .map(diaryEntryView);
    const hydration = list(athlete.hydration).filter(function (row) { return row && row.date === date; });
    const total = hydration.reduce(function (sum, row) { return sum + (Number(row.amount) || 0); }, 0);
    return {
      payload: {
        athleteId: athlete.id,
        date: date,
        entries: entries,
        hydration: { total: Math.round(total), rows: hydration.slice(-100) }
      }
    };
  }

  if (name === 'get_calendar') {
    const wantedFrom = input.from == null ? '' : String(input.from);
    const wantedTo = input.to == null ? '' : String(input.to);
    if (wantedFrom && !productBook.isDate(wantedFrom)) return { error: 'data iniziale non valida: usa AAAA-MM-GG' };
    if (wantedTo && !productBook.isDate(wantedTo)) return { error: 'data finale non valida: usa AAAA-MM-GG' };
    let from = wantedFrom;
    if (!from) from = wantedTo ? calendarBook.addDays(wantedTo, -7) : ctx.today;
    const to = wantedTo || calendarBook.addDays(from, 7);
    if (to < from) return { error: 'intervallo non valido: la data finale viene prima di quella iniziale' };
    const events = list(ctx.state.calendar && ctx.state.calendar.events);
    const occurrences = calendarBook.occurrencesIn(events, from, to, { athleteId: athlete.id });
    const rows = occurrences.map(function (occ) {
      return {
        id: String(occ.id || ''),
        title: String(occ.title || ''),
        type: String(occ.type || ''),
        date: String(occ.occurrenceDate || ''),
        time: String(occ.time || ''),
        minutes: calendarBook.durationOf(occ),
        done: !!occ.done
      };
    });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        from: from,
        to: to,
        count: rows.length,
        events: rows
      }
    };
  }

  if (name === 'get_checkins') {
    const wantedFrom = input.from == null ? '' : String(input.from);
    const wantedTo = input.to == null ? '' : String(input.to);
    if (wantedFrom && !productBook.isDate(wantedFrom)) return { error: 'data iniziale non valida: usa AAAA-MM-GG' };
    if (wantedTo && !productBook.isDate(wantedTo)) return { error: 'data finale non valida: usa AAAA-MM-GG' };
    let from = wantedFrom;
    let to = wantedTo;
    if (!from) from = calendarBook.addDays(to || ctx.today, -13);
    if (!to) to = wantedFrom ? calendarBook.addDays(from, 13) : ctx.today;
    if (to < from) return { error: 'intervallo non valido: la data finale viene prima di quella iniziale' };
    const rows = list(athlete.log)
      .filter(function (entry) {
        return entry && productBook.isDate(String(entry.date || '')) &&
          String(entry.date) >= from && String(entry.date) <= to;
      })
      .sort(function (a, b) { return String(a.date || '').localeCompare(String(b.date || '')); })
      .map(function (entry) {
        return {
          date: String(entry.date || ''),
          weight: entry.weight == null || entry.weight === '' ? null : Number(entry.weight),
          sleepHours: entry.sleepHours == null || entry.sleepHours === '' ? null : Number(entry.sleepHours),
          energy: entry.energy == null || entry.energy === '' ? null : Number(entry.energy),
          restingHr: entry.restingHr == null || entry.restingHr === '' ? null : Number(entry.restingHr),
          hrv: entry.hrv == null || entry.hrv === '' ? null : Number(entry.hrv),
          soreness: entry.soreness == null || entry.soreness === '' ? null : Number(entry.soreness)
        };
      });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        from: from,
        to: to,
        count: rows.length,
        checkins: rows
      }
    };
  }

  if (name === 'get_activities') {
    const wantedFrom = input.from == null ? '' : String(input.from);
    const wantedTo = input.to == null ? '' : String(input.to);
    if (wantedFrom && !productBook.isDate(wantedFrom)) return { error: 'data iniziale non valida: usa AAAA-MM-GG' };
    if (wantedTo && !productBook.isDate(wantedTo)) return { error: 'data finale non valida: usa AAAA-MM-GG' };
    let from = wantedFrom;
    let to = wantedTo;
    if (!from) from = calendarBook.addDays(to || ctx.today, -29);
    if (!to) to = wantedFrom ? calendarBook.addDays(from, 29) : ctx.today;
    if (to < from) return { error: 'intervallo non valido: la data finale viene prima di quella iniziale' };
    const rows = list(athlete.activities)
      .filter(function (entry) {
        if (!entry) return false;
        const date = String(entry.date || '').slice(0, 10);
        return productBook.isDate(date) && date >= from && date <= to;
      })
      .sort(function (a, b) {
        return String(a.date || '').slice(0, 10).localeCompare(String(b.date || '').slice(0, 10));
      })
      .map(function (entry) {
        const rawDuration = entry.duration != null && entry.duration !== '' ? entry.duration
          : (entry.durationMin != null && entry.durationMin !== '' ? entry.durationMin : entry.minutes);
        const duration = rawDuration == null || rawDuration === '' ? NaN : Number(rawDuration);
        const rawLoad = entry.load;
        const load = rawLoad == null || rawLoad === '' ? NaN : Number(rawLoad);
        return {
          date: String(entry.date || '').slice(0, 10),
          type: String(entry.type || entry.sport || ''),
          duration: Number.isFinite(duration) ? duration : null,
          load: Number.isFinite(load) ? load : null,
          source: String(entry.source || '')
        };
      });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        from: from,
        to: to,
        count: rows.length,
        activities: rows
      }
    };
  }

  if (name === 'get_tests') {
    const wantedFrom = input.from == null ? '' : String(input.from);
    const wantedTo = input.to == null ? '' : String(input.to);
    if (wantedFrom && !productBook.isDate(wantedFrom)) return { error: 'data iniziale non valida: usa AAAA-MM-GG' };
    if (wantedTo && !productBook.isDate(wantedTo)) return { error: 'data finale non valida: usa AAAA-MM-GG' };
    let from = wantedFrom;
    let to = wantedTo;
    if (!from) from = calendarBook.addDays(to || ctx.today, -179);
    if (!to) to = wantedFrom ? calendarBook.addDays(from, 179) : ctx.today;
    if (to < from) return { error: 'intervallo non valido: la data finale viene prima di quella iniziale' };
    const numberOrNull = function (value) {
      if (value == null || value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : null;
    };
    const rows = list(athlete.tests)
      .filter(function (entry) {
        if (!entry || ['bia', 'endurance'].indexOf(String(entry.kind || '')) < 0) return false;
        const date = String(entry.date || '').slice(0, 10);
        return productBook.isDate(date) && date >= from && date <= to;
      })
      .sort(function (a, b) {
        return String(a.date || '').slice(0, 10).localeCompare(String(b.date || '').slice(0, 10));
      })
      .map(function (entry) {
        const date = String(entry.date || '').slice(0, 10);
        if (entry.kind === 'bia') {
          return {
            date: date,
            kind: 'bia',
            weight: numberOrNull(entry.weight),
            fatPct: numberOrNull(entry.fatPct),
            leanMass: numberOrNull(entry.leanMass),
            fatMass: numberOrNull(entry.fatMass),
            muscleMass: numberOrNull(entry.muscleMass),
            bodyWater: numberOrNull(entry.bodyWater),
            ecwTbw: numberOrNull(entry.ecwTbw),
            basalMetabolicRate: numberOrNull(entry.basalMetabolicRate),
            phaseAngle: numberOrNull(entry.phaseAngle),
            bmi: numberOrNull(entry.bmi)
          };
        }
        const steps = list(entry.steps).map(function (step) {
          const rawLoad = step && (step.load_fixed_speed != null ? step.load_fixed_speed : step.load);
          return {
            load_fixed_speed: numberOrNull(rawLoad),
            unit: String(step && step.unit || ''),
            hr: numberOrNull(step && step.hr),
            lactate: numberOrNull(step && step.lactate)
          };
        });
        return {
          date: date,
          kind: 'endurance',
          sport: String(entry.sport || ''),
          protocol: String(entry.protocol || ''),
          vo2max: numberOrNull(entry.vo2max),
          vo2maxRel: numberOrNull(entry.vo2maxRel),
          maxHr: numberOrNull(entry.maxHr),
          restingHr: numberOrNull(entry.restingHr),
          thresholdHr: numberOrNull(entry.thresholdHr),
          thresholdPower: numberOrNull(entry.thresholdPower),
          ftp: numberOrNull(entry.ftp),
          map: numberOrNull(entry.map),
          cp: numberOrNull(entry.cp),
          wPrime: numberOrNull(entry.wPrime),
          thresholdPace: String(entry.thresholdPace || ''),
          vam: numberOrNull(entry.vam),
          economy: numberOrNull(entry.economy),
          steps: steps
        };
      });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        from: from,
        to: to,
        count: rows.length,
        tests: rows
      }
    };
  }

  if (name === 'get_shopping_list') {
    const wantedWeek = input.week == null ? '' : String(input.week);
    if (wantedWeek && !productBook.isDate(wantedWeek)) return { error: 'data non valida: usa AAAA-MM-GG' };
    const todayDate = String(ctx.today || '');
    /* La settimana è quella di calendario (lunedì–domenica): senza, quella
       corrente. La lista si compone dalla settimana effettiva dell’atleta. */
    const monday = productBook.week(wantedWeek || todayDate);
    const sunday = calendarBook.addDays(monday, 6);
    const presets = nutritionBook.normalizePresets(ctx.state.nutritionPresets, ctx.state.schemes);
    const shopList = nutritionBook.shoppingList(athlete, ctx.state.schemes, ctx.state.foods, { presets: presets });
    /* Già comprato: l’alimento è nel diario dell’atleta in un giorno della
       settimana richiesta fino a oggi. Un giorno dopo oggi non conta. */
    const upTo = sunday < todayDate ? sunday : todayDate;
    const bought = {};
    list(athlete.foodLog).forEach(function (entry) {
      const foodId = String(entry && entry.foodId || '');
      if (!foodId) return;
      const date = String(entry.date || '').slice(0, 10);
      if (!productBook.isDate(date) || date < monday || date > upTo) return;
      bought[foodId] = true;
    });
    const items = list(shopList.items).map(function (item) {
      return {
        name: String(item.name || ''),
        quantity: Number(item.grams) || 0,
        unit: item.unit === 'ml' ? 'ml' : 'g',
        category: String(item.category || 'Altro'),
        bought: !!bought[String(item.foodId || '')]
      };
    });
    return {
      payload: {
        athleteId: athlete.id,
        today: ctx.today,
        week: monday,
        from: monday,
        to: sunday,
        count: items.length,
        items: items
      }
    };
  }

  if (name === 'list_recipes') {
    const query = String(input.query || '').trim().toLowerCase();
    const rows = visibleRecipesFor(athlete, ctx.state)
      .filter(function (recipe) { return !query || String(recipe.name || '').toLowerCase().indexOf(query) >= 0; })
      .slice(-100)
      .map(recipeView);
    return { payload: { recipes: rows, count: rows.length } };
  }

  if (name === 'get_race_plan') {
    const wantedDate = input.date == null ? '' : String(input.date);
    if (wantedDate && !productBook.isDate(wantedDate)) return { error: 'data non valida: usa AAAA-MM-GG' };
    const target = pickApprovedRacePlan(athlete, { id: input.id, date: wantedDate }, ctx.today);
    if (!target) return { error: 'nessun piano gara approvato trovato per questo atleta' };
    return { payload: { athleteId: athlete.id, today: ctx.today, plan: racePlanView(target) } };
  }

  if (name === 'list_requests') {
    return { payload: { requests: assistant.requestsForAccess(ctx.state, access.id) } };
  }

  if (name === 'request_diary_entry') {
    if (!String(input.foodName || '').trim()) return { error: 'foodName obbligatorio' };
    if (input.kcal === undefined || input.kcal === null || input.kcal === '') return { error: 'kcal obbligatorio' };
    const cleaned = ingestBook.clean({ entries: [input] }, { today: ctx.today });
    if (!cleaned.entries.length) return { error: 'voce del diario non valida: kcal deve essere un numero maggiore o uguale a zero' };
    const entry = Object.assign({}, cleaned.entries[0], { source: 'assistente' });
    return await requestWrite(ctx, athlete, access, 'diary', entry, idempotencyKey);
  }

  if (name === 'request_recipe') {
    const cleaned = ctx.cleanRecipeInput(input, ctx.state.foods);
    if (cleaned.error) return { error: cleaned.error };
    return await requestWrite(ctx, athlete, access, 'recipe', cleaned.recipe, idempotencyKey);
  }

  if (name === 'request_plan_change') {
    const presets = nutritionBook.normalizePresets(ctx.state.nutritionPresets, ctx.state.schemes);
    const dry = nutritionBook.changeLoad(athlete, ctx.state.schemes, presets, {
      index: Number(input.day),
      load: String(input.load || '')
    });
    if (dry.error) return { error: dry.error };
    return await requestWrite(ctx, athlete, access, 'plan', {
      index: Number(input.day),
      load: String(input.load)
    }, idempotencyKey);
  }

  if (name === 'request_race_change') {
    if (input.date !== undefined && input.date !== null && input.date !== '' && !productBook.isDate(String(input.date))) {
      return { error: 'data non valida: usa AAAA-MM-GG' };
    }
    const target = pickApprovedRacePlan(athlete, { id: input.id }, ctx.today);
    if (!target) return { error: 'nessun piano gara approvato trovato per questo atleta' };
    const fields = ['title', 'date', 'start', 'rows', 'before', 'recovery', 'note', 'nutritionNote'];
    const given = fields.filter(function (field) {
      return Object.prototype.hasOwnProperty.call(input, field);
    });
    if (!given.length) return { error: 'indica almeno una modifica al piano gara (titolo, data, partenza, rifornimenti o note)' };
    const previous = raceValuesOf(target);
    const merged = Object.assign({}, previous);
    given.forEach(function (field) { merged[field] = input[field]; });
    const cleaned = productBook.cleanRace(merged, ctx.today);
    if (cleaned.error) return { error: cleaned.error };
    if (JSON.stringify(raceValuesOf(cleaned.value)) === JSON.stringify(previous)) {
      return { error: 'la modifica non cambia il piano gara' };
    }
    return await requestWrite(ctx, athlete, access, 'race', {
      raceId: String(target.id),
      version: Number(target.version) || 0,
      previous: racePlanView(target),
      plan: cleaned.value
    }, idempotencyKey);
  }

  if (name === 'request_calendar_event') {
    const title = String(input.title == null ? '' : input.title).trim();
    if (!title) return { error: 'titolo obbligatorio' };
    const date = input.date == null ? '' : String(input.date);
    if (!productBook.isDate(date)) return { error: 'data non valida: usa AAAA-MM-GG' };
    const rawType = input.type == null ? '' : String(input.type).trim().toLowerCase();
    if (rawType && !calendarBook.BY_TYPE[rawType]) {
      return { error: 'tipo non valido: allenamento, gara, visita, scadenza, riabilitazione o altro' };
    }
    const time = input.time == null ? '' : String(input.time).trim();
    if (time && !calendarBook.isTime(time)) return { error: 'ora non valida: usa HH:MM' };
    let minutes;
    if (input.minutes !== undefined && input.minutes !== null && input.minutes !== '') {
      minutes = Number(input.minutes);
      if (!Number.isFinite(minutes) || minutes < 0) {
        return { error: 'durata non valida: usa un numero di minuti maggiore o uguale a zero' };
      }
    }
    const cleaned = calendarBook.cleanEvent({
      title: title,
      type: rawType || 'allenamento',
      date: date,
      time: time || undefined,
      minutes: minutes,
      athleteId: athlete.id
    }, ctx.today);
    if (cleaned.error) return { error: cleaned.error };
    return await requestWrite(ctx, athlete, access, 'calendar', {
      title: cleaned.event.title,
      type: cleaned.event.type,
      date: cleaned.event.startDate,
      time: cleaned.event.time,
      minutes: cleaned.event.minutes
    }, idempotencyKey);
  }

  if (name === 'request_calendar_done') {
    const date = input.date == null ? '' : String(input.date);
    if (!productBook.isDate(date)) return { error: 'data non valida: usa AAAA-MM-GG' };
    const wantedId = input.id == null ? '' : String(input.id).trim();
    const events = list(ctx.state.calendar && ctx.state.calendar.events);
    let occ = null;
    if (wantedId) {
      const event = events.find(function (row) { return row && row.id === wantedId; }) || null;
      if (!event || event.cancelled) {
        return { error: 'seduta del calendario non trovata: controlla l’identificativo' };
      }
      const owners = list(event.athleteIds);
      if (owners.length && owners.indexOf(athlete.id) < 0) {
        return { error: 'la seduta non è dell’atleta di questo accesso: resta fuori' };
      }
      if (!calendarBook.occursOn(event, date)) {
        return { error: 'la seduta non cade in quella data: controlla la data' };
      }
      const skipped = Array.isArray(event.skippedDates) && event.skippedDates.indexOf(date) >= 0;
      occ = {
        id: String(event.id),
        title: String(event.title || ''),
        time: String(event.time || ''),
        done: !skipped && Array.isArray(event.doneDates) && event.doneDates.indexOf(date) >= 0,
        skipped: skipped
      };
    } else {
      const title = String(input.title == null ? '' : input.title).trim();
      const time = input.time == null ? '' : String(input.time).trim();
      if (!title) return { error: 'senza identificativo serve il titolo: data, titolo e ora' };
      if (!calendarBook.isTime(time)) {
        return { error: 'senza identificativo serve l’ora: data, titolo e ora (HH:MM)' };
      }
      const matches = calendarBook.occurrencesIn(events, date, date, { athleteId: athlete.id })
        .filter(function (row) {
          return String(row.title || '').trim().toLowerCase() === title.toLowerCase() &&
            String(row.time || '') === time;
        });
      if (!matches.length) {
        return { error: 'nessuna seduta trovata con data, ora e titolo: controlla i dati' };
      }
      if (matches.length > 1) {
        return { error: 'più sedute corrispondono: indica l’identificativo' };
      }
      occ = matches[0];
    }
    if (occ.skipped) return { error: 'la seduta è saltata: toglila prima «saltata» per segnarla come fatta' };
    if (occ.done) return { error: 'la seduta è già segnata come fatta' };
    return await requestWrite(ctx, athlete, access, 'calendar-done', {
      eventId: String(occ.id || ''),
      date: date,
      title: String(occ.title || ''),
      time: String(occ.time || '')
    }, idempotencyKey);
  }

  return { error: 'strumento sconosciuto: ' + name };
}

function rpcErrorPayload(id, code, message) {
  return {
    jsonrpc: '2.0',
    id: id === undefined ? null : id,
    error: { code: code, message: message }
  };
}

function rpcError(ctx, id, code, message) {
  return ctx.json(ctx.res, 200, rpcErrorPayload(id, code, message));
}

/* Sul 401 il client MCP trova dove chiedere il token OAuth: la risposta resta
   quella di prima, con l'indicazione della risorsa protetta (RFC 9728). */
function mcpUnauthorized(ctx, message) {
  const origin = String(ctx && ctx.origin ? ctx.origin : '').replace(/\/+$/, '').replace(/"/g, '%22');
  const metadata = (origin ? origin : '') + '/.well-known/oauth-protected-resource';
  if (ctx.res && typeof ctx.res.setHeader === 'function') {
    try { ctx.res.setHeader('WWW-Authenticate', 'Bearer resource_metadata="' + metadata + '"'); } catch (e) { /* nulla */ }
  }
  return ctx.json(ctx.res, 401, { error: message });
}

function accepted(ctx) {
  ctx.res.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
  ctx.res.end();
  return true;
}

async function mcpHandle(ctx) {
  const method = String(ctx.req.method || '').toUpperCase();
  if (method !== 'POST') {
    ctx.res.setHeader('Allow', 'POST');
    return ctx.json(ctx.res, 405, { error: 'il server MCP risponde a POST' });
  }
  const header = String(ctx.req.headers.authorization || '');
  const match = /^Bearer\s+(.+)$/i.exec(header);
  const presented = match ? match[1].trim() : '';
  if (!presented) {
    return mcpUnauthorized(ctx, 'serve il token dell’accesso nell’header Authorization');
  }
  if (!ctx.ready || !ctx.state) {
    return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
  }
  const now = Date.now();
  const row = assistant.accessByToken(ctx.state, presented);
  if (!row) {
    return mcpUnauthorized(ctx, 'token non valido, revocato o scaduto: creane uno nuovo dall’app');
  }
  if (!assistant.isOpen(row, now)) {
    const swept = assistant.expireAccesses(ctx.state, now);
    if (swept.changed) {
      ctx.state.updatedAt = now;
      try { await ctx.save(); } catch (e) { /* la scadenza non deve fermare la risposta 401 */ }
    }
    return mcpUnauthorized(ctx, 'token non valido, revocato o scaduto: creane uno nuovo dall’app');
  }
  if (assistant.isPaused(row)) {
    return mcpUnauthorized(ctx, 'accesso sospeso: riattivalo dall’app per usarlo di nuovo');
  }
  const access = row;
  const athlete = athleteOf(ctx, access.athleteId);
  if (!athlete) {
    return mcpUnauthorized(ctx, 'atleta dell’accesso non trovato');
  }

  /* La richiesta si legge prima del tetto: una richiesta non valida non
     consuma il tetto e non tocca l'archivio. */
  let body = null;
  try { body = await ctx.body(ctx.req); } catch (e) { body = null; }
  if (!body || typeof body !== 'object' || body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return rpcError(ctx, body && body.id, -32600, 'richiesta JSON-RPC non valida');
  }
  const hasId = Object.prototype.hasOwnProperty.call(body, 'id');
  const id = body.id;
  const params = body.params && typeof body.params === 'object' ? body.params : {};

  /* Tetto di chiamate MCP al minuto e al giorno: oltre il tetto si risponde
     429 con Retry-After, senza aggiornare l'archivio e senza consumare il
     tetto. */
  const rate = rateTake(access, now);
  if (!rate.ok) {
    ctx.res.setHeader('Retry-After', String(rate.retryAfter));
    /* Una chiamata respinta per il tetto si segna nel registro dell’accesso,
       senza nascondere le altre e senza consumare il tetto né toccare
       l’ultimo uso. */
    if (body.method === 'tools/call') {
      assistant.recordCall(access, params.name, 'cap', now);
      ctx.state.updatedAt = now;
      try { await ctx.save(); } catch (e) { /* la risposta non si ferma */ }
    }
    return ctx.json(ctx.res, 429, {
      jsonrpc: '2.0',
      id: hasId ? id : null,
      error: {
        code: -32029,
        message: rate.cap === 'day'
          ? 'tetto giornaliero di chiamate MCP raggiunto: riprova tra ' + rate.retryAfter + ' secondi, fino alla mezzanotte'
          : 'tetto di chiamate MCP raggiunto: riprova tra ' + rate.retryAfter + ' secondi'
      }
    });
  }

  async function touchAndSave(force) {
    let changed = force === true;
    if (assistant.touchAccess(access, now)) changed = true;
    if (!changed) return;
    ctx.state.updatedAt = now;
    try { await ctx.save(); } catch (e) { /* l'ultimo uso non deve fermare la risposta */ }
  }

  let counted = true;
  function rollbackRate() {
    counted = false;
    rateRollback(access.id, rate.hitId);
  }
  function noticeIfNearLimit() {
    if (!counted) return false;
    return !!notifyDailyThreshold(ctx, athlete, access, rate, now);
  }

  async function finish(code, payload, force) {
    if (code !== 429) {
      const notice = noticeIfNearLimit();
      await touchAndSave(force === true || notice);
    }
    return ctx.json(ctx.res, code, payload);
  }

  if (body.method === 'notifications/initialized' || body.method.indexOf('notifications/') === 0) {
    if (!hasId) {
      const notice = noticeIfNearLimit();
      await touchAndSave(notice);
      return accepted(ctx);
    }
    return await finish(200, { jsonrpc: '2.0', id: id, result: {} });
  }

  if (body.method === 'initialize') {
    /* Il client dichiara nome e versione: si salvano sull'accesso, senza
       conservare niente delle chiamate. */
    const clientChanged = assistant.recordClient(access, params.clientInfo);
    return await finish(200, {
      jsonrpc: '2.0',
      id: hasId ? id : null,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'fuel-coach', version: String(ctx.version || '') },
        instructions: 'Accesso limitato agli scope di questo atleta. Le scritture sono richieste da confermare nell’app: senza conferma non cambiano diario, ricette, piano o piano gara.'
      }
    }, clientChanged);
  }

  if (body.method === 'ping') {
    return await finish(200, { jsonrpc: '2.0', id: hasId ? id : null, result: {} });
  }

  if (body.method === 'tools/list') {
    return await finish(200, { jsonrpc: '2.0', id: hasId ? id : null, result: { tools: toolsFor(access) } });
  }

  if (body.method === 'tools/call') {
    const name = String(params.name || '');
    const tool = toolByName(name);
    if (!tool) {
      assistant.recordCall(access, name, 'error', now);
      notifyCallErrors(ctx, athlete, access, now);
      rollbackRate();
      return await finish(200, rpcErrorPayload(id, -32602, 'strumento sconosciuto: ' + name), true);
    }
    if (tool.scope && !assistant.scopeAllows(access, tool.scope)) {
      assistant.recordCall(access, name, 'error', now);
      notifyCallErrors(ctx, athlete, access, now);
      rollbackRate();
      return await finish(200, rpcErrorPayload(id, -32003, 'scope ' + tool.scope + ' richiesto per questo accesso'), true);
    }
    const rawArgs = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
    const args = Object.assign({}, rawArgs);
    let idempotencyKey = '';
    if (/:write$/.test(String(tool.scope || ''))) {
      const headers = (ctx.req && ctx.req.headers) || {};
      const headerRaw = headers['idempotency-key'];
      const argRaw = rawArgs.idempotencyKey !== undefined ? rawArgs.idempotencyKey : rawArgs.idempotency_key;
      const fromHeader = idempotencyBook.readKey(headerRaw);
      const fromArg = idempotencyBook.readKey(argRaw);
      let keyError = fromHeader.error || fromArg.error;
      if (!keyError && fromHeader.key && fromArg.key && fromHeader.key !== fromArg.key) {
        keyError = 'chiave di idempotenza diversa tra header e argomenti';
      }
      if (keyError) {
        assistant.recordCall(access, name, 'error', now);
        notifyCallErrors(ctx, athlete, access, now);
        rollbackRate();
        return await finish(200, {
          jsonrpc: '2.0',
          id: hasId ? id : null,
          result: { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: keyError, code: 'idempotency-key-invalid' }) }] }
        }, true);
      }
      idempotencyKey = fromHeader.key || fromArg.key;
    }
    delete args.idempotencyKey;
    delete args.idempotency_key;
    const result = await callTool(ctx, athlete, access, name, args, idempotencyKey);
    if (result.error) {
      if (result.status === 429) {
        /* Richiesta respinta dal tetto: non consuma le chiamate al minuto,
           non aggiorna l'ultimo uso e non tocca l'archivio. */
        assistant.recordCall(access, name, 'cap', now);
        rollbackRate();
        ctx.state.updatedAt = now;
        try { await ctx.save(); } catch (e) { /* la risposta non si ferma */ }
        ctx.res.setHeader('Retry-After', String(Number(result.retryAfter) > 0 ? Number(result.retryAfter) : 60));
        return ctx.json(ctx.res, 429, {
          jsonrpc: '2.0',
          id: hasId ? id : null,
          error: { code: -32029, message: result.error }
        });
      }
      assistant.recordCall(access, name, 'error', now);
      notifyCallErrors(ctx, athlete, access, now);
      rollbackRate();
      const errorPayload = { error: result.error };
      if (result.code) errorPayload.code = result.code;
      return await finish(200, {
        jsonrpc: '2.0',
        id: hasId ? id : null,
        result: { isError: true, content: [{ type: 'text', text: JSON.stringify(errorPayload) }] }
      }, true);
    }
    assistant.recordCall(access, name, 'ok', now);
    return await finish(200, {
      jsonrpc: '2.0',
      id: hasId ? id : null,
      result: { content: [{ type: 'text', text: JSON.stringify(result.payload) }] }
    }, true);
  }

  if (!hasId) {
    const notice = noticeIfNearLimit();
    await touchAndSave(notice);
    return accepted(ctx);
  }
  rollbackRate();
  return await finish(200, rpcErrorPayload(id, -32601, 'metodo non trovato: ' + body.method));
}

async function publicHandle(ctx) {
  if (ctx.pathname !== '/api/mcp') return false;
  await mcpHandle(ctx);
  return true;
}

/* ---------------- OAuth 2.1 per il server MCP ---------------- */
/* Il consenso è una pagina del server, senza script nella pagina del consenso;
   il modulo di accesso usa /api/login da /oauth-login.js. I token pieni non
   finiscono mai nel registro: si conservano impronte e conteggi. */

function oauthEsc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
  });
}

function oauthOrigin(ctx) {
  return String(ctx && ctx.origin ? ctx.origin : '').replace(/\/+$/, '');
}

/* La CSP generale ammette il solo invio del modulo a sé stessa; il consenso
   rimanda poi al client registrato (https o loopback http), quindi qui
   form-action ammette quei ritorni senza toccare script-src. */
const OAUTH_CSP = "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; " +
  "script-src 'self'; connect-src 'self'; form-action 'self' https: http://localhost:* http://127.0.0.1:*; " +
  "base-uri 'none'; frame-ancestors 'none'";

function oauthPage(ctx, title, inner, scripts) {
  const version = String(ctx && ctx.version ? ctx.version : '');
  const query = version ? '?v=' + encodeURIComponent(version) : '';
  const brand = '<div class="row between login-brand-row"><div class="brand">' +
    '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>' +
    '<span>Fuel <em>Coach</em></span></div></div>';
  const tags = list(scripts).map(function (src) {
    return '<script defer src="' + oauthEsc(String(src) + query) + '"></script>';
  }).join('');
  return '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    '<meta name="robots" content="noindex, nofollow"><title>' + oauthEsc(title) + ' — Fuel Coach</title>' +
    '<link rel="stylesheet" href="/app.css' + oauthEsc(query) + '"></head>' +
    '<body data-role="none"><div class="app"><main class="main"><section class="view on">' +
    '<div class="login-wrap">' + brand + inner + '</div></section></main></div>' + tags + '</body></html>';
}

function oauthSendHtml(ctx, status, title, inner, scripts) {
  const html = oauthPage(ctx, title, inner, scripts);
  const res = ctx.res;
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': OAUTH_CSP,
    'Content-Length': Buffer.byteLength(html)
  });
  res.end(html);
  return true;
}

function oauthJson(ctx, status, body, headers) {
  if (ctx.res && typeof ctx.res.setHeader === 'function') {
    try {
      ctx.res.setHeader('Access-Control-Allow-Origin', '*');
      ctx.res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      ctx.res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    } catch (e) { /* nulla */ }
    if (headers && typeof headers === 'object') {
      Object.keys(headers).forEach(function (name) { ctx.res.setHeader(name, headers[name]); });
    }
    try { ctx.res.setHeader('Pragma', 'no-cache'); } catch (e) { /* nulla */ }
  }
  return ctx.json(ctx.res, status, body);
}

function oauthErrorJson(ctx, status, error, description) {
  return oauthJson(ctx, status, {
    error: String(error || 'invalid_request'),
    error_description: String(description || error || 'richiesta non valida')
  });
}

function oauthMethodNotAllowed(ctx, allow) {
  if (ctx.res && typeof ctx.res.setHeader === 'function') ctx.res.setHeader('Allow', allow);
  return oauthErrorJson(ctx, 405, 'invalid_request', 'metodo non consentito: usa ' + allow);
}

function oauthErrorInner(message) {
  return '<h1 class="login-title">Autorizzazione non valida</h1>' +
    '<p class="lead">' + oauthEsc(message || 'La richiesta non è valida.') + '</p>' +
    '<p class="hint">Torna all’assistente e riprova a collegarlo.</p>';
}

function oauthRedirect(ctx, location) {
  ctx.res.writeHead(302, {
    Location: location,
    'Cache-Control': 'no-store',
    'Content-Length': 0
  });
  ctx.res.end();
  return true;
}

function oauthRedirectUrl(base, params) {
  const url = new URL(String(base));
  Object.keys(params || {}).forEach(function (key) {
    const value = params[key];
    if (value === undefined || value === null) return;
    if (value === '' && key !== 'state') url.searchParams.delete(key);
    else url.searchParams.set(key, String(value));
  });
  return url.toString();
}

function oauthSameOrigin(ctx) {
  const headers = (ctx.req && ctx.req.headers) || {};
  const origin = String(headers.origin || '').trim();
  if (!origin) return true;
  const expected = oauthOrigin(ctx);
  if (!expected) return true;
  try { return new URL(origin).origin === expected; } catch (e) { return false; }
}

async function oauthReadBody(ctx) {
  let body = null;
  try { body = await ctx.body(ctx.req); } catch (e) { body = null; }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
  return body;
}

function oauthSnapshot(ctx) {
  const state = ctx.state || {};
  function copy(key) {
    return state[key] === undefined ? null : JSON.parse(JSON.stringify(state[key]));
  }
  return {
    clients: copy('mcpClients'),
    requests: copy('mcpAuthRequests'),
    codes: copy('mcpAuthCodes'),
    accesses: copy('assistantAccesses'),
    audit: Array.isArray(state.audit) ? state.audit.slice() : null,
    updatedAt: state.updatedAt
  };
}

function oauthRestore(ctx, snap) {
  const state = ctx.state || {};
  function put(key, value) {
    if (value === null) delete state[key];
    else state[key] = value;
  }
  put('mcpClients', snap.clients);
  put('mcpAuthRequests', snap.requests);
  put('mcpAuthCodes', snap.codes);
  put('assistantAccesses', snap.accesses);
  if (snap.audit) state.audit = snap.audit;
  else delete state.audit;
  state.updatedAt = snap.updatedAt;
}

function oauthAuditEntry(ctx, role, user, action, target, meta) {
  return {
    role: role,
    user: String(user || ''),
    action: action,
    target: String(target || ''),
    ip: String(ctx.ip || ''),
    ok: true,
    meta: meta && typeof meta === 'object' ? meta : {}
  };
}

async function oauthSave(ctx, snap, entry) {
  if (entry) {
    if (typeof ctx.auditEntry === 'function') ctx.auditEntry(entry);
    else if (typeof ctx.audit === 'function') ctx.audit(entry.action, entry.target, entry.meta);
  }
  ctx.state.updatedAt = Date.now();
  let saved = true;
  try { saved = typeof ctx.save === 'function' ? await ctx.save() : true; } catch (e) { saved = false; }
  if (saved) return true;
  oauthRestore(ctx, snap);
  return false;
}

function oauthBasicAuth(req) {
  const header = String((req && req.headers && req.headers.authorization) || '');
  const match = /^Basic\s+(.+)$/i.exec(header);
  if (!match) return null;
  try {
    const decoded = Buffer.from(match[1].trim(), 'base64').toString('utf8');
    const at = decoded.indexOf(':');
    if (at < 0) return null;
    function decodePart(value) {
      try { return decodeURIComponent(String(value || '')); } catch (e) { return String(value || ''); }
    }
    return {
      clientId: decodePart(decoded.slice(0, at)),
      clientSecret: decodePart(decoded.slice(at + 1))
    };
  } catch (e) { return null; }
}

function oauthClientAuth(ctx, body) {
  const basic = oauthBasicAuth(ctx.req);
  const bodyId = body.client_id == null ? '' : String(body.client_id);
  if (basic && bodyId && basic.clientId !== bodyId) {
    return { ok: false, status: 401, error: 'invalid_client', description: 'client_id non corrispondente' };
  }
  const clientId = basic ? basic.clientId : bodyId;
  if (!clientId) return { ok: false, status: 401, error: 'invalid_client', description: 'client_id obbligatorio' };
  const client = mcpOAuth.clientById(ctx.state, clientId);
  if (!client) return { ok: false, status: 401, error: 'invalid_client', description: 'client sconosciuto' };
  const presented = basic ? basic.clientSecret : (body.client_secret == null ? '' : String(body.client_secret));
  if (String(client.tokenEndpointAuthMethod || 'none') !== 'none' && !mcpOAuth.verifyClientSecret(client, presented)) {
    return { ok: false, status: 401, error: 'invalid_client', description: 'client_secret non valido' };
  }
  return { ok: true, client: client };
}

function oauthLoginInner(clientName, staff) {
  const client = oauthEsc(clientName || 'Assistente esterno');
  if (staff) {
    return '<h1 class="login-title">Accedi come atleta</h1>' +
      '<p class="lead">Per autorizzare «' + client + '» serve l’account dell’atleta: sei entrato con un account dello staff.</p>' +
      '<div class="notice" role="status">Esci dall’account staff e accedi con il nome utente e la password dell’atleta per continuare.</div>' +
      '<p class="err" id="oauthError" role="alert"></p>' +
      '<button class="btn primary block" id="oauthSwitch" type="button">Esci e accedi come atleta</button>';
  }
  return '<h1 class="login-title">Accedi per autorizzare</h1>' +
    '<p class="lead">«' + client + '» vuole collegarsi al tuo account Fuel Coach. Accedi con l’account atleta per scegliere cosa può fare.</p>' +
    '<noscript><p class="err">Per accedere serve JavaScript attivo.</p></noscript>' +
    '<form id="oauthLoginForm">' +
      '<label class="field"><span>Nome utente</span><input class="input" id="oauthUser" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" required autofocus></label>' +
      '<label class="field"><span>Password</span><input class="input" id="oauthPass" type="password" autocomplete="current-password" required></label>' +
      '<details id="oauthMfa" class="login-verification"><summary>Hai un codice di verifica?</summary>' +
        '<label class="field"><span>Codice di verifica</span><input class="input" id="oauthOtp" autocomplete="one-time-code" maxlength="32"></label>' +
      '</details>' +
      '<p class="err" id="oauthError" role="alert"></p>' +
      '<button class="btn primary block" id="oauthSubmit" type="submit">Accedi</button>' +
    '</form>';
}

function oauthConsentInner(request, options) {
  const opts = options || {};
  const client = oauthEsc(request.clientName || 'Assistente esterno');
  const selected = Array.isArray(opts.selectedScopes) ? opts.selectedScopes : null;
  const requested = list(request.scopes);
  const scopeRows = assistant.SCOPES.filter(function (row) { return requested.indexOf(row.key) >= 0; }).map(function (row) {
    const checked = selected === null ? true : selected.indexOf(row.key) >= 0;
    return '<label class="food-compare-pick"><input type="checkbox" name="scope" value="' + oauthEsc(row.key) + '"' +
      (checked ? ' checked' : '') + '><span>' + oauthEsc(row.label) + ' <span class="hint">(' + oauthEsc(row.key) + ')</span></span></label>';
  }).join('');
  const expiry = Number(opts.expiresInDays) || assistant.DEFAULT_EXPIRY_DAYS;
  const expiryOptions = assistant.EXPIRY_DAYS.map(function (days) {
    return '<option value="' + days + '"' + (days === expiry ? ' selected' : '') + '>' + days + ' giorni</option>';
  }).join('');
  const consentChecked = opts.consent === true ? ' checked' : '';
  return '<h1 class="login-title">Autorizza «' + client + '»</h1>' +
    '<p class="lead">«' + client + '» chiede di collegarsi al tuo account Fuel Coach. Scegli gli scope da concedere: l’assistente riceverà solo quelli selezionati.</p>' +
    (opts.error ? '<p class="err" role="alert">' + oauthEsc(opts.error) + '</p>' : '') +
    '<form method="post" action="/oauth/authorize/consent">' +
      '<input type="hidden" name="request_id" value="' + oauthEsc(request.id) + '">' +
      '<div class="hint">Cosa può fare</div>' +
      '<div class="health-chips">' + scopeRows + '</div>' +
      '<label class="field"><span>Scadenza dell’accesso</span><select class="input" name="expiresInDays">' + expiryOptions + '</select></label>' +
      '<label class="food-compare-pick"><input type="checkbox" name="consent" value="1"' + consentChecked + ' required>' +
        '<span class="hint">' + oauthEsc(assistant.CONSENT_TEXT) + '</span></label>' +
      '<p class="hint">Dopo l’autorizzazione tornerai a <code>' + oauthEsc(request.redirectUri) + '</code>. Potrai sospendere, ruotare o revocare l’accesso da Diario → Assistenti esterni → Accessi per assistenti; alla scadenza l’assistente dovrà autorizzarsi di nuovo.</p>' +
      '<div class="health-actions-row">' +
        '<button class="btn primary" type="submit" name="decision" value="allow">Autorizza</button>' +
        '<button class="btn ghost" type="submit" name="decision" value="deny" formnovalidate>Nega</button>' +
      '</div>' +
    '</form>';
}

async function oauthHandle(ctx) {
  const path = String(ctx.pathname || '');
  const method = String((ctx.req && ctx.req.method) || '').toUpperCase();
  const origin = oauthOrigin(ctx);
  if (method === 'OPTIONS' && (path.indexOf('/oauth/') === 0 || path.indexOf('/.well-known/oauth-') === 0)) {
    if (ctx.res && typeof ctx.res.writeHead === 'function') {
      ctx.res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Max-Age': '600',
        'Cache-Control': 'no-store'
      });
      ctx.res.end();
    }
    return true;
  }

  if (path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/api/mcp') {
    if (method !== 'GET') return oauthMethodNotAllowed(ctx, 'GET');
    return oauthJson(ctx, 200, mcpOAuth.protectedResourceMetadata(origin));
  }
  if (path === '/.well-known/oauth-authorization-server' || path === '/.well-known/oauth-authorization-server/api/mcp') {
    if (method !== 'GET') return oauthMethodNotAllowed(ctx, 'GET');
    return oauthJson(ctx, 200, mcpOAuth.authorizationServerMetadata(origin));
  }

  if (path === '/oauth/authorize') {
    if (method !== 'GET') return oauthMethodNotAllowed(ctx, 'GET');
    if (!ctx.ready || !ctx.state) return oauthSendHtml(ctx, 503, 'Archivio in caricamento', oauthErrorInner('L’archivio non è ancora pronto: riprova tra poco.'));
    const checked = mcpOAuth.cleanAuthorizeParams(ctx.state, ctx.params, {
      expectedResource: origin ? origin + '/api/mcp' : ''
    });
    if (checked.error && checked.fatal) {
      return oauthSendHtml(ctx, 400, 'Autorizzazione non valida', oauthErrorInner(checked.description));
    }
    if (checked.error) {
      return oauthRedirect(ctx, oauthRedirectUrl(checked.redirectUri, {
        error: checked.error,
        error_description: checked.description,
        state: checked.state
      }));
    }
    const request = checked.request;
    const sess = ctx.sess || null;
    if (!sess) {
      return oauthSendHtml(ctx, 200, 'Accedi per autorizzare', oauthLoginInner(request.clientName, false), ['/oauth-login.js']);
    }
    if (sess.role !== 'atleta') {
      return oauthSendHtml(ctx, 200, 'Accedi come atleta', oauthLoginInner(request.clientName, true), ['/oauth-login.js']);
    }
    const athlete = athleteOf(ctx, sess.athleteId);
    if (!athlete) {
      return oauthSendHtml(ctx, 404, 'Atleta non trovato', oauthErrorInner('L’account atleta non è stato trovato in questo archivio.'));
    }
    const snap = oauthSnapshot(ctx);
    const made = mcpOAuth.createAuthorizationRequest(ctx.state, sess.athleteId, request, Date.now());
    if (made.error) {
      return oauthSendHtml(ctx, 400, 'Autorizzazione non valida', oauthErrorInner(made.description));
    }
    if (!(await oauthSave(ctx, snap))) {
      return oauthSendHtml(ctx, 503, 'Salvataggio non riuscito', oauthErrorInner('Salvataggio non riuscito: riprova tra poco.'));
    }
    const stored = mcpOAuth.findAuthorizationRequest(ctx.state, made.request.id) || made.request;
    return oauthSendHtml(ctx, 200, 'Autorizza «' + request.clientName + '»', oauthConsentInner(stored, {}));
  }

  if (path === '/oauth/authorize/consent') {
    if (method !== 'POST') return oauthMethodNotAllowed(ctx, 'POST');
    if (!ctx.ready || !ctx.state) return oauthSendHtml(ctx, 503, 'Archivio in caricamento', oauthErrorInner('L’archivio non è ancora pronto: riprova tra poco.'));
    if (!oauthSameOrigin(ctx)) return oauthSendHtml(ctx, 403, 'Richiesta non valida', oauthErrorInner('La richiesta di consenso non proviene da questa pagina.'));
    const sess = ctx.sess || null;
    if (!sess || sess.role !== 'atleta') {
      return oauthSendHtml(ctx, 401, 'Accesso richiesto', oauthErrorInner('Accedi con l’account atleta e riprova ad autorizzare l’assistente.'));
    }
    const body = await oauthReadBody(ctx);
    const requestId = String(body.request_id || '');
    const requestRow = mcpOAuth.findAuthorizationRequest(ctx.state, requestId);
    if (!requestRow) return oauthSendHtml(ctx, 400, 'Richiesta non valida', oauthErrorInner('La richiesta di autorizzazione non esiste più o è scaduta: torna all’assistente e riprova.'));
    if (String(requestRow.athleteId || '') !== String(sess.athleteId || '')) {
      return oauthSendHtml(ctx, 403, 'Richiesta di un altro atleta', oauthErrorInner('Questa richiesta di autorizzazione appartiene a un altro atleta.'));
    }
    const decision = String(body.decision || 'allow').toLowerCase();
    const snap = oauthSnapshot(ctx);
    if (decision === 'deny' || decision === 'reject') {
      const denied = mcpOAuth.denyAuthorizationRequest(ctx.state, requestId, sess.athleteId, Date.now());
      if (denied.error) return oauthSendHtml(ctx, 400, 'Autorizzazione non valida', oauthErrorInner(denied.description));
      const saved = await oauthSave(ctx, snap, oauthAuditEntry(ctx, 'atleta', String(sess.athleteId), 'assistant.oauth-deny', String(sess.athleteId), {
        client: denied.clientId
      }));
      if (!saved) return oauthSendHtml(ctx, 503, 'Salvataggio non riuscito', oauthErrorInner('Autorizzazione non salvata: riprova tra poco.'));
      return oauthRedirect(ctx, oauthRedirectUrl(denied.redirectUri, {
        error: 'access_denied',
        error_description: 'L’atleta ha negato l’autorizzazione',
        state: denied.state
      }));
    }
    const rawScopes = body.scope !== undefined ? body.scope : body.scopes;
    const approved = mcpOAuth.approveAuthorizationRequest(ctx.state, requestId, sess.athleteId, {
      consent: body.consent,
      scopes: rawScopes,
      expiresInDays: body.expiresInDays
    }, Date.now());
    if (approved.error) {
      if (approved.keepRequest) {
        const still = mcpOAuth.findAuthorizationRequest(ctx.state, requestId) || requestRow;
        return oauthSendHtml(ctx, 400, 'Autorizza «' + (still.clientName || 'assistente') + '»', oauthConsentInner(still, {
          error: approved.description,
          selectedScopes: rawScopes === undefined ? [] : mcpOAuth.listOf(rawScopes),
          expiresInDays: body.expiresInDays,
          consent: body.consent === '1' || body.consent === 'on' || body.consent === true || body.consent === 'true'
        }));
      }
      return oauthSendHtml(ctx, 400, 'Autorizzazione non valida', oauthErrorInner(approved.description));
    }
    const saved = await oauthSave(ctx, snap, oauthAuditEntry(ctx, 'atleta', String(sess.athleteId), 'assistant.oauth-authorize', String(sess.athleteId), {
      client: approved.clientId,
      scopes: approved.scopes.length,
      expiryDays: approved.expiresInDays
    }));
    if (!saved) return oauthSendHtml(ctx, 503, 'Salvataggio non riuscito', oauthErrorInner('Autorizzazione non salvata: riprova tra poco.'));
    return oauthRedirect(ctx, oauthRedirectUrl(approved.redirectUri, {
      code: approved.code,
      state: approved.state
    }));
  }

  if (path === '/oauth/register') {
    if (method !== 'POST') return oauthMethodNotAllowed(ctx, 'POST');
    if (!ctx.ready || !ctx.state) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'archivio in caricamento, riprova tra poco');
    const body = await oauthReadBody(ctx);
    const snap = oauthSnapshot(ctx);
    const made = mcpOAuth.registerClient(ctx.state, body, Date.now());
    if (made.error) return oauthErrorJson(ctx, 400, made.error, made.description);
    const saved = await oauthSave(ctx, snap, oauthAuditEntry(ctx, 'sistema', 'oauth-client', 'assistant.oauth-register', made.client.client_id, {
      redirects: made.client.redirect_uris.length,
      authMethod: made.client.token_endpoint_auth_method
    }));
    if (!saved) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'salvataggio non riuscito: riprova');
    const out = Object.assign({}, made.client);
    if (made.clientSecret) {
      out.client_secret = made.clientSecret;
      out.client_secret_expires_at = 0;
    }
    return oauthJson(ctx, 201, out);
  }

  if (path === '/oauth/token') {
    if (method !== 'POST') return oauthMethodNotAllowed(ctx, 'POST');
    if (!ctx.ready || !ctx.state) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'archivio in caricamento, riprova tra poco');
    const body = await oauthReadBody(ctx);
    if (String(body.grant_type || '') !== 'authorization_code') {
      return oauthErrorJson(ctx, 400, 'unsupported_grant_type', 'grant_type supportato: authorization_code');
    }
    const auth = oauthClientAuth(ctx, body);
    if (!auth.ok) return oauthErrorJson(ctx, auth.status, auth.error, auth.description);
    const code = String(body.code || '');
    const verifier = String(body.code_verifier || '');
    let redirectUri = body.redirect_uri == null ? '' : String(body.redirect_uri);
    if (!code) return oauthErrorJson(ctx, 400, 'invalid_request', 'code obbligatorio');
    if (!verifier) return oauthErrorJson(ctx, 400, 'invalid_request', 'code_verifier PKCE obbligatorio');
    if (!redirectUri && list(auth.client.redirectUris).length === 1) redirectUri = auth.client.redirectUris[0];
    if (!redirectUri) return oauthErrorJson(ctx, 400, 'invalid_request', 'redirect_uri obbligatorio');
    const snap = oauthSnapshot(ctx);
    const redeemed = mcpOAuth.redeemAuthorizationCode(ctx.state, {
      code: code,
      clientId: auth.client.id,
      redirectUri: redirectUri,
      codeVerifier: verifier
    }, Date.now());
    if (redeemed.error) {
      return oauthErrorJson(ctx, redeemed.error === 'invalid_client' ? 401 : 400, redeemed.error, redeemed.description);
    }
    const scopeCount = String(redeemed.scope || '').split(/\s+/).filter(Boolean).length;
    const saved = await oauthSave(ctx, snap, oauthAuditEntry(ctx, 'assistente', String(auth.client.name || 'assistente'), 'assistant.oauth-token', redeemed.athleteId, {
      client: auth.client.id,
      access: redeemed.accessId,
      scopes: scopeCount
    }));
    if (!saved) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'salvataggio non riuscito: riprova');
    return oauthJson(ctx, 200, {
      access_token: redeemed.token,
      token_type: 'Bearer',
      expires_in: redeemed.expiresIn,
      scope: redeemed.scope
    }, { Pragma: 'no-cache' });
  }

  if (path === '/oauth/revoke') {
    if (method !== 'POST') return oauthMethodNotAllowed(ctx, 'POST');
    if (!ctx.ready || !ctx.state) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'archivio in caricamento, riprova tra poco');
    const body = await oauthReadBody(ctx);
    const auth = oauthClientAuth(ctx, body);
    if (!auth.ok) return oauthErrorJson(ctx, auth.status, auth.error, auth.description);
    const token = String(body.token || '');
    if (!token) return oauthErrorJson(ctx, 400, 'invalid_request', 'token obbligatorio');
    const access = assistant.accessByToken(ctx.state, token);
    if (!access) return oauthJson(ctx, 200, {});
    if (access.oauthClientId && String(access.oauthClientId) !== String(auth.client.id)) return oauthJson(ctx, 200, {});
    if (!assistant.isOpen(access, Date.now())) return oauthJson(ctx, 200, {});
    const snap = oauthSnapshot(ctx);
    const revoked = assistant.revokeAccess(ctx.state, access.athleteId, access.id, Date.now());
    if (!revoked.ok) return oauthJson(ctx, 200, {});
    const saved = await oauthSave(ctx, snap, oauthAuditEntry(ctx, 'assistente', String(auth.client.name || 'assistente'), 'assistant.oauth-revoke', access.athleteId, {
      client: auth.client.id,
      access: access.id
    }));
    if (!saved) return oauthErrorJson(ctx, 503, 'temporarily_unavailable', 'salvataggio non riuscito: riprova');
    return oauthJson(ctx, 200, {});
  }

  return oauthSendHtml(ctx, 404, 'Pagina non trovata', oauthErrorInner('Questa pagina OAuth non esiste.'));
}

async function handle(ctx) {
  if (ctx.pathname.indexOf('/api/assistant/') !== 0) return false;
  const path = ctx.pathname;
  const method = String(ctx.req.method || '').toUpperCase();

  if (ctx.role !== 'atleta') {
    return ctx.json(ctx.res, 403, { error: 'gli accessi per assistenti sono dell’atleta', code: 'assistant-role-required' });
  }
  if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
  const athlete = athleteOf(ctx, ctx.selfId);
  if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
  if (!(await sweepExpired(ctx))) {
    return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: scadenze non aggiornate, riprova' });
  }

  if (path === '/api/assistant/access' && method === 'GET') {
    return ctx.json(ctx.res, 200, {
      ok: true,
      endpoint: '/api/mcp',
      consentText: assistant.CONSENT_TEXT,
      consentVersion: assistant.CONSENT_VERSION,
      scopes: assistant.SCOPES,
      limits: {
        callsPerMinute: assistant.MCP_PER_MINUTE,
        callsPerDay: assistant.MCP_PER_DAY,
        pendingPerAccess: assistant.PENDING_PER_ACCESS
      },
      accesses: accessesWithLimits(ctx, athlete),
      requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
        return withPreview(ctx, athlete, row);
      })
    });
  }

  if (path === '/api/assistant/access' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    if (body.consent !== true) {
      return ctx.json(ctx.res, 400, {
        error: 'serve il consenso esplicito prima di collegare un assistente',
        consentText: assistant.CONSENT_TEXT
      });
    }
    const before = JSON.parse(JSON.stringify(ctx.state.assistantAccesses || []));
    const made = assistant.createAccess(ctx.state, athlete.id, {
      label: body.label,
      scopes: body.scopes,
      expiresInDays: body.expiresInDays,
      dailyLimit: body.dailyLimit,
      pendingLimit: body.pendingLimit
    }, Date.now());
    if (made.error) return ctx.json(ctx.res, 400, { error: made.error });
    const saved = await commit(ctx, function () {
      ctx.state.assistantAccesses = before;
    }, {
      role: 'atleta',
      user: athlete.id,
      action: 'assistant.access-create',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { label: made.access.label, scopes: made.access.scopes.length, expiryDays: made.access.expiresInDays }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: accesso non creato, riprova' });
    return ctx.json(ctx.res, 200, {
      ok: true,
      token: made.token,
      access: accessWithLimits(ctx, athlete, made.access),
      accesses: accessesWithLimits(ctx, athlete),
      endpoint: '/api/mcp',
      hint: 'Aggiungi come server MCP: POST ' + String(ctx.origin || '') + '/api/mcp con header Authorization: Bearer <token>. Il token si vede solo ora.'
    });
  }

  if (path === '/api/assistant/access/revoke' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const beforeAccesses = JSON.parse(JSON.stringify(ctx.state.assistantAccesses || []));
    const beforeRequests = JSON.parse(JSON.stringify(ctx.state.assistantRequests || []));
    const revoked = assistant.revokeAccess(ctx.state, athlete.id, String(body.id || ''), Date.now());
    if (revoked.error) return ctx.json(ctx.res, 404, { error: revoked.error });
    const saved = await commit(ctx, function () {
      ctx.state.assistantAccesses = beforeAccesses;
      ctx.state.assistantRequests = beforeRequests;
    }, {
      role: 'atleta',
      user: athlete.id,
      action: 'assistant.access-revoke',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { access: revoked.access.id, withdrawn: revoked.withdrawn }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: accesso non revocato, riprova' });
    return ctx.json(ctx.res, 200, {
      ok: true,
      withdrawn: revoked.withdrawn,
      accesses: accessesWithLimits(ctx, athlete),
      requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
        return withPreview(ctx, athlete, row);
      })
    });
  }

  if (path === '/api/assistant/access/rotate' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const beforeAccesses = JSON.parse(JSON.stringify(ctx.state.assistantAccesses || []));
    const beforeRequests = JSON.parse(JSON.stringify(ctx.state.assistantRequests || []));
    const rotated = assistant.rotateAccess(ctx.state, athlete.id, String(body.id || ''), Date.now());
    if (rotated.error) return ctx.json(ctx.res, 404, { error: rotated.error });
    const saved = await commit(ctx, function () {
      ctx.state.assistantAccesses = beforeAccesses;
      ctx.state.assistantRequests = beforeRequests;
    }, {
      role: 'atleta',
      user: athlete.id,
      action: 'assistant.access-rotate',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { access: rotated.access.id, previous: rotated.revoked.id, withdrawn: rotated.withdrawn }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: accesso non ruotato, riprova' });
    return ctx.json(ctx.res, 200, {
      ok: true,
      token: rotated.token,
      access: accessWithLimits(ctx, athlete, rotated.access),
      revoked: rotated.revoked,
      withdrawn: rotated.withdrawn,
      accesses: accessesWithLimits(ctx, athlete),
      requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
        return withPreview(ctx, athlete, row);
      }),
      endpoint: '/api/mcp',
      hint: 'Il nuovo token si vede solo ora: copialo adesso e aggiorna l’assistente.'
    });
  }

  if (path === '/api/assistant/access/pause' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const beforeAccesses = JSON.parse(JSON.stringify(ctx.state.assistantAccesses || []));
    const paused = assistant.pauseAccess(ctx.state, athlete.id, String(body.id || ''), Date.now());
    if (paused.error) return ctx.json(ctx.res, 404, { error: paused.error });
    if (!paused.changed) {
      return ctx.json(ctx.res, 200, {
        ok: true,
        changed: false,
        access: accessWithLimits(ctx, athlete, paused.access),
        accesses: accessesWithLimits(ctx, athlete),
        requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
          return withPreview(ctx, athlete, row);
        })
      });
    }
    const saved = await commit(ctx, function () {
      ctx.state.assistantAccesses = beforeAccesses;
    }, {
      role: 'atleta',
      user: athlete.id,
      action: 'assistant.access-pause',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { access: paused.access.id, paused: 1 }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: accesso non sospeso, riprova' });
    return ctx.json(ctx.res, 200, {
      ok: true,
      changed: true,
      access: accessWithLimits(ctx, athlete, paused.access),
      accesses: accessesWithLimits(ctx, athlete),
      requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
        return withPreview(ctx, athlete, row);
      })
    });
  }

  if (path === '/api/assistant/access/resume' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const beforeAccesses = JSON.parse(JSON.stringify(ctx.state.assistantAccesses || []));
    const resumed = assistant.resumeAccess(ctx.state, athlete.id, String(body.id || ''), Date.now());
    if (resumed.error) return ctx.json(ctx.res, 404, { error: resumed.error });
    if (!resumed.changed) {
      return ctx.json(ctx.res, 200, {
        ok: true,
        changed: false,
        access: accessWithLimits(ctx, athlete, resumed.access),
        accesses: accessesWithLimits(ctx, athlete),
        requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
          return withPreview(ctx, athlete, row);
        })
      });
    }
    const saved = await commit(ctx, function () {
      ctx.state.assistantAccesses = beforeAccesses;
    }, {
      role: 'atleta',
      user: athlete.id,
      action: 'assistant.access-resume',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { access: resumed.access.id, resumed: 1 }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: accesso non riattivato, riprova' });
    return ctx.json(ctx.res, 200, {
      ok: true,
      changed: true,
      access: accessWithLimits(ctx, athlete, resumed.access),
      accesses: accessesWithLimits(ctx, athlete),
      requests: assistant.pendingRequestsFor(ctx.state, athlete.id).map(function (row) {
        return withPreview(ctx, athlete, row);
      })
    });
  }

  if (path === '/api/assistant/request/reject' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const request = assistant.findRequest(ctx.state, athlete.id, String(body.id || ''));
    if (!request) return ctx.json(ctx.res, 404, { error: 'richiesta non trovata' });
    if (request.status !== assistant.STATUS.pending) {
      return ctx.json(ctx.res, 409, {
        error: request.status === assistant.STATUS.withdrawn
          ? 'la richiesta è scaduta o si è chiusa con l’accesso'
          : 'richiesta già decisa',
        status: request.status
      });
    }
    const beforeRequests = JSON.parse(JSON.stringify(ctx.state.assistantRequests || []));
    request.status = assistant.STATUS.rejected;
    request.decidedAt = Date.now();
    request.decidedBy = 'atleta';
    const requester = String(request.requester || '');
    const saved = await commit(ctx, function () {
      ctx.state.assistantRequests = beforeRequests;
    }, {
      role: 'assistente',
      user: requester,
      action: 'assistant.reject',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { kind: request.kind, requester: requester, access: request.accessId, request: request.id }
    });
    if (!saved) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: richiesta non rifiutata, riprova' });
    return ctx.json(ctx.res, 200, { ok: true, request: assistant.publicRequest(request) });
  }

  if (path === '/api/assistant/request/confirm' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const request = assistant.findRequest(ctx.state, athlete.id, String(body.id || ''));
    if (!request) return ctx.json(ctx.res, 404, { error: 'richiesta non trovata' });
    if (request.status !== assistant.STATUS.pending) {
      return ctx.json(ctx.res, 409, {
        error: request.status === assistant.STATUS.withdrawn
          ? 'la richiesta è scaduta o si è chiusa con l’accesso'
          : 'richiesta già decisa',
        status: request.status
      });
    }
    const access = list(ctx.state.assistantAccesses).find(function (row) {
      return row && row.id === request.accessId;
    });
    if (!access || !assistant.isOpen(access, Date.now())) {
      return ctx.json(ctx.res, 409, {
        error: 'l’accesso che l’ha chiesta è stato revocato o è scaduto: la richiesta non si applica',
        code: 'assistant-access-revoked'
      });
    }

    const beforeRequests = JSON.parse(JSON.stringify(ctx.state.assistantRequests || []));
    const undos = [];
    let applied = null;

    if (request.kind === 'diary') {
      const entry = Object.assign({}, request.payload);
      entry.id = 'ext_' + crypto.randomBytes(5).toString('hex');
      entry.loggedAt = Date.now();
      entry.source = 'assistente';
      const beforeLog = Array.isArray(athlete.foodLog) ? athlete.foodLog.slice() : null;
      athlete.foodLog = Array.isArray(athlete.foodLog) ? athlete.foodLog : [];
      athlete.foodLog.push(entry);
      if (athlete.foodLog.length > ingestBook.MAX_ENTRIES) {
        athlete.foodLog = athlete.foodLog.slice(-ingestBook.MAX_ENTRIES);
      }
      undos.push(function () {
        if (beforeLog) athlete.foodLog = beforeLog;
        else delete athlete.foodLog;
      });
      applied = { kind: 'diary', entry: entry };
    } else if (request.kind === 'recipe') {
      const cleaned = ctx.cleanRecipeInput(request.payload, ctx.state.foods);
      if (cleaned.error) return ctx.json(ctx.res, 409, { error: cleaned.error });
      const recipe = Object.assign({
        id: 'r_' + crypto.randomBytes(4).toString('hex'),
        created: Date.now(),
        ownerId: athlete.id,
        visibility: 'private'
      }, cleaned.recipe, {
        macros: recipeBook.computeMacros(cleaned.recipe, ctx.state.foods)
      });
      const beforeRecipes = Array.isArray(ctx.state.recipes) ? ctx.state.recipes.slice() : null;
      ctx.state.recipes = Array.isArray(ctx.state.recipes) ? ctx.state.recipes : [];
      ctx.state.recipes.push(recipe);
      undos.push(function () {
        if (beforeRecipes) ctx.state.recipes = beforeRecipes;
        else delete ctx.state.recipes;
      });
      applied = { kind: 'recipe', recipe: recipe };
    } else if (request.kind === 'plan') {
      const presets = nutritionBook.normalizePresets(ctx.state.nutritionPresets, ctx.state.schemes);
      const result = nutritionBook.changeLoad(athlete, ctx.state.schemes, presets, {
        index: Number(request.payload.index),
        load: String(request.payload.load || '')
      });
      if (result.error) return ctx.json(ctx.res, 409, { error: result.error });
      if (result.changed) {
        const beforeDay = Array.isArray(athlete.dayLoad) ? athlete.dayLoad.slice() : null;
        const beforeWeek = Array.isArray(athlete.week) ? athlete.week.slice() : null;
        const beforeReviews = Array.isArray(ctx.state.nutritionReviews) ? ctx.state.nutritionReviews.slice() : null;
        athlete.dayLoad = result.loads;
        athlete.week = result.week;
        const beforeSessionChanges = Array.isArray(athlete.sessionChanges) ? athlete.sessionChanges.slice() : null;
        if (Number(request.payload.index) === dayIndexFor(ctx.today)) {
          athlete.sessionChanges = (beforeSessionChanges || []).concat({
            date: ctx.today, from: result.before, to: result.after, at: Date.now(), by: 'assistente'
          }).slice(-60);
        }
        if (result.significant) {
          ctx.state.nutritionReviews = nutritionBook.queueReview(
            Array.isArray(ctx.state.nutritionReviews) ? ctx.state.nutritionReviews : [],
            athlete,
            result,
            result.schemeBefore,
            ctx.today,
            Number(request.payload.index),
            Date.now()
          );
        }
        undos.push(function () {
          if (beforeDay) athlete.dayLoad = beforeDay;
          else delete athlete.dayLoad;
          if (beforeSessionChanges) athlete.sessionChanges = beforeSessionChanges;
          else delete athlete.sessionChanges;
          if (beforeWeek) athlete.week = beforeWeek;
          else delete athlete.week;
          if (beforeReviews) ctx.state.nutritionReviews = beforeReviews;
          else delete ctx.state.nutritionReviews;
        });
        applied = {
          kind: 'plan',
          changed: true,
          day: Number(request.payload.index),
          load: String(request.payload.load || ''),
          significant: !!result.significant
        };
      } else {
        applied = {
          kind: 'plan',
          changed: false,
          day: Number(request.payload.index),
          load: String(request.payload.load || '')
        };
      }
    } else if (request.kind === 'race') {
      const raceId = String(request.payload && request.payload.raceId || '');
      const currentList = list(athlete.raceStrategies);
      const index = currentList.findIndex(function (row) { return row && row.id === raceId; });
      const current = index >= 0 ? currentList[index] : null;
      if (!current || current.status !== 'approved') {
        return ctx.json(ctx.res, 409, {
          error: 'il piano gara non è più approvato o non esiste: la richiesta non si applica',
          code: 'assistant-race-changed'
        });
      }
      if (Number(current.version) !== Number(request.payload && request.payload.version)) {
        return ctx.json(ctx.res, 409, {
          error: 'il piano gara è cambiato dopo la richiesta: ricarica prima di confermare',
          code: 'assistant-race-changed'
        });
      }
      const cleaned = productBook.cleanRace(request.payload && request.payload.plan, ctx.today);
      if (cleaned.error) {
        return ctx.json(ctx.res, 409, { error: cleaned.error, code: 'assistant-race-invalid' });
      }
      const now = Date.now();
      const next = Object.assign({}, cleaned.value, {
        id: current.id,
        version: (Number(current.version) || 0) + 1,
        status: 'approved',
        approvedBy: String(current.approvedBy || 'coach'),
        approvedAt: Number(current.approvedAt) || now,
        updatedAt: now,
        author: 'assistente',
        history: list(current.history).concat({ ...current, history: undefined }).slice(-10)
      });
      const beforeRace = Array.isArray(athlete.raceStrategies) ? athlete.raceStrategies.slice() : null;
      athlete.raceStrategies = currentList.slice();
      athlete.raceStrategies[index] = next;
      undos.push(function () {
        if (beforeRace) athlete.raceStrategies = beforeRace;
        else delete athlete.raceStrategies;
      });
      applied = { kind: 'race', raceId: next.id, version: next.version, racePlan: racePlanView(next) };
    } else if (request.kind === 'calendar') {
      const source = request.payload && typeof request.payload === 'object' ? request.payload : {};
      const cleaned = calendarBook.cleanEvent({
        title: source.title,
        type: source.type,
        date: source.date,
        time: source.time,
        minutes: source.minutes
      }, ctx.today);
      if (cleaned.error) {
        return ctx.json(ctx.res, 409, { error: cleaned.error, code: 'assistant-calendar-invalid' });
      }
      const event = Object.assign({
        id: 'ev_' + crypto.randomBytes(6).toString('hex'),
        createdAt: Date.now(),
        createdBy: 'assistente'
      }, cleaned.event, { athleteIds: [athlete.id] });
      const beforeEvents = Array.isArray(ctx.state.calendar && ctx.state.calendar.events)
        ? ctx.state.calendar.events.slice()
        : null;
      if (!ctx.state.calendar) ctx.state.calendar = { events: [] };
      ctx.state.calendar.events = Array.isArray(ctx.state.calendar.events) ? ctx.state.calendar.events : [];
      ctx.state.calendar.events.push(event);
      undos.push(function () {
        if (!ctx.state.calendar) return;
        if (beforeEvents) ctx.state.calendar.events = beforeEvents;
        else delete ctx.state.calendar.events;
      });
      applied = { kind: 'calendar', event: event };
    } else if (request.kind === 'calendar-done') {
      const source = request.payload && typeof request.payload === 'object' ? request.payload : {};
      const eventId = String(source.eventId || '');
      const date = String(source.date || '');
      const events = list(ctx.state.calendar && ctx.state.calendar.events);
      const event = events.find(function (row) { return row && row.id === eventId; }) || null;
      if (!event || event.cancelled || !calendarBook.isDate(date) || !calendarBook.occursOn(event, date)) {
        return ctx.json(ctx.res, 409, {
          error: 'la seduta non è più nel calendario in quella data: la richiesta non si applica',
          code: 'assistant-calendar-changed'
        });
      }
      const owners = list(event.athleteIds);
      if (owners.length && owners.indexOf(athlete.id) < 0) {
        return ctx.json(ctx.res, 409, {
          error: 'la seduta non è dell’atleta: la richiesta non si applica',
          code: 'assistant-calendar-changed'
        });
      }
      if (Array.isArray(event.skippedDates) && event.skippedDates.indexOf(date) >= 0) {
        return ctx.json(ctx.res, 409, {
          error: 'la seduta è saltata: la richiesta non si applica',
          code: 'assistant-calendar-changed'
        });
      }
      const beforeDone = Array.isArray(event.doneDates) ? event.doneDates.slice() : null;
      const doneDates = Array.isArray(event.doneDates) ? event.doneDates.slice() : [];
      const changed = doneDates.indexOf(date) < 0;
      if (changed) {
        doneDates.push(date);
        event.doneDates = doneDates.slice(-400);
        undos.push(function () {
          if (beforeDone) event.doneDates = beforeDone;
          else delete event.doneDates;
        });
      }
      applied = {
        kind: 'calendar-done',
        eventId: String(event.id || ''),
        date: date,
        title: String(event.title || ''),
        done: true,
        changed: changed
      };
    } else {
      return ctx.json(ctx.res, 400, { error: 'tipo di richiesta sconosciuto' });
    }

    request.status = assistant.STATUS.confirmed;
    request.decidedAt = Date.now();
    request.decidedBy = 'atleta';
    const requester = String(request.requester || '');
    const saved = await commit(ctx, function () {
      ctx.state.assistantRequests = beforeRequests;
      undos.forEach(function (fn) { fn(); });
    }, {
      role: 'assistente',
      user: requester,
      action: 'assistant.write',
      target: athlete.id,
      ip: ctx.ip || '',
      ok: true,
      meta: { kind: request.kind, requester: requester, access: request.accessId, request: request.id }
    });
    if (!saved) {
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: nessuna modifica applicata, riprova' });
    }
    const payload = { ok: true, request: assistant.publicRequest(request), applied: applied };
    if (request.kind === 'diary') {
      payload.athleteId = athlete.id;
      payload.foodLog = athlete.foodLog || [];
      payload.hydration = athlete.hydration || [];
    } else if (request.kind === 'recipe') {
      payload.recipes = visibleRecipesFor(athlete, ctx.state);
    } else if (request.kind === 'plan') {
      payload.athleteId = athlete.id;
      payload.dayLoad = athlete.dayLoad || [];
      payload.week = athlete.week || [];
    } else if (request.kind === 'race') {
      payload.athleteId = athlete.id;
      payload.raceStrategies = list(athlete.raceStrategies);
    } else if (request.kind === 'calendar') {
      payload.athleteId = athlete.id;
      payload.events = list(ctx.state.calendar && ctx.state.calendar.events);
    } else if (request.kind === 'calendar-done') {
      payload.athleteId = athlete.id;
      payload.events = list(ctx.state.calendar && ctx.state.calendar.events);
    }
    return ctx.json(ctx.res, 200, payload);
  }

  return ctx.json(ctx.res, 405, { error: 'operazione non consentita' });
}

module.exports = {
  handle,
  publicHandle,
  oauthHandle,
  TOOLS,
  PROTOCOL_VERSION,
  toolsFor,
  notifyAssistantRequest,
  noticeRequestText,
  runExpiryReminders,
  expiryNoticeText,
  runPausedReminders,
  pausedNoticeText,
  runIdleReminders,
  idleNoticeText
};
