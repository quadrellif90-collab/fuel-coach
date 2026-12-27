'use strict';

/* Conflitti nelle proposte AI: quando una proposta viene generata o approvata
   si dicono eventuali conflitti con memoria del coach, allergeni, una gara
   approvata, malattia o infortunio o una giornata speciale, spiegando cosa
   cambia. L'approvazione resta manuale e una proposta in conflitto non entra
   senza conferma. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const A = require('../ai.js');
const aiRoutes = require('../routes/ai.js');
const secrets = require('../secrets.js');

const TODAY = '2026-12-02';

function library() {
  return {
    foods: [
      { id: 'f1', name: 'Pane integrale', category: 'Cereali', kcal: 240, p: 8, c: 40, fat: 2, allergens: 'glutine, sesamo' },
      { id: 'f2', name: 'Yogurt greco', category: 'Latticini', kcal: 57, p: 10, c: 3.6, fat: 0.4, allergens: 'lattosio' },
      { id: 'f3', name: 'Pasta di semola', category: 'Cereali', kcal: 350, p: 11, c: 71, fat: 1.5, allergens: '' }
    ],
    schemes: [],
    athletes: [],
    calendar: { events: [] }
  };
}

function athleteBase() {
  return { id: 'a1', name: 'Anna', allergens: [], injuries: [], raceStrategies: [], coachMemory: {} };
}

test('conflitto con gli allergeni: dice quale alimento, pasto e grammatura cambiano', function () {
  const state = library();
  const athlete = athleteBase();
  athlete.allergens = ['glutine'];
  const proposal = {
    kind: 'nutrition', title: 'Giorno', load: 'moderato', assignDay: null, foods: [],
    meals: [{ name: 'Colazione', items: [{ foodId: 'f1', grams: 80 }] }]
  };
  const conflicts = A.proposalConflicts(proposal, state, athlete, { today: TODAY });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].type, 'allergens');
  assert.equal(conflicts[0].title, 'Allergeni');
  assert.match(conflicts[0].detail, /Pane integrale/);
  assert.match(conflicts[0].detail, /glutine/);
  assert.match(conflicts[0].detail, /Colazione/);
  assert.match(conflicts[0].detail, /80 g/);
  assert.equal(A.proposalConflicts(proposal, state, athleteBase(), { today: TODAY }).length, 0,
    'senza allergeni dichiarati nessun conflitto');
});

test('conflitto con la memoria del coach: alimenti da evitare, preferenze e infortuni', function () {
  const state = library();
  const athlete = athleteBase();
  athlete.coachMemory = { avoidFoods: 'latticini e uova', preferences: 'preferisce la pasta integrale' };
  const nutrition = {
    kind: 'nutrition', title: 'Giorno', load: 'moderato', assignDay: null, foods: [],
    meals: [{ name: 'Cena', items: [{ foodId: 'f2', grams: 150 }, { foodId: 'f3', grams: 90 }] }]
  };
  const conflicts = A.proposalConflicts(nutrition, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'coach-memory'; });
  assert.equal(conflicts.length, 2);
  assert.ok(conflicts.some(function (row) {
    return /Alimenti da evitare/.test(row.detail) && /Yogurt greco/.test(row.detail) && /Cena, 150 g/.test(row.detail);
  }), 'alimento da evitare riconosciuto dalla categoria');
  assert.ok(conflicts.some(function (row) {
    return /Preferenze/.test(row.detail) && /Pasta di semola/.test(row.detail) && /90 g/.test(row.detail);
  }));

  const trainingAthlete = athleteBase();
  trainingAthlete.coachMemory = { injuries: 'ginocchio in recupero', decisions: 'niente rulli il lunedì' };
  const training = {
    kind: 'training', title: 'Settimana', note: '',
    sessions: [{ day: 4, title: 'Rulli Z2', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' }]
  };
  const trainingConflicts = A.proposalConflicts(training, state, trainingAthlete, { today: TODAY }).filter(function (row) { return row.type === 'coach-memory'; });
  assert.equal(trainingConflicts.length, 2);
  assert.ok(trainingConflicts.some(function (row) {
    return /infortunio/.test(row.detail) && /ginocchio in recupero/.test(row.detail) && /Rulli Z2/.test(row.detail) && /90 min/.test(row.detail);
  }));
  assert.ok(trainingConflicts.some(function (row) {
    return /Decisioni passate/.test(row.detail) && /rulli/.test(row.detail);
  }));
});

test('conflitto con una gara approvata: seduta nello stesso giorno o carico sbagliato', function () {
  const state = library();
  const athlete = athleteBase();
  athlete.raceStrategies = [
    { id: 'r1', title: 'Gran Fondo', date: '2026-12-04', status: 'approved', version: 2 },
    { id: 'r2', title: 'Bozza', date: '2026-12-05', status: 'draft', version: 1 }
  ];
  const training = {
    kind: 'training', title: 'Settimana', note: '',
    sessions: [
      { day: 4, title: 'Rulli Z2', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' },
      { day: 5, title: 'Corsa', sport: 'corsa', minutes: 40, load: 'moderato', note: '' }
    ]
  };
  const conflicts = A.proposalConflicts(training, state, athlete, { today: TODAY });
  assert.equal(conflicts.length, 1, 'solo la gara approvata confligge, non la bozza');
  assert.equal(conflicts[0].type, 'race');
  assert.equal(conflicts[0].title, 'Gara approvata');
  assert.match(conflicts[0].detail, /2026-12-04/);
  assert.match(conflicts[0].detail, /Gran Fondo/);
  assert.match(conflicts[0].detail, /piano v2/);
  assert.match(conflicts[0].detail, /Rulli Z2/);
  assert.match(conflicts[0].detail, /90 min/);

  const wrongLoad = {
    kind: 'nutrition', title: 'Giorno gara', load: 'moderato', assignDay: 4, foods: [],
    meals: [{ name: 'Colazione', items: [{ foodId: 'f3', grams: 80 }] }]
  };
  const raceConflict = A.proposalConflicts(wrongLoad, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'race'; });
  assert.equal(raceConflict.length, 1);
  assert.match(raceConflict[0].detail, /carico «moderato» invece del giorno gara/);
  const rightLoad = Object.assign({}, wrongLoad, { load: 'gara' });
  assert.equal(A.proposalConflicts(rightLoad, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'race'; }).length, 0);
});

test('conflitto con malattia o infortunio e giornata speciale', function () {
  const state = library();
  const athlete = athleteBase();
  athlete.injuries = [
    { id: 'i1', region: 'Ginocchio', diagnosis: 'Tendinopatia', status: 'in recupero', startDate: '2026-11-20' },
    { id: 'i2', region: 'Caviglia', diagnosis: 'Distorsione', status: 'risolto', startDate: '2026-10-01', returnDate: '2026-10-20' }
  ];
  const training = {
    kind: 'training', title: 'Settimana', note: '',
    sessions: [{ day: 4, title: 'Rulli Z2', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' }]
  };
  const injuryConflicts = A.proposalConflicts(training, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'illness-injury'; });
  assert.equal(injuryConflicts.length, 1);
  assert.match(injuryConflicts[0].detail, /Infortunio attivo/);
  assert.match(injuryConflicts[0].detail, /Ginocchio – Tendinopatia/);
  assert.match(injuryConflicts[0].detail, /dal 2026-11-20/);
  assert.match(injuryConflicts[0].detail, /Rulli Z2/);

  const nutrition = {
    kind: 'nutrition', title: 'Giorno', load: 'moderato', assignDay: 4, foods: [],
    meals: [{ name: 'Colazione', items: [{ foodId: 'f3', grams: 80 }] }]
  };
  const dietInjury = A.proposalConflicts(nutrition, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'illness-injury'; });
  assert.equal(dietInjury.length, 1);
  assert.match(dietInjury[0].detail, /2026-12-04 cade nel periodo dell’infortunio/);
  assert.match(dietInjury[0].detail, /carico «moderato»/);

  athlete.injuries = [];
  athlete.specialDays = [
    { type: 'malattia', from: '2026-12-04', to: '2026-12-04', note: 'influenza' },
    { type: 'viaggio', from: '2026-12-04', to: '2026-12-05', note: 'trasferta' }
  ];
  const specials = A.proposalConflicts(training, state, athlete, { today: TODAY });
  assert.ok(specials.some(function (row) {
    return row.type === 'illness-injury' && /segnato come malattia/.test(row.detail) && /influenza/.test(row.detail) && /Rulli Z2/.test(row.detail);
  }));
  assert.ok(specials.some(function (row) {
    return row.type === 'special-day' && row.title === 'Giornata speciale' && /Viaggio/.test(row.detail) && /trasferta/.test(row.detail);
  }));
  const dietSpecial = A.proposalConflicts(nutrition, state, athlete, { today: TODAY }).filter(function (row) { return row.type === 'special-day'; });
  assert.equal(dietSpecial.length, 1);
  assert.match(dietSpecial[0].detail, /carico «moderato»/);
  assert.match(dietSpecial[0].detail, /schema «Giorno»/);

  /* Una giornata speciale nel calendario vale solo per i suoi atleti. */
  athlete.specialDays = [];
  const withEvent = library();
  withEvent.calendar.events = [
    { id: 'e1', type: 'ferie', startDate: '2026-12-04', endDate: '2026-12-06', title: 'Ferie', athleteIds: ['a1'] },
    { id: 'e2', type: 'ferie', startDate: '2026-12-04', endDate: '2026-12-06', title: 'Ferie altrui', athleteIds: ['a2'] }
  ];
  const fromCalendar = A.proposalConflicts(training, withEvent, athlete, { today: TODAY }).filter(function (row) { return row.type === 'special-day'; });
  assert.equal(fromCalendar.length, 1);
  assert.match(fromCalendar[0].detail, /Ferie/);
});

test('senza conflitti l’elenco è vuoto e i conflitti si fermano al tetto', function () {
  const state = library();
  const athlete = athleteBase();
  const clean = {
    kind: 'nutrition', title: 'Giorno', load: 'moderato', assignDay: 2, foods: [],
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f3', grams: 100 }] }]
  };
  assert.deepEqual(A.proposalConflicts(clean, state, athlete, { today: TODAY }), []);

  athlete.allergens = ['glutine'];
  const many = {
    kind: 'nutrition', title: 'Giorno', load: 'moderato', assignDay: null, foods: [],
    meals: [{ name: 'Pranzo', items: Array.from({ length: 20 }, function (_, index) { return { foodId: 'f1', grams: 10 + index }; }) }]
  };
  const conflicts = A.proposalConflicts(many, state, athlete, { today: TODAY });
  assert.ok(conflicts.length > 1);
  assert.ok(conflicts.length <= A.CONFLICT_LIMIT);

  const row = A.publicRow({
    id: 'ai_1', kind: 'training', athleteId: 'a1', status: 'proposta', createdAt: 1,
    conflicts: conflicts.slice(0, 2), payload: { kind: 'training', title: 'x', sessions: [], note: '' }
  });
  assert.equal(row.conflicts.length, 2);
  assert.deepEqual(A.publicRow({ id: 'ai_2', kind: 'training', payload: {} }).conflicts, []);
});

function aiBox(state, pathname, body, role) {
  const capture = { audits: [] };
  const who = role || 'nutricoach';
  const ctx = {
    pathname: pathname,
    req: { method: 'POST' },
    params: new URLSearchParams(),
    role: who,
    isStaff: who !== 'atleta',
    selfId: who === 'atleta' ? 'a1' : '',
    identity: who === 'atleta' ? 'a1' : 'st_x',
    state: state,
    ready: true,
    settings: {},
    today: TODAY,
    origin: 'https://fuel-coach.example',
    body: async function () { return body || {}; },
    save: async function () { return capture.saveOk !== false; },
    audit: function (action, target, extra) { capture.audits.push({ action: action, target: target, extra: extra }); },
    notify: function () {},
    athlete: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  };
  ctx.res = {};
  return { ctx: ctx, capture: capture };
}

async function withFetch(reply, run) {
  const original = global.fetch;
  global.fetch = async function () {
    return new Response(JSON.stringify({ choices: [{ message: { content: typeof reply === 'function' ? reply() : reply } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try { return await run(); } finally { global.fetch = original; }
}

test('generazione e approvazione: i conflitti si mostrano e l’approvazione in conflitto vuole conferma', async function () {
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);
    const state = library();
    const athlete = athleteBase();
    athlete.allergens = ['glutine'];
    state.athletes = [athlete];
    state.aiProfiles = {
      st_x: { keySealed: secrets.seal('sk-test-1234567890'), masked: '7890', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', updatedAt: 1 }
    };
    state.aiProposals = [];

    const reply = JSON.stringify({
      title: 'Giorno nuovo', load: 'moderato', assignDay: 2,
      meals: [{ name: 'Colazione', items: [{ foodId: 'f1', grams: 80 }, { foodId: 'f3', grams: 60 }] }], note: ''
    });
    const make = aiBox(state, '/api/ai/proposal', { athleteId: 'a1', kind: 'nutrition', brief: 'colazione' });
    await withFetch(reply, async function () { await aiRoutes.handle(make.ctx); });
    assert.equal(make.capture.code, 200, JSON.stringify(make.capture.body));
    assert.equal(make.capture.body.proposal.conflicts.length, 1);
    assert.equal(make.capture.body.proposal.conflicts[0].type, 'allergens');
    assert.match(make.capture.body.proposal.conflicts[0].detail, /Pane integrale/);
    assert.match(make.capture.body.proposal.conflicts[0].detail, /glutine/);
    assert.match(make.capture.body.proposal.conflicts[0].detail, /tolto dalla proposta/);
    assert.equal(state.aiProposals.length, 1);
    assert.equal(state.aiProposals[0].conflicts.length, 1, 'i conflitti restano sulla proposta');
    assert.ok(make.capture.audits.some(function (row) { return row.action === 'ai.proposal' && row.extra.conflicts === 1; }));

    const proposalId = state.aiProposals[0].id;
    const noConfirm = aiBox(state, '/api/ai/proposal/approve', { id: proposalId });
    await aiRoutes.handle(noConfirm.ctx);
    assert.equal(noConfirm.capture.code, 409);
    assert.equal(noConfirm.capture.body.code, 'ai-conflicts-confirm');
    assert.equal(noConfirm.capture.body.conflicts.length, 1);
    assert.equal(state.aiProposals[0].status, 'proposta', 'senza conferma la proposta non entra');
    assert.equal(state.schemes.length, 0);

    const confirmed = aiBox(state, '/api/ai/proposal/approve', { id: proposalId, confirm: true });
    await aiRoutes.handle(confirmed.ctx);
    assert.equal(confirmed.capture.code, 200, JSON.stringify(confirmed.capture.body));
    assert.equal(confirmed.capture.body.ok, true);
    assert.equal(confirmed.capture.body.conflicts.length, 1);
    assert.equal(confirmed.capture.body.conflicts[0].type, 'allergens');
    assert.equal(state.aiProposals[0].status, 'approvata');
    assert.equal(state.schemes.length, 1, 'solo la conferma applica la proposta');
    assert.equal(confirmed.capture.body.applied.kind, 'nutrition');
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

test('un conflitto nato dopo la generazione ferma l’approvazione e chiede conferma', async function () {
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);
    const state = library();
    const athlete = athleteBase();
    state.athletes = [athlete];
    state.aiProfiles = {
      st_x: { keySealed: secrets.seal('sk-test-1234567890'), masked: '7890', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', updatedAt: 1 }
    };
    state.aiProposals = [];
    const reply = JSON.stringify({
      title: 'Settimana', sessions: [{ day: 4, title: 'Rulli Z2', sport: 'ciclismo', minutes: 90, load: 'intenso', note: '' }], note: ''
    });
    const make = aiBox(state, '/api/ai/proposal', { athleteId: 'a1', kind: 'training', brief: 'settimana' });
    await withFetch(reply, async function () { await aiRoutes.handle(make.ctx); });
    assert.equal(make.capture.code, 200, JSON.stringify(make.capture.body));
    assert.equal(make.capture.body.proposal.conflicts.length, 0);

    /* Tra la generazione e l'approvazione compare una gara approvata. */
    athlete.raceStrategies = [{ id: 'r1', title: 'Gran Fondo', date: '2026-12-04', status: 'approved', version: 1 }];
    const proposalId = state.aiProposals[0].id;
    const noConfirm = aiBox(state, '/api/ai/proposal/approve', { id: proposalId });
    await aiRoutes.handle(noConfirm.ctx);
    assert.equal(noConfirm.capture.code, 409);
    assert.equal(noConfirm.capture.body.code, 'ai-conflicts-confirm');
    assert.equal(noConfirm.capture.body.conflicts[0].type, 'race');
    assert.equal(state.calendar.events.length, 0, 'senza conferma il calendario non cambia');

    const confirmed = aiBox(state, '/api/ai/proposal/approve', { id: proposalId, confirm: true });
    await aiRoutes.handle(confirmed.ctx);
    assert.equal(confirmed.capture.code, 200, JSON.stringify(confirmed.capture.body));
    assert.equal(confirmed.capture.body.conflicts[0].type, 'race');
    assert.equal(state.calendar.events.length, 1, 'con la conferma la proposta entra');
    assert.equal(state.calendar.events[0].startDate, '2026-12-04');
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

test('una proposta senza conflitti si approva come prima, con un gesto solo', async function () {
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);
    const state = library();
    const athlete = athleteBase();
    state.athletes = [athlete];
    state.aiProfiles = {
      st_x: { keySealed: secrets.seal('sk-test-1234567890'), masked: '7890', model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', updatedAt: 1 }
    };
    state.aiProposals = [];
    const reply = JSON.stringify({
      title: 'Settimana', sessions: [{ day: 1, title: 'Corsa', sport: 'corsa', minutes: 40, load: 'leggero', note: '' }], note: ''
    });
    const make = aiBox(state, '/api/ai/proposal', { athleteId: 'a1', kind: 'training', brief: 'settimana' });
    await withFetch(reply, async function () { await aiRoutes.handle(make.ctx); });
    assert.equal(make.capture.code, 200);
    assert.equal(make.capture.body.proposal.conflicts.length, 0);
    const approve = aiBox(state, '/api/ai/proposal/approve', { id: state.aiProposals[0].id });
    await aiRoutes.handle(approve.ctx);
    assert.equal(approve.capture.code, 200, JSON.stringify(approve.capture.body));
    assert.deepEqual(approve.capture.body.conflicts, []);
    assert.equal(state.aiProposals[0].status, 'approvata');
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

test('interfaccia: i conflitti compaiono nel riquadro e l’approvazione chiede conferma', function () {
  const ui = read('extras-ai.js');
  assert.match(ui, /function conflictNotice\(conflicts\)/);
  assert.match(ui, /Conflitti da guardare/);
  assert.match(ui, /conflictNotice\(conflicts\) \+ '<\/div>'/);
  assert.match(ui, /non entra senza il tuo «Approva»/);
  assert.match(ui, /function approvedConflictsBlock\(\)/);
  assert.match(ui, /Approvata con conflitti/);
  assert.match(ui, /Proposta pronta con ' \+ count/);
  assert.match(ui, /ai-conflicts-confirm/);
  assert.match(ui, /confirm: true/);
  assert.match(ui, /Approva comunque/);
  assert.match(ui, /function decide\(kind, proposalId, extraConflicts\)/);
  assert.match(ui, /error\.conflicts/);

  const app = read('app.js');
  assert.match(app, /if \(d && Array\.isArray\(d\.conflicts\)\) e\.conflicts = d\.conflicts;/);

  const routes = read('routes/ai.js');
  assert.match(routes, /A\.proposalConflicts\(parsed\.value, ctx\.state, athlete, \{ today: ctx\.today, excludedAllergens: parsed\.allergens \}\)/);
  assert.match(routes, /A\.proposalConflicts\(row\.payload, ctx\.state, athlete, \{ today: ctx\.today, excludedAllergens: row\.excludedAllergens \}\)/);
  assert.match(routes, /body\.confirm !== true/);
  assert.match(routes, /code: 'ai-conflicts-confirm'/);
  assert.match(routes, /conflicts: conflicts/);
  assert.match(routes, /conflicts: conflicts\.length/);

  const ai = read('ai.js');
  assert.match(ai, /function proposalConflicts\(proposal, state, athlete, options\)/);
  assert.match(ai, /'Giornata speciale'/);
  assert.match(ai, /Giorno della gara|giorno della gara approvata/);
  assert.match(ai, /Infortunio attivo/);
  assert.match(ai, /proposalConflicts: proposalConflicts/);
});
