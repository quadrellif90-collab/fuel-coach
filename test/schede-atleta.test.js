'use strict';

/* Le schede Piano, Diario e Allenamenti rifatte con la grafica sola: piano con
   il calendario del mese e la settimana in righe che vanno a capo, diario con
   il modulo rapido e le voci una per riga, allenamenti con i grafici del
   foglio e le attività senza tabelle. Le righe vanno a capo fino a 320 px e i
   grafici usano gli stessi colori, griglia e caratteri. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const activityAnalysis = require('../activity-analysis.js');
const extras = read('extras.js');
const product = read('extras-product.js');
const css = read('app.css');

const MARK = '/* ===== Schede dell’atleta: Piano, Diario, Allenamenti ===== */';
const atCss = css.indexOf(MARK);
const libCss = css.indexOf('/* ===== Libreria dei comandi ===== */');
const blockCss = css.slice(atCss, libCss);

const pianoAt = extras.indexOf('  function planMonth(a) {');
const pianoTo = extras.indexOf('  /* Confronto fra la settimana corrente');
const pianoCode = extras.slice(pianoAt, pianoTo);
const tabPiano = extras.slice(extras.indexOf('  function tabPiano(a) {'), extras.indexOf('  /* ---- scheda: diario ---- */'));
const tabDiario = extras.slice(extras.indexOf('  function tabDiario(a) {'), extras.indexOf('  /* ---- scheda: allenamenti ---- */'));
const tabAllenamenti = extras.slice(extras.indexOf('  function tabAllenamenti(a) {'), extras.indexOf('  /* Le attività sincronizzate in righe'));
const activityRows = extras.slice(extras.indexOf('  function activityRows(list) {'), extras.indexOf('  /* ---- viste del coach'));
const diaryEntryRow = extras.slice(extras.indexOf('  function diaryEntryRow(l) {'), extras.indexOf('  function tabDiario(a) {'));
const quickDiary = product.slice(product.indexOf(' function diary(a){'), product.indexOf(' function focusCard(a){'));

test('le schede hanno le funzioni nuove e nessuna tabella o stile scritto a mano', function () {
  assert.match(extras, /function planMonth\(a\)/);
  assert.match(extras, /function planWeek\(a\)/);
  assert.match(extras, /function activityRows\(list\)/);
  assert.doesNotMatch(extras, /function activityTable\(/, 'la tabella delle attività è stata tolta');
  assert.match(tabPiano, /planMonth\(a\)/, 'manca il calendario del mese');
  assert.match(tabPiano, /planWeek\(a\)/, 'manca il piano della settimana');
  assert.match(tabPiano, /FC\.render\.roDay\(a, sc, index\)/, 'il giorno usa il disegno condiviso');
  assert.ok(tabPiano.indexOf('planMonth(a)') < tabPiano.indexOf('planWeek(a)'), 'prima il mese, poi la settimana');
  assert.match(tabPiano, /return planMonth\(a\) \+ planWeek\(a\) \+ detail \+ compare \+ extra;/,
    'il mese, la settimana e poi il dettaglio del giorno');
  [['piano', tabPiano], ['mese', pianoCode], ['voci del diario', diaryEntryRow],
    ['diario', tabDiario], ['allenamenti', tabAllenamenti], ['attività', activityRows]].forEach(function (pair) {
    assert.doesNotMatch(pair[1], /<table\b/i, 'la scheda ' + pair[0] + ' usa ancora una tabella');
    assert.doesNotMatch(pair[1], /\sstyle="/, 'la scheda ' + pair[0] + ' scrive ancora stili a mano');
  });
  assert.doesNotMatch(quickDiary, /\sstyle="/, 'il modulo rapido scrive ancora stili a mano');
  assert.match(quickDiary, /class="quick-form"/);
  assert.match(quickDiary, /class="quick-actions"/);
  assert.match(quickDiary, /class="quick-chips"/);
  assert.match(product, /function cardOffline\(a\)\{[^\n]*class="quick-actions"/);
});

test('la grafica delle tre schede sta nel foglio prima della libreria e usa solo i token', function () {
  assert.ok(atCss > css.indexOf('/* ===== Grafica sola ===== */'), 'il blocco sta dopo la grafica sola');
  assert.ok(atCss < libCss, 'il blocco sta prima della libreria dei comandi');
  assert.ok(blockCss.length > 500, 'manca il blocco delle tre schede');
  assert.doesNotMatch(blockCss, /#[0-9a-f]{3,6}/i, 'le tre schede scrivono colori fissi');
  assert.doesNotMatch(blockCss, /linear-gradient\(/, 'le tre schede usano un gradiente');
  assert.match(blockCss, /\.calendar-actions\{[^}]*flex-wrap:wrap/);
  assert.match(blockCss, /\.plan-week-row\{[^}]*flex-wrap:wrap[^}]*min-height:44px/);
  assert.match(blockCss, /\.plan-week-row\.on\{border-color:var\(--accent\);background:var\(--accent-soft\)\}/);
  assert.match(blockCss, /\.cal-day[^{]*\[aria-current="date"\]\{[^}]*border-color:var\(--accent\)/);
  assert.match(blockCss, /\.diary-entry\{[^}]*flex-wrap:wrap/);
  assert.match(blockCss, /\.diary-actions \.btn\{[^}]*min-height:44px/);
  assert.match(blockCss, /\.quick-form\{[^}]*repeat\(auto-fit,minmax\(min\(100%,160px\),1fr\)\)/);
  assert.match(blockCss, /\.quick-actions \.btn\{[^}]*min-height:44px/);
  assert.match(blockCss, /\.activity-row\{[^}]*flex-wrap:wrap/);
  assert.match(blockCss, /\.chart-legend i\.legend-accent\{background:var\(--accent\)\}/);
  assert.match(blockCss, /\.chart-legend i\.legend-gold\{background:var\(--gold\)\}/);
  assert.match(blockCss, /\.chart-legend i\.legend-navy\{background:var\(--navy\)\}/);
  assert.match(blockCss, /@media \(max-width:380px\)\{[\s\S]*?\.chart-summary\{grid-template-columns:minmax\(0,1fr\)\}/);
});

/* Le tre schede eseguite davvero in un documento minimo, come la scheda Oggi:
   si leggono le parole, i numeri e i comandi che l'atleta trova. */
function createUi() {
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
  const athlete = {
    id: 'a1', name: 'Rita', base: 2900, weight: 69,
    week: ['s_medio', 's_medio', 's_medio', 's_medio', 's_medio', 's_medio', 's_medio'],
    foodLog: [
      { id: 'l1', date: TODAY, meal: 'Colazione', foodName: 'Pane', grams: 80, kcal: 500, p: 20, c: 60, fat: 10 },
      { id: 'l2', date: TODAY, meal: 'Pranzo', foodName: 'Riso', grams: 150, kcal: 550, p: 12, c: 110, fat: 3 }
    ],
    hydration: [{ date: TODAY, amount: 500 }],
    log: [], notes: [], wellness: [],
    activities: [
      { id: 'act1', date: '2026-12-22', name: 'Uscita lunga', sport: 'ciclismo', duration: 90, distance: 42.5, avgHr: 142, review: { decision: 'keep' } },
      { id: 'act2', date: '2026-12-20', name: 'Lavori in salita', sport: 'corsa', duration: 45, distance: 8, review: { decision: 'adapt' } }
    ],
    integrations: { strava: { connected: false } }
  };
  const state = { athletes: [athlete], notifications: [], nutritionReviews: [], foods: [] };
  const scheme = { id: 's_medio', name: 'Giorno medio', load: 'medio', meals: [] };
  const plan = {
    target: 2900,
    meals: [
      { name: 'Colazione', kcal: 610, items: [{ food: { name: 'Pane' } }] },
      { name: 'Pranzo', kcal: 820, items: [{ food: { name: 'Riso' } }, { food: { name: 'Pollo' } }] }
    ],
    tot: { kcal: 1430, p: 90, c: 160, fat: 50 }, factor: 1
  };
  const roDayCalls = [];
  const lineCalls = [];
  let integrationsCalled = 0;
  const productView = {
    diary: function () {
      return '<section class="card"><div class="card-head"><h2>Registra velocemente</h2></div>' +
        '<div class="quick-form"><label class="field"><span>Grammi</span><input class="input" id="quickGrams" type="number" value="100"></label></div>' +
        '<div class="quick-actions"><button class="btn sm" data-product="quick-add">Aggiungi</button></div></section>';
    },
    races: function () { return ''; },
    racePick: function () { return null; }
  };
  const physio = {
    weeklyVolume: function () { return [{ week: '2026-12-14', ciclismo: 120, corsa: 45, altro: 0 }]; },
    barChart: function (opts) { return '<svg class="chart" aria-label="' + opts.label + '"><rect class="chart-bar"></rect></svg>'; },
    fitnessFatigue: function () {
      return [
        { date: '2026-12-22', ctl: 50, atl: 60, form: -10 },
        { date: '2026-12-23', ctl: 55.5, atl: 48.2, form: 7.3 }
      ];
    },
    lineChart: function (opts) { lineCalls.push(opts); return '<svg class="chart"><path class="chart-line"></path></svg>'; }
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
    render: {
      roDay: function (a, sc, index) {
        roDayCalls.push({ sc: sc, index: index });
        return '<section class="card plan-day"><div class="day-head"><h2>' + sc.name + '</h2></div>' +
          '<div class="summary"><span class="big">1430 kcal</span></div><div class="plan-meals"></div></section>';
      },
      integrations: function (a) {
        integrationsCalled += 1;
        return '<div class="integration-row" data-integration-fixture="' + a.id + '">Garmin Connect</div>';
      }
    },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getDay: function () { return 2; },
    workspace: function () { return 'classic'; },
    DAYS: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    DAYS_FULL: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
    LOADS: { medio: { label: 'Medio', color: 'var(--ok)' } }
  };
  const document = {
    addEventListener: function () {},
    getElementById: function (id) {
      if (id === 'view-mio') return host;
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
    FCProductView: productView,
    FCPhysio: physio,
    FCActivityAnalysis: activityAnalysis,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  const context = {
    window: window,
    FCProductView: productView,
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
  };
  vm.runInNewContext(extras, context);
  function render(tab) {
    window.FCAthlete.setThemeTab(tab);
    window.FCAthlete.render({}, state);
    return contentEl.innerHTML;
  }
  return {
    render: render,
    athlete: athlete,
    roDayCalls: roDayCalls,
    lineCalls: lineCalls,
    integrationsCount: function () { return integrationsCalled; },
    today: TODAY
  };
}

test('Piano: mese con pasti e totale, settimana in righe e dettaglio del giorno', function () {
  const ui = createUi();
  const html = ui.render('piano');
  assert.match(html, /Calendario del piano/);
  assert.match(html, /Piano della settimana/);
  assert.match(html, /pasti e totale di ogni giorno/);
  const cells = html.match(/<button type="button" class="cal-day[^"]*"[^>]*data-x-pday="[^"]+"/g) || [];
  assert.ok(cells.length >= 28, 'mancano le date del mese');
  assert.equal((html.match(/aria-current="date"/g) || []).length, 1, 'un solo giorno selezionato');
  assert.match(html, /class="cal-day today" aria-current="date" data-x-pday="2026-12-23"/);
  assert.match(html, /<span class="cal-day-name">Giorno medio<\/span><span class="cal-day-meta">2 pasti · 1430 kcal<\/span>/);
  const rows = html.match(/<button type="button" class="plan-week-row[^"]*"/g) || [];
  assert.equal(rows.length, 7, 'la settimana ha sette righe');
  assert.match(html, /class="plan-week-row on" aria-pressed="true" data-x-pday="2026-12-23"/);
  assert.match(html, /<span class="plan-week-name">Giorno medio<\/span><span class="plan-week-meals">Colazione · Pranzo<\/span><\/span><span class="plan-week-total">1430 kcal<\/span>/);
  assert.match(html, /questa settimana/);
  assert.equal(ui.roDayCalls.length, 1, 'il dettaglio del giorno passa dal disegno condiviso');
  assert.equal(ui.roDayCalls[0].index, 2);
  assert.match(html, /class="card plan-day"/);
  assert.doesNotMatch(html, /<table\b/i);
});

test('Diario: modulo rapido in testa, riepilogo, pasti di oggi, aggiunta, idratazione e import', function () {
  const ui = createUi();
  const html = ui.render('diario');
  const quick = html.indexOf('Registra velocemente');
  assert.ok(quick >= 0, 'manca il modulo rapido');
  assert.ok(quick < html.indexOf('Diario di oggi'), 'il modulo rapido sta in testa al diario');
  assert.match(html, /Diario di oggi/);
  assert.match(html, /1050 kcal su 2900/);
  assert.match(html, /Pasti di oggi/);
  assert.match(html, /1 voce|2 voci/);
  assert.match(html, /class="diary-entry"><div class="grow"><b>Pane<\/b>/);
  assert.match(html, /data-x-foodlog-grams="l1" aria-label="grammi"/);
  assert.match(html, /class="btn ghost sm" data-x-foodlog-save="l1">Salva<\/button>/);
  assert.match(html, /data-x-dish-save="l1">Salva nei miei piatti<\/button>/);
  assert.match(html, /data-x-foodlog-del="l1" aria-label="Elimina"/);
  assert.match(html, /data-x-recipe-from-meal="Colazione"/);
  assert.match(html, /Aggiungi un alimento/);
  assert.match(html, /id="xFoodQuery"/);
  assert.match(html, /<span>Tipo pasto<\/span><select class="input" id="xFoodMeal" required aria-label="Tipo pasto">/);
  assert.match(html, /id="xFoodGrams"[^>]*aria-label="grammi"/);
  assert.match(html, /data-x-food-search="1"/);
  assert.match(html, /<span>Codice a barre<\/span><input class="input" id="xBarcodeCode"/);
  const hydrationAt = html.indexOf('id="xHydrationCard"');
  assert.ok(hydrationAt > 0, 'manca la scheda dell’idratazione');
  const hydration = html.slice(hydrationAt, html.indexOf('</section>', hydrationAt));
  assert.match(hydration, /<h2>Idratazione<\/h2>/);
  assert.equal((hydration.match(/<span class="chip">/g) || []).length, 1, 'un solo chip con i litri');
  assert.match(hydration, /<span class="chip">0,5 \/ 2,3 L<\/span>/);
  assert.match(hydration, /data-x-hydration="250"/);
  assert.match(html, /<span>App di origine<\/span><select class="input" id="xImportSource">/);
  assert.match(html, /<span>File del diario<\/span><input type="file" id="xImportFile"/);
  assert.match(html, /data-x-diary-import="1"/);
  assert.match(html, /data-x-ingest-token="1"/);
  assert.match(html, /<span>Mese da esportare<\/span><input class="input" id="xExportMonth"/);
  assert.match(html, /data-x-diary-export="1">Esporta CSV</);
  assert.match(html, /data-x-ics-token="1"/);
  assert.doesNotMatch(html, /<table\b/i);
  ui.athlete.foodLog = [];
  const empty = ui.render('diario');
  assert.match(empty, /Nessun pasto registrato oggi: usa il modulo rapido qui sopra o cerca un alimento\./);
});

test('Allenamenti: grafici del foglio, riepilogo numerico e attività in righe senza tabella', function () {
  const ui = createUi();
  const html = ui.render('allenamenti');
  assert.match(html, /Volume di allenamento/);
  assert.match(html, /Forma e fatica/);
  assert.match(html, /aria-label="Volume settimanale per sport"/);
  assert.match(html, /class="chart-body"><svg class="chart"/);
  assert.match(html, /<i class="legend-accent"><\/i>Ciclismo/);
  assert.match(html, /<i class="legend-gold"><\/i>Corsa/);
  assert.match(html, /<i class="legend-navy"><\/i>Forma/);
  assert.match(html, /<div class="kpi"><span>Fitness<\/span><b>55.5<\/b><em>media 42 giorni<\/em><\/div>/);
  assert.match(html, /<div class="kpi"><span>Fatica<\/span><b>48.2<\/b><em>media 7 giorni<\/em><\/div>/);
  assert.match(html, /<div class="kpi"><span>Forma<\/span><b>7.3<\/b><em>fitness − fatica<\/em><\/div>/);
  assert.equal(ui.lineCalls.length, 1, 'manca il grafico di forma e fatica');
  const series = ui.lineCalls[0].series;
  assert.equal(Array.from(series.map(function (s) { return s.name; })).join('|'), 'Fitness|Fatica|Forma');
  assert.equal(Array.from(series.map(function (s) { return s.color; })).join('|'), 'var(--accent)|var(--gold)|var(--navy)');
  assert.equal(ui.lineCalls[0].label, 'Forma e fatica delle ultime otto settimane');
  assert.equal(series[0].points[series[0].points.length - 1].y, 55.5, 'la fitness viene da ctl');
  assert.equal(series[1].points[series[1].points.length - 1].y, 48.2, 'la fatica viene da atl');
  assert.equal(series[2].points[series[2].points.length - 1].y, 7.3, 'la forma viene da form');
  assert.match(html, /Servizi di allenamento/);
  assert.match(html, /data-integration-fixture="a1"/);
  assert.equal(ui.integrationsCount(), 1);
  assert.match(html, /Tutte le attività/);
  assert.match(html, /class="activity-list"/);
  assert.match(html, /class="activity-row"><div class="activity-main"><b class="activity-name">Uscita lunga<\/b>/);
  assert.match(html, /<span class="chip">90 min<\/span><span class="chip">42.5 km<\/span><span class="chip">FC 142<\/span><span class="chip ok">piano confermato<\/span>/);
  assert.match(html, /class="activity-name">Lavori in salita<\/b>/);
  assert.match(html, /<span class="chip warn">da adattare<\/span>/);
  assert.match(html, /Analisi dell’attività/);
  assert.match(html, /Attività da analizzare/);
  assert.match(html, /solo riepilogo/);
  assert.match(html, /mancano i giri del file/);
  assert.doesNotMatch(html, /<table\b/i);
});
