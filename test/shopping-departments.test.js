'use strict';

/* Lista della spesa per reparto del supermercato: dalla settimana del piano o
   dalle ricette scelte, con quantità, unità e spunta «comprato». Si copia, si
   stampa o si condivide in sola lettura; l'archivio del piano non cambia. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../shopping.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

const FOODS = [
  { id: 'f_pasta', name: 'Pasta di semola', cat: 'Carboidrati', unit: 'g' },
  { id: 'f_patate', name: 'Patate', cat: 'Carboidrati', unit: 'g' },
  { id: 'f_pollo', name: 'Petto di pollo', cat: 'Proteine', unit: 'g' },
  { id: 'f_uova', name: 'Uova', cat: 'Proteine', unit: 'g' },
  { id: 'f_yogurt', name: 'Yogurt greco', category: 'Latticini', unit: 'g' },
  { id: 'f_olio', name: "Olio extravergine d'oliva", cat: 'Grassi', unit: 'g' },
  { id: 'f_mandorle', name: 'Mandorle', cat: 'Grassi', unit: 'g' },
  { id: 'f_zucchine', name: 'Zucchine', cat: 'Verdura', unit: 'g' },
  { id: 'f_mela', name: 'Mela', cat: 'Frutta', unit: 'g' },
  { id: 'f_lenticchie', name: 'Lenticchie cotte', cat: 'Carboidrati', unit: 'g' },
  { id: 'f_gel', name: 'Gel energetico', cat: 'Energetici', unit: 'g' },
  { id: 'f_acqua', name: 'Acqua', category: 'Altro', unit: 'ml' },
  { id: 'f_passata', name: 'Passata di pomodoro', cat: 'Verdura', unit: 'g' },
  { id: 'f_surgelati', name: 'Piselli surgelati', cat: 'Verdura', unit: 'g' },
  { id: 'f_cioccolata', name: 'Cioccolata fondente', cat: 'Energetici', unit: 'g' }
];

test('il reparto del supermercato si ricava dalla categoria o dal nome, senza inventare', function () {
  const cases = [
    ['Pasta di semola', 'Carboidrati', 'Pane e cereali'],
    ['Patate', 'Carboidrati', 'Frutta e verdura'],
    ['Petto di pollo', 'Proteine', 'Carne e pesce'],
    ['Uova', 'Proteine', 'Latticini e uova'],
    ['Yogurt greco', 'Latticini', 'Latticini e uova'],
    ["Olio extravergine d'oliva", 'Grassi', 'Dispensa'],
    ['Mandorle', 'Grassi', 'Frutta secca e semi'],
    ['Zucchine', 'Verdura', 'Frutta e verdura'],
    ['Mela', 'Frutta', 'Frutta e verdura'],
    ['Lenticchie cotte', 'Carboidrati', 'Legumi e conserve'],
    ['Gel energetico', 'Energetici', 'Integratori e sport'],
    ['Acqua (100 ml)', 'Altro', 'Bevande'],
    ['Passata di pomodoro', 'Verdura', 'Legumi e conserve'],
    ['Piselli surgelati', 'Verdura', 'Surgelati'],
    ['Cioccolata fondente', 'Energetici', 'Dispensa'],
    ['Polvere magica', 'Sconosciuta', 'Altro']
  ];
  cases.forEach(function (row) {
    assert.equal(S.aisleOf({ name: row[0], category: row[1] }), row[2], row[0] + ' → ' + row[2]);
  });
  assert.equal(S.aisleOf({ name: 'Fagiolini', cat: 'Verdura' }), 'Frutta e verdura');
  assert.ok(S.AISLES.indexOf('Pane e cereali') >= 0);
  assert.equal(S.AISLES[S.AISLES.length - 1], 'Altro', 'ciò che non si riconosce resta in Altro');
});

test('dalla settimana: somma, divide per reparto e conserva unità e voci mancanti senza toccare l’ingresso', function () {
  const week = {
    items: [
      { foodId: 'f_pasta', name: 'Pasta di semola', category: 'Carboidrati', grams: 500, unit: 'g' },
      { foodId: 'f_pollo', name: 'Petto di pollo', category: 'Proteine', grams: 300, unit: 'g' },
      { foodId: 'f_acqua', name: 'Acqua', category: 'Altro', grams: 1500, unit: 'ml' },
      { foodId: 'f_mandorle', name: 'Mandorle', category: 'Grassi', grams: 60, unit: 'g' },
      { foodId: 'f_olio', name: "Olio extravergine d'oliva", category: 'Grassi', grams: 40, unit: 'g' }
    ],
    days: 7,
    unknown: ['f_sparito']
  };
  const before = JSON.stringify(week);
  const list = S.fromWeekItems(week.items, { days: week.days, unknown: week.unknown });
  assert.equal(JSON.stringify(week), before, 'la lista non modifica i dati della settimana');
  assert.equal(list.source, 'week');
  assert.equal(list.days, 7);
  assert.deepEqual(list.unknown, ['f_sparito']);
  assert.deepEqual(list.aisleOrder, ['Carne e pesce', 'Pane e cereali', 'Frutta secca e semi', 'Dispensa', 'Bevande'],
    'i reparti seguono l’ordine del supermercato');
  const pasta = list.groups['Pane e cereali'][0];
  assert.equal(pasta.name, 'Pasta di semola');
  assert.equal(pasta.grams, 500);
  assert.equal(pasta.unit, 'g');
  assert.equal(pasta.key, 'food:f_pasta');
  assert.equal(list.groups['Bevande'][0].unit, 'ml');
  assert.equal(list.groups['Bevande'][0].grams, 1500);
  assert.equal(list.groups['Dispensa'][0].name, "Olio extravergine d'oliva");
  assert.equal(list.groups['Frutta secca e semi'][0].name, 'Mandorle');
  assert.equal(list.items.length, 5);
});

test('dalle ricette: unisce le quantità, usa la libreria per gli ingredienti collegati e lascia i liberi in Altro', function () {
  const recipes = [
    {
      id: 'r1', name: 'Pasta al pomodoro',
      ingredients: [
        { foodId: 'f_pasta', name: 'Pasta di semola', grams: 100 },
        { foodId: '', name: 'Passata di pomodoro', grams: 150 },
        { foodId: '', name: 'Sale', grams: 2 },
        { foodId: '', name: 'Polvere magica', grams: 1 }
      ]
    },
    {
      id: 'r2', name: 'Pasta in bianco',
      ingredients: [
        { foodId: 'f_pasta', name: 'Pasta di semola', grams: 80 },
        { foodId: 'f_olio', name: "Olio extravergine d'oliva", grams: 10 },
        { foodId: '', name: 'Sale', grams: 3 },
        { foodId: 'f_sparito', name: 'Ingrediente sparito', grams: 20 }
      ]
    }
  ];
  const before = JSON.stringify({ recipes, foods: FOODS });
  const list = S.fromRecipes(recipes, FOODS);
  assert.equal(JSON.stringify({ recipes, foods: FOODS }), before, 'le ricette non vengono modificate');
  assert.equal(list.source, 'recipes');
  assert.deepEqual(list.recipes, ['Pasta al pomodoro', 'Pasta in bianco']);
  assert.deepEqual(list.unknown, ['f_sparito'], 'l’ingrediente collegato a una voce sparita si conta');
  const pasta = list.groups['Pane e cereali'][0];
  assert.equal(pasta.foodId, 'f_pasta');
  assert.equal(pasta.name, 'Pasta di semola', 'il nome viene dalla libreria, non dal testo libero');
  assert.equal(pasta.grams, 180, '100 + 80 g uniti in una voce');
  assert.equal(pasta.unit, 'g');
  assert.equal(list.groups['Legumi e conserve'][0].name, 'Passata di pomodoro');
  assert.equal(list.groups['Dispensa'].length, 2, 'sale e olio stanno nella dispensa');
  const sale = list.groups['Dispensa'].find(function (row) { return row.name === 'Sale'; });
  assert.equal(sale.grams, 5, '2 + 3 g di sale uniti');
  assert.equal(sale.key, 'free:sale');
  const olio = list.groups['Dispensa'].find(function (row) { return row.name === "Olio extravergine d'oliva"; });
  assert.equal(olio.grams, 10);
  assert.equal(list.groups['Altro'].some(function (row) { return row.name === 'Polvere magica'; }), true);
  assert.equal(list.groups['Altro'].some(function (row) { return row.name === 'Ingrediente sparito'; }), true);
  const empty = S.fromRecipes([{ id: 'r3', name: 'Vuota', ingredients: [] }], FOODS);
  assert.equal(empty.items.length, 0);
  assert.match(empty.emptyText, /Nessun alimento da comprare nelle ricette scelte/);
});

test('testo in sola lettura: reparti in maiuscolo, quantità, unità e spunta «comprato»', function () {
  const list = S.fromWeekItems([
    { foodId: 'f_pasta', name: 'Pasta di semola', category: 'Carboidrati', grams: 200, unit: 'g' },
    { foodId: 'f_acqua', name: 'Acqua', category: 'Altro', grams: 1000, unit: 'ml' }
  ], { days: 7 });
  const text = S.toText(list, { bought: { 'food:f_pasta': true } });
  assert.match(text, /PANE E CEREALI/);
  assert.match(text, /\[x\] Pasta di semola — 200 g/);
  assert.match(text, /BEVANDE/);
  assert.match(text, /\[ \] Acqua — 1000 ml/);
  assert.match(S.toText(list), /\[ \] Pasta di semola — 200 g/, 'senza spunte tutto è da comprare');
  assert.match(S.toText(S.fromWeekItems([], { days: 0 })), /nessun giorno di piano/i);
});

/* ---------------- interfaccia: sorgente, spunta, stampa e condivisione ---------------- */

test('la scheda della lista è collegata a modulo, sorgenti, spunta, stampa e condivisione', function () {
  const ui = read('extras-nutrition.js');
  assert.match(ui, /window\.FCShopping\.fromWeekItems/);
  assert.match(ui, /window\.FCShopping\.fromRecipes/);
  assert.match(ui, /window\.FCShopping\.toText/);
  assert.match(ui, /data-x-shopping-source="week"/);
  assert.match(ui, /data-x-shopping-source="recipes"/);
  assert.match(ui, /data-x-shopping-recipe="' \+ esc\(recipe\.id\)/);
  assert.match(ui, /data-x-shopping-generate="' \+ esc\(a\.id\)/);
  assert.match(ui, /data-x-shopping-bought="' \+ esc\(item\.key\)/);
  assert.match(ui, /data-x-shopping-print/);
  assert.match(ui, /data-x-shopping-share/);
  assert.match(ui, /function printShoppingList\(/);
  assert.match(ui, /window\.print\(\)/);
  assert.match(ui, /navigator\.share\(\{ title: 'Lista della spesa \(sola lettura\)', text: text \}\)/);
  assert.match(ui, /l’archivio del piano non cambia/);
  assert.match(ui, /shoppingBought\[String\(who\) \+ ':' \+ boughtKey\] = true/);
  assert.match(ui, /function shoppingRecipeCandidates\(/);
  assert.match(ui, /function generateRecipeShopping\(/);
  assert.match(ui, /function shoppingListHtml\(/);
  assert.match(ui, /function shareShopping\(/);
  assert.match(ui, /shoppingCard\(a\);/, 'la scheda dello staff include la lista');

  const html = read('index.html');
  const sw = html.indexOf('shopping.js?v=');
  assert.ok(sw > 0 && sw < html.indexOf('extras-nutrition.js?v='), 'shopping.js si carica prima di extras-nutrition.js');
  assert.match(read('sw.js'), /'\/shopping\.js'/);
  assert.match(read('server.js'), /'\/shopping\.js': \['shopping\.js'/);
  assert.match(read('Dockerfile'), /shopping\.js/);
  assert.match(read('package.json'), /shopping\.js/);
  assert.match(read('README.md'), /shopping\.js/);
  assert.match(read('app.css'), /\.shopping-row \.food-check\{/);
  assert.match(read('app.css'), /\.shopping-qty\{/);
});

/* ---------------- scheda vera in vm: settimana, ricette, spunta, stampa e condivisione ---------------- */

function makeShoppingUi() {
  const athlete = {
    id: 'a1', name: 'Rita', assignedRecipes: [],
    week: ['', '', '', '', '', '', '']
  };
  const state = {
    athletes: [athlete],
    foods: FOODS,
    recipes: [
      {
        id: 'r1', name: 'Pasta al pomodoro', visibility: 'shared', ownerId: '',
        meal: 'Pranzo', servings: 2,
        ingredients: [
          { foodId: 'f_pasta', name: 'Pasta di semola', grams: 100 },
          { foodId: '', name: 'Passata di pomodoro', grams: 150 },
          { foodId: '', name: 'Polvere magica', grams: 1 }
        ]
      }
    ]
  };
  const listeners = { click: [], change: [] };
  const apiCalls = [];
  const renderCalls = [];
  const toasts = [];
  const printed = { html: '', count: 0 };
  const shared = [];
  const printArea = { innerHTML: '' };
  const FC = {
    util: {
      esc: function (value) {
        return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      },
      api: function (method, url) {
        apiCalls.push({ method: method, url: url });
        if (url.indexOf('/api/athlete/shopping') === 0) {
          return Promise.resolve({
            ok: true,
            items: [
              { foodId: 'f_pasta', name: 'Pasta di semola', category: 'Carboidrati', grams: 500, unit: 'g' },
              { foodId: 'f_acqua', name: 'Acqua', category: 'Altro', grams: 1500, unit: 'ml' }
            ],
            days: 7,
            unknown: []
          });
        }
        return Promise.resolve({});
      },
      render: function () { renderCalls.push(1); },
      toast: function (message, bad) { toasts.push({ message: message, bad: !!bad }); }
    },
    getRole: function () { return 'atleta'; },
    getState: function () { return state; }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    getElementById: function (id) { return id === 'printArea' ? printArea : null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return {}; }
  };
  const window = {
    FC: FC,
    FCShopping: S,
    print: function () { printed.count += 1; printed.html = printArea.innerHTML; }
  };
  const navigator = {
    share: function (payload) {
      shared.push(payload);
      return Promise.resolve();
    }
  };
  vm.runInNewContext(read('extras-nutrition.js'), {
    window: window, document: document, navigator: navigator,
    Promise: Promise, Date: Date, console: console
  });
  function click(attrs) {
    const target = {
      getAttribute: function (name) { return attrs[name] == null ? null : attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(attrs, name); },
      closest: function (selector) {
        const match = /^\[([^\]]+)\]$/.exec(selector);
        return match && Object.prototype.hasOwnProperty.call(attrs, match[1]) ? target : null;
      }
    };
    for (const fn of listeners.click) fn({ target: target });
  }
  function change(attrs, extra) {
    const target = Object.assign({
      attrs: attrs || {},
      getAttribute: function (name) { return this.attrs[name] == null ? null : this.attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); },
      closest: function (selector) {
        return selector === '.shopping-row' ? { classList: { toggle: function () {} } } : null;
      }
    }, extra || {});
    for (const fn of listeners.change) fn({ target: target });
  }
  return { athlete: athlete, state: state, FC: FC, window: window, apiCalls: apiCalls, renderCalls: renderCalls, toasts: toasts, printed: printed, shared: shared, click: click, change: change };
}

test('dalla settimana: reparti, quantità, unità, spunta «comprato», stampa e condivisione senza toccare l’archivio', async function () {
  const ui = makeShoppingUi();
  const before = JSON.stringify(ui.state);
  const card = ui.window.FCNutrition.shoppingCard(ui.athlete);
  assert.match(card, /data-x-shopping-source="week"/);
  assert.match(card, /data-x-shopping-source="recipes"/);
  assert.match(card, /Calcolo…/);
  assert.equal(ui.apiCalls[0].url, '/api/athlete/shopping');
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  const loaded = ui.window.FCNutrition.shoppingCard(ui.athlete);
  assert.match(loaded, /Pane e cereali/);
  assert.match(loaded, /Pasta di semola/);
  assert.match(loaded, /500 g/);
  assert.match(loaded, /Bevande/);
  assert.match(loaded, /1500 ml/);
  assert.match(loaded, /data-x-shopping-bought="food:f_pasta"/);
  assert.match(loaded, /data-x-shopping-print="a1"/);
  assert.match(loaded, /data-x-shopping-share="a1"/);
  assert.match(loaded, /l’archivio del piano non cambia/);
  assert.equal(JSON.stringify(ui.state), before, 'caricare la lista non cambia l’archivio');

  ui.change({ 'data-x-shopping-bought': 'food:f_pasta', 'data-shopping-athlete': 'a1' }, { checked: true });
  ui.click({ 'data-x-shopping-share': 'a1' });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  assert.equal(ui.shared.length, 1);
  assert.equal(ui.shared[0].title, 'Lista della spesa (sola lettura)');
  assert.match(ui.shared[0].text, /\[x\] Pasta di semola — 500 g/);
  assert.match(ui.shared[0].text, /\[ \] Acqua — 1500 ml/);
  ui.click({ 'data-x-shopping-print': 'a1' });
  assert.equal(ui.printed.count, 1);
  assert.match(ui.printed.html, /Lista della spesa/);
  assert.match(ui.printed.html, /\[x\] Pasta di semola/);
  assert.match(ui.printed.html, /500 g/);
  assert.match(ui.printed.html, /\[ \] Acqua/);
  assert.match(ui.printed.html, /lista in sola lettura: il piano non cambia/);
  assert.equal(JSON.stringify(ui.state), before, 'spunta, stampa e condivisione non cambiano l’archivio');
});

test('dalle ricette: si scelgono le ricette, la lista si genera per reparto e non entra nell’archivio', async function () {
  const ui = makeShoppingUi();
  const before = JSON.stringify(ui.state);
  ui.click({ 'data-x-shopping-source': 'recipes' });
  assert.equal(ui.renderCalls.length > 0, true, 'il cambio sorgente ridisegna la scheda');
  const picker = ui.window.FCNutrition.shoppingCard(ui.athlete);
  assert.match(picker, /Ricette da cui generare la lista/);
  assert.match(picker, /data-x-shopping-recipe="r1"/);
  assert.match(picker, /Pasta al pomodoro/);
  assert.match(picker, /Genera la lista/);

  ui.click({ 'data-x-shopping-generate': 'a1' });
  const emptyError = ui.window.FCNutrition.shoppingCard(ui.athlete);
  assert.match(emptyError, /Scegli almeno una ricetta/);

  ui.change({ 'data-x-shopping-recipe': 'r1' }, { checked: true });
  ui.click({ 'data-x-shopping-generate': 'a1' });
  const generated = ui.window.FCNutrition.shoppingCard(ui.athlete);
  assert.match(generated, /\[Lista per reparto\]|Lista per reparto/);
  assert.match(generated, /Pane e cereali/);
  assert.match(generated, /Pasta di semola/);
  assert.match(generated, /100 g/);
  assert.match(generated, /Legumi e conserve/);
  assert.match(generated, /Passata di pomodoro/);
  assert.match(generated, /Altro/);
  assert.match(generated, /Polvere magica/);
  assert.match(generated, /1 alimenti|3 alimenti/);
  assert.match(generated, /data-x-shopping-bought="food:f_pasta"/);
  assert.match(generated, /data-x-shopping-print="a1"/);
  assert.match(generated, /data-x-shopping-share="a1"/);
  assert.equal(JSON.stringify(ui.state), before, 'generare la lista dalle ricette non cambia l’archivio');
});
