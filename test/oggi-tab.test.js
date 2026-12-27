'use strict';

/* La scheda Oggi dell'atleta: striscia del giorno in cima (calorie, acqua,
   peso, check-in, messaggi), riepilogo nutrizionale con barra e macro, piano
   del giorno con «Prossimo pasto» e poi i riquadri. Idratazione e peso non
   sono più riquadri perché stanno nella striscia; comandi da 44 px, righe a
   capo a 320 px e numeri annunciati in una regione viva che cambia da sola. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const extras = read('extras.js');
const css = read('app.css');

const oggiAt = extras.indexOf('  function tabOggi(a) {');
const oggiTo = extras.indexOf('  function litres(ml)');
const oggi = extras.slice(oggiAt, oggiTo);
const oggiCss = css.slice(css.indexOf('/* ===== Scheda Oggi ===== */'), css.indexOf('/* ===== Libreria dei comandi ===== */'));
const stripMarkup = oggi.slice(oggi.indexOf('var strip = '), oggi.indexOf('var nextMeal = '));

test('la striscia di oggi sta in cima con calorie, acqua, check-in e messaggi', function () {
  assert.ok(oggiAt > 0 && oggiTo > oggiAt, 'manca la scheda Oggi');
  assert.match(oggi, /<section class="today-strip" aria-label="Oggi in breve">/);
  assert.match(oggi, /today-strip-meta/);
  assert.match(oggi, /<span>Acqua <b>' \+ litres\(hydration\)/);
  assert.match(oggi, /today-strip-energy">Calorie <b>/);
  assert.match(oggi, /today-strip-weight">Peso <b>/);
  assert.match(oggi, /today-strip-checkin">Check-in /);
  assert.match(oggi, /today-strip-messages">Messaggi /);
  assert.doesNotMatch(extras, /today-strip-kcal/);
  /* La striscia viene prima del riepilogo, del piano e dei riquadri. */
  assert.match(oggi, /var order = \['actions', 'nutrition', 'monitoring', 'week', 'support'\];/);
  const sectionsAt = oggi.indexOf('var sections = {');
  assert.ok(sectionsAt > 0, 'mancano le sezioni della scheda Oggi');
  const actionsAt = oggi.indexOf('actions: strip', sectionsAt);
  const nutritionAt = oggi.indexOf('nutrition:', actionsAt);
  const monitoringAt = oggi.indexOf('monitoring:', nutritionAt);
  assert.ok(actionsAt > 0 && nutritionAt > actionsAt && monitoringAt > nutritionAt, 'le sezioni non sono in ordine');
  assert.match(oggi, /nutrition: '<div class="daily-layout">' \+ hero \+ dayPlan \+ '<\/div>'/);
});

test('il riepilogo nutrizionale ha barra e macro e le calorie stanno una volta sola', function () {
  assert.match(oggi, /class="card nutrition-summary"/);
  assert.match(oggi, /energy-progress[^>]*aria-hidden="true">' \+ X\.progressBar\(kcalEaten, target \|\| 1\)/);
  assert.match(oggi, /macro-grid/);
  assert.match(oggi, /macro-stat /);
  assert.match(extras, /kcal assunte/);
  assert.doesNotMatch(stripMarkup, /kcal assunte/, 'la striscia ripete le calorie assunte del riepilogo');
});

test('il piano del giorno mostra il prossimo pasto', function () {
  assert.match(extras, /function nextMealFor\(plan, eaten\)/);
  assert.match(extras, /return !\(eaten \|\| \[\]\)\.some\(function \(entry\) \{ return mealOf\(entry\.meal\) === name; \}\);/);
  assert.match(oggi, /var nextMeal = nextMealFor\(plan, eaten\);/);
  assert.match(oggi, /<div class="day-next"><h3>Prossimo pasto<\/h3>/);
  assert.match(oggi, /class="day-event" type="button" data-x-tab="piano"/);
  assert.match(oggi, /Hai registrato tutti i pasti di oggi\./);
});

test('idratazione e peso escono dai riquadri perché sono nella striscia', function () {
  assert.doesNotMatch(oggi, /label: 'Idratazione'/);
  assert.doesNotMatch(oggi, /label: 'Peso'/);
  assert.doesNotMatch(oggi, /weightTile|var hydro\b|weightLog/);
  assert.match(oggi, /var tiles = readinessTile\(a\) \+ messageTile \+ \(freshness \|\| ''\);/);
});

test('i numeri della scheda Oggi si annunciano in una regione viva che cambia da sola', function () {
  assert.match(extras, /<span class="sr-only" id="oggiLive" role="status" aria-live="polite" aria-atomic="true"><\/span>/);
  assert.match(extras, /var oggiLiveSeen = null;/);
  assert.match(extras, /function syncOggiLive\(a\)/);
  assert.match(extras, /if \(view\.tab === 'oggi'\) syncOggiLive\(a\);/);
  assert.match(extras, /if \(oggiLiveSeen === null\) \{ oggiLiveSeen = text; return; \}/);
  assert.match(extras, /if \(oggiLiveSeen !== text\) \{/);
  assert.match(extras, /live\.textContent = text;/);
});

test('la scheda Oggi usa la grafica sola con comandi da 44 px e righe che vanno a capo', function () {
  assert.ok(oggiCss.length > 500, 'manca il blocco della scheda Oggi');
  assert.ok(css.indexOf('/* ===== Scheda Oggi ===== */') > css.indexOf('/* ===== Vetro ===== */'), 'la scheda Oggi deve stare dopo il Vetro');
  assert.ok(css.indexOf('/* ===== Scheda Oggi ===== */') < css.indexOf('/* ===== Libreria dei comandi ===== */'), 'la scheda Oggi deve stare prima della libreria');
  assert.doesNotMatch(oggiCss, /#[0-9a-f]{3,6}/i, 'la scheda Oggi scrive colori fissi');
  assert.match(oggiCss, /\.today-strip-actions \.btn\{[^}]*min-height:44px/);
  assert.match(oggiCss, /\.day-plan \.btn\{[^}]*min-height:44px/);
  assert.match(oggiCss, /\.day-next \.day-event\{[^}]*min-height:56px/);
  assert.match(oggiCss, /\.today-strip-meta\{[^}]*flex-wrap:wrap/);
  assert.match(oggiCss, /\.energy-total\{[^}]*flex-wrap:wrap/);
  assert.match(oggiCss, /\.macro-grid\{[^}]*repeat\(auto-fit,minmax\(min\(100%,140px\),1fr\)\)/);
  assert.match(oggiCss, /@media \(max-width:380px\)\{[\s\S]*?\.macro-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(oggiCss, /\.today-row\{[^}]*flex-wrap:wrap/);
  assert.match(oggiCss, /\.today-support\{[^}]*auto-fit/);
});

/* La scheda Oggi eseguita davvero in un documento minimo: si vedono le parole
   e i numeri che l'atleta legge, il prossimo pasto e la regione viva. */
function renderOggi() {
  const TODAY = '2026-12-23';
  const contentEl = { innerHTML: '' };
  const host = {
    innerHTML: '',
    calls: 0,
    querySelector: function (sel) {
      if (sel !== '.athlete-content') return null;
      this.calls += 1;
      return this.calls % 2 === 0 ? contentEl : null;
    }
  };
  const live = { textContent: '' };
  const athlete = {
    id: 'a1', name: 'Rita', base: 2900, weight: 69,
    week: ['s_medio', 's_medio', 's_medio', 's_medio', 's_medio', 's_medio', 's_medio'],
    foodLog: [{ date: TODAY, meal: 'Colazione', foodName: 'Pane', kcal: 500, p: 20, c: 60, fat: 10 }],
    hydration: [], log: [], notes: [], activities: []
  };
  const state = { athletes: [athlete], notifications: [], nutritionReviews: [], foods: [] };
  const scheme = { id: 's_medio', name: 'Giorno medio', load: 'medio', meals: [] };
  const plan = {
    target: 2900,
    meals: [
      { name: 'Colazione', kcal: 610, items: [{ food: { name: 'Pane' } }] },
      { name: 'Pranzo', kcal: 820, items: [{ food: { name: 'Riso' } }, { food: { name: 'Pollo' } }] }
    ],
    tot: { kcal: 1430 }, factor: 1
  };
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value); },
      api: function () { return Promise.resolve({}); },
      toast: function () {},
      num: function (value) { return Number(value) || 0; },
      num1: function (value) { return String(Math.round((Number(value) || 0) * 10) / 10); },
      r0: function (value) { return String(Math.round(Number(value) || 0)); },
      today: function () { return TODAY; },
      save: function () {},
      render: function () {},
      uid: function (prefix) { return String(prefix || '') + '1'; },
      sparkline: function () { return '<svg class="spark"></svg>'; }
    },
    model: {
      athleteById: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
      foodById: function () { return null; },
      schemeById: function (id) { return id === scheme.id ? scheme : null; },
      computeDay: function () { return plan; },
      macroTargets: function () { return { p: 140, c: 380, f: 90 }; },
      dayTarget: function () { return 2900; }
    },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getDay: function () { return 2; },
    workspace: function () { return 'classic'; },
    DAYS: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    DAYS_FULL: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
    LOADS: { medio: { label: 'Medio' } }
  };
  const document = {
    addEventListener: function () {},
    getElementById: function (id) {
      if (id === 'view-mio') return host;
      if (id === 'oggiLive') return live;
      return null;
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {} }; },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const window = {
    FC: FC,
    FCHealth: require('../health.js'),
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  vm.runInNewContext(extras, {
    window: window,
    document: document,
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: setInterval,
    clearInterval: clearInterval
  });
  window.FCAthlete.setThemeTab('oggi');
  function render() {
    window.FCAthlete.render({}, state);
    return { content: contentEl.innerHTML, host: host.innerHTML };
  }
  return { render: render, live: live, athlete: athlete, today: TODAY };
}

test('la scheda Oggi disegna la striscia, il riepilogo, il piano con il prossimo pasto e i riquadri', function () {
  const ui = renderOggi();
  const out = ui.render();
  assert.match(out.host, /id="oggiLive" role="status" aria-live="polite" aria-atomic="true"/, 'manca la regione viva');
  assert.match(out.content, /aria-label="Oggi in breve"/);
  assert.match(out.content, /Acqua <b>0,0 \/ 2,3 L<\/b>/, 'la prima voce della striscia resta l’acqua');
  assert.match(out.content, /today-strip-energy">Calorie <b>500 \/ 2900 kcal<\/b>/);
  assert.match(out.content, /today-strip-weight">Peso <b>69 kg<\/b>/);
  assert.match(out.content, /today-strip-checkin">Check-in <b>non ancora<\/b>/);
  assert.match(out.content, /today-strip-messages">Messaggi <b>nessuno<\/b>/);
  assert.match(out.content, /kcal assunte/);
  assert.match(out.content, /class="macro-grid"/);
  assert.match(out.content, /Prossimo pasto<\/h3>/);
  assert.match(out.content, /data-x-tab="piano"><strong>Pranzo<\/strong><small>820 kcal · Riso, Pollo<\/small>/,
    'il prossimo pasto è il primo non ancora registrato, con i suoi alimenti');
  assert.doesNotMatch(out.content, /<span class="tile-label">Idratazione<\/span>/, 'l’idratazione è già nella striscia');
  assert.doesNotMatch(out.content, /<span class="tile-label">Peso<\/span>/, 'il peso è già nella striscia');
  assert.match(out.content, /<span class="tile-label">Dal coach<\/span>/);
});

test('la scheda Oggi mostra la prontezza con i componenti e i dati mancanti', function () {
  const ui = renderOggi();
  const empty = ui.render();
  assert.match(empty.content, /<span class="tile-label">Prontezza<\/span>/);
  assert.match(empty.content, /Dati insufficienti per un indice: manca HRV, FC a riposo, Sonno, Check-in/);
  const baseline = ['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];
  ui.athlete.metrics = baseline.map(function (date) { return { date: date, hrv: 60, rhr: 50, sleep: 7 }; })
    .concat([{ date: '2026-12-23', hrv: 72, rhr: 46, sleep: 8 }]);
  ui.athlete.log = [{ date: '2026-12-23', author: 'atleta', energy: 4, soreness: 2 }];
  const full = ui.render();
  assert.match(full.content, /<span class="tile-label">Prontezza<\/span>/);
  assert.match(full.content, /sulla tua media degli ultimi 30 giorni/);
  assert.match(full.content, /<b>88 \/ 100<\/b>/);
  assert.doesNotMatch(full.content, /Dati insufficienti per un indice/);
});

test('i numeri che cambiano si annunciano e il prossimo pasto sparisce quando è tutto registrato', function () {
  const ui = renderOggi();
  ui.render();
  assert.equal(ui.live.textContent, '', 'all’avvio non si annuncia nulla');
  ui.athlete.hydration = [{ date: ui.today, amount: 500 }];
  const changed = ui.render();
  assert.match(changed.content, /Acqua <b>0,5 \/ 2,3 L<\/b>/);
  assert.match(ui.live.textContent, /^Oggi: 500 su 2900 kcal; acqua 0,5 su 2,3 litri; check-in non ancora; nessun messaggio nuovo\.$/,
    'la regione viva annuncia i numeri cambiati');
  ui.athlete.foodLog.push({ date: ui.today, meal: 'Pranzo', foodName: 'Riso', kcal: 300, p: 10, c: 50, fat: 5 });
  const full = ui.render();
  assert.match(full.content, /Hai registrato tutti i pasti di oggi\./);
  assert.doesNotMatch(full.content, /<strong>Pranzo<\/strong>/);
});
