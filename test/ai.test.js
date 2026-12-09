'use strict';
/* L'assistente AI: propone solo nel proprio ambito, non inventa alimenti, non
   applica niente senza approvazione. Qui si prova la logica pura, senza rete:
   la chiamata al fornitore resta in routes/ai.js. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../ai.js');

function archive() {
  return {
    foods: [
      { id: 'f1', name: 'Pasta', category: 'Cereali', kcal: 350, p: 12, c: 70, fat: 2 },
      { id: 'f2', name: 'Petto di pollo', category: 'Carne', kcal: 165, p: 31, c: 0, fat: 3.6 }
    ],
    schemes: [{ id: 's1', name: 'Base', load: 'moderato', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }] }] }],
    athletes: [{ id: 'a1', name: 'Anna', week: [null, null, null, null, null, null, null], dayLoad: [] }],
    nutritionPresets: {},
    calendar: { events: [] }
  };
}

const athlete = { id: 'a1', name: 'Anna', goal: 'gara', weight: 60 };

test('ogni ruolo propone solo nel proprio ambito', function () {
  assert.deepEqual(A.domainsFor('nutrizionista'), ['nutrition']);
  assert.deepEqual(A.domainsFor('coach'), ['training']);
  assert.deepEqual(A.domainsFor('nutricoach'), ['nutrition', 'training'], 'il nutricoach copre entrambi gli ambiti');
  assert.deepEqual(A.domainsFor('admin'), ['nutrition', 'training']);
  assert.deepEqual(A.domainsFor('atleta'), ['training'], 'l’atleta propone solo il proprio allenamento');
  assert.equal(A.allowed('coach', 'nutrition'), false, 'il coach non scrive la nutrizione');
  assert.equal(A.allowed('nutrizionista', 'training'), false, 'il nutrizionista non scrive l’allenamento');
  assert.equal(A.allowed('nutricoach', 'training'), true);
  assert.equal(A.allowed('atleta', 'training'), true);
  assert.equal(A.allowed('atleta', 'nutrition'), false, 'la dieta non è dell’atleta');
});

test('senza chiave l’assistente è spento e non espone niente', function () {
  const off = A.config({});
  assert.equal(off.configured, false);
  assert.equal(off.model, 'gpt-4o-mini');
  const on = A.config({ AI_API_KEY: 'chiave-di-prova', AI_MODEL: 'modello-prova' });
  assert.equal(on.configured, true);
  assert.equal(on.model, 'modello-prova');
  /* La base del fornitore si può cambiare: qualunque servizio compatibile. */
  const local = A.config({ AI_API_KEY: 'x', AI_BASE_URL: 'http://locale:8080/v1/' });
  assert.equal(local.baseUrl, 'http://locale:8080/v1', 'la barra finale non deve restare');
});

test('i messaggi dicono che la proposta va approvata e contengono gli alimenti veri', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const messages = A.buildMessages({ domain: 'nutrition', brief: 'una giornata intensa', context: context });
  assert.equal(messages.length, 2);
  assert.match(messages[0].content, /approva/, 'la regola dell’approvazione deve essere scritta');
  assert.match(messages[0].content, /JSON/);
  assert.match(messages[1].content, /una giornata intensa/);
  assert.match(messages[1].content, /f1 · Pasta/, 'il modello deve ricevere gli alimenti veri, con gli id');
  assert.match(messages[1].content, /Pranzo/, 'i pasti ammessi sono quelli del diario');
  assert.doesNotMatch(messages[1].content, /sk-/, 'nessuna chiave nel testo della richiesta');
});

test('un alimento inventato non entra nella proposta: si scarta e si conta', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const answer = JSON.stringify({
    title: 'Piano intenso',
    load: 'intenso',
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 120 }, { foodId: 'f_inventato', grams: 80 }] }],
    note: 'prova'
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || 'proposta non valida');
  assert.deepEqual(parsed.value.meals[0].items, [{ foodId: 'f1', grams: 120 }]);
  assert.deepEqual(parsed.unknown, ['f_inventato']);
  assert.equal(parsed.value.load, 'intenso');
});

test('una proposta senza alimenti veri viene rifiutata invece di essere applicata vuota', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const parsed = A.parseProposal(JSON.stringify({ meals: [{ name: 'Pranzo', items: [{ foodId: 'f_x', grams: 100 }] }] }), { domain: 'nutrition', context: context });
  assert.ok(parsed.error);
  assert.match(parsed.error, /inventat/);
});

test('grammature fuori scala si fermano ai limiti e i pasti sono quelli canonici', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const answer = JSON.stringify({
    meals: [
      { name: 'colazione', items: [{ foodId: 'f1', grams: 1000 }, { foodId: 'f2', grams: 1 }] },
      { name: 'pasto inventato', items: [{ foodId: 'f1', grams: 100 }] }
    ]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.meals.length, 1, 'il pasto che non esiste non entra');
  assert.equal(parsed.value.meals[0].name, 'Colazione');
  assert.deepEqual(parsed.value.meals[0].items.map(row => row.grams), [500, 5]);
});

test('una settimana di allenamento: giorni validi, sport ammessi, minuti sensati', function () {
  const context = A.buildContext(archive(), athlete, 'training');
  const answer = JSON.stringify({
    title: 'Settimana di carico',
    sessions: [
      { day: 0, title: 'Rulli Z2', sport: 'ciclismo', minutes: 90, load: 'moderato' },
      { day: 9, title: 'Giorno che non esiste', sport: 'ciclismo', minutes: 60 },
      { day: 2, title: 'Corsa', sport: 'pattinaggio', minutes: 4, load: 'gara' },
      { day: 3, title: 'Palestra', sport: 'palestra', minutes: 45, load: 'intenso' }
    ]
  });
  const parsed = A.parseProposal(answer, { domain: 'training', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.deepEqual(parsed.value.sessions.map(row => row.day), [0, 3]);
  assert.equal(parsed.value.sessions[0].minutes, 90, 'una seduta troppo corta si scarta');
  assert.equal(parsed.value.sessions[1].sport, 'palestra');
});

test('la risposta si legge anche dentro un blocco di codice o una frase', function () {
  const context = A.buildContext(archive(), athlete, 'training');
  const wrapped = 'Ecco la proposta:\n```json\n{"title":"Settimana","sessions":[{"day":1,"title":"Corsa","sport":"corsa","minutes":40,"load":"leggero"}]}\n```\nSpero vada bene.';
  const parsed = A.parseProposal(wrapped, { domain: 'training', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.sessions[0].day, 1);
  assert.equal(A.parseProposal('non è json', { domain: 'training', context: context }).error !== undefined, true);
});

test('approvare la nutrizione crea lo schema, lo assegna al giorno e diventa predefinito', function () {
  const state = archive();
  const proposal = {
    kind: 'nutrition',
    title: 'Intenso con pasta',
    load: 'intenso',
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 150 }] }],
    assignDay: 2,
    asPreset: true,
    note: ''
  };
  const applied = A.applyProposal(state, proposal, { athleteId: 'a1', by: 'st_x', at: 5, idFor: prefix => prefix + '_1' });
  assert.equal(applied.kind, 'nutrition');
  assert.equal(state.schemes.length, 2, 'lo schema nuovo si aggiunge, non sostituisce');
  assert.equal(state.schemes[1].name, 'Intenso con pasta');
  assert.equal(state.athletes[0].week[2], 'scheme_1');
  /* La dieta è nutrizione, il carico del giorno è allenamento: approvare una
     dieta non tocca il carico, che resta quello deciso dal coach. */
  assert.notEqual(state.athletes[0].dayLoad[2], 'intenso', 'il carico del giorno non segue la dieta');
  assert.equal(state.nutritionPresets.intenso, 'scheme_1', 'il predefinito del carico viene dalla proposta');
  assert.equal(state.schemes[1].source, 'ai', 'nello schema resta scritto da dove arriva');
});

test('approvare l’allenamento scrive gli eventi nella settimana e aggiorna il carico', function () {
  const state = archive();
  const proposal = {
    kind: 'training',
    title: 'Settimana',
    sessions: [
      { day: 2, title: 'Rulli', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' },
      { day: 0, title: 'Riposo attivo', sport: 'corsa', minutes: 30, load: 'leggero', note: '' }
    ],
    note: ''
  };
  let counter = 0;
  const applied = A.applyProposal(state, proposal, { athleteId: 'a1', today: '2026-12-02', by: 'st_c', at: 7, idFor: prefix => prefix + '_' + (++counter) });
  assert.equal(applied.kind, 'training');
  assert.equal(state.calendar.events.length, 2);
  /* Il mercoledì è oggi, il lunedì è passato: si propone la settimana dopo. */
  assert.equal(state.calendar.events[0].startDate, '2026-12-02');
  assert.equal(state.calendar.events[1].startDate, '2026-12-07');
  assert.deepEqual(state.calendar.events[0].athleteIds, ['a1']);
  assert.equal(state.calendar.events[0].type, 'allenamento');
  assert.equal(state.athletes[0].dayLoad[2], 'intenso');
  assert.equal(state.athletes[0].dayLoad[0], 'leggero');
});

test('una proposta per un atleta che non esiste non si applica', function () {
  const state = archive();
  const applied = A.applyProposal(state, { kind: 'nutrition', title: 'x', load: 'moderato', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }] }] }, { athleteId: 'a_sparito' });
  assert.ok(applied.error);
  assert.equal(state.schemes.length, 1, 'nulla è stato scritto');
});

test('approvare può riscrivere uno schema esistente invece di crearne un altro', function () {
  const state = archive();
  const proposal = {
    kind: 'nutrition',
    title: 'Base più leggera',
    load: 'leggero',
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f2', grams: 150 }] }],
    assignDay: null,
    asPreset: false,
    note: ''
  };
  const applied = A.applyProposal(state, proposal, { athleteId: 'a1', replaceSchemeId: 's1', by: 'st_n', at: 9, idFor: prefix => prefix + '_2' });
  assert.equal(applied.replaced, true, 'era una modifica, non una creazione');
  assert.equal(applied.schemeId, 's1', 'lo schema tiene il suo identificativo: i giorni restano agganciati');
  assert.equal(state.schemes.length, 1, 'non si aggiunge un secondo schema');
  assert.deepEqual(state.schemes[0].meals[0].items, [{ foodId: 'f2', grams: 150 }]);
  assert.equal(state.schemes[0].load, 'leggero');
  assert.equal(state.schemes[0].updatedBy, 'st_n', 'la modifica lascia scritto chi l’ha approvata');
});

test('se lo schema da modificare è sparito la proposta non si applica', function () {
  const state = archive();
  const applied = A.applyProposal(state, { kind: 'nutrition', title: 'x', load: 'moderato', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }] }] }, { athleteId: 'a1', replaceSchemeId: 's_sparito' });
  assert.ok(applied.error);
  assert.equal(state.schemes.length, 1, 'lo schema esistente resta com’era');
});

test('l’AI può proporre un alimento nuovo, con le calorie ricalcolate dai macro', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const answer = JSON.stringify({
    title: 'Con quinoa',
    load: 'moderato',
    newFoods: [{ key: 'quinoa', name: 'Quinoa', category: 'Cereali', unit: 'g', kcal: 5000, p: 14, c: 64, fat: 6 }],
    meals: [{ name: 'Pranzo', items: [{ foodId: 'new:quinoa', grams: 100 }] }]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.foods.length, 1, 'l’alimento nuovo resta nella proposta');
  /* 5000 kcal non è credibile: si ricalcola dai macro (4/4/9) invece di accettarlo. */
  assert.equal(parsed.value.foods[0].kcal, 14 * 4 + 64 * 4 + 6 * 9);
  assert.deepEqual(parsed.value.meals[0].items, [{ foodId: 'new:quinoa', grams: 100 }]);
  assert.match(A.summary(parsed.value), /\+1 alimenti nuovi/);
});

test('un alimento che esiste già non viene duplicato in libreria', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const answer = JSON.stringify({
    newFoods: [{ key: 'pasta', name: 'pasta', kcal: 300, p: 10, c: 60, fat: 1 }],
    meals: [{ name: 'Pranzo', items: [{ foodId: 'new:pasta', grams: 100 }] }]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.foods.length, 0, 'niente doppioni');
  assert.deepEqual(parsed.value.meals[0].items, [{ foodId: 'f1', grams: 100 }], 'si usa la pasta che c’è');
  assert.deepEqual(parsed.mapped, ['pasta']);
});

test('approvare aggiunge gli alimenti nuovi alla libreria, segnati come non verificati', function () {
  const state = archive();
  const proposal = {
    kind: 'nutrition',
    title: 'Con quinoa',
    load: 'moderato',
    meals: [{ name: 'Pranzo', items: [{ foodId: 'new:quinoa', grams: 100 }] }],
    foods: [{ key: 'quinoa', name: 'Quinoa', category: 'Cereali', unit: 'g', kcal: 366, p: 14, c: 64, fat: 6 }],
    assignDay: null,
    asPreset: false,
    note: ''
  };
  const applied = A.applyProposal(state, proposal, { athleteId: 'a1', by: 'st_n', at: 3, idFor: prefix => prefix + '_9' });
  assert.equal(applied.foods.length, 1);
  const food = state.foods.filter(row => row.id === applied.foods[0].id)[0];
  assert.equal(food.name, 'Quinoa');
  assert.equal(food.kcal, 366);
  assert.equal(food.source, 'ai', 'si sa da dove arriva');
  assert.equal(food.verified, false, 'i valori sono proposti, non verificati');
  const scheme = state.schemes.filter(row => row.id === applied.schemeId)[0];
  assert.deepEqual(scheme.meals[0].items, [{ foodId: food.id, grams: 100 }], 'lo schema punta all’alimento vero');
});

test('un alimento nuovo senza valori non entra e la proposta resta senza alimenti', function () {
  const context = A.buildContext(archive(), athlete, 'nutrition');
  const answer = JSON.stringify({
    newFoods: [{ key: 'x', name: 'Prodotto misterioso' }],
    meals: [{ name: 'Pranzo', items: [{ foodId: 'new:x', grams: 100 }] }]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.error, 'senza valori non c’è niente da aggiungere');
  assert.match(parsed.error, /inventat/);
});

test('la riga per il client non porta dentro la chiave né campi interni', function () {
  const row = A.publicRow({
    id: 'ai_1', kind: 'training', athleteId: 'a1', status: 'proposta', createdAt: 1,
    summary: '2 sedute', unknown: 0, brief: '', payload: { kind: 'training', title: 'x', sessions: [], note: '' },
    source: { provider: 'api.esempio.test', model: 'm', promptVersion: 'ai-1' },
    key: 'da-non-mostrare'
  });
  assert.equal(row.id, 'ai_1');
  assert.equal(Object.prototype.hasOwnProperty.call(row, 'key'), false);
  assert.equal(A.summary({ kind: 'training', sessions: [{ minutes: 60 }, { minutes: 30 }] }), '2 sedute · 90 minuti');
});

test('la data di un giorno già passato slitta alla settimana dopo', function () {
  /* 2 dicembre 2026 è un mercoledì: il lunedì della settimana è il 30 novembre. */
  assert.equal(A.weekStart('2026-12-02'), '2026-11-30');
  assert.equal(A.dateForDay('2026-12-02', 2), '2026-12-02', 'oggi resta oggi');
  assert.equal(A.dateForDay('2026-12-02', 0), '2026-12-07', 'il lunedì passato va alla settimana dopo');
  assert.equal(A.weekStart('non-una-data'), '');
});


/* Accesso con il proprio account al fornitore: niente chiave da incollare. La
   rotta si prova senza rete, perché lo scambio del codice avviene solo nel
   ritorno dal fornitore. */
function connectCtx(overrides) {
  const capture = { code: 0, body: null, redirect: '' };
  const base = {
    pathname: '/api/ai/connect',
    req: { method: 'POST' },
    params: new URLSearchParams(),
    role: 'coach',
    isStaff: true,
    selfId: '',
    identity: 'st_prova',
    origin: 'https://fuel-coach.example',
    state: {},
    ready: true,
    settings: {},
    today: '2026-12-02',
    body: async function () { return { provider: 'openrouter' }; },
    save: async function () { return true; },
    audit: function () {},
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  };
  const box = { capture: capture, ctx: Object.assign(base, overrides || {}) };
  box.ctx.res = { writeHead: function (code, headers) { capture.code = code; capture.redirect = headers && headers.Location || ''; }, end: function () {} };
  return box;
}

test('l’accesso al fornitore è dello staff con un ambito, e solo su HTTPS', async function () {
  const aiRoutes = require('../routes/ai.js');
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);

    /* Anche l'atleta ha il proprio: collega il proprio account, non quello di
       un altro, e la chiave che torna resta sigillata sul suo. */
    const athlete = connectCtx({ role: 'atleta', identity: 'a1' });
    await aiRoutes.handle(athlete.ctx);
    assert.equal(athlete.capture.code, 200);
    const athleteUrl = new URL(athlete.capture.body.url);
    assert.equal(athleteUrl.searchParams.get('callback_url'), 'https://fuel-coach.example/api/ai/callback');

    /* Su HTTP il codice di ritorno viaggerebbe in chiaro. */
    const insecure = connectCtx({ origin: 'http://fuel-coach.example' });
    await aiRoutes.handle(insecure.ctx);
    assert.equal(insecure.capture.code, 400);
    assert.equal(insecure.capture.body.code, 'ai-connect-insecure');

    const ok = connectCtx({});
    await aiRoutes.handle(ok.ctx);
    assert.equal(ok.capture.code, 200);
    const url = new URL(ok.capture.body.url);
    assert.equal(url.origin + url.pathname, 'https://openrouter.ai/auth');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('callback_url'), 'https://fuel-coach.example/api/ai/callback');
    assert.ok(url.searchParams.get('state'), 'lo state monouso lega il ritorno alla persona');
    assert.ok(typeof url.searchParams.get('code_challenge') === 'string' && url.searchParams.get('code_challenge').length > 20);
    assert.ok(ok.capture.body.providers.some(function (row) { return row.key === 'openrouter'; }), 'la piattaforma si può collegare');

    /* Chi ha solo la chiave non vede il collegamento: lo stato dice come è
       arrivata la chiave, e le piattaforme disponibili. */
    const A2 = require('../ai.js');
    const status = aiRoutes.statusFor('nutrizionista', A2.config({}), null);
    assert.equal(status.configured, false);
    assert.ok(Array.isArray(status.login) && status.login.some(function (row) { return row.key === 'openrouter'; }));
    const connected = aiRoutes.statusFor('coach', A2.config({ AI_API_KEY: 'sk-or-v1-abcdef123456' }), { provider: 'openrouter', method: 'login', account: 'OpenRouter', masked: '3456' });
    assert.equal(connected.method, 'login');
    assert.equal(connected.provider, 'openrouter');
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

test('un ritorno senza state valido non collega niente e lo dice', async function () {
  const aiRoutes = require('../routes/ai.js');
  const box = connectCtx({ pathname: '/api/ai/callback', req: { method: 'GET' } });
  box.ctx.params = new URLSearchParams('state=inventato&code=codice-1');
  box.ctx.sess = null;
  const handled = await aiRoutes.publicHandle(box.ctx);
  assert.equal(handled, true);
  assert.equal(box.capture.code, 302, 'si torna all’app con l’esito');
  assert.match(box.capture.redirect, /ai=scaduto/, 'lo state monouso non vale due volte');
  assert.doesNotMatch(box.capture.redirect, /codice-1/, 'il codice non resta nell’indirizzo');
});

test('un ritorno annullato dal fornitore non cambia niente', async function () {
  const aiRoutes = require('../routes/ai.js');
  const box = connectCtx({ pathname: '/api/ai/callback', req: { method: 'GET' } });
  box.ctx.params = new URLSearchParams('error=access_denied');
  const handled = await aiRoutes.publicHandle(box.ctx);
  assert.equal(handled, true);
  assert.match(box.capture.redirect, /ai=annullato/);
});


/* L'approvazione salva **tutto** il piano che l'assistente ha scritto: gli
   alimenti nuovi, lo schema con i suoi pasti, il giorno, il predefinito e — per
   l'allenamento — ogni seduta in calendario con la sua data e il suo carico.
   E se il salvataggio non riesce non resta niente: nemmeno un alimento. */
function approveBox(domain, answer) {
  const state = {
    foods: [{ id: 'f1', name: 'Pasta', category: 'Cereali', kcal: 350, p: 12, c: 70, fat: 2 }],
    schemes: [{ id: 's1', name: 'Base', load: 'moderato', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }] }] }],
    athletes: [{ id: 'a1', name: 'Anna', week: [null, null, null, null, null, null, null], dayLoad: ['moderato', 'moderato', 'moderato', 'moderato', 'moderato', 'moderato', 'moderato'] }],
    nutritionPresets: {},
    calendar: { events: [] },
    notifications: [],
    aiProposals: []
  };
  const context = A.buildContext(state, { id: 'a1', name: 'Anna', goal: 'gara' }, domain);
  const parsed = A.parseProposal(answer, { domain: domain, context });
  assert.equal(parsed.error, undefined, parsed.error || '');
  state.aiProposals.push({
    id: 'ai_1', kind: domain, athleteId: 'a1', status: 'proposta', createdAt: 1,
    payload: parsed.value, replaceSchemeId: '', summary: A.summary(parsed.value)
  });
  const capture = {};
  const box = {
    state: state,
    capture: capture,
    ctx: {
      pathname: '/api/ai/proposal/approve',
      req: { method: 'POST' },
      params: new URLSearchParams(),
      role: domain === 'nutrition' ? 'nutrizionista' : 'coach',
      isStaff: true,
      selfId: '',
      identity: 'st_prova',
      today: '2026-12-02',
      ready: true,
      state: state,
      body: async function () { return { id: 'ai_1' }; },
      save: async function () { return box.saveOk !== false; },
      audit: function () {},
      notify: function (to, text, meta) { state.notifications.push({ to: to, text: text, meta: meta || {} }); },
      json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
    }
  };
  return box;
}

const NUTRITION_PLAN = JSON.stringify({
  title: 'Giorno nuovo',
  load: 'moderato',
  meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }, { foodId: 'new:quinoa', grams: 80 }] }],
  newFoods: [{ key: 'quinoa', name: 'Quinoa', category: 'Cereali', unit: 'g', kcal: 366, p: 14, c: 64, fat: 6 }],
  assignDay: 2,
  asPreset: true,
  note: ''
});

const TRAINING_WEEK = JSON.stringify({
  title: 'Settimana nuova',
  sessions: [
    { day: 5, title: 'Rulli', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' },
    { day: 0, title: 'Corsa', sport: 'corsa', minutes: 30, load: 'leggero', note: '' }
  ],
  note: ''
});

test('approvare la dieta salva alimenti, schema, giorno e predefinito, e lo dice all’atleta', async function () {
  const aiRoutes = require('../routes/ai.js');
  const box = approveBox('nutrition', NUTRITION_PLAN);
  await aiRoutes.handle(box.ctx);
  assert.equal(box.capture.code, 200, JSON.stringify(box.capture.body).slice(0, 200));
  const state = box.state;
  assert.equal(state.schemes.length, 2, 'lo schema del piano è salvato');
  const made = state.schemes[1];
  assert.equal(made.meals.length, 1);
  assert.equal(made.meals[0].items.length, 2, 'tutti gli alimenti del pasto');
  const quinoa = state.foods.find(function (food) { return food.name === 'Quinoa'; });
  assert.ok(quinoa, 'l’alimento nuovo è in libreria');
  assert.equal(quinoa.source, 'ai');
  assert.equal(quinoa.verified, false, 'proposto, non verificato');
  assert.equal(made.meals[0].items[1].foodId, quinoa.id, 'lo schema punta all’alimento vero');
  assert.equal(state.athletes[0].week[2], made.id, 'il giorno è assegnato');
  assert.equal(state.nutritionPresets.moderato, made.id, 'il predefinito del carico è salvato');
  assert.equal(state.notifications.length, 1, 'l’atleta lo sa');
  assert.equal(state.notifications[0].to, 'a1');
  assert.equal(state.aiProposals[0].status, 'approvata');
});

test('approvare la settimana mette in calendario ogni seduta con data e carico', async function () {
  const aiRoutes = require('../routes/ai.js');
  const box = approveBox('training', TRAINING_WEEK);
  await aiRoutes.handle(box.ctx);
  assert.equal(box.capture.code, 200, JSON.stringify(box.capture.body).slice(0, 200));
  const state = box.state;
  assert.equal(state.calendar.events.length, 2, 'una seduta per ogni giorno proposto');
  /* 2 dicembre 2026 è mercoledì: sabato resta questa settimana, lunedì va alla
     successiva. Le sedute si cercano per data, non per posizione: l'ordine non è
     parte del piano. */
  const eventAt = function (date) {
    return state.calendar.events.find(function (event) { return event.startDate === date; }) || null;
  };
  assert.ok(eventAt('2026-12-05'), 'il sabato di questa settimana');
  assert.ok(eventAt('2026-12-07'), 'il lunedì della settimana dopo');
  assert.deepEqual(eventAt('2026-12-05').athleteIds, ['a1']);
  assert.equal(eventAt('2026-12-05').type, 'allenamento');
  assert.equal(eventAt('2026-12-05').load, 'intenso');
  assert.equal(state.athletes[0].dayLoad[5], 'intenso', 'il carico del sabato');
  assert.equal(state.athletes[0].dayLoad[0], 'leggero', 'il carico del lunedì');
  assert.equal(state.notifications.length, 1, 'l’atleta lo sa');
  assert.equal(state.aiProposals[0].status, 'approvata');
});

test('se il salvataggio non riesce l’approvazione non lascia niente', async function () {
  const aiRoutes = require('../routes/ai.js');
  const box = approveBox('nutrition', NUTRITION_PLAN);
  box.saveOk = false;
  await aiRoutes.handle(box.ctx);
  assert.equal(box.capture.code, 503, 'il salvataggio fallito si dice');
  assert.equal(box.capture.body.code, 'ai-save');
  const state = box.state;
  assert.equal(state.schemes.length, 1, 'nessuno schema nuovo');
  assert.equal(state.foods.length, 1, 'nemmeno un alimento nuovo resta in libreria');
  assert.equal(state.athletes[0].week[2], null, 'nessun giorno assegnato');
  assert.deepEqual(state.nutritionPresets, {}, 'nessun predefinito');
  assert.equal(state.notifications.length, 0, 'nessun avviso per un piano che non c’è');
  assert.equal(state.aiProposals[0].status, 'proposta', 'la proposta resta da decidere');
});
