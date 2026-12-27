'use strict';

/* La scheda Settimana dell'atleta: in sola lettura, nella barra dell'atleta,
   con la settimana scelta dalle frecce, peso medio, sonno medio e aderenza al
   piano dai check-in, grafico a barre dei pasti registrati giorno per giorno,
   attività della settimana e idratazione media in fondo. Legge solo
   l'archivio dell'atleta collegato, non lo modifica e non chiama il server. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const calendar = require('../calendar.js');
const extras = read('extras.js');
const css = read('app.css');

const tabAt = extras.indexOf('  function tabSettimana(a) {');
const tabTo = extras.indexOf('  /* ---- viste del coach');
const tabSettimana = extras.slice(tabAt, tabTo);

test('la scheda Settimana è nella barra dell’atleta, disegnata e in sola lettura', function () {
  assert.ok(tabAt > 0 && tabTo > tabAt, 'manca la funzione tabSettimana');
  assert.match(extras, /id: 'settimana', label: 'Settimana'/);
  assert.match(extras, /view\.tab === 'settimana'\) body = tabSettimana\(a\)/);
  assert.match(extras, /settimana: \['La tua settimana'/);
  assert.match(extras, /closest\('\[data-x-week\]'\)/);
  assert.match(extras, /closest\('\[data-x-week-compare\]'\)/);
  assert.match(extras, /data-x-week-compare="1"/);
  assert.match(tabSettimana, /Confronta con la settimana prima/);
  assert.match(extras, /data-x-week-export="1"/);
  assert.match(tabSettimana, /Esporta settimana CSV/);
  assert.match(extras, /closest\('\[data-x-week-export\]'\)/);
  assert.match(tabSettimana, /Nota settimanale del coach/);
  assert.match(tabSettimana, /weeklyCoachNotes/);
  assert.doesNotMatch(tabSettimana, /\sstyle="/, 'la scheda scrive stili a mano');
  assert.doesNotMatch(tabSettimana, /\bapi\(/, 'la scheda non deve chiamare il server');
  assert.doesNotMatch(tabSettimana, /\bstate\(\)/, 'la scheda legge solo l’atleta collegato');
  assert.doesNotMatch(tabSettimana, /data-act=|<input|<select|<form|<textarea/, 'la scheda è in sola lettura');
  assert.doesNotMatch(tabSettimana, /<table\b/i);
  const statsAt = extras.indexOf('  function weekStats(a, monday) {');
  const statsTo = extras.indexOf('  function tabSettimana(a) {');
  assert.ok(statsAt > 0 && statsTo > statsAt, 'mancano i conti della settimana e del confronto');
  const statsCode = extras.slice(statsAt, statsTo);
  assert.match(statsCode, /function weekCsv\(a, monday\)/);
  assert.match(statsCode, /function weekDelta\(current, previous, format\)/);
  assert.doesNotMatch(statsCode, /\bapi\(|\bstate\(\)|\sstyle="/, 'il confronto legge solo l’atleta e non scrive stili');
});

test('la scheda ha il vetro del tema, comandi da 44 px e nessuno scorrimento orizzontale', function () {
  assert.match(css, /\.week-card,\.week-hydration-card\{min-width:0\}/);
  assert.match(css, /\.week-coach-note-card\{min-width:0\}/);
  assert.match(css, /\.week-coach-note-text\{[^}]*white-space:pre-wrap[^}]*overflow-wrap:anywhere/);
  assert.match(css, /\.week-arrow\{[^}]*width:44px[^}]*min-height:44px/);
  assert.match(css, /\.week-summary\{margin-bottom:0\}/);
  assert.match(css, /\.week-chart-bar\{fill:var\(--accent\)\}/);
  assert.match(css, /\.week-hydration-line\{[^}]*flex-wrap:wrap[^}]*min-width:0/);
  assert.match(css, /\.week-compare\{[^}]*flex-wrap:wrap[^}]*min-width:0/);
  assert.match(css, /\.week-compare-btn\{[^}]*min-height:44px/);
  assert.match(css, /\.week-export-btn\{[^}]*min-height:44px/);
  assert.match(css, /\.week-delta\{[^}]*font-variant-numeric:tabular-nums/);
  assert.match(css, /\.week-delta-missing\{[^}]*color:var\(--muted\)/);
  assert.doesNotMatch(tabSettimana, /<table\b/i);
});

function createUi() {
  const TODAY = '2026-12-23'; /* mercoledì: lunedì 21, domenica 27 */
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
    id: 'a1', name: 'Rita', base: 2900, weight: 70,
    log: [
      { date: '2026-12-21', author: 'atleta', weight: 70, sleepHours: 7, adherence: 'high' },
      { date: '2026-12-23', author: 'atleta', weight: 69, sleepHours: 8, adherence: 'medium' },
      { date: '2026-12-24', weight: 69.5, sleepHours: 8 },
      { date: '2026-12-22', author: 'coach', weight: 55, sleepHours: 3, adherence: 'low' },
      { date: '2026-12-20', author: 'atleta', weight: 80, sleepHours: 4, adherence: 'low' }
    ],
    foodLog: [
      { id: 'f0', date: '2026-12-15', meal: 'Pranzo', kcal: 500 },
      { id: 'f1', date: '2026-12-21', meal: 'Colazione', kcal: 400 },
      { id: 'f2', date: '2026-12-21', meal: 'Pranzo', kcal: 600 },
      { id: 'f3', date: '2026-12-23', meal: 'Cena', kcal: 700 },
      { id: 'f4', date: '2026-12-28', meal: 'Pranzo', kcal: 500 }
    ],
    hydration: [
      { date: '2026-12-16', amount: 1000 },
      { date: '2026-12-21', amount: 1500 },
      { date: '2026-12-22', amount: 2000 },
      { date: '2026-12-28', amount: 2500 }
    ],
    activities: [
      { id: 'act0', date: '2026-12-16', name: 'Ripetute sul passo', sport: 'corsa', duration: 40 },
      { id: 'act1', date: '2026-12-22', name: 'Uscita lunga', sport: 'ciclismo', duration: 90, distance: 42.5, avgHr: 142, review: { decision: 'keep' } },
      { id: 'act2', date: '2026-12-28', name: 'Allenamento segreto', sport: 'corsa', duration: 30 }
    ],
    notes: [],
    weeklyCoachNotes: [
      { week: '2026-12-21', text: 'Nota di questa settimana' },
      { week: '2026-12-14', text: 'Nota della settimana passata' }
    ],
    wellness: [],
    integrations: { strava: { connected: false } }
  };
  const other = {
    id: 'a2', name: 'Altro atleta', weight: 100,
    log: [{ date: '2026-12-21', author: 'atleta', weight: 120, sleepHours: 2, adherence: 'low' }],
    foodLog: [{ id: 'x1', date: '2026-12-21', meal: 'Pasto segreto', kcal: 900 }],
    hydration: [{ date: '2026-12-21', amount: 9000 }],
    activities: [{ id: 'x2', date: '2026-12-22', name: 'Attività segreta', sport: 'corsa', duration: 30 }],
    notes: [], wellness: [],
    weeklyCoachNotes: [{ week: '2026-12-21', text: 'Nota riservata dell’altro' }]
  };
  const state = { athletes: [athlete, other], notifications: [], nutritionReviews: [], foods: [] };
  const listeners = {};
  let apiCalls = 0;
  const toasts = [];
  const downloads = [];
  const blobs = [];
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value); },
      api: function () { apiCalls += 1; return Promise.resolve({}); },
      toast: function (message) { toasts.push(String(message)); },
      num: function (value) { return Number(value) || 0; },
      num1: function (value) { return String(Math.round((Number(value) || 0) * 10) / 10); },
      r0: function (value) { return String(Math.round(Number(value) || 0)); },
      today: function () { return TODAY; },
      save: function () {},
      render: function () {},
      uid: function (prefix) { return String(prefix || '') + '1'; }
    },
    model: {
      athleteById: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
      foodById: function () { return null; },
      schemeById: function () { return null; },
      computeDay: function () { return null; },
      macroTargets: function () { return { p: 0, c: 0, f: 0 }; },
      dayTarget: function () { return 0; }
    },
    render: {
      roDay: function () { return ''; },
      integrations: function () { return ''; }
    },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: 'a1' }; },
    getDay: function () { return 2; },
    DAYS: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    DAYS_FULL: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
    LOADS: {},
    GOALS: {}
  };
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function (id) {
      if (id === 'view-mio') return host;
      return null;
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () {
      return {
        innerHTML: '', content: {}, href: '', download: '',
        click: function () { downloads.push(this); },
        remove: function () {}
      };
    },
    body: { appendChild: function () {} },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const window = {
    FC: FC,
    FCCalendar: calendar,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  function MockBlob(parts, options) {
    this.parts = parts;
    this.type = options && options.type;
    blobs.push(this);
  }
  const context = {
    window: window,
    document: document,
    Blob: MockBlob,
    URL: { createObjectURL: function () { return 'blob:settimana'; }, revokeObjectURL: function () {} },
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    setInterval: setInterval,
    clearInterval: clearInterval
  };
  vm.runInNewContext(extras, context);
  function render(tab) {
    window.FCAthlete.setThemeTab(tab || 'settimana');
    window.FCAthlete.render({}, state);
    return contentEl.innerHTML;
  }
  function clickWeek(step) {
    const button = {
      getAttribute: function (name) { return name === 'data-x-week' ? String(step) : null; }
    };
    const target = {
      closest: function (sel) { return sel === '[data-x-week]' ? button : null; }
    };
    (listeners.click || []).forEach(function (fn) { fn({ target: target }); });
  }
  function clickCompare() {
    const button = {};
    const target = {
      closest: function (sel) { return sel === '[data-x-week-compare]' ? button : null; }
    };
    (listeners.click || []).forEach(function (fn) { fn({ target: target }); });
  }
  function clickExport() {
    const button = {};
    const target = {
      closest: function (sel) { return sel === '[data-x-week-export]' ? button : null; }
    };
    (listeners.click || []).forEach(function (fn) { fn({ target: target }); });
  }
  return {
    render: render,
    clickWeek: clickWeek,
    clickCompare: clickCompare,
    clickExport: clickExport,
    athlete: athlete,
    state: state,
    toasts: toasts,
    downloads: downloads,
    blobs: blobs,
    apiCalls: function () { return apiCalls; }
  };
}

test('Settimana: riepilogo dai check-in, pasti, attività e idratazione della settimana scelta', function () {
  const ui = createUi();
  const before = JSON.stringify(ui.athlete);
  const html = ui.render('settimana');

  assert.match(html, /La tua settimana/);
  assert.match(html, /data-week-start="2026-12-21" data-week-end="2026-12-27"/);
  assert.match(html, /Settimana [^<]*21[^<]*27/);
  assert.match(html, /questa settimana/);
  assert.match(html, /aria-label="Settimana precedente"/);
  assert.match(html, /aria-label="Settimana successiva"/);
  assert.match(html, /data-x-week="-1"/);
  assert.match(html, /data-x-week="1"/);

  assert.match(html, /<div class="kpi"><span>Peso medio<\/span><b>69.5 kg<\/b><em>3 check-in<\/em><\/div>/);
  assert.match(html, /<div class="kpi"><span>Sonno medio<\/span><b>7.7 h<\/b><em>3 check-in<\/em><\/div>/);
  assert.match(html, /<div class="kpi"><span>Aderenza al piano<\/span><b>83%<\/b><em>su 2 check-in<\/em><\/div>/);

  assert.match(html, /Pasti registrati/);
  assert.match(html, /role="img" aria-label="Pasti registrati giorno per giorno: Lun 2, Mar 0, Mer 1, Gio 0, Ven 0, Sab 0, Dom 0"/);
  assert.match(html, /class="chart-body"><svg class="chart" viewBox="0 0 640 200"/);
  assert.equal((html.match(/class="week-chart-bar"/g) || []).length, 2, 'due giorni con pasti');

  assert.match(html, /Attività della settimana/);
  assert.match(html, /class="activity-name">Uscita lunga<\/b>/);
  assert.doesNotMatch(html, /Ripetute sul passo/, 'le attività delle altre settimane restano fuori');
  assert.doesNotMatch(html, /Allenamento segreto/, 'le attività fuori settimana restano fuori');
  assert.doesNotMatch(html, /Altro atleta|Pasto segreto|Attività segreta/, 'niente dati di altri atleti');

  assert.match(html, /Idratazione media/);
  assert.match(html, /<b class="week-hydration-value">0,5 L \/ giorno<\/b>/);

  assert.equal(ui.apiCalls(), 0, 'la scheda non chiama il server');
  assert.equal(JSON.stringify(ui.athlete), before, 'l’archivio dell’atleta non cambia');
});

test('Settimana: le frecce cambiano settimana restando in sola lettura', function () {
  const ui = createUi();
  const before = JSON.stringify(ui.state);

  ui.render('settimana');
  ui.clickWeek(1);
  const next = ui.render('settimana');
  assert.match(next, /data-week-start="2026-12-28" data-week-end="2027-01-03"/);
  assert.match(next, /settimana futura/);
  assert.match(next, /nessun dato/);

  ui.clickWeek(-1);
  ui.clickWeek(-1);
  const previous = ui.render('settimana');
  assert.match(previous, /data-week-start="2026-12-14" data-week-end="2026-12-20"/);
  assert.match(previous, /settimana passata/);
  assert.match(previous, /Ripetute sul passo/, 'l’attività del 16 dicembre cade nella settimana passata');
  assert.doesNotMatch(previous, /Uscita lunga/);

  assert.equal(ui.apiCalls(), 0);
  assert.equal(JSON.stringify(ui.state), before, 'l’archivio non cambia');
});

test('Settimana: senza dati mostra gli stati vuoti', function () {
  const ui = createUi();
  ui.athlete.log = [];
  ui.athlete.foodLog = [];
  ui.athlete.hydration = [];
  ui.athlete.activities = [];
  const html = ui.render('settimana');
  assert.match(html, /<span>Peso medio<\/span><b>—<\/b><em>nessun dato<\/em>/);
  assert.match(html, /<span>Sonno medio<\/span><b>—<\/b><em>nessun dato<\/em>/);
  assert.match(html, /<span>Aderenza al piano<\/span><b>—<\/b><em>nessun dato<\/em>/);
  assert.match(html, /Nessun pasto registrato in questa settimana\./);
  assert.match(html, /Nessuna attività in questa settimana\./);
  assert.match(html, /<b class="week-hydration-value">nessun dato<\/b>/);
});

test('Settimana: confronta con la settimana prima mostra le differenze e si toglie', function () {
  const ui = createUi();
  const before = JSON.stringify(ui.athlete);
  ui.clickCompare();
  const html = ui.render('settimana');
  assert.match(html, /data-x-week-compare="1" aria-pressed="true"/);
  assert.match(html, /Confronta con la settimana prima/);
  assert.match(html, /Confronto con la settimana /);
  assert.match(html, /<div class="week-delta">-10\.5 kg<\/div>/);
  assert.match(html, /<div class="week-delta">\+3\.7 h<\/div>/);
  assert.match(html, /<div class="week-delta">\+50%<\/div>/);
  assert.match(html, /<span class="chip">3 pasti<\/span><div class="week-delta">\+2 pasti<\/div>/);
  assert.match(html, /<b class="week-hydration-value">0,5 L \/ giorno<\/b><div class="week-delta">\+0,4 L \/ giorno<\/div>/);
  assert.doesNotMatch(html, /week-compare-note|week-delta-missing/, 'con i dati in entrambe le settimane non serve la nota');
  assert.equal(ui.apiCalls(), 0);
  assert.equal(JSON.stringify(ui.athlete), before, 'l’archivio dell’atleta non cambia');

  ui.clickCompare();
  const off = ui.render('settimana');
  assert.match(off, /data-x-week-compare="1" aria-pressed="false"/);
  assert.doesNotMatch(off, /week-delta|week-compare-label|week-compare-note/);
  assert.equal(ui.apiCalls(), 0);
  assert.equal(JSON.stringify(ui.athlete), before);
});

test('Settimana: il confronto nota quando in una delle due settimane mancano dati', function () {
  const ui = createUi();
  ui.athlete.log = ui.athlete.log.filter(function (row) { return row.date !== '2026-12-20'; });
  ui.athlete.foodLog = ui.athlete.foodLog.filter(function (row) { return row.date !== '2026-12-15'; });
  ui.athlete.hydration = ui.athlete.hydration.filter(function (row) { return row.date !== '2026-12-16'; });
  ui.clickCompare();
  const html = ui.render('settimana');
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /class="hint week-compare-note" role="status">Mancano dati in una delle due settimane/);
  assert.match(html, /class="week-delta week-delta-missing">manca in una delle due settimane<\/div>/);
  assert.doesNotMatch(html, /class="week-delta">[+-]/);
  assert.equal(ui.apiCalls(), 0);
});

test('Settimana: esporta in CSV i sette giorni con i valori e lascia vuoti i mancanti', function () {
  const ui = createUi();
  const before = JSON.stringify(ui.athlete);
  ui.clickExport();
  assert.equal(ui.downloads.length, 1);
  assert.equal(ui.downloads[0].download, 'fuel-coach-settimana-2026-12-21_2026-12-27.csv');
  assert.equal(ui.blobs.length, 1);
  assert.equal(ui.blobs[0].type, 'text/csv;charset=utf-8');
  const csv = ui.blobs[0].parts.join('');
  const lines = csv.replace(/\n$/, '').split('\n');
  assert.equal(lines.length, 8, 'intestazione e una riga per ciascuno dei sette giorni');
  assert.equal(lines[0], 'data,pasti_registrati,peso,sonno,aderenza,idratazione');
  assert.equal(lines[1], '"2026-12-21",2,70,7,"high",1500');
  assert.equal(lines[2], '"2026-12-22",0,,,,2000');
  assert.equal(lines[3], '"2026-12-23",1,69,8,"medium",');
  assert.equal(lines[4], '"2026-12-24",0,69.5,8,,');
  assert.equal(lines[5], '"2026-12-25",0,,,,');
  assert.equal(lines[6], '"2026-12-26",0,,,,');
  assert.equal(lines[7], '"2026-12-27",0,,,,');
  assert.ok(csv.endsWith('\n'), 'il file finisce con a capo');
  assert.doesNotMatch(csv, /2026-12-28|2026-12-15|Altro atleta|Pasto segreto|Ripetute/);
  assert.equal(ui.apiCalls(), 0, 'l’esportazione non chiama il server');
  assert.equal(JSON.stringify(ui.athlete), before, 'l’archivio dell’atleta non cambia');
  assert.match(ui.toasts[ui.toasts.length - 1], /Settimana esportata/);

  ui.clickWeek(1);
  ui.clickExport();
  assert.equal(ui.downloads.length, 2);
  assert.equal(ui.downloads[1].download, 'fuel-coach-settimana-2026-12-28_2027-01-03.csv');
  const nextCsv = ui.blobs[1].parts.join('');
  assert.match(nextCsv, /^data,pasti_registrati,peso,sonno,aderenza,idratazione\n"2026-12-28",1,,,,2500/);
  assert.doesNotMatch(nextCsv, /2026-12-21/);
  assert.equal(ui.apiCalls(), 0);
  assert.equal(JSON.stringify(ui.athlete), before);
});

test('Settimana: mostra la nota settimanale del coach della settimana scelta in sola lettura', function () {
  const ui = createUi();
  const before = JSON.stringify(ui.athlete);
  const html = ui.render('settimana');

  assert.match(html, /Nota settimanale del coach/);
  assert.match(html, /class="week-coach-note-text">Nota di questa settimana<\/p>/);
  assert.doesNotMatch(html, /Nota della settimana passata/);
  assert.doesNotMatch(html, /Nota riservata dell’altro/);
  assert.doesNotMatch(html, /<textarea[^>]*coachingWeekNote/);

  ui.clickWeek(-1);
  const previous = ui.render('settimana');
  assert.match(previous, /data-week-start="2026-12-14" data-week-end="2026-12-20"/);
  assert.match(previous, /class="week-coach-note-text">Nota della settimana passata<\/p>/);
  assert.doesNotMatch(previous, /Nota di questa settimana/);

  ui.clickWeek(2);
  const future = ui.render('settimana');
  assert.match(future, /Nessuna nota del coach per questa settimana\./);
  assert.doesNotMatch(future, /Nota di questa settimana|Nota della settimana passata/);

  assert.equal(ui.apiCalls(), 0);
  assert.equal(JSON.stringify(ui.athlete), before, 'l’archivio dell’atleta non cambia');
});

test('Settimana: senza dati scarica comunque l’intestazione e lo dice', function () {
  const ui = createUi();
  ui.athlete.log = [];
  ui.athlete.foodLog = [];
  ui.athlete.hydration = [];
  ui.clickExport();
  assert.equal(ui.downloads.length, 1);
  assert.equal(ui.downloads[0].download, 'fuel-coach-settimana-2026-12-21_2026-12-27.csv');
  const csv = ui.blobs[0].parts.join('');
  const lines = csv.replace(/\n$/, '').split('\n');
  assert.equal(lines.length, 8, 'intestazione e i sette giorni vuoti');
  assert.equal(lines[0], 'data,pasti_registrati,peso,sonno,aderenza,idratazione');
  assert.equal(lines[1], '"2026-12-21",0,,,,');
  assert.match(ui.toasts[ui.toasts.length - 1], /Nessun dato/);
  assert.match(ui.toasts[ui.toasts.length - 1], /intestazione/);
  assert.equal(ui.apiCalls(), 0);
});

test('Settimana: pianificato e svolto in sola lettura, con lo scostamento e senza sedute di altri', function () {
  const ui = createUi();
  function plan(extra) {
    return Object.assign({
      id: 'ev_x', title: 'Seduta', type: 'allenamento',
      startDate: '2026-12-21', endDate: '2026-12-21', time: '09:00',
      minutes: 60, load: 'moderato', athleteIds: ['a1'],
      doneDates: [], skippedDates: [],
      recurrence: { freq: 'nessuna', days: [], dayOfMonth: 21, until: '' }
    }, extra || {});
  }
  ui.state.calendar = {
    events: [
      plan({ id: 'ev_done', minutes: 90, load: 'moderato', doneDates: ['2026-12-21'] }),
      plan({ id: 'ev_skip', startDate: '2026-12-22', endDate: '2026-12-22', minutes: 60, load: 'intenso', skippedDates: ['2026-12-22'] }),
      plan({ id: 'ev_miss', title: 'Soglia', startDate: '2026-12-23', endDate: '2026-12-23', minutes: 120, load: 'leggero' }),
      plan({ id: 'ev_next', title: 'Lungo', startDate: '2026-12-26', endDate: '2026-12-26', minutes: 180, load: 'molto' }),
      plan({ id: 'ev_other', title: 'Seduta segreta', athleteIds: ['a2'], startDate: '2026-12-22', endDate: '2026-12-22', minutes: 100, load: 'moderato' })
    ]
  };
  const before = JSON.stringify(ui.state);
  const html = ui.render('settimana');
  assert.match(html, /Pianificato e svolto/);
  assert.match(html, /Sedute in calendario e carico stimato della settimana scelta/);
  assert.match(html, /<span>Pianificate<\/span><b>4 sedute<\/b><em>carico 396<\/em>/);
  assert.match(html, /<span>Svolte<\/span><b>1 seduta<\/b><em>carico 72<\/em>/);
  assert.match(html, /<span>Saltate<\/span><b>1 seduta<\/b><em>carico 57<\/em>/);
  assert.match(html, /<span>Da segnare<\/span><b>1 seduta<\/b><em>carico 78<\/em>/);
  assert.match(html, /class="notice notice-bad">Scostamento: 1 su 3 sedute svolte finora \(33%\), carico 72 su 207 \(-135\) · saltate 1 · da segnare 1\./);
  assert.match(html, /Da segnare: 2026-12-23 Soglia/);
  assert.match(html, /Saltate: 2026-12-22 Seduta/);
  assert.match(html, /In programma dopo oggi: 1 seduta, carico 189\./);
  assert.doesNotMatch(html, /Seduta segreta/, 'la seduta di un altro atleta resta fuori');
  const cardAt = html.indexOf('week-plan-compare');
  const cardTo = html.indexOf('Nota settimanale del coach');
  assert.ok(cardAt > 0 && cardTo > cardAt, 'il confronto sta nella scheda Settimana');
  const card = html.slice(cardAt, cardTo);
  assert.doesNotMatch(card, /<button|<input|<select|<form|data-act|data-x-/, 'il confronto è in sola lettura');
  assert.equal(JSON.stringify(ui.state), before, 'l’archivio non cambia');
  assert.equal(ui.apiCalls(), 0);

  ui.clickWeek(1);
  const next = ui.render('settimana');
  assert.match(next, /Pianificato e svolto/);
  assert.match(next, /Nessuna seduta di allenamento in programma nel periodo\./);
});

