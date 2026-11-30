'use strict';

const test = require('node:test');
const assert = require('node:assert');

const adaptation = require('../adaptation.js');
const report = require('../report.js');
const product = require('../product.js');

function dayOffset(days) {
  return new Date(Date.parse('2026-11-30T12:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}

function athlete(overrides) {
  return Object.assign({
    id: 'a_1',
    name: 'Anna Bianchi',
    base: 2600,
    goal: 'performance',
    log: [],
    foodLog: [],
    activities: [],
    metrics: [],
    notes: []
  }, overrides || {});
}

test('adattamento: servono pesate e diario sufficienti', function () {
  const thin = adaptation.propose({ athlete: athlete(), foods: [], today: '2026-11-30' });
  assert.strictEqual(thin.available, false);
  assert.match(thin.reason, /dati/);
  const noBase = adaptation.propose({ athlete: athlete({ base: 0 }), today: '2026-11-30' });
  assert.strictEqual(noBase.available, false);
});

test('adattamento: stima dal calo di peso e dall’introito registrato', function () {
  const log = [];
  for (let i = 21; i >= 0; i -= 3) log.push({ id: 'l' + i, date: dayOffset(-i), weight: 70 - (21 - i) * 0.07 });
  const foodLog = [];
  for (let i = 13; i >= 0; i -= 1) foodLog.push({ id: 'f' + i, date: dayOffset(-i), foodId: 'fd1', grams: 500 });
  const foods = [{ id: 'fd1', kcal: 500 }];
  const result = adaptation.propose({ athlete: athlete({ log: log, foodLog: foodLog }), foods: foods, today: '2026-11-30' });
  assert.strictEqual(result.available, true, result.reason);
  assert.ok(result.intake.meanKcal === 2500, 'introito medio 2500 kcal');
  assert.ok(result.trend.slopePerWeek < 0, 'peso in calo');
  assert.ok(result.proposedBase > 2500, 'con calo di peso il fabbisogno stimato supera l’introito');
  assert.ok(Math.abs(result.delta) <= 300, 'variazione limitata');
  assert.ok(result.note);
});

test('adattamento: i giorni di diario incompleti non contano', function () {
  const foodLog = [];
  for (let i = 9; i >= 0; i -= 1) foodLog.push({ id: 'f' + i, date: dayOffset(-i), foodId: 'fd1', grams: 60 });
  const intake = adaptation.intakeAverage(foodLog, [{ id: 'fd1', kcal: 300 }], '2026-11-30', 14);
  assert.strictEqual(intake.days, 0);
  assert.strictEqual(intake.meanKcal, null);
});

test('report: riepilogo del mese con peso, diario e allenamenti', function () {
  const a = athlete({
    log: [
      { date: '2026-11-02', weight: 71.0, restingHr: 52, adherence: 'high' },
      { date: '2026-11-28', weight: 69.8, restingHr: 50, adherence: 'high' },
      { date: '2026-10-30', weight: 71.5 }
    ],
    foodLog: [
      { date: '2026-11-10', foodId: 'fd1', grams: 100 },
      { date: '2026-11-11', foodId: 'fd1', grams: 100 }
    ],
    activities: [{ date: '2026-11-05', duration: 90, distance: 60 }, { date: '2026-11-12', duration: 60, distance: 40 }],
    metrics: [{ date: '2026-11-20', key: 'weight', y: 70 }],
    notes: [{ date: '2026-11-20', author: 'coach', text: 'Buon lavoro sulla costanza' }]
  });
  const doc = report.buildReport({ athlete: a, month: '2026-11', now: Date.parse('2026-11-30T10:00:00Z') });
  assert.ok(doc);
  assert.match(doc.title, /Anna Bianchi/);
  assert.match(doc.subtitle, /novembre 2026/);
  const rows = doc.sections.reduce(function (all, s) { return all.concat(s.rows); }, []);
  const variation = rows.find(function (r) { return r[0] === 'Variazione'; });
  assert.strictEqual(variation[1], '-1.2 kg');
  const diary = rows.find(function (r) { return r[0] === 'Giorni con pasti registrati'; });
  assert.match(diary[1], /2 su 30/);
  const hours = rows.find(function (r) { return r[0] === 'Tempo totale'; });
  assert.strictEqual(hours[1], '2.5 ore');
});

test('report: PDF valido, una pagina per mese normale', function () {
  const a = athlete({
    log: [{ date: '2026-11-02', weight: 71 }, { date: '2026-11-28', weight: 69.8 }],
    notes: [{ date: '2026-11-20', author: 'coach', text: 'Continua così' }]
  });
  const doc = report.buildReport({ athlete: a, month: '2026-11', now: Date.now() });
  const pdf = report.buildPdf(doc);
  const text = pdf.toString('latin1');
  assert.ok(text.startsWith('%PDF-1.4'), 'intestazione PDF');
  assert.ok(text.trimEnd().endsWith('%%EOF'), 'chiusura PDF');
  assert.ok(text.indexOf('Anna Bianchi') >= 0, 'il nome compare');
  assert.ok(/startxref\n\d+/.test(text), 'indice xref presente');
  assert.ok(text.indexOf('xref\n0 ') >= 0, 'tabella xref');
});

test('report: testi lunghi vanno a capo senza rompere il PDF', function () {
  const a = athlete({ notes: [{ date: '2026-11-20', author: 'coach', text: 'parola '.repeat(120) }] });
  const doc = report.buildReport({ athlete: a, month: '2026-11', now: Date.now() });
  const pdf = report.buildPdf(doc).toString('latin1');
  assert.ok(pdf.indexOf('%%EOF') >= 0);
  assert.ok((pdf.match(/\/Type \/Page\b/g) || []).length >= 1);
});

test('attenzione: check-in fermo, calo di peso e FC alta finiscono in elenco', function () {
  const log = [];
  for (let i = 30; i >= 6; i -= 2) log.push({ id: 'l' + i, date: dayOffset(-i), weight: 70, restingHr: 48 });
  log.push({ id: 'now', date: dayOffset(-4), weight: 68.4, restingHr: 60 });
  log.push({ id: 'now2', date: dayOffset(-3), weight: 68.3, restingHr: 62 });
  const rows = product.attention([athlete({ log: log })], '2026-11-30');
  const labels = rows.map(function (r) { return r.label; }).join(' | ');
  assert.match(labels, /Check-in fermo da 3 giorni/);
  assert.match(labels, /Peso in calo del/);
  assert.match(labels, /FC a riposo 53 bpm contro 48 \(10\.8%\)/);
  assert.ok(rows.every(function (r) { return r.priority >= 1; }));
});

test('attenzione: chi è in regola non produce segnalazioni di check-in', function () {
  const log = [{ id: 'a', date: '2026-11-29', weight: 70, restingHr: 50 }];
  const rows = product.attention([athlete({ log: log, foodLog: [{ date: '2026-11-29', foodId: 'x' }] })], '2026-11-30');
  const labels = rows.map(function (r) { return r.label; }).join(' | ');
  assert.ok(!/Check-in fermo/.test(labels));
  assert.ok(!/Peso in calo/.test(labels));
});
