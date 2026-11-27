'use strict';

/* Diario dell'atleta: unione di piano, pasti, check-in, attività,
   valutazioni e impegni, con ricerca e testo da copiare. */

const test = require('node:test');
const assert = require('node:assert');
const calendar = require('../calendar.js');
const timeline = require('../timeline.js');

const TODAY = '2026-11-27';
const WEEKDAY = calendar.weekday(TODAY);

function athlete() {
  const week = [null, null, null, null, null, null, null];
  week[WEEKDAY] = 's1';
  return {
    id: 'a1',
    name: 'Prova',
    week: week,
    foodLog: [
      { date: TODAY, meal: 'Pranzo', foodName: 'Pasta', kcal: 400 },
      { date: TODAY, meal: 'Cena', foodName: 'Riso', kcal: 300 }
    ],
    log: [{ id: 'l1', date: TODAY, weight: 70, energy: 4 }],
    activities: [{ id: 'strava_1', date: calendar.addDays(TODAY, -1), name: 'Corsa', sport: 'corsa', duration: 45 }],
    tests: [{ id: 't1', date: calendar.addDays(TODAY, -2), kind: 'bia', fatPct: 12 }]
  };
}

const schemes = [{ id: 's1', name: 'Riposo — 1h rulli Z2' }];

function rows(extra) {
  return timeline.rows(Object.assign({
    athlete: athlete(),
    schemes: schemes,
    events: [],
    from: calendar.addDays(TODAY, -2),
    to: TODAY,
    today: TODAY
  }, extra || {}));
}

test('weekOf dà i sette giorni da lunedì a domenica', function () {
  const week = timeline.weekOf(TODAY);
  assert.strictEqual(week.length, 7);
  assert.strictEqual(calendar.weekday(week[0]), 0, 'la settimana comincia di lunedì');
  assert.strictEqual(calendar.weekday(week[6]), 6);
  assert.strictEqual(calendar.addDays(week[0], 1), week[1], 'i giorni sono consecutivi');
});

test('il piano vale solo per la settimana corrente', function () {
  const a = athlete();
  const plan = timeline.planFor(a, schemes, TODAY, { today: TODAY });
  assert.ok(plan, 'manca il piano di oggi');
  assert.strictEqual(plan.title, 'Riposo — 1h rulli Z2');
  assert.strictEqual(timeline.planFor(a, schemes, calendar.addDays(TODAY, 7), { today: TODAY }), null,
    'la stessa scheda non deve comparire la settimana dopo');
  assert.strictEqual(timeline.planFor({ id: 'a2', week: [null, null, null, null, null, null, null] }, schemes, TODAY, { today: TODAY }), null);
});

test('le righe uniscono piano, pasti, check-in, attività e valutazioni', function () {
  const list = rows({ planKcal: function () { return 3300; } });
  const kinds = list.map(function (row) { return row.kind; });
  ['piano', 'pasto', 'checkin', 'attivita', 'valutazione'].forEach(function (kind) {
    assert.ok(kinds.indexOf(kind) >= 0, 'manca la riga ' + kind);
  });
  const plan = list.filter(function (row) { return row.kind === 'piano'; })[0];
  assert.strictEqual(plan.kcal, 3300, 'il fabbisogno del giorno arriva dal client');
  const meal = list.filter(function (row) { return row.kind === 'pasto'; })[0];
  assert.strictEqual(meal.kcal, 700, 'i pasti del giorno si sommano');
  assert.ok(/2 voci/.test(meal.title) === false, 'il titolo porta le kcal, non il conteggio');
  assert.ok(/Pasta/.test(meal.detail), 'i nomi degli alimenti restano nel dettaglio');
  const checkin = list.filter(function (row) { return row.kind === 'checkin'; })[0];
  assert.ok(/70 kg/.test(checkin.detail));
  const activity = list.filter(function (row) { return row.kind === 'attivita'; })[0];
  assert.strictEqual(activity.date, calendar.addDays(TODAY, -1));
  const evaluation = list.filter(function (row) { return row.kind === 'valutazione'; })[0];
  assert.strictEqual(evaluation.date, calendar.addDays(TODAY, -2));
});

test('le righe sono ordinate per data e includono gli impegni del calendario', function () {
  const list = rows({
    events: [{
      id: 'ev1', occurrenceDate: TODAY, title: 'Visita medica', type: 'visita',
      time: '09:00', allDay: false, athleteIds: ['a1'], place: 'Studio'
    }]
  });
  const dates = list.map(function (row) { return row.date; });
  const sorted = dates.slice().sort();
  assert.deepStrictEqual(dates, sorted, 'le righe devono seguire la data');
  const event = list.filter(function (row) { return row.kind === 'evento'; })[0];
  assert.ok(event, 'manca l’impegno del calendario');
  assert.strictEqual(event.title, 'Visita medica');
  assert.ok(/Visita medica/.test(event.title) && /Studio/.test(event.detail));
});

test('la ricerca trova per testo e per data', function () {
  const list = rows();
  assert.strictEqual(timeline.search(list, 'pasta').length, 1);
  assert.strictEqual(timeline.search(list, 'PASTA').length, 1, 'la ricerca ignora maiuscole');
  assert.strictEqual(timeline.search(list, '27/11').length, list.filter(function (row) {
    return row.date === TODAY;
  }).length, 'la data breve trova il giorno');
  assert.strictEqual(timeline.search(list, TODAY).length, list.filter(function (row) {
    return row.date === TODAY;
  }).length);
  assert.strictEqual(timeline.search(list, 'corsa').length, 1);
  assert.strictEqual(timeline.search(list, 'niente-di-questo').length, 0);
  assert.strictEqual(timeline.search(list, '').length, list.length, 'senza filtro si vede tutto');
});

test('il testo da copiare elenca i giorni e le voci', function () {
  const list = rows();
  const text = timeline.toText(list, { title: 'Diario di Prova', from: '2026-11-25', to: TODAY });
  assert.ok(text.indexOf('Diario di Prova') === 0, 'il titolo apre il testo');
  assert.ok(text.indexOf('2026-11-25') >= 0, 'il periodo è dichiarato');
  assert.ok(text.indexOf('Piano') >= 0 && text.indexOf('Pasta') >= 0, 'piano e pasti sono nel testo');
  assert.ok(text.split('\n').length > 3, 'il testo è su più righe');
  assert.strictEqual(timeline.toText([], { title: 'x', from: 'a', to: 'b' }), 'Nessuna voce nel periodo scelto.');
});

test('senza atleta o senza date non si costruisce nulla', function () {
  assert.deepStrictEqual(timeline.rows({}), []);
  assert.deepStrictEqual(timeline.rows({ athlete: athlete(), from: 'ieri', to: TODAY }), []);
  assert.deepStrictEqual(timeline.rows({ athlete: athlete(), from: TODAY, to: '2026-11-01' }), []);
});


test('il dettaglio del piano porta i cibi del giorno, così la ricerca li trova', function () {
  const list = rows({ planDetail: function () { return 'Pane integrale · Latte parz. scremato'; } });
  const plan = list.filter(function (row) { return row.kind === 'piano'; })[0];
  assert.strictEqual(plan.detail, 'Pane integrale · Latte parz. scremato');
  assert.strictEqual(timeline.search(list, 'pane').length, 1, 'la ricerca deve trovare il pane del piano');
  /* Senza dettaglio resta una descrizione sensata, non una riga vuota. */
  const plain = rows();
  const fallback = plain.filter(function (row) { return row.kind === 'piano'; })[0];
  assert.strictEqual(fallback.detail, 'Allenamento previsto');
});
