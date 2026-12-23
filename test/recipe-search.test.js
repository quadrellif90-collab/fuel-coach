'use strict';

/* Ricerca nelle ricette per nome e ingrediente: nella scheda Ricette
   dell'atleta un campo di ricerca filtra per nome o per nome di un
   ingrediente; senza testo tornano tutte, la ricerca non cambia l'archivio e
   senza risultati dice «Nessuna ricetta con questo nome». */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../recipes.js');

const root = path.join(__dirname, '..');
const recipesSource = fs.readFileSync(path.join(root, 'recipes.js'), 'utf8');
const extrasSource = fs.readFileSync(path.join(root, 'extras-recipes.js'), 'utf8');

const FOODS = [
  { id: 'f_pollo', name: 'Petto di pollo' },
  { id: 'f_riso', name: 'Riso' },
  { id: 'f_avena', name: 'Avena' },
  { id: 'f_mela', name: 'Mela' }
];

function recipe(id, name, ingredients) {
  return { id: id, name: name, meal: 'Pranzo', servings: 1, ingredients: ingredients };
}

const LIST = [
  recipe('r1', 'Riso e pollo', [{ foodId: 'f_riso', grams: 100 }, { foodId: 'f_pollo', grams: 150 }]),
  recipe('r2', 'Porridge', [{ foodId: 'f_avena', grams: 80 }, { name: 'Miele', grams: 10 }]),
  recipe('r3', 'Spuntino mela', [{ foodId: 'f_mela', grams: 120 }])
];

/* ---------------- funzione pura ---------------- */

test('senza testo tornano tutte le ricette e l’archivio non cambia', function () {
  const before = JSON.stringify(LIST);
  for (const query of ['', '   ', null, undefined]) {
    const out = R.filterRecipes(LIST, query, FOODS);
    assert.equal(out.length, 3, 'senza testo tornano tutte');
    assert.deepEqual(out.map((r) => r.id), ['r1', 'r2', 'r3']);
    assert.notStrictEqual(out, LIST, 'torna una copia, non l’elenco stesso');
  }
  assert.equal(JSON.stringify(LIST), before, 'la ricerca non cambia l’archivio');
});

test('filtra per nome della ricetta senza badare alle maiuscole e agli spazi', function () {
  const before = JSON.stringify(LIST);
  assert.deepEqual(R.filterRecipes(LIST, 'riso', FOODS).map((r) => r.id), ['r1']);
  assert.deepEqual(R.filterRecipes(LIST, '  PORRIDGE  ', FOODS).map((r) => r.id), ['r2']);
  assert.deepEqual(R.filterRecipes(LIST, 'mela', FOODS).map((r) => r.id), ['r3']);
  assert.equal(JSON.stringify(LIST), before, 'la ricerca non cambia l’archivio');
  assert.equal(R.recipeMatches(LIST[0], 'riso', FOODS), true);
  assert.equal(R.recipeMatches(LIST[1], 'riso', FOODS), false);
});

test('filtra per nome degli ingredienti, dalla libreria o dal nome libero', function () {
  const before = JSON.stringify(LIST);
  assert.deepEqual(R.filterRecipes(LIST, 'pollo', FOODS).map((r) => r.id), ['r1'], 'l’ingrediente collegato si cerca dal nome della libreria');
  assert.deepEqual(R.filterRecipes(LIST, 'avena', FOODS).map((r) => r.id), ['r2'], 'l’ingrediente collegato si cerca dal nome della libreria');
  assert.deepEqual(R.filterRecipes(LIST, 'miele', FOODS).map((r) => r.id), ['r2'], 'l’ingrediente libero si cerca dal suo nome');
  assert.deepEqual(R.filterRecipes(LIST, 'etto di pol', FOODS).map((r) => r.id), ['r1'], 'basta un pezzo del nome');
  assert.equal(JSON.stringify(LIST), before, 'la ricerca non cambia l’archivio');
  assert.equal(R.recipeMatches(LIST[1], 'Miele', FOODS), true);
});

test('senza corrispondenze l’elenco è vuoto e senza ricette non si inventa niente', function () {
  assert.deepEqual(R.filterRecipes(LIST, 'tonno', FOODS), []);
  assert.equal(R.recipeMatches(LIST[0], 'tonno', FOODS), false);
  assert.deepEqual(R.filterRecipes(null, 'riso', FOODS), []);
  assert.deepEqual(R.filterRecipes(LIST, 'avena', null), [], 'senza libreria un ingrediente collegato non si trova');
  assert.deepEqual(R.filterRecipes(LIST, 'miele', null).map((r) => r.id), ['r2'], 'l’ingrediente libero resta cercabile');
  assert.equal(R.recipeMatches({ name: 'Solo nome' }, 'nome', null), true);
  assert.equal(R.recipeMatches(null, 'nome', null), false);
});

/* ---------------- vista atleta ---------------- */

function makeUi(state, athlete) {
  const listeners = { click: [], input: [], change: [] };
  const apiCalls = [];
  const host = { innerHTML: '' };
  const FC = {
    util: {
      api: function (method, url) {
        apiCalls.push({ method: method, url: url });
        return Promise.resolve({});
      },
      num1: function (v) { return String(v); },
      confirmDialog: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getState: function () { return state; }
  };
  const X = {
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    state: function () { return state; },
    foodById: function (id) { return (state.foods || []).filter(function (f) { return f.id === id; })[0] || null; },
    byId: function (id) { return id === 'xRecipeList' ? host : null; },
    athleteById: function (id) { return id === athlete.id ? athlete : null; },
    render: function () {},
    toast: function () {},
    today: function () { return '2026-12-23'; },
    when: function (at) { return 'quando ' + at; },
    dateLabel: function (date) { return String(date); },
    r0: function (n) { return String(n); }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  };
  const window = {
    FC: FC,
    FCX: X,
    FCRecipes: R,
    FCAthlete: { current: function () { return athlete; } }
  };
  vm.runInNewContext(extrasSource, {
    window: window,
    document: document,
    location: { origin: 'https://fuel-coach.example' },
    navigator: { userAgent: '' },
    Promise: Promise,
    Date: Date,
    console: console
  });
  return { window: window, listeners: listeners, host: host, apiCalls: apiCalls };
}

function fixture() {
  const athlete = {
    id: 'a1', name: 'Rita', restrictions: '',
    assignedRecipes: [
      { id: 'as1', name: 'Barretta fatta in casa', meal: 'Spuntino', ingredients: [{ name: 'Avena', grams: 60 }], assignedAt: '2026-12-20' }
    ]
  };
  const other = { id: 'a2', name: 'Bruno', assignedRecipes: [] };
  const state = {
    athletes: [athlete, other],
    foods: FOODS,
    recipes: [
      recipe('r1', 'Riso e pollo', [{ foodId: 'f_riso', grams: 100 }, { foodId: 'f_pollo', grams: 150 }]),
      recipe('r2', 'Porridge', [{ foodId: 'f_avena', grams: 80 }, { name: 'Miele', grams: 10 }]),
      recipe('r3', 'Spuntino mela', [{ foodId: 'f_mela', grams: 120 }]),
      recipe('r4', 'Ricetta privata di Rita', [{ foodId: 'f_riso', grams: 70 }])
    ]
  };
  state.recipes[3].visibility = 'private';
  state.recipes[3].ownerId = 'a1';
  return { athlete: athlete, other: other, state: state };
}

function typeQuery(ui, value) {
  for (const fn of ui.listeners.input) fn({ target: { id: 'xRecipeFilter', value: value } });
}

test('la scheda Ricette ha il campo di ricerca e senza testo mostra tutte le ricette', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  const html = ui.window.FCRecipesView.athletePane(athlete);
  assert.match(html, /<input class="input" id="xRecipeFilter" type="search"/, 'manca il campo di ricerca');
  assert.match(html, /<span>Cerca per nome o ingrediente<\/span>/, 'il campo non ha nome visibile');
  assert.match(html, /id="xRecipeFilter" type="search"[^>]*autocomplete="off"/, 'il campo non chiede suggerimenti al browser');
  assert.match(html, /id="xRecipeList"/, 'manca l’elenco da ridisegnare');
  assert.match(html, /Barretta fatta in casa/, 'senza testo la ricetta assegnata resta');
});

test('il campo filtra per nome e per ingrediente e il tocco non tocca l’archivio', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  const before = JSON.stringify(state);

  /* Si passa al catalogo e si cerca un ingrediente. */
  for (const fn of ui.listeners.click) fn({
    preventDefault: function () {}, stopPropagation: function () {},
    target: { closest: function () { return { getAttribute: function (name) { return name === 'data-act' ? 'x-recipes-tab' : (name === 'data-tab' ? 'catalogo' : null); } }; } }
  });
  typeQuery(ui, 'pollo');
  assert.match(ui.host.innerHTML, /Riso e pollo/, 'la ricetta con l’ingrediente cercato resta');
  assert.doesNotMatch(ui.host.innerHTML, /Porridge/, 'le ricette senza l’ingrediente spariscono');
  assert.doesNotMatch(ui.host.innerHTML, /Spuntino mela/);
  assert.equal(JSON.stringify(state), before, 'la ricerca non cambia l’archivio');
  assert.equal(ui.apiCalls.length, 0, 'la ricerca non chiama il server');

  /* Per nome, senza badare alle maiuscole. */
  typeQuery(ui, '  zenzero  ');
  assert.match(ui.host.innerHTML, /Nessuna ricetta con questo nome\./, 'senza risultati lo dice');
  typeQuery(ui, '  PORRIDGE  ');
  assert.match(ui.host.innerHTML, /Porridge/);
  assert.doesNotMatch(ui.host.innerHTML, /Riso e pollo/);
  assert.doesNotMatch(ui.host.innerHTML, /Nessuna ricetta con questo nome/);

  /* Ingrediente libero («Miele») e nome nell’intestazione del campo. */
  typeQuery(ui, 'miele');
  assert.match(ui.host.innerHTML, /Porridge/);
  const html = ui.window.FCRecipesView.athletePane(athlete);
  assert.match(html, /id="xRecipeFilter" type="search"[^>]*value="miele"/, 'il campo conserva il testo cercato');
  assert.match(html, /id="xRecipeList"[^>]*>[\s\S]*Porridge/, 'la scheda usa lo stesso filtro');
  assert.equal(JSON.stringify(state), before, 'la ricerca non cambia l’archivio');
  assert.equal(ui.apiCalls.length, 0, 'la ricerca non chiama il server');
});

test('la ricerca vale anche fra le ricette assegnate e quelle proprie senza risultati lo dice', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  assert.match(ui.window.FCRecipesView.athletePane(athlete), /Barretta fatta in casa/);
  typeQuery(ui, 'avena');
  assert.match(ui.host.innerHTML, /Barretta fatta in casa/, 'l’ingrediente libero si trova fra le assegnate');
  typeQuery(ui, 'tonno');
  assert.match(ui.host.innerHTML, /Nessuna ricetta con questo nome\./, 'senza risultati fra le assegnate lo dice');
  assert.doesNotMatch(ui.host.innerHTML, /Barretta fatta in casa/);

  for (const fn of ui.listeners.click) fn({
    preventDefault: function () {}, stopPropagation: function () {},
    target: { closest: function () { return { getAttribute: function (name) { return name === 'data-act' ? 'x-recipes-tab' : (name === 'data-tab' ? 'mie' : null); } }; } }
  });
  typeQuery(ui, 'riso');
  assert.match(ui.host.innerHTML, /Ricetta privata di Rita/);
  assert.doesNotMatch(ui.host.innerHTML, /Riso e pollo/, 'le ricette del catalogo non entrano fra le proprie');
  typeQuery(ui, '');
  assert.match(ui.host.innerHTML, /Ricetta privata di Rita/, 'senza testo tornano tutte le proprie');
});

test('la scheda Ricette usa la ricerca della libreria e ridisegna solo l’elenco', function () {
  assert.match(recipesSource, /filterRecipes: filterRecipes/, 'la ricerca non è esportata dalla libreria');
  assert.match(recipesSource, /recipeMatches: recipeMatches/, 'il confronto di una ricetta non è esportato');
  assert.match(extrasSource, /R\.filterRecipes\(list, ui\.filter, foods\(\)\)/, 'la scheda non usa la ricerca della libreria');
  assert.match(extrasSource, /id="xRecipeFilter" type="search"/, 'manca il campo di ricerca nella scheda');
  assert.match(extrasSource, /Nessuna ricetta con questo nome\./, 'senza risultati non lo dice');
  assert.match(extrasSource, /host\.innerHTML = recipeListHtml\(a\)/, 'il campo non ridisegna l’elenco');
  assert.match(extrasSource, /addEventListener\('input', onSearchInput\)/, 'il campo non è ascoltato');
  assert.match(extrasSource, /filter: ''/, 'la ricerca non vive in memoria');
  const start = extrasSource.indexOf('function onSearchInput(e)');
  const end = extrasSource.indexOf('\n  }', start);
  const body = extrasSource.slice(start, end);
  assert.doesNotMatch(body, /api\(|fetch\(|persist|X\.render\(\)/, 'la ricerca non chiama il server né ridisegna tutto');
});
