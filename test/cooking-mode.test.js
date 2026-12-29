'use strict';

/* Modalità cucina: in una ricetta si apre passo per passo con ingredienti
   porzionati, timer e avanzamento; funziona senza rete dopo la prima apertura
   (copia locale della ricetta), non modifica la ricetta e si chiude tornando
   alla scheda. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../recipes.js');
const C = require('../cooking.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const extrasSource = read('extras-recipes.js');

const FOODS = [
  { id: 'f_pasta', name: 'Pasta di semola', kcal: 350, p: 12, c: 70, fat: 2 },
  { id: 'f_olio', name: "Olio d'oliva", kcal: 900, p: 0, c: 0, fat: 100 }
];

const INSTRUCTIONS = [
  'Metti l’acqua sul fuoco.',
  'Cuoci la pasta 8 minuti.',
  'Scola e condisci con l’olio.'
].join('\n');

test('i passi si separano da righe, elenchi o frasi senza perdere l’ordine', function () {
  assert.deepEqual(C.splitSteps(INSTRUCTIONS), [
    'Metti l’acqua sul fuoco.',
    'Cuoci la pasta 8 minuti.',
    'Scola e condisci con l’olio.'
  ]);
  assert.deepEqual(C.splitSteps('1. Taglia la verdura\n2. Cuoci 5 minuti'), ['Taglia la verdura', 'Cuoci 5 minuti']);
  assert.deepEqual(C.splitSteps('- Metti il sale.\n- Mescola bene.'), ['Metti il sale.', 'Mescola bene.']);
  assert.deepEqual(C.splitSteps(''), []);
  assert.deepEqual(C.splitSteps(null), []);
});

test('il timer proposto legge il tempo scritto nel passo senza inventarlo', function () {
  assert.equal(C.durationSeconds('Cuoci la pasta 8 minuti.'), 480);
  assert.equal(C.durationSeconds('Cuoci 4-5 minuti mescolando'), 300, 'un intervallo vale il tempo più alto');
  assert.equal(C.durationSeconds('Frulla 30 secondi'), 30);
  assert.equal(C.durationSeconds('Lascia riposare 1 ora'), 3600);
  assert.equal(C.durationSeconds('Taglia la verdura a cubetti'), 0, 'senza tempo indicato nessuna durata inventata');
  assert.equal(C.formatClock(0), '00:00');
  assert.equal(C.formatClock(125), '02:05');
  assert.equal(C.formatClock(480), '08:00');
});

test('la sessione cucina prepara ingredienti porzionati e passi senza modificare la ricetta', function () {
  const recipe = {
    id: 'r1', name: 'Pasta al pomodoro', meal: 'Pranzo', servings: 2,
    ingredients: [{ foodId: 'f_pasta', grams: 100 }],
    instructions: INSTRUCTIONS
  };
  const before = JSON.stringify(recipe);
  const session = C.buildSession({
    id: recipe.id, name: recipe.name, meal: recipe.meal, servings: 1, factor: 0.5,
    ingredients: [{ name: 'Pasta di semola', grams: 50 }, { name: '', grams: 10 }, { name: 'Olio', grams: 0 }],
    instructions: recipe.instructions
  });
  assert.equal(JSON.stringify(recipe), before, 'la ricetta non viene modificata');
  assert.equal(session.id, 'r1');
  assert.equal(session.name, 'Pasta al pomodoro');
  assert.equal(session.servings, 1);
  assert.equal(session.factor, 0.5);
  assert.deepEqual(session.ingredients, [{ name: 'Pasta di semola', grams: 50 }]);
  assert.equal(session.stepCount, 3);
  assert.equal(session.steps[0].timerSeconds, 0);
  assert.equal(session.steps[1].timerSeconds, 480);
  assert.equal(session.steps[2].number, 3);
  assert.equal(C.stepAt(session, 1).text, 'Cuoci la pasta 8 minuti.');
  assert.equal(C.stepAt(session, 99).number, 3);
  assert.deepEqual(C.progressOf(session, 1), { step: 2, total: 3, percent: 67 });
  assert.deepEqual(C.progressOf(C.buildSession({}), 0), { step: 0, total: 0, percent: 0 });
});

/* ---------------- scheda vera in vm: apri, avanza, timer, chiudi, senza rete ---------------- */

function makeUi() {
  const athlete = { id: 'a1', name: 'Rita', assignedRecipes: [] };
  const state = {
    athletes: [athlete],
    foods: FOODS,
    recipes: [{
      id: 'r1', name: 'Pasta al pomodoro', meal: 'Pranzo', visibility: 'shared',
      description: 'Semplice', servings: 2,
      ingredients: [{ foodId: 'f_pasta', grams: 100 }, { foodId: 'f_olio', grams: 10 }],
      instructions: INSTRUCTIONS
    }]
  };
  const listeners = { click: [], change: [], input: [] };
  const apiCalls = [];
  const toasts = [];
  const modal = { html: '', open: false, closed: 0 };
  const elements = {
    cookTimerDisplay: { textContent: '', attrs: {} },
    cookTimerStatus: { textContent: '', attrs: {} },
    cookTimerToggle: { textContent: '', attrs: {}, setAttribute: function (k, v) { this.attrs[k] = v; } }
  };
  const storageData = {};
  const storage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(storageData, k) ? storageData[k] : null; },
    setItem: function (k, v) { storageData[k] = String(v); },
    removeItem: function (k) { delete storageData[k]; }
  };
  const timers = { intervals: [], cleared: [] };
  const FC = {
    util: {
      api: function (method, url) { apiCalls.push({ method: method, url: url }); return Promise.resolve({}); },
      num1: function (v) { return String(v); },
      openModal: function (html) { modal.html = String(html); modal.open = true; },
      closeModal: function () { modal.html = ''; modal.open = false; modal.closed += 1; },
      confirmDialog: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id, permissions: [] }; },
    getState: function () { return state; }
  };
  const X = {
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    state: function () { return state; },
    foodById: function (id) { return FOODS.filter(function (f) { return f.id === id; })[0] || null; },
    byId: function (id) { return elements[id] || null; },
    athleteById: function (id) { return id === athlete.id ? athlete : null; },
    render: function () {},
    toast: function (message, isError) { toasts.push({ message: message, error: !!isError }); },
    today: function () { return '2026-12-28'; },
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
    FCCooking: C,
    FCAthlete: { current: function () { return athlete; } },
    setInterval: function (fn, ms) { timers.intervals.push({ fn: fn, ms: ms, active: true }); return timers.intervals.length; },
    clearInterval: function (id) { timers.cleared.push(id); if (timers.intervals[id - 1]) timers.intervals[id - 1].active = false; }
  };
  vm.runInNewContext(extrasSource, {
    window: window, document: document, localStorage: storage,
    location: { origin: 'https://fuel-coach.example' },
    navigator: { userAgent: '' },
    Promise: Promise, Date: Date, console: console
  });
  function click(act, attrs) {
    const values = Object.assign({ 'data-act': act }, attrs || {});
    for (const fn of listeners.click) {
      fn({
        preventDefault: function () {}, stopPropagation: function () {},
        target: {
          closest: function (selector) {
            const name = /^\[([^\]]+)\]$/.exec(selector);
            if (!name || !Object.prototype.hasOwnProperty.call(values, name[1])) return null;
            return {
              getAttribute: function (key) { return values[key] == null ? null : values[key]; }
            };
          }
        }
      });
    }
  }
  function change(target) {
    const t = Object.assign({
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(this, name); },
      getAttribute: function (name) { return this[name] == null ? null : this[name]; }
    }, target);
    for (const fn of listeners.change) fn({ target: t });
  }
  return {
    athlete: athlete, state: state, modal: modal, elements: elements, storage: storageData,
    toasts: toasts, apiCalls: apiCalls, timers: timers, window: window, click: click, change: change
  };
}

test('dalla scheda: passo per passo, ingredienti porzionati, timer e avanzamento', function () {
  const ui = makeUi();
  ui.click('x-recipes-tab', { 'data-tab': 'catalogo' });
  const card = ui.window.FCRecipesView.athletePane(ui.athlete);
  assert.match(card, /data-act="x-recipe-cook" data-id="r1"/);
  assert.match(card, /Modalità cucina/);

  /* Si porziona la ricetta a una porzione: le grammature si dimezzano. */
  ui.change({ 'data-recipe-servings': 'r1', value: '1' });
  const before = JSON.stringify(ui.state);
  ui.click('x-recipe-cook', { 'data-id': 'r1' });
  assert.equal(ui.modal.open, true);
  assert.match(ui.modal.html, /Modalità cucina/);
  assert.match(ui.modal.html, /Ingredienti porzionati \(1 porzione\)/);
  assert.match(ui.modal.html, /Pasta di semola<\/span><b>50 g/);
  assert.match(ui.modal.html, /Olio d'oliva<\/span><b>5 g/);
  assert.match(ui.modal.html, /Passo 1 di 3/);
  assert.match(ui.modal.html, /Metti l’acqua sul fuoco\./);
  assert.match(ui.modal.html, /<progress class="cook-bar" max="3" value="1"/);
  assert.equal(ui.elements.cookTimerDisplay.textContent, '05:00', 'senza tempo nel passo il timer parte da cinque minuti');
  assert.equal(JSON.stringify(ui.state), before, 'aprire la modalità cucina non cambia la ricetta né l’archivio');
  assert.equal(ui.apiCalls.length, 0, 'nessuna chiamata al server');
  assert.ok(ui.storage[C.SNAPSHOT_KEY], 'la ricetta resta in copia locale per l’uso senza rete');
  const saved = JSON.parse(ui.storage[C.SNAPSHOT_KEY]);
  assert.ok(saved.r1 && saved.r1.steps.length === 3 && saved.r1.ingredients[0].grams === 50);

  /* Avanti: secondo passo con il timer di 8 minuti e l’avanzamento. */
  ui.click('x-cook-next');
  assert.match(ui.modal.html, /Passo 2 di 3/);
  assert.match(ui.modal.html, /Cuoci la pasta 8 minuti\./);
  assert.equal(ui.elements.cookTimerDisplay.textContent, '08:00');
  ui.click('x-cook-timer');
  assert.equal(ui.timers.intervals.length, 1);
  assert.equal(ui.elements.cookTimerToggle.textContent, 'Pausa');
  ui.timers.intervals[0].fn();
  assert.equal(ui.elements.cookTimerDisplay.textContent, '07:59');
  assert.equal(ui.elements.cookTimerStatus.textContent, 'In corso');
  ui.click('x-cook-timer');
  assert.equal(ui.elements.cookTimerToggle.textContent, 'Riprendi');
  assert.equal(ui.timers.cleared.length, 1);
  ui.click('x-cook-timer');
  ui.timers.intervals[1].fn();
  assert.equal(ui.elements.cookTimerDisplay.textContent, '07:58');

  /* Indietro e poi fino all’ultimo passo: il comando diventa «Fine e chiudi». */
  ui.click('x-cook-prev');
  assert.match(ui.modal.html, /Passo 1 di 3/);
  assert.equal(ui.timers.intervals[1].active, false, 'cambiare passo ferma il timer');
  ui.click('x-cook-next');
  ui.click('x-cook-next');
  assert.match(ui.modal.html, /Passo 3 di 3/);
  assert.match(ui.modal.html, /Fine e chiudi/);
  ui.click('x-cook-next');
  assert.equal(ui.modal.open, false, 'si chiude tornando alla scheda');
  assert.equal(ui.modal.closed, 1);
  assert.equal(JSON.stringify(ui.state), before, 'passi, timer e chiusura non cambiano l’archivio');
  assert.equal(ui.apiCalls.length, 0);

  /* Senza rete dopo la prima apertura: la copia locale basta anche se la
     ricetta non è più nello stato. */
  ui.state.recipes = [];
  ui.click('x-recipe-cook', { 'data-id': 'r1' });
  assert.equal(ui.modal.open, true);
  assert.match(ui.modal.html, /Pasta al pomodoro/);
  assert.match(ui.modal.html, /Pasta di semola<\/span><b>50 g/);
  assert.match(ui.modal.html, /Passo 1 di 3/);
  ui.click('x-cook-close');
  assert.equal(ui.modal.open, false);
});

test('interfaccia e modulo collegati in tutta l’app', function () {
  const ui = read('extras-recipes.js');
  assert.match(ui, /function openCooking\(id\)/);
  assert.match(ui, /function closeCooking\(\)/);
  assert.match(ui, /function cookTimerToggle\(\)/);
  assert.match(ui, /function cookTimerTick\(\)/);
  assert.match(ui, /function renderCooking\(\)/);
  assert.match(ui, /data-act="x-recipe-cook"/);
  assert.match(ui, /data-act="x-cook-next"/);
  assert.match(ui, /data-act="x-cook-prev"/);
  assert.match(ui, /data-act="x-cook-timer"/);
  assert.match(ui, /Ingredienti porzionati/);
  assert.match(ui, /Passo ' \+ progress\.step \+ ' di ' \+ progress\.total/);
  assert.match(ui, /localStorage/);
  assert.match(read('index.html'), /<script defer src="cooking\.js\?v=/);
  const html = read('index.html');
  assert.ok(html.indexOf('cooking.js?v=') > 0 && html.indexOf('cooking.js?v=') < html.indexOf('extras-recipes.js?v='), 'cooking.js si carica prima della scheda Ricette');
  assert.match(read('sw.js'), /'\/cooking\.js'/);
  assert.match(read('server.js'), /'\/cooking\.js': \['cooking\.js'/);
  assert.match(read('Dockerfile'), /cooking\.js/);
  assert.match(read('package.json'), /cooking\.js/);
  assert.match(read('README.md'), /cooking\.js/);
  assert.match(read('app.css'), /\.cook-step\{/);
  assert.match(read('app.css'), /\.cook-timer\{/);
});
